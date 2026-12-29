// import { generateToken } from "../services/token.service.js"
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
// import bcrypt from "bcryptjs";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sql from "../db/database.js";
import {
  checkInService,
  sendCheckInApprovalNotification,
  getOrganizationDepartmentsService,
  getPublicBranchHostsService,
  getEmployeesService,
  visitorInfoService,
  canAccessVisitorPhotoService,
} from "../services/visitorService.js";
import { emitToOrganization } from "../config/socket.js";
import { sendVerificationCodeEmail } from "../utils/mailer.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService, requirePlanFeature } from "../services/token.service.js";
import { issueEmailOtp, releaseUndeliveredEmailOtp, extendEmailOtp, consumeVerifiedEmailOtp, generateEmailOtp } from "../services/emailOtp.service.js";
import fs from "node:fs/promises";
import path from "node:path";
import { getCheckInRequestIdentity } from "../utils/checkInIdempotency.js";
import { lookupCheckInIdempotencyService } from "../services/receptionistCheckIn.service.js";
import { getAppointmentByIdService } from "../services/appointmentService.js";
import { notifyAppointmentStakeholders } from "../services/inAppNotification.service.js";

const publicAppointment = (row) => {
  const { is_blacklisted, blacklist_reason, blacklisted_at_check_in, entry_decision,
    entry_decided_by, entry_decided_at, ...safe } = row;
  return safe;
};

const sendOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const slug = String(req.body.slug || "").trim().toLowerCase();
  if (!email) throw new ApiError(400, "Email is required");
  if (!slug) throw new ApiError(400, "Organization is required");

  const orgPlan = await getPlanDetailsBySlugService(slug);
  if (!orgPlan || !orgPlan.organization_is_active || !orgPlan.plan_is_active) {
    throw new ApiError(404, "Organization is unavailable");
  }
  requirePlanFeature(orgPlan, "walk_in_check_in");

  const otp = generateEmailOtp();
  const otpIssue = await issueEmailOtp(email, otp, orgPlan.organization_id, "visitor_check_in");

  const emailResult = await sendVerificationCodeEmail({
    to: email,
    code: otp,
    purpose: "visitor_check_in",
  });
  if (!emailResult.success) {
    await releaseUndeliveredEmailOtp(otpIssue);
    throw new ApiError(503, "Could not send a verification code. Please try again.");
  }

  sendResponse(res, 200, [], "OTP sent successfully");
});

const verifyOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const otp = String(req.body.otp || "").trim();
  const slug = String(req.body.slug || "").trim().toLowerCase();
  if (!slug) throw new ApiError(400, "Organization is required");
  const orgPlan = await getPlanDetailsBySlugService(slug);
  if (!orgPlan || !orgPlan.organization_is_active || !orgPlan.plan_is_active) {
    throw new ApiError(404, "Organization is unavailable");
  }
  requirePlanFeature(orgPlan, "walk_in_check_in");
  const verifiedOtp = await extendEmailOtp(
    email,
    otp,
    orgPlan.organization_id,
    "visitor_check_in",
    { verifiedTtlSeconds: 15 * 60 },
  );

  if (!verifiedOtp) throw new ApiError(401, "OTP is invalid or expired");
  
  const lookupExisting = req.body.lookup_existing_profile === true || req.body.lookup_existing_profile === "true";
  let existingVisitor = null;
  if (lookupExisting) {
    const [row] = await sql`
      SELECT id, first_name, last_name, phone, position, company,
             COALESCE(is_laptop, false) AS is_laptop,
             laptop_make, laptop_model, laptop_serial_no,
             COALESCE(is_vehicle, false) AS is_vehicle, vehicle_no,
             id_document_type, id_document_name, id_document_number, id_document_url
      FROM "Visitors"
      WHERE organization_id = ${orgPlan.organization_id}
        AND lower(email) = ${email}
      ORDER BY created_at, id
      LIMIT 1
    `;
    existingVisitor = row || null;
  }

  sendResponse(res, 200, { otpVerified: true, existingVisitor }, "OTP is verified");
});

const checkIn = asyncHandler(async (req, res) => {
  const {slug} = req.params
  const email = String(req.body.email || "").trim().toLowerCase();
  req.body.email = email;
  const org_plan = await getPlanDetailsBySlugService(slug)
  if (!org_plan) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    throw new ApiError(404, "Organization not found");
  }

  if (!org_plan || !org_plan.organization_is_active || !org_plan.plan_is_active) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    throw new ApiError(404, "Organization is unavailable");
  }
  try {
    requirePlanFeature(org_plan, "walk_in_check_in");
  } catch (error) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    throw error;
  }

  const fileSizeMB = req.file ? req.file.size / (1024 * 1024) : 0;

  const authenticatedUser = req.user ?? null;
  // A portal session from another tenant must not act with that tenant's
  // identity or be attached to this appointment. Public check-in still
  // requires the visitor's organization-scoped email OTP in checkInService,
  // so treat a cross-organization account holder as a public visitor.
  const isSameOrganization =
    authenticatedUser?.organization_id === org_plan.organization_id;
  if (isSameOrganization && !["admin", "user", "receptionist"].includes(authenticatedUser.role)) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    throw new ApiError(403, "You cannot check in visitors for this organization");
  }
  const loggedin_user = isSameOrganization ? authenticatedUser : null;

  let requestIdentity = null;
  if (req.body.visitor_profile_id) {
    try {
      requestIdentity = await getCheckInRequestIdentity(req, { kind: "returning_visitor", visitorId: req.body.visitor_profile_id });
    } catch (error) {
      if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
      throw error;
    }
    let replayAppointmentId;
    try {
      replayAppointmentId = await lookupCheckInIdempotencyService(org_plan.organization_id, requestIdentity.key, requestIdentity.fingerprint);
    } catch (error) {
      if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
      throw error;
    }
    if (replayAppointmentId) {
      if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
      const replayed = await getAppointmentByIdService(replayAppointmentId, req.user);
      if (!replayed) throw new ApiError(404, "Appointment not found");
      return sendResponse(res, 200, { appointment: [publicAppointment(replayed)], idempotent_replay: true }, "Check-in request already completed");
    }
    req.body.idempotency_key = requestIdentity.key;
    req.body.request_fingerprint = requestIdentity.fingerprint;
  }

  let appointment;
  const idDocumentUrl = req.idDocumentFile ? `/uploads/visitor_documents/${req.idDocumentFile.filename}` : null;
  try {
    const purpose = req.body.visitor_profile_id
      ? `receptionist_visitor_check_in:${req.body.visitor_profile_id}`
      : "visitor_check_in";
    const onVerified = (tx) => checkInService(
        {
          ...req.body,
          loggedin_user,
          id_document_url: idDocumentUrl,
          compliance_files: req.complianceFiles || [],
        },
        req.file ?? null,
        req.ip,
        org_plan,
        tx,
    );
    const requireEmail = org_plan.checkin_form_config?.require_email !== false;
    if (!requireEmail && !email) {
      appointment = await sql.begin((tx) => onVerified(tx));
    } else {
      const verifiedOtp = await consumeVerifiedEmailOtp(
        email,
        org_plan.organization_id,
        purpose,
        onVerified,
      );
      if (!verifiedOtp) {
        throw new ApiError(
          401,
          req.body.visitor_profile_id
            ? "Visitor email verification expired. Send and verify a new code to continue check-in."
            : "Email verification expired. Request and verify a new code to continue check-in.",
        );
      }
      appointment = verifiedOtp.value;
    }
  } catch (error) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    if (req.idDocumentFile?.path) await fs.unlink(req.idDocumentFile.path).catch(() => {});
    if (requestIdentity) {
      const replayAppointmentId = await lookupCheckInIdempotencyService(
        org_plan.organization_id,
        requestIdentity.key,
        requestIdentity.fingerprint,
      ).catch(() => null);
      if (replayAppointmentId) {
        const replayed = await getAppointmentByIdService(replayAppointmentId, req.user);
        if (replayed) return sendResponse(res, 200, { appointment: [publicAppointment(replayed)], idempotent_replay: true }, "Check-in request already completed");
      }
    }
    throw error;
  }

  if (appointment?.idempotent_replay) {
    return sendResponse(res, 200, { appointment: appointment.appointment.map(publicAppointment), idempotent_replay: true }, "Check-in request already completed");
  }

  const notificationResult = await sendCheckInApprovalNotification({
    created: appointment,
    input: req.body,
    org_plan,
  });
  appointment = { ...appointment, email_notification_sent: notificationResult.success };

  const { visitor_otp, otp, otp_email, loggedin_user: _ignoredActor, ...auditRequestData } = req.body;
  const updated_by = loggedin_user ?? auditRequestData;

  if (appointment) {
    const createdAppointment = appointment.appointment?.[0];
    if (createdAppointment?.id) {
      await notifyAppointmentStakeholders({
        appointmentId: createdAppointment.id,
        organizationId: org_plan.organization_id,
        type: "appointment_created",
        title: "New visitor appointment",
        message: null,
      }).catch(() => {});
    }
    
    await auditService({
      ip: req.ip,
      action: "checkin",
      audit_record: {
        updated_by,
        ...appointment,
        message: "check-in successful",
      },
    }, org_plan.organization_id);

    emitToOrganization(org_plan.organization_id, "appointment_updated", {
      type: "walkin_created",
    });
    sendResponse(res, 200, { ...appointment, appointment: appointment.appointment.map(publicAppointment) }, "check-in successful");
  } else {
    await auditService({
      ip: req.ip,
      action: "checkin",
      audit_record: { updated_by, ...auditRequestData, message: "check-in failed" },
    },org_plan.organization_id);
    throw new ApiError(400, null, "check-in failed");
  }
});

const getOrganizationDepartments = asyncHandler(async (req, res) => {
  const departments = await getOrganizationDepartmentsService(req.user.organization_id);
  sendResponse(res, 201, departments, "Organization departments");
});

const getPublicOrganizationDepartments = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug ?? "").trim().toLowerCase();
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) {
    throw new ApiError(404, "Organization is unavailable");
  }
  const departments = await getOrganizationDepartmentsService(plan.organization_id);
  sendResponse(res, 200, departments, "Organization departments");
});

const getPublicOrganizationBranches = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug ?? "").trim().toLowerCase();
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) {
    throw new ApiError(404, "Organization is unavailable");
  }
  const feature = String(req.query.feature ?? "walk_in_check_in");
  if (!["walk_in_check_in", "pre_schedule_check_in"].includes(feature)) {
    throw new ApiError(400, "Unsupported public location feature");
  }
  requirePlanFeature(plan, feature);
  const branches = await sql`
    SELECT b.id, b.name, b.city, b.state,
      COALESCE(
        json_agg(json_build_object('id', g.id, 'name', g.name) ORDER BY lower(g.name))
          FILTER (WHERE g.id IS NOT NULL),
        '[]'::json
      ) AS gates
    FROM "Branches" b
    LEFT JOIN "Gates" g
      ON g.branch_id = b.id AND g.organization_id = b.organization_id AND g.is_active IS TRUE
    WHERE b.organization_id = ${plan.organization_id} AND b.is_active IS TRUE
    GROUP BY b.id
    ORDER BY b.created_at, b.id
  `;
  sendResponse(res, 200, branches, "Active check-in locations loaded");
});

const searchPublicBranchHosts = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug ?? "").trim().toLowerCase();
  const branchId = String(req.query.branch_id ?? "").trim();
  const search = String(req.query.search ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(branchId)) {
    throw new ApiError(400, "Select a valid branch first");
  }
  if (search.length < 2 || search.length > 80) {
    throw new ApiError(400, "Search must contain between 2 and 80 characters");
  }
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) {
    throw new ApiError(404, "Organization is unavailable");
  }
  requirePlanFeature(plan, "walk_in_check_in");
  const [branch] = await sql`
    SELECT id FROM "Branches"
    WHERE id = ${branchId} AND organization_id = ${plan.organization_id} AND is_active IS TRUE
  `;
  if (!branch) throw new ApiError(404, "Active branch not found");
  const users = await getPublicBranchHostsService(branch.id, plan.organization_id, search);
  sendResponse(res, 200, users, "Branch hosts found");
});

const getEmployees = asyncHandler(async (req, res) => {
  const { dept_id } = req.params;
  const { slug } = req.query;
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  const employees = await getEmployeesService(dept_id, plan.organization_id);
  sendResponse(res, 201, employees, "ALL Employees");
});

const getVisitorPhoto = asyncHandler(async (req, res) => {
  const filename = String(req.params.filename ?? "");
  if (!/^[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(filename)) {
    throw new ApiError(404, "Photo not found");
  }
  const photoUrl = `/uploads/visitor_photos/${filename}`;
  if (!await canAccessVisitorPhotoService(photoUrl, req.user)) {
    throw new ApiError(404, "Photo not found");
  }

  const uploadDir = path.resolve(process.env.UPLOAD_BASE_DIR || path.join(process.cwd(), "uploads"), "visitor_photos");
  const filePath = path.resolve(uploadDir, filename);
  if (!filePath.startsWith(`${uploadDir}${path.sep}`)) throw new ApiError(404, "Photo not found");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.type(path.extname(filename));
  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) res.status(error.statusCode || 404).end();
  });
});

const getVisitorDocument = asyncHandler(async (req, res) => {
  const filename = String(req.params.filename ?? "");
  if (!/^[a-zA-Z0-9-]+\.(jpg|png|webp|pdf)$/.test(filename)) {
    throw new ApiError(404, "Document not found");
  }
  const documentUrl = `/uploads/visitor_documents/${filename}`;
  if (!await canAccessVisitorPhotoService(documentUrl, req.user)) {
    throw new ApiError(404, "Document not found");
  }

  const uploadDir = path.resolve(process.env.UPLOAD_BASE_DIR || path.join(process.cwd(), "uploads"), "visitor_documents");
  const filePath = path.resolve(uploadDir, filename);
  if (!filePath.startsWith(`${uploadDir}${path.sep}`)) throw new ApiError(404, "Document not found");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.type(path.extname(filename));
  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) res.status(error.statusCode || 404).end();
  });
});

const visitorInfo = asyncHandler(async (req, res) => {
  const { appointment_id } = req.params;
  const info = await visitorInfoService(appointment_id,req.user);
  sendResponse(res, 201, info, "Visitor info");
});

export {
  checkIn,
  getOrganizationDepartments,
    getPublicOrganizationDepartments,
    getPublicOrganizationBranches,
    searchPublicBranchHosts,
  getEmployees,
    getVisitorPhoto,
    getVisitorDocument,
  verifyOtp,
  sendOtp,
  visitorInfo,
};
