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
  getEmployeesService,
  visitorInfoService,
  canAccessVisitorPhotoService,
} from "../services/visitorService.js";
import { emitToOrganization } from "../config/socket.js";
import { sendVerificationCodeEmail } from "../utils/mailer.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService, requirePlanFeature } from "../services/token.service.js";
import { issueEmailOtp, releaseUndeliveredEmailOtp, extendEmailOtp, consumeEmailOtp, generateEmailOtp } from "../services/emailOtp.service.js";
import fs from "node:fs/promises";
import path from "node:path";
import { getCheckInRequestIdentity } from "../utils/checkInIdempotency.js";
import { lookupCheckInIdempotencyService } from "../services/receptionistCheckIn.service.js";
import { getAppointmentByIdService } from "../services/appointmentService.js";
import { notifyAppointmentStakeholders } from "../services/inAppNotification.service.js";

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
  const verifiedOtp = await extendEmailOtp(email, otp, orgPlan.organization_id, "visitor_check_in");

  if (!verifiedOtp) throw new ApiError(401, "OTP is invalid or expired");
  // Reveal saved visitor details only after proving control of the email, and
  // only from this organization so repeat visits can be filled quickly.
  const [existingVisitor] = await sql`
    SELECT first_name, last_name, phone, position, company,
           COALESCE(is_laptop, false) AS is_laptop,
           laptop_make, laptop_model, laptop_serial_no,
           COALESCE(is_vehicle, false) AS is_vehicle, vehicle_no
    FROM "Visitors"
    WHERE organization_id = ${orgPlan.organization_id}
      AND lower(email) = ${email}
    ORDER BY created_at, id
    LIMIT 1
  `;
  sendResponse(res, 200, { otpVerified: true, existingVisitor: existingVisitor || null }, "OTP is verified");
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
      return sendResponse(res, 200, { appointment: [replayed], idempotent_replay: true }, "Check-in request already completed");
    }
    req.body.idempotency_key = requestIdentity.key;
    req.body.request_fingerprint = requestIdentity.fingerprint;
  }

  let appointment;
  try {
    const verifiedOtp = await consumeEmailOtp(
      email,
      req.body.visitor_otp,
      org_plan.organization_id,
      req.body.visitor_profile_id
        ? `receptionist_visitor_check_in:${req.body.visitor_profile_id}`
        : "visitor_check_in",
      (tx) => checkInService(
        { ...req.body, loggedin_user },
        req.file ?? null,
        req.ip,
        org_plan,
        tx,
      ),
    );
    if (!verifiedOtp) throw new ApiError(401, "Email verification code is invalid or expired");
    appointment = verifiedOtp.value;
  } catch (error) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    if (requestIdentity) {
      const replayAppointmentId = await lookupCheckInIdempotencyService(
        org_plan.organization_id,
        requestIdentity.key,
        requestIdentity.fingerprint,
      ).catch(() => null);
      if (replayAppointmentId) {
        const replayed = await getAppointmentByIdService(replayAppointmentId, req.user);
        if (replayed) return sendResponse(res, 200, { appointment: [replayed], idempotent_replay: true }, "Check-in request already completed");
      }
    }
    throw error;
  }

  if (appointment?.idempotent_replay) {
    return sendResponse(res, 200, { appointment: appointment.appointment, idempotent_replay: true }, "Check-in request already completed");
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
    sendResponse(res, 200, appointment, "check-in successful");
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

const visitorInfo = asyncHandler(async (req, res) => {
  const { appointment_id } = req.params;
  const info = await visitorInfoService(appointment_id,req.user);
  sendResponse(res, 201, info, "Visitor info");
});

export {
  checkIn,
  getOrganizationDepartments,
    getPublicOrganizationDepartments,
  getEmployees,
    getVisitorPhoto,
  verifyOtp,
  sendOtp,
  visitorInfo,
};
