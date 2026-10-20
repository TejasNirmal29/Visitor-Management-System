import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import {
  chekIsApproveService,
  preScheduleService,
  allSuperAdminService,
  employeeEsistService,
} from "../services/employeeServices.js";
import { emitToOrganization } from "../config/socket.js";
import { sendEmail, sendVerificationCodeEmail } from "../utils/mailer.js";
import escapeHtml from "../utils/escapeHtml.js";
import { buildBrandedEmail, emailDetailsTable } from "../utils/emailTemplate.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService, requirePlanFeature } from "../services/token.service.js";
import { getBackendUrl } from "../config/runtimeUrls.js";
import { issueEmailOtp, releaseUndeliveredEmailOtp, extendEmailOtp, consumeEmailOtp, generateEmailOtp } from "../services/emailOtp.service.js";
import { sendAppointmentDecisionEmails } from "../services/appointmentDecisionEmail.service.js";
import { normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";
import {
  consumeAppointmentApproval,
  isAppointmentApprovalTokenValid,
} from "../services/appointmentApproval.service.js";
import {
  notifyAppointmentStakeholders,
  notifyAppointmentsScheduled,
} from "../services/inAppNotification.service.js";

const sendEmailToOrganizationAdmin = async (visitor, organizationId) => {
  const admins = await allSuperAdminService(organizationId);
  const visitorDetails = [
    ["Name", visitor.full_name || [visitor.first_name, visitor.last_name].filter(Boolean).join(" ")],
    ["Email", visitor.email],
    ["Phone", visitor.phone],
    ["Company", visitor.company],
    ["Position", visitor.position],
  ].filter(([, value]) => value);

  await Promise.all(admins.map(({ email }) => sendEmail({
    to: email,
    subject: "Iravya visitor request | Host not found",
    text: `A visitor tried to schedule a visit, but the selected employee could not be found in your organization. Please contact the visitor or check the employee directory.\n\n${visitorDetails.map(([label, value]) => `${label}: ${value}`).join("\n")}`,
    html: buildBrandedEmail({
      title: "Visitor could not find a host",
      preheader: "A visitor needs help finding the right host in your organization.",
      content: `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#51464a;">A visitor tried to schedule a visit, but the selected employee could not be found in your organization. Please contact the visitor or check your employee directory.</p>${emailDetailsTable(visitorDetails)}`,
      footer: "Iravya sent this notification to your organization administrators.",
    }),
  })));
};

const approvalPage = (title, message, form = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${escapeHtml(title)} | Iravya</title><style>*{box-sizing:border-box}body{font:16px/1.55 Arial,Helvetica,sans-serif;background:#f5f3f4;color:#30252a;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px}.card{width:min(100%,480px);background:white;border:1px solid #e8dfe2;border-radius:16px;overflow:hidden;box-shadow:0 12px 36px #42101c16}.brand{padding:22px 28px;background:#6f142b;color:white;font-size:19px;font-weight:800;letter-spacing:.16em}.content{padding:30px 28px;text-align:center}h1{margin:0 0 12px;font-size:24px;line-height:1.25;color:#24151a}p{margin:0 0 24px;color:#62575b}.confirm{display:inline-block;border:0;border-radius:8px;padding:13px 22px;color:white;background:#147d55;font-size:15px;font-weight:700;cursor:pointer}.confirm.reject{background:#a62a35}.footer{padding:14px 28px;border-top:1px solid #eee9eb;color:#82777b;font-size:12px;text-align:center}</style></head><body><main class="card"><div class="brand">IRAVYA</div><div class="content"><h1>${escapeHtml(title)}</h1><p>${message}</p>${form}</div><div class="footer">Visitor management · Powered by Iravya</div></main></body></html>`;

// Email security scanners issue GET requests automatically. Keep this route
// read-only and require an explicit POST from the recipient to record a choice.
const chekIsApprove = asyncHandler(async (req, res) => {
  if (req.query.is_approve !== "true" && req.query.is_approve !== "false") {
    throw new ApiError(400, "is_approve must be true or false");
  }
  const decision = req.query.is_approve === "true" ? "approve" : "reject";
  const appointmentId = String(req.params.appointment_id || "").replace(/[&<>"']/g, "");
  const token = typeof req.query.token === "string" ? req.query.token : "";
  if (!await isAppointmentApprovalTokenValid(appointmentId, token, decision === "approve")) {
    throw new ApiError(403, "This approval link is invalid or expired");
  }
  res.set("Referrer-Policy", "no-referrer");
  res.set("Cache-Control", "no-store");
  const action = new URL(`/api/v1/employee/is-approve/${encodeURIComponent(appointmentId)}`, getBackendUrl()).toString();
  const form = `<form method="post" action="${escapeHtml(action)}"><input type="hidden" name="is_approve" value="${decision === "approve"}"><input type="hidden" name="token" value="${escapeHtml(token)}"><button class="confirm${decision === "reject" ? " reject" : ""}" type="submit">Confirm ${decision === "approve" ? "approval" : "decline"}</button></form>`;
  res.type("html").send(approvalPage(`Confirm ${decision}`, `Please confirm that you want to ${decision} this appointment.`, form));
});

const submitApproval = asyncHandler(async (req, res) => {
  const rawDecision = req.body?.is_approve;
  if (![true, false, "true", "false"].includes(rawDecision)) {
    throw new ApiError(400, "is_approve must be true or false");
  }
  const is_approve = rawDecision === true || rawDecision === "true";
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  const { appointment_id } = req.params;
  const result = await consumeAppointmentApproval({
    appointmentId: appointment_id,
    token,
    decision: is_approve,
  });
  const { amp, visitor, org, already_decided } = result;
  if (already_decided) {
    return res.type("html").send(approvalPage("Appointment already processed", "This appointment has already been approved or rejected."));
  }

  await auditService({
    ip: req.ip,
    action: "checkin_approval",
    audit_record: { updated_by: { email: amp.employee_email }, ...amp, visitor, message: "Data is updated successfully" },
  }, org.id);
  emitToOrganization(org.id, "appointment_updated", {
    type: is_approve ? "approved" : "denied",
  });
  await sendAppointmentDecisionEmails({ appointment: amp, visitor, organizationId: org.id, approved: is_approve });
  await notifyAppointmentStakeholders({
    appointmentId: amp.id,
    organizationId: org.id,
    type: is_approve ? "appointment_approved" : "appointment_declined",
    title: is_approve ? "Visitor appointment approved" : "Visitor appointment declined",
    message: `${visitor.full_name}'s appointment was ${is_approve ? "approved" : "declined"}.`,
    excludeEmail: amp.employee_email,
  }).catch(() => {});
  return res.type("html").send(approvalPage(
    is_approve ? "Appointment approved" : "Appointment rejected",
    `The appointment for ${escapeHtml(visitor.full_name)} has been ${is_approve ? "approved" : "rejected"}.`,
  ));
});

const sendOtp = asyncHandler(async (req, res) => {
  const employee_email = String(req.body.employee_email || "").trim().toLowerCase();
  const slug = String(req.body.slug || "").trim().toLowerCase();
  if (!employee_email) throw new ApiError(400, "Host email is required");
  if (!slug) throw new ApiError(400, "Organization is required");
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");

  const userExist = await employeeEsistService(employee_email, plan.organization_id);

  if (userExist) {
    const otp = generateEmailOtp();
    const otpIssue = await issueEmailOtp(employee_email, otp, plan.organization_id, "employee_preschedule");

    const emailResult = await sendVerificationCodeEmail({
      to: employee_email,
      code: otp,
      purpose: "employee_preschedule",
    });
    if (!emailResult.success) {
      await releaseUndeliveredEmailOtp(otpIssue);
      throw new ApiError(503, "Could not send a verification code. Please try again.");
    }

    sendResponse(res, 200, [], "OTP sent successfully");
  } else {
    await sendEmailToOrganizationAdmin(req.body, plan.organization_id);

    sendResponse(res, 404, [], "Host account not found in this organization");
  }
});

const verifyOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const otp = String(req.body.otp || "").trim();
  const slug = String(req.body.slug || "").trim().toLowerCase();
  if (!slug) throw new ApiError(400, "Organization is required");
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");
  const employee = await employeeEsistService(email, plan.organization_id);
  if (!employee) throw new ApiError(404, "Host not found in this organization");
  const verifiedOtp = await extendEmailOtp(email, otp, plan.organization_id, "employee_preschedule");

  if (!verifiedOtp) {
    await sendEmailToOrganizationAdmin({
      full_name: `${employee.first_name} ${employee.last_name}`,
      email: employee.email,
      phone: employee.phone,
      company: employee.company,
      position: employee.position,
    }, plan.organization_id);
    throw new ApiError(401, "OTP is invalid or Expired");
  }
  return sendResponse(
    res,
    200,
    {
      otpVerified: true,
      google_calendar_connected: employee.google_calendar_connected,
    },
    "OTP is verified",
  );
});

const preSchedule = asyncHandler(async (req, res) => {
  const { employee_email } = req.body;
  const { slug } = req.params;
  
  const plan = await getPlanDetailsBySlugService(slug)
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");
  if (req.body.other_host) {
    throw new ApiError(403, "Other host scheduling is only available in the authenticated organization portal");
  }
  // removed debug log for employee_email

  if (String(req.body.otp_email || "").trim().toLowerCase() !== String(employee_email || "").trim().toLowerCase()) {
    throw new ApiError(400, "Verify the selected employee email before scheduling");
  }
  const verifiedCode = await consumeEmailOtp(req.body.otp_email, req.body.otp, plan.organization_id, "employee_preschedule");
  if (!verifiedCode) throw new ApiError(401, "Email verification code is invalid or expired");
  const preschedule_by = employee_email;
  const { login_user: _ignoredClientActor, ...publicScheduleData } = req.body;
  const { otp, otp_email, visitor_otp, ...auditScheduleData } = publicScheduleData;
  
  const appoinment = await preScheduleService(publicScheduleData, req.ip, plan);
  if (appoinment) {
    const audit_data = {
      ip: req.ip,
      action: "preschedule",
      audit_record: {
        updated_by: {
          email: preschedule_by,
        },
        ...auditScheduleData,
        message: "Appointment schedule successfully",
      },
    };

    await auditService(audit_data, plan.organization_id);
    await notifyAppointmentsScheduled({ appointments: appoinment.amp, organizationId: plan.organization_id }).catch(() => {});
    emitToOrganization(plan.organization_id, "appointment_updated", {
      type: "preschedule_created",
    });
    sendResponse(res, 200, appoinment, "Appointment schedule successfully");
  } else {
    const audit_data = {
      ip: req.ip,
      action: "preschedule_failed",
      audit_record: {
        updated_by: {
          email: preschedule_by,
        },
        ...auditScheduleData,
        message: "Failed to schedule",
      },
    };

    await auditService(audit_data, plan.organization_id);
    throw new ApiError(400, "Failed to schedule");
  }
});

const sendPortalPreScheduleOtp = asyncHandler(async (req, res) => {
  const slug = String(req.body.slug || "").trim().toLowerCase();
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");
  if (req.user.organization_id !== plan.organization_id || !req.user.email) throw new ApiError(403, "You cannot verify for this organization");
  const requestedHostEmail = String(req.body.employee_email || "").trim().toLowerCase();
  let email = String(req.user.email).trim().toLowerCase();
  if (requestedHostEmail) {
    const host = await employeeEsistService(requestedHostEmail, plan.organization_id, req.user);
    if (!host) throw new ApiError(404, "Selected host was not found in this organization");
    email = host.email.trim().toLowerCase();
  }
  const otp = generateEmailOtp();
  const otpIssue = await issueEmailOtp(email, otp, plan.organization_id, "employee_preschedule");
  const result = await sendVerificationCodeEmail({
    to: email,
    code: otp,
    purpose: "employee_preschedule",
  });
  if (!result.success) {
    await releaseUndeliveredEmailOtp(otpIssue);
    throw new ApiError(503, "Could not send a verification code. Please try again.");
  }
  return sendResponse(res, 200, [], "OTP sent successfully");
});

const verifyPortalPreScheduleOtp = asyncHandler(async (req, res) => {
  const slug = String(req.body.slug || "").trim().toLowerCase();
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");
  if (req.user.organization_id !== plan.organization_id || !req.user.email) throw new ApiError(403, "You cannot verify for this organization");
  const requestedHostEmail = String(req.body.employee_email || "").trim().toLowerCase();
  let email = String(req.user.email).trim().toLowerCase();
  if (requestedHostEmail) {
    const host = await employeeEsistService(requestedHostEmail, plan.organization_id, req.user);
    if (!host) throw new ApiError(404, "Selected host was not found in this organization");
    email = host.email.trim().toLowerCase();
  }
  const verified = await extendEmailOtp(email, req.body.otp, plan.organization_id, "employee_preschedule");
  if (!verified) throw new ApiError(401, "Email verification code is invalid or expired");
  return sendResponse(res, 200, { otpVerified: true }, "OTP verified");
});
const preScheduleFromPortal = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan) throw new ApiError(404, "Organization not found");
  if (!plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");
  if (req.user.organization_id !== plan.organization_id) {
    throw new ApiError(403, "You cannot schedule visits for this organization");
  }

  const scheduleData = { ...req.body };
  if (scheduleData.other_host) {
    const { name, phone, email } = scheduleData.other_host;
    const normalizedName = normalizePersonName(name, "Person to meet");
    const normalizedPhone = normalizeIndianPhone(phone);
    if (email && (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
      throw new ApiError(400, "Enter a valid other host email address");
    }
    scheduleData.other_host = {
      name: normalizedName,
      phone: normalizedPhone,
      email: email?.trim().toLowerCase() || null,
    };
  } else if (typeof scheduleData.employee_email !== "string" || !scheduleData.employee_email.trim()) {
    throw new ApiError(400, "Select an employee to meet");
  }


  const otpTarget = String(scheduleData.other_host ? req.user.email : scheduleData.employee_email || "").trim().toLowerCase();
  if (!scheduleData.other_host) {
    const selectedHost = await employeeEsistService(otpTarget, plan.organization_id, req.user);
    if (!selectedHost) throw new ApiError(404, "Selected host was not found in this organization");
  }
  if (String(scheduleData.otp_email || "").trim().toLowerCase() !== String(otpTarget || "").trim().toLowerCase()) {
    throw new ApiError(400, "Verify the selected host email before scheduling");
  }
  const verifiedCode = await consumeEmailOtp(scheduleData.otp_email, scheduleData.otp, plan.organization_id, "employee_preschedule");
  if (!verifiedCode) throw new ApiError(401, "Email verification code is invalid or expired");

  const authenticatedScheduleData = {
    ...scheduleData,
    login_user: req.user,
  };
  const { otp, otp_email, visitor_otp, ...auditScheduleData } = authenticatedScheduleData;
  const appointment = await preScheduleService(authenticatedScheduleData, req.ip, plan);
  if (!appointment) throw new ApiError(400, "Failed to schedule");

  await auditService({
    ip: req.ip,
    action: "preschedule",
    audit_record: {
      updated_by: { email: req.user.email },
      ...auditScheduleData,
      message: "Appointment schedule successfully",
    },
  }, plan.organization_id);

  await notifyAppointmentsScheduled({
    appointments: appointment.amp,
    organizationId: plan.organization_id,
  }).catch(() => {});

  emitToOrganization(plan.organization_id, "appointment_updated", {
    type: "preschedule_created",
  });
  return sendResponse(res, 200, appointment, "Appointment schedule successfully");
});

export const getGoogleCalendarStatus = async (req, res) => {
  const slug = String(req.query.slug || "").trim().toLowerCase();
  if (!slug) throw new ApiError(400, "Organization is required");
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) {
    throw new ApiError(404, "Organization is unavailable");
  }
  requirePlanFeature(plan, "pre_schedule_check_in");

  // Preserve the response shape for older clients without exposing whether a
  // supplied email belongs to a host or whether that host connected OAuth.
  // Null communicates "not disclosed" without claiming the calendar is off.
  // Host verification is performed by the OTP and preschedule endpoints.
  return res.status(200).json({
    success: true,
    data: { google_calendar_connected: null },
  });
};

export { chekIsApprove, submitApproval, preSchedule, preScheduleFromPortal, sendOtp, verifyOtp, sendPortalPreScheduleOtp, verifyPortalPreScheduleOtp };
