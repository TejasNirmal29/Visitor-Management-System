import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import crypto from "crypto";
import sendResponse from "../utils/sendResponse.js";
import {
  chekIsApproveService,
  preScheduleService,
  allSuperAdminService,
  employeeEsistService,
  getGoogleCalendarStatusService,
} from "../services/employeeServices.js";
import { getIO } from "../config/socket.js";
import { userExistbyemailService } from "../services/auth.service.js";
import { sendEmail } from "../utils/mailer.js";
import escapeHtml from "../utils/escapeHtml.js";
import { auditService } from "../services/audit.service.js";
import { log } from "console";
import { getPlanDetailsBySlugService } from "../services/token.service.js";

const sendEmailToSuperAdmin = asyncHandler(async (employee,login_user) => {
  const super_admin = await allSuperAdminService(login_user);
  for (let s of super_admin) {
    await sendEmail({
      to: s.email,
      subject: "Appoiment Check-In Missed-use",
      html: `
                html
            <!DOCTYPE html>
            <html lang="en">
            <head>
            <meta charset="UTF-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0"/>

            <style>

            body{
                margin:0;
                padding:0;
                background:#f5f5f5;
                font-family:'Times New Roman', Times, serif;
                color:#222;
            }

            .container{
                max-width:620px;
                margin:40px auto;
                background:#ffffff;
                border-radius:12px;
                overflow:hidden;
                border:1px solid #e5e5e5;
            }

            .content{
                padding:35px;
                line-height:1.8;
                font-size:16px;
            }

            .alert-box{
                margin:25px 0;
                padding:18px 20px;
                background:#fef2f2;
                border-left:5px solid #dc2626;
                border-radius:8px;
                color:#991b1b;
            }

            .user-info{
                margin-top:20px;
                padding:18px 20px;
                background:#fafafa;
                border-radius:8px;
                border:1px solid #ececec;
            }

            .user-info p{
                margin:8px 0;
            }

            .warning{
                margin-top:25px;
                color:#b91c1c;
                font-weight:bold;
            }

            .footer{
                padding:20px;
                text-align:center;
                font-size:13px;
                color:#6b7280;
                border-top:1px solid #e5e7eb;
            }

            </style>
            </head>

            <body>

            <div class="container">

                <div class="content">

                    <p>Dear Super admin,</p>

                    <p>
                        We detected suspicious appointment activity associated with information on our platform.
                    </p>

                    <div class="alert-box">
                        Someone may be using his details to schedule appointments without your permission.
                    </div>

                    <p>The following information was used:</p>

                    <div class="user-info">

                        ${Object.values(employee)
                          .map(
                            (value) => `

                            <p>${escapeHtml(value)}</p>

                        `,
                          )
                          .join("")}
                        
                    </div>
                    <p>
                        Regards,<br/>
                        VisitMi
                    </p>

                </div>

                <div class="footer">
                    Powered by Iravya
                </div>

            </div>

            </body>
            </html>
            `,
    });
  }
});

const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const consumeEmailOtp = async (email, otp) => {
  if (!email || !otp) throw new ApiError(400, "Email verification is required");
  const [verified] = await sql`
    DELETE FROM "EmailOtp"
    WHERE LOWER(email) = ${String(email).trim().toLowerCase()}
      AND otp = ${otp}
      AND expires_at > NOW()
    RETURNING id
  `;
  if (!verified) throw new ApiError(401, "Email verification code is invalid or expired");
};

const approvalPage = (title, message, form = "") => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font:16px Arial,sans-serif;background:#f5f7f8;display:grid;place-items:center;min-height:100vh;margin:0}.card{background:white;padding:32px;border-radius:16px;max-width:440px;box-shadow:0 8px 30px #0001;text-align:center}button{border:0;border-radius:8px;padding:12px 22px;color:white;background:#167c58;font-size:16px;cursor:pointer}</style></head><body><main class="card"><h1>${title}</h1><p>${message}</p>${form}</main></body></html>`;

// Email security scanners issue GET requests automatically. Keep this route
// read-only and require an explicit POST from the recipient to record a choice.
const chekIsApprove = asyncHandler(async (req, res) => {
  if (req.query.is_approve !== "true" && req.query.is_approve !== "false") {
    throw new ApiError(400, "is_approve must be true or false");
  }
  const decision = req.query.is_approve === "true" ? "approve" : "reject";
  const orgSlug = String(req.query.org_slug || "").replace(/[&<>"']/g, "");
  const appointmentId = String(req.params.appointment_id || "").replace(/[&<>"']/g, "");
  const form = `<form method="post" action="/api/v1/employee/is-approve/${appointmentId}"><input type="hidden" name="is_approve" value="${decision === "approve"}"><input type="hidden" name="org_slug" value="${orgSlug}"><button type="submit">Confirm ${decision}</button></form>`;
  res.type("html").send(approvalPage(`Confirm ${decision}`, `Please confirm that you want to ${decision} this appointment.`, form));
});

const submitApproval = asyncHandler(async (req, res) => {
  const rawDecision = req.body?.is_approve;
  if (![true, false, "true", "false"].includes(rawDecision)) {
    throw new ApiError(400, "is_approve must be true or false");
  }
  const is_approve = rawDecision === true || rawDecision === "true";
  const org_slug = req.body.org_slug;
  const { appointment_id } = req.params;
  const { amp, visitor, org, already_decided } = await chekIsApproveService(
    is_approve, appointment_id, req.ip, null, org_slug
  );
  if (already_decided) {
    return res.type("html").send(approvalPage("Appointment already processed", "This appointment has already been approved or rejected."));
  }

  await auditService({
    ip: req.ip,
    action: "checkin_approval",
    audit_record: { updated_by: { email: amp.employee_email }, ...amp, visitor, message: "Data is updated successfully" },
  }, org.id);
  getIO().emit("appointment_updated", {
    type: is_approve ? "approved" : "denied",
    data: { amp, visitor },
  });
  return res.type("html").send(approvalPage(
    is_approve ? "Appointment approved" : "Appointment rejected",
    `The appointment for ${escapeHtml(visitor.full_name)} has been ${is_approve ? "approved" : "rejected"}.`,
  ));
});

const sendOtp = asyncHandler(async (req, res) => {
  const employee_email = String(req.body.employee_email || "").trim().toLowerCase();
  if (!employee_email) throw new ApiError(400, "Employee email is required");

  const userExist = await employeeEsistService(employee_email);

  if (userExist) {
    const otp = generateOTP();

    await sql`

            INSERT INTO "EmailOtp"
            (
                email,
                otp,
                expires_at
            )

            VALUES
            (
                ${employee_email},
                ${otp},
                NOW() + INTERVAL '5 minutes'
            )

            ON CONFLICT (email)

            DO UPDATE SET
                otp = EXCLUDED.otp,
                expires_at = EXCLUDED.expires_at

        `;

    await sendEmail({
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

    sendResponse(res, 200, [], "OTP sent successfully");
  } else {
    await sendEmailToSuperAdmin(req.body);

    sendResponse(res, 404, [], "Employee not exist");
  }
});

const verifyOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const otp = String(req.body.otp || "").trim();
  const [verifiedOtp] = await sql`
    UPDATE "EmailOtp"
    SET expires_at = NOW() + INTERVAL '30 minutes'
    WHERE LOWER(email) = ${email}
      AND otp = ${otp}
      AND expires_at > NOW()
    RETURNING id
  `;

  if (!verifiedOtp) {
    const userExist = await employeeEsistService(email);

    await sendEmailToSuperAdmin({
      full_name: `${userExist.first_name} ${userExist.last_name}`,
      email: userExist.email,
      phone: userExist.phone,
      company: userExist.company,
      position: userExist.position,
    });
    throw new ApiError(401, "OTP is invalid or Expired");
  }
  const employee = await employeeEsistService(email);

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
  const { login_user } = req.body;
  const {slug} = req.params
  console.log("slug", slug);
  
  const plan = await getPlanDetailsBySlugService(slug)
  if (!plan) throw new ApiError(404, "Organization not found");
  if (req.body.other_host) {
    throw new ApiError(403, "Other host scheduling is only available in the authenticated organization portal");
  }
  // removed debug log for employee_email

  const [total_visitors] = await sql`
    SELECT COUNT(*)::int AS total_visitors
    FROM "Users"
    WHERE organization_id = ${plan.organization_id}
      AND role = 'visitor'
  `;
  if(plan.no_of_visitors <= total_visitors.total_visitors){
    throw new ApiError(403, "Visitor limit reach")
    return;
  }
  if (String(req.body.otp_email || "").trim().toLowerCase() !== String(employee_email || "").trim().toLowerCase()) {
    throw new ApiError(400, "Verify the selected employee email before scheduling");
  }
  await consumeEmailOtp(req.body.otp_email, req.body.otp);
  const preschedule_by = login_user ? login_user : employee_email;
  const { otp, otp_email, visitor_otp, ...auditScheduleData } = req.body;
  
  const appoinment = await preScheduleService(req.body, req.ip, plan);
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
    const io = getIO();

    io.emit("appointment_updated", {
      type: "preschedule_created",
      data: appoinment,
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

const preScheduleFromPortal = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const plan = await getPlanDetailsBySlugService(slug);
  if (!plan) throw new ApiError(404, "Organization not found");
  if (req.user.organization_id !== plan.organization_id) {
    throw new ApiError(403, "You cannot schedule visits for this organization");
  }

  const scheduleData = { ...req.body };
  if (scheduleData.other_host) {
    const { name, department, phone, email } = scheduleData.other_host;
    if (![name, department, phone, email].every((value) => typeof value === "string" && value.trim())) {
      throw new ApiError(400, "Other host name, department, phone, and email are required");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new ApiError(400, "Enter a valid other host email address");
    }
    const [departmentExists] = await sql`
      SELECT id FROM "Departments"
      WHERE organization_id = ${plan.organization_id}
        AND name = ${department.trim()}
      LIMIT 1
    `;
    if (!departmentExists) throw new ApiError(400, "Select a valid department");
    scheduleData.other_host = {
      name: name.trim(),
      department: department.trim(),
      phone: phone.trim(),
      email: email.trim(),
    };
  } else if (typeof scheduleData.employee_email !== "string" || !scheduleData.employee_email.trim()) {
    throw new ApiError(400, "Select an employee to meet");
  }

  const [total_visitors] = await sql`
    SELECT COUNT(*)::int AS total_visitors
    FROM "Users"
    WHERE organization_id = ${plan.organization_id}
      AND role = 'visitor'
  `;
  if (plan.no_of_visitors <= total_visitors.total_visitors) {
    throw new ApiError(403, "Visitor limit reached");
  }

  const otpTarget = scheduleData.other_host?.email || scheduleData.employee_email;
  if (String(scheduleData.otp_email || "").trim().toLowerCase() !== String(otpTarget || "").trim().toLowerCase()) {
    throw new ApiError(400, "Verify the selected host email before scheduling");
  }
  await consumeEmailOtp(scheduleData.otp_email, scheduleData.otp);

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

  getIO().emit("appointment_updated", {
    type: "preschedule_created",
    data: appointment,
  });
  return sendResponse(res, 200, appointment, "Appointment schedule successfully");
});

export const getGoogleCalendarStatus = async (req, res) => {
  try {
    const email = req.query.email;
    console.log(email);

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Employee email is required",
      });
    }

    const employee = await getGoogleCalendarStatusService(email);

    // console.log(employee);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: employee,
    });
  } catch (error) {
    console.log(error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export { chekIsApprove, submitApproval, preSchedule, preScheduleFromPortal, sendOtp, verifyOtp };
