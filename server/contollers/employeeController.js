import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import {
  chekIsApproveService,
  preScheduleService,
  employeeEsistService,
  sendPrescheduledCalendarInvitation,
} from "../services/employeeServices.js";
import { emitToOrganization } from "../config/socket.js";
import { sendVerificationCodeEmail } from "../utils/mailer.js";
import escapeHtml from "../utils/escapeHtml.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService, requirePlanFeature } from "../services/token.service.js";
import { getBackendUrl } from "../config/runtimeUrls.js";
import { issueEmailOtp, releaseUndeliveredEmailOtp, extendEmailOtp, consumeEmailOtp, generateEmailOtp } from "../services/emailOtp.service.js";
import { sendAppointmentDecisionEmails } from "../services/appointmentDecisionEmail.service.js";
import { sendPreScheduleApprovalNotification } from "../services/visitorService.js";
import { normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";
import {
  consumeAppointmentApproval,
  isAppointmentApprovalTokenValid,
} from "../services/appointmentApproval.service.js";
import {
  notifyAppointmentStakeholders,
  notifyAppointmentsScheduled,
} from "../services/inAppNotification.service.js";

const requirePublicScheduleBranch = async (branchId, organizationId) => {
  const normalizedId = String(branchId ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalizedId)) {
    throw new ApiError(400, "Select a valid branch before scheduling.");
  }
  const [branch] = await sql`
    SELECT id FROM "Branches"
    WHERE id = ${normalizedId} AND organization_id = ${organizationId} AND is_active IS TRUE
  `;
  if (!branch) throw new ApiError(404, "The selected branch is unavailable.");
  return branch.id;
};

const approvalPage = (title, message, form = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${escapeHtml(title)} | Visit MI</title><style>*{box-sizing:border-box}body{font:16px/1.55 Arial,Helvetica,sans-serif;background:#f5f3f4;color:#30252a;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px}.card{width:min(100%,480px);background:white;border:1px solid #e8dfe2;border-radius:16px;overflow:hidden;box-shadow:0 12px 36px #42101c16}.brand{padding:22px 28px;background:#6f142b;color:white;font-size:19px;font-weight:800;letter-spacing:.16em}.content{padding:30px 28px;text-align:center}h1{margin:0 0 12px;font-size:24px;line-height:1.25;color:#24151a}p{margin:0 0 24px;color:#62575b}.confirm{display:inline-block;border:0;border-radius:8px;padding:13px 22px;color:white;background:#147d55;font-size:15px;font-weight:700;cursor:pointer}.confirm.reject{background:#a62a35}.footer{padding:14px 28px;border-top:1px solid #eee9eb;color:#82777b;font-size:12px;text-align:center}</style></head><body><main class="card"><div class="brand">VISIT MI</div><div class="content"><h1>${escapeHtml(title)}</h1><p>${message}</p>${form}</div><div class="footer">Visitor management · Powered by Iravya</div></main></body></html>`;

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
  let calendarInviteSent = false;
  if (is_approve && amp.is_preschedule) {
    calendarInviteSent = await sendPrescheduledCalendarInvitation({ appointment: amp, visitor, organizationId: org.id });
  }
  await sendAppointmentDecisionEmails({
    appointment: amp,
    visitor,
    organizationId: org.id,
    approved: is_approve,
    calendarInviteSent,
  });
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
  if (!employee_email) throw new ApiError(400, "Employee email is required");
  if (!slug) throw new ApiError(400, "Organization is required");
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");
  requirePlanFeature(plan, "email_notifications");
  const branchId = await requirePublicScheduleBranch(req.body.branch_id, plan.organization_id);

  const organizationHost = await employeeEsistService(employee_email, plan.organization_id);
  if (!organizationHost) {
    throw new ApiError(404, "Employee account not found in this organization");
  }
  const branchHost = await employeeEsistService(employee_email, plan.organization_id, null, branchId);
  if (!branchHost) {
    throw new ApiError(400, "This employee is not assigned to the selected branch. Choose another host or branch.");
  }

  const otp = generateEmailOtp();
  const otpIssue = await issueEmailOtp(employee_email, otp, plan.organization_id, "employee_preschedule");

  const emailResult = await sendVerificationCodeEmail({
    to: employee_email,
    code: otp,
    purpose: "employee_preschedule",
  });
  if (!emailResult.success) {
    await releaseUndeliveredEmailOtp(otpIssue);
    throw new ApiError(503, "Could not send a verification code to the employee email. Please try again.");
  }

  sendResponse(res, 200, [], "Verification code sent to employee email successfully");
});

const verifyOtp = asyncHandler(async (req, res) => {
  const employee_email = String(req.body.employee_email || req.body.email || "").trim().toLowerCase();
  const otp = String(req.body.otp || "").trim();
  const slug = String(req.body.slug || "").trim().toLowerCase();
  if (!slug) throw new ApiError(400, "Organization is required");
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");
  requirePlanFeature(plan, "email_notifications");
  const branchId = await requirePublicScheduleBranch(req.body.branch_id, plan.organization_id);
  const employee = await employeeEsistService(employee_email, plan.organization_id, null, branchId);
  if (!employee) throw new ApiError(404, "Host is not assigned to the selected branch.");
  const verifiedOtp = await extendEmailOtp(employee_email, otp, plan.organization_id, "employee_preschedule", { verifiedTtlSeconds: 15 * 60 });

  if (!verifiedOtp) {
    throw new ApiError(401, "Employee email verification code is invalid or expired");
  }
  return sendResponse(
    res,
    200,
    {
      otpVerified: true,
    },
    "Employee email verified successfully",
  );
});

const preSchedule = asyncHandler(async (req, res) => {
  const employee_email = String(req.body.employee_email || "").trim().toLowerCase();
  const { slug } = req.params;
  
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, "pre_schedule_check_in");
  requirePlanFeature(plan, "email_notifications");
  req.body.branch_id = await requirePublicScheduleBranch(req.body.branch_id, plan.organization_id);
  if (req.body.other_host) {
    throw new ApiError(403, "Other host scheduling is only available in the authenticated organization portal");
  }

  const employeeOtpEmail = String(req.body.employee_otp_email || req.body.visitor_otp_email || employee_email).trim().toLowerCase();
  const employeeOtp = String(req.body.employee_otp || req.body.visitor_otp || "").trim();
  if (!employeeOtpEmail || employeeOtpEmail !== employee_email) {
    throw new ApiError(400, "Verify your employee email before submitting the appointment request");
  }
  if (!/^\d{6}$/.test(employeeOtp)) throw new ApiError(400, "Enter the 6-digit employee verification code");
  const branchHost = await employeeEsistService(employee_email, plan.organization_id, null, req.body.branch_id);
  if (!branchHost) throw new ApiError(400, "This host is not assigned to the selected branch. Choose another host or branch.");
  const verifiedCode = await consumeEmailOtp(employeeOtpEmail, employeeOtp, plan.organization_id, "employee_preschedule");
  if (!verifiedCode) throw new ApiError(401, "Employee email verification code is invalid or expired");
  const preschedule_by = employee_email;
  const { login_user: _ignoredClientActor, ...publicScheduleData } = req.body;
  const { otp, otp_email, visitor_otp, visitor_otp_email, employee_otp, employee_otp_email, ...auditScheduleData } = publicScheduleData;
  
  publicScheduleData.is_preapproved = true;
  const appoinment = await preScheduleService(publicScheduleData, req.ip, plan);
  if (appoinment) {
    const emailResults = await Promise.all(appoinment.amp.map((appointment, index) =>
      sendAppointmentDecisionEmails({
        appointment,
        visitor: appoinment.vs[index],
        organizationId: plan.organization_id,
        approved: true,
        calendarInviteSent: true,
      })
    ));
    appoinment.approval_required = false;
    appoinment.approval_notification_sent = emailResults.every((result) => result?.success !== false);
    const audit_data = {
      ip: req.ip,
      action: "preschedule",
      audit_record: {
        updated_by: {
          email: preschedule_by,
        },
        ...auditScheduleData,
        message: "Appointment scheduled successfully by employee",
      },
    };

    await auditService(audit_data, plan.organization_id);
    await notifyAppointmentsScheduled({ appointments: appoinment.amp, organizationId: plan.organization_id }).catch(() => {});
    emitToOrganization(plan.organization_id, "appointment_updated", {
      type: "preschedule_created",
    });
    sendResponse(res, 200, appoinment, "Appointment scheduled successfully");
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


  if (!scheduleData.other_host) {
    const selectedHost = await employeeEsistService(scheduleData.employee_email, plan.organization_id, req.user);
    if (!selectedHost) throw new ApiError(404, "Selected host is not available in your organization or branch");
  }

  const authenticatedScheduleData = {
    ...scheduleData,
    login_user: req.user,
  };
  const { otp, otp_email, visitor_otp, visitor_otp_email, ...auditScheduleData } = authenticatedScheduleData;
  const appointment = await preScheduleService(authenticatedScheduleData, req.ip, plan);
  if (!appointment) throw new ApiError(400, "Failed to schedule");

  if (appointment.approval_required) {
    const scheduledBy = {
      name: `${req.user.first_name || ""} ${req.user.last_name || ""}`.trim() || req.user.email,
      role: req.user.role === "admin"
        ? "Admin"
        : (req.user.branch_access_role === "branch_admin" ? "Branch Manager" : "Front Desk / Reception"),
      email: req.user.email,
    };

    const approvalResults = await Promise.all(
      appointment.amp.map((ampItem, index) =>
        sendPreScheduleApprovalNotification({
          appointment: ampItem,
          visitor: appointment.vs[index],
          host: appointment.employee ? {
            first_name: appointment.employee.first_name,
            last_name: appointment.employee.last_name,
            email: appointment.employee.email,
            phone: appointment.employee.phone,
          } : scheduleData.other_host,
          orgPlan: plan,
          scheduledBy,
        })
      )
    );
    appointment.approval_notification_sent = approvalResults.every((r) => r?.success !== false);
  } else {
    const emailResults = await Promise.all(
      appointment.amp.map((appointmentItem, index) =>
        sendAppointmentDecisionEmails({
          appointment: appointmentItem,
          visitor: appointment.vs[index],
          organizationId: plan.organization_id,
          approved: true,
          calendarInviteSent: true,
        })
      )
    );
    appointment.approval_notification_sent = emailResults.every((result) => result?.success !== false);
  }

  await auditService({
    ip: req.ip,
    action: "preschedule",
    audit_record: {
      updated_by: { email: req.user.email },
      ...auditScheduleData,
      approval_required: appointment.approval_required,
      message: appointment.approval_required
        ? "Appointment prescheduled; host approval required"
        : "Appointment scheduled successfully",
    },
  }, plan.organization_id);

  await notifyAppointmentsScheduled({
    appointments: appointment.amp,
    organizationId: plan.organization_id,
  }).catch(() => {});

  emitToOrganization(plan.organization_id, "appointment_updated", {
    type: "preschedule_created",
  });
  return sendResponse(
    res,
    200,
    appointment,
    appointment.approval_required
      ? "Appointment scheduled and sent to host for approval"
      : "Appointment scheduled successfully"
  );
});

export const getGoogleCalendarStatus = async (req, res) => {
  const slug = String(req.query.slug || "").trim().toLowerCase();
  if (!slug) throw new ApiError(400, "Organization is required");
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan || !plan.organization_is_active || !plan.plan_is_active) {
    throw new ApiError(404, "Organization is unavailable");
  }
  requirePlanFeature(plan, "pre_schedule_check_in");

  // Do not disclose host membership or calendar connection state through this
  // public endpoint. The OTP routes verify the visitor's email and check the
  // selected host's branch membership.
  return res.status(200).json({
    success: true,
    data: { google_calendar_connected: null },
  });
};

export { chekIsApprove, submitApproval, preSchedule, preScheduleFromPortal, sendOtp, verifyOtp };
