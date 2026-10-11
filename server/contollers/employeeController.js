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
  getGoogleCalendarStatusService,
} from "../services/employeeServices.js";
import { emitToOrganization } from "../config/socket.js";
import { sendEmail } from "../utils/mailer.js";
import escapeHtml from "../utils/escapeHtml.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService, requirePlanFeature } from "../services/token.service.js";
import { issueEmailOtp, extendEmailOtp, consumeEmailOtp, generateEmailOtp } from "../services/emailOtp.service.js";
import { sendAppointmentDecisionEmails } from "../services/appointmentDecisionEmail.service.js";
import {
  consumeAppointmentApproval,
  isAppointmentApprovalTokenValid,
} from "../services/appointmentApproval.service.js";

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
    subject: "Visitor could not find a host",
    html: `<p>A visitor tried to schedule a visit but the selected employee could not be found in your organization.</p><dl>${visitorDetails.map(([label, value]) => `<dt><strong>${escapeHtml(label)}</strong></dt><dd>${escapeHtml(value)}</dd>`).join("")}</dl><p>Please contact the visitor or check the employee directory.</p>`,
  })));
};

const approvalPage = (title, message, form = "") => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font:16px Arial,sans-serif;background:#f5f7f8;display:grid;place-items:center;min-height:100vh;margin:0}.card{background:white;padding:32px;border-radius:16px;max-width:440px;box-shadow:0 8px 30px #0001;text-align:center}button{border:0;border-radius:8px;padding:12px 22px;color:white;background:#167c58;font-size:16px;cursor:pointer}</style></head><body><main class="card"><h1>${title}</h1><p>${message}</p>${form}</main></body></html>`;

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
  const form = `<form method="post" action="/api/v1/employee/is-approve/${appointmentId}"><input type="hidden" name="is_approve" value="${decision === "approve"}"><input type="hidden" name="token" value="${token}"><button type="submit">Confirm ${decision}</button></form>`;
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
    await issueEmailOtp(employee_email, otp, plan.organization_id, "employee_preschedule");

    const emailResult = await sendEmail({
      to: employee_email,
      subject: "OTP for prescheduling appointment",
      html: `
                <div style="
                    font-family: Arial;
                    max-width:500px;
                    margin:auto;
                    padding:30px;
                    text-align:center;
                    border:1px solid #ddd;
                    border-radius:10px;
                ">

                    <h2>Email Verification</h2>

                    <p>Your OTP is:</p>

                    <h1 style="
                        letter-spacing:5px;
                        color:#2563eb;
                    ">
                        ${otp}
                    </h1>

                    <p>
                        Valid for 5 minutes
                    </p>

                </div>
            `,
    });
    if (!emailResult.success) throw new ApiError(503, "Could not send a verification code. Please try again.");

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
    const host = await employeeEsistService(requestedHostEmail, plan.organization_id);
    if (!host) throw new ApiError(404, "Selected host was not found in this organization");
    email = host.email.trim().toLowerCase();
  }
  const otp = generateEmailOtp();
  await issueEmailOtp(email, otp, plan.organization_id, "employee_preschedule");
  const result = await sendEmail({
    to: email,
    subject: "OTP to schedule a visitor appointment",
    html: `<p>Your verification code is <strong>${otp}</strong>. It expires in 5 minutes.</p>`,
  });
  if (!result.success) throw new ApiError(503, "Could not send a verification code. Please try again.");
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
    const host = await employeeEsistService(requestedHostEmail, plan.organization_id);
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
    if (![name, phone].every((value) => typeof value === "string" && value.trim())) {
      throw new ApiError(400, "Other host name and phone are required");
    }
    if (email && (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
      throw new ApiError(400, "Enter a valid other host email address");
    }
    scheduleData.other_host = {
      name: name.trim(),
      phone: phone.trim(),
      email: email?.trim() || null,
    };
  } else if (typeof scheduleData.employee_email !== "string" || !scheduleData.employee_email.trim()) {
    throw new ApiError(400, "Select an employee to meet");
  }


  const otpTarget = String(scheduleData.other_host ? req.user.email : scheduleData.employee_email || "").trim().toLowerCase();
  if (!scheduleData.other_host) {
    const selectedHost = await employeeEsistService(otpTarget, plan.organization_id);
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

  emitToOrganization(plan.organization_id, "appointment_updated", {
    type: "preschedule_created",
  });
  return sendResponse(res, 200, appointment, "Appointment schedule successfully");
});

export const getGoogleCalendarStatus = async (req, res) => {
  try {
    const email = req.query.email;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Host email is required",
      });
    }

    const slug = String(req.query.slug || "").trim().toLowerCase();
    if (!slug) {
      return res.status(400).json({ success: false, message: "Organization is required" });
    }
    const plan = await getPlanDetailsBySlugService(slug);
    if (!plan || !plan.organization_is_active || !plan.plan_is_active) {
      return res.status(404).json({ success: false, message: "Organization is unavailable" });
    }
    requirePlanFeature(plan, "pre_schedule_check_in");
    const employee = await getGoogleCalendarStatusService(email, plan.organization_id);

    // console.log(employee);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Host account not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: employee,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export { chekIsApprove, submitApproval, preSchedule, preScheduleFromPortal, sendOtp, verifyOtp, sendPortalPreScheduleOtp, verifyPortalPreScheduleOtp };
