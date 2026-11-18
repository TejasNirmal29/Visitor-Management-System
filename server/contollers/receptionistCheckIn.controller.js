import fs from "node:fs/promises";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService, requirePlanFeature } from "../services/token.service.js";
import { sendVerificationCodeEmail } from "../utils/mailer.js";
import { emitToOrganization } from "../config/socket.js";
import { notifyAppointmentStakeholders } from "../services/inAppNotification.service.js";
import {
  checkInPrescheduledAppointmentService,
  lookupCheckInIdempotencyService,
  getReceptionistAppointmentService,
  getReceptionistVisitorService,
  searchReceptionistVisitorsService,
} from "../services/receptionistCheckIn.service.js";
import { getCheckInRequestIdentity } from "../utils/checkInIdempotency.js";
import {
  consumeEmailOtp,
  extendEmailOtp,
  generateEmailOtp,
  issueEmailOtp,
  releaseUndeliveredEmailOtp,
} from "../services/emailOtp.service.js";

const RECEPTIONIST_VERIFIED_GRANT_SECONDS = 15 * 60;

const getEnabledOrgPlan = async (organizationId, feature = "walk_in_check_in") => {
  const [organization] = await sql`
    SELECT slug FROM "Organizations" WHERE id = ${organizationId} AND is_active IS TRUE
  `;
  if (!organization) throw new ApiError(404, "Organization is unavailable");
  const plan = await getPlanDetailsBySlugService(organization.slug);
  if (!plan?.organization_is_active || !plan?.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, feature);
  return plan;
};

const getTargetEmail = async (kind, reference, organizationId, requestedEmail = "", user = null) => {
  if (kind === "visitor") {
    const profile = await getReceptionistVisitorService(reference, organizationId, user);
    return String(requestedEmail || profile.email || "").trim().toLowerCase();
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(reference ?? ""))) {
    throw new ApiError(400, "A valid appointment reference is required");
  }
  const [row] = await sql`
    SELECT lower(btrim(v.email)) AS email
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    JOIN "Branches" b ON b.id = a.branch_id AND b.organization_id = a.organization_id AND b.is_active IS TRUE
    WHERE a.id = ${reference}
      AND a.organization_id = ${organizationId}
      AND a.is_preschedule IS TRUE
      AND a.is_approve IS TRUE
      AND COALESCE(a.is_rejected, FALSE) IS FALSE
      AND a.check_in IS NULL AND a.check_out IS NULL
      AND (
        ${!user || user.role === "admin"}
        OR EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          WHERE bm.user_id = ${user?.id ?? null}
            AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
            AND (${user?.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user?.branch_id ?? null}::uuid)
        )
      )
  `;
  if (!row) {
    await getReceptionistAppointmentService(reference, organizationId, { requireEligible: true, user });
    throw new ApiError(404, "Prescheduled appointment not found");
  }
  return row.email;
};

const getOtpPurpose = (kind, reference) => `receptionist_${kind}_check_in:${reference}`;

export const searchReceptionistVisitors = asyncHandler(async (req, res) => {
  await getEnabledOrgPlan(req.user.organization_id, "walk_in_check_in");
  const page = Number.parseInt(String(req.query.page ?? "1"), 10);
  const limit = Number.parseInt(String(req.query.limit ?? "10"), 10);
  const result = await searchReceptionistVisitorsService({
    search: req.query.search,
    page,
    limit,
    user: req.user,
  });
  sendResponse(res, 200, result, "Visitors found");
});

export const lookupPrescheduledAppointment = asyncHandler(async (req, res) => {
  await getEnabledOrgPlan(req.user.organization_id, "pre_schedule_check_in");
  const result = await getReceptionistAppointmentService(req.query.reference, req.user.organization_id, { user: req.user });
  sendResponse(res, 200, result, "Appointment found");
});

export const sendReceptionistCheckInOtp = asyncHandler(async (req, res) => {
  const kind = req.params.visitor_id ? "visitor" : "appointment";
  const reference = req.params.visitor_id || req.params.appointment_id;
  await getEnabledOrgPlan(req.user.organization_id, kind === "appointment" ? "pre_schedule_check_in" : "walk_in_check_in");
  const email = await getTargetEmail(kind, reference, req.user.organization_id, kind === "visitor" ? req.body?.email : "", req.user);
  if (!email) throw new ApiError(400, "A verified visitor email is required for check-in");
  const otp = generateEmailOtp();
  const purpose = getOtpPurpose(kind, reference);
  const issue = await issueEmailOtp(email, otp, req.user.organization_id, purpose);
  const result = await sendVerificationCodeEmail({ to: email, code: otp, purpose: "visitor_check_in" });
  if (!result.success) {
    await releaseUndeliveredEmailOtp(issue);
    throw new ApiError(503, "Could not send a verification code. Please try again.");
  }
  sendResponse(res, 200, { sent: true }, "Verification code sent to the visitor");
});

export const verifyReceptionistCheckInOtp = asyncHandler(async (req, res) => {
  const kind = req.params.visitor_id ? "visitor" : "appointment";
  const reference = req.params.visitor_id || req.params.appointment_id;
  await getEnabledOrgPlan(req.user.organization_id, kind === "appointment" ? "pre_schedule_check_in" : "walk_in_check_in");
  const email = await getTargetEmail(kind, reference, req.user.organization_id, kind === "visitor" ? req.body?.email : "", req.user);
  const verified = await extendEmailOtp(
    email,
    req.body.otp,
    req.user.organization_id,
    getOtpPurpose(kind, reference),
    kind === "visitor" ? { verifiedTtlSeconds: RECEPTIONIST_VERIFIED_GRANT_SECONDS } : {},
  );
  if (!verified) throw new ApiError(401, "Verification code is invalid or expired");
  sendResponse(res, 200, { otpVerified: true }, "Visitor email verified");
});

export const prepareProfileCheckIn = asyncHandler(async (req, res, next) => {
  try {
    const visitor = await getReceptionistVisitorService(req.params.visitor_id, req.user.organization_id, req.user);
    const plan = await getEnabledOrgPlan(req.user.organization_id);
    req.params.slug = plan.slug;
    const requestedEmail = String(req.body.visitor_email ?? "").trim().toLowerCase();
    req.body.email = requestedEmail || visitor.email;
    req.body.visitor_profile_id = req.params.visitor_id;
    req.body.first_name = visitor.first_name;
    req.body.last_name = visitor.last_name;
    req.body.phone = visitor.phone;
    req.body.company = req.body.company || visitor.company || "";
    req.body.position = req.body.position || visitor.position || "";
    req.body.update_visitor_profile = "false";
    req.body.update_visitor_email = requestedEmail && requestedEmail !== visitor.email ? "true" : "false";
    next();
  } catch (error) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    throw error;
  }
});

export const checkInPrescheduledAppointment = asyncHandler(async (req, res) => {
  const appointmentId = req.params.appointment_id;
  const organizationId = req.user.organization_id;
  let appointment;
  let requestIdentity;
  try {
    await getEnabledOrgPlan(organizationId, "pre_schedule_check_in");
    requestIdentity = await getCheckInRequestIdentity(req, { kind: "prescheduled", appointmentId });
    const replayAppointmentId = await lookupCheckInIdempotencyService(organizationId, requestIdentity.key, requestIdentity.fingerprint);
    if (replayAppointmentId) {
      await fs.unlink(req.file.path).catch(() => {});
      const [replayedAppointment] = await sql`
        SELECT * FROM "Appointments" a
        WHERE a.id = ${replayAppointmentId} AND a.organization_id = ${organizationId}
          AND (
            ${req.user.role === "admin"}
            OR EXISTS (
              SELECT 1 FROM "BranchMemberships" bm
              WHERE bm.user_id = ${req.user.id}
                AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
                AND (${req.user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${req.user.branch_id ?? null}::uuid)
            )
          )
      `;
      if (!replayedAppointment) throw new ApiError(404, "Prescheduled appointment not found");
      return sendResponse(res, 200, { ...replayedAppointment, idempotent_replay: true }, "Check-in request already completed");
    }
    const email = await getTargetEmail("appointment", appointmentId, organizationId, "", req.user);
    const photoUrl = `/uploads/visitor_photos/${req.file.filename}`;
    const fileSizeMb = req.file.size / (1024 * 1024);
    const equipment = {
      is_laptop: req.body.is_laptop === true || req.body.is_laptop === "true" || Boolean(req.body.serial_no && String(req.body.serial_no).trim()),
      make: String(req.body.make ?? "").trim(),
      model: String(req.body.model ?? "").trim(),
      serial_no: String(req.body.serial_no ?? "").trim(),
      is_vehicle: req.body.is_vehicle === true || req.body.is_vehicle === "true" || Boolean(req.body.vehicle_no && String(req.body.vehicle_no).trim()),
      vehicle_no: String(req.body.vehicle_no ?? "").trim(),
    };
    const consumed = await consumeEmailOtp(
      email,
      req.body.visitor_otp,
      organizationId,
      getOtpPurpose("appointment", appointmentId),
      (tx) => checkInPrescheduledAppointmentService(tx, {
        appointmentId,
        organizationId,
        photoUrl,
        equipment,
        fileSizeMb,
        idempotencyKey: requestIdentity.key,
        requestFingerprint: requestIdentity.fingerprint,
        user: req.user,
        gateId: req.body.gate_id || null,
      }),
    );
    if (!consumed) throw new ApiError(401, "Verification code is invalid or expired");
    appointment = consumed.value;
  } catch (error) {
    await fs.unlink(req.file.path).catch(() => {});
    if (requestIdentity) {
      const replayId = await lookupCheckInIdempotencyService(organizationId, requestIdentity.key, requestIdentity.fingerprint).catch(() => null);
      if (replayId) {
        const [replayedAppointment] = await sql`
          SELECT * FROM "Appointments" a
          WHERE a.id = ${replayId} AND a.organization_id = ${organizationId}
            AND (
              ${req.user.role === "admin"}
              OR EXISTS (
                SELECT 1 FROM "BranchMemberships" bm
                WHERE bm.user_id = ${req.user.id}
                  AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
                  AND (${req.user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${req.user.branch_id ?? null}::uuid)
              )
            )
        `;
        if (replayedAppointment) return sendResponse(res, 200, { ...replayedAppointment, idempotent_replay: true }, "Check-in request already completed");
      }
    }
    throw error;
  }

  await auditService({
    ip: req.ip,
    action: "checkin",
    audit_record: {
      updated_by: { id: req.user.id, role: req.user.role },
      appointment_id: appointment.id,
      visitor_id: appointment.visitor_id,
      message: "Prescheduled appointment checked in",
    },
  }, organizationId);
  await notifyAppointmentStakeholders({
    appointmentId: appointment.id,
    organizationId,
    type: "visitor_arrived",
    title: "Visitor arrived",
    message: "A scheduled visitor has checked in and is waiting for their host.",
    excludeUserId: req.user.id,
  }).catch(() => {});
  emitToOrganization(organizationId, "appointment_updated", { type: "prescheduled_checked_in" });
  sendResponse(res, 200, appointment, "Prescheduled visitor checked in");
});
