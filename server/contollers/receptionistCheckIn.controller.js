import fs from "node:fs/promises";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService, requirePlanFeature } from "../services/token.service.js";
import { sendVerificationCodeEmail } from "../utils/mailer.js";
import { emitToOrganization } from "../config/socket.js";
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

const getTargetEmail = async (kind, reference, organizationId) => {
  if (kind === "visitor") {
    const profile = await getReceptionistVisitorService(reference, organizationId);
    return profile.email;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(reference ?? ""))) {
    throw new ApiError(400, "A valid appointment reference is required");
  }
  const [row] = await sql`
    SELECT lower(btrim(v.email)) AS email
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    WHERE a.id = ${reference}
      AND a.organization_id = ${organizationId}
      AND a.is_preschedule IS TRUE
      AND a.is_approve IS TRUE
      AND COALESCE(a.is_rejected, FALSE) IS FALSE
      AND a.check_in IS NULL AND a.check_out IS NULL
  `;
  if (!row) {
    await getReceptionistAppointmentService(reference, organizationId, { requireEligible: true });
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
  const result = await getReceptionistAppointmentService(req.query.reference, req.user.organization_id);
  sendResponse(res, 200, result, "Appointment found");
});

export const sendReceptionistCheckInOtp = asyncHandler(async (req, res) => {
  const kind = req.params.visitor_id ? "visitor" : "appointment";
  const reference = req.params.visitor_id || req.params.appointment_id;
  await getEnabledOrgPlan(req.user.organization_id, kind === "appointment" ? "pre_schedule_check_in" : "walk_in_check_in");
  const email = await getTargetEmail(kind, reference, req.user.organization_id);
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
  const email = await getTargetEmail(kind, reference, req.user.organization_id);
  const verified = await extendEmailOtp(email, req.body.otp, req.user.organization_id, getOtpPurpose(kind, reference));
  if (!verified) throw new ApiError(401, "Verification code is invalid or expired");
  sendResponse(res, 200, { otpVerified: true }, "Visitor email verified");
});

export const prepareProfileCheckIn = asyncHandler(async (req, res, next) => {
  try {
    const visitor = await getReceptionistVisitorService(req.params.visitor_id, req.user.organization_id);
    const plan = await getEnabledOrgPlan(req.user.organization_id);
    req.params.slug = plan.slug;
    req.body.email = visitor.email;
    req.body.visitor_profile_id = req.params.visitor_id;
    req.body.first_name = visitor.first_name;
    req.body.last_name = visitor.last_name;
    req.body.phone = visitor.phone;
    req.body.company = req.body.company || visitor.company || "";
    req.body.position = req.body.position || visitor.position || "";
    req.body.update_visitor_profile = "false";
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
        SELECT * FROM "Appointments" WHERE id = ${replayAppointmentId} AND organization_id = ${organizationId}
      `;
      if (!replayedAppointment) throw new ApiError(404, "Prescheduled appointment not found");
      return sendResponse(res, 200, { ...replayedAppointment, idempotent_replay: true }, "Check-in request already completed");
    }
    const email = await getTargetEmail("appointment", appointmentId, organizationId);
    const photoUrl = `/uploads/visitor_photos/${req.file.filename}`;
    const fileSizeMb = req.file.size / (1024 * 1024);
    const equipment = {
      is_laptop: req.body.is_laptop === "true",
      make: String(req.body.make ?? "").trim(),
      model: String(req.body.model ?? "").trim(),
      serial_no: String(req.body.serial_no ?? "").trim(),
      is_vehicle: req.body.is_vehicle === "true",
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
          SELECT * FROM "Appointments" WHERE id = ${replayId} AND organization_id = ${organizationId}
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
  emitToOrganization(organizationId, "appointment_updated", { type: "prescheduled_checked_in" });
  sendResponse(res, 200, appointment, "Prescheduled visitor checked in");
});
