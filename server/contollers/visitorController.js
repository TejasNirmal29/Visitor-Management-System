// import { generateToken } from "../services/token.service.js"
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
// import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import crypto from "crypto";
import {
  checkInService,
  getAllDepartmentsService,
  getOrganizationDepartmentsService,
  getEmployeesService,
  visitorInfoService,
} from "../services/visitorService.js";
import { getIO } from "../config/socket.js";
import { sendEmail } from "../utils/mailer.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService } from "../services/token.service.js";

const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const sendOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!email) throw new ApiError(400, "Email is required");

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
                ${email},
                ${otp},
                NOW() + INTERVAL '5 minutes'
            )

            ON CONFLICT (email)

            DO UPDATE SET
                otp = EXCLUDED.otp,
                expires_at = EXCLUDED.expires_at

        `;

  await sendEmail({
    to: email,
    subject: "OTP for check-in appointment",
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

  if (!verifiedOtp) throw new ApiError(401, "OTP is invalid or expired");
  sendResponse(res, 200, { otpVerified: true }, "OTP is verified");
});

const checkIn = asyncHandler(async (req, res) => {
  const {slug} = req.params
  const email = String(req.body.email || "").trim().toLowerCase();
  const visitorOtp = String(req.body.visitor_otp || "").trim();
  req.body.email = email;
  const org_plan = await getPlanDetailsBySlugService(slug)

  const planStorageMB = org_plan.storage_gb * 1024;
  const fileSizeMB = req.file ? req.file.size / (1024 * 1024) : 0;

  if (org_plan.storage_used + fileSizeMB > planStorageMB) {
      throw new ApiError(400, "Storage limit exceeded");
  }

  const total_visitors = await sql`
      SELECT COUNT(*)::int AS total_visitors
    FROM "Users"
    WHERE organization_id = ${org_plan.organization_id}
      AND role = 'visitor'
  `

  if(org_plan.no_of_visitors <= total_visitors.total_visitors){
    throw new ApiError(403, "Visitor limit reach, renew plan")
  }

  const [verifiedOtp] = await sql`
    DELETE FROM "EmailOtp"
    WHERE LOWER(email) = ${email}
      AND otp = ${visitorOtp}
      AND expires_at > NOW()
    RETURNING id
  `;
  if (!verifiedOtp) throw new ApiError(401, "Email verification code is invalid or expired");
  
  let loggedin_user = null;
  if (req.body.loggedin_user) {
    if (typeof req.body.loggedin_user === "string") {
      try {
        loggedin_user = JSON.parse(req.body.loggedin_user);
      } catch {
        loggedin_user = null;
      }
    } else if (typeof req.body.loggedin_user === "object") {
      loggedin_user = req.body.loggedin_user;
    }
  }

  const appointment = await checkInService(
    { ...req.body, loggedin_user },
    req.file ?? null,
    req.ip,
    org_plan
  );

  const { visitor_otp, otp, otp_email, ...auditRequestData } = req.body;
  const updated_by = loggedin_user ?? auditRequestData;

  if (appointment) {
    
    await auditService({
      ip: req.ip,
      action: "checkin",
      audit_record: {
        updated_by,
        ...appointment,
        message: "check-in successful",
      },
    }, org_plan.organization_id);

    const io = getIO();
    io.emit("appointment_updated", {
      type: "walkin_created",
      data: appointment,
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

const getAllDepartments = asyncHandler(async (req, res) => {
  const departments = await getAllDepartmentsService();
  sendResponse(res, 201, departments, "All Departments");
});

const getOrganizationDepartments = asyncHandler(async (req, res) => {
  const departments = await getOrganizationDepartmentsService(req.user.organization_id);
  sendResponse(res, 201, departments, "Organization departments");
});

const getEmployees = asyncHandler(async (req, res) => {
  const { dept_id } = req.params;
  const employees = await getEmployeesService(dept_id);
  sendResponse(res, 201, employees, "ALL Employees");
});

const visitorInfo = asyncHandler(async (req, res) => {
  const { appointment_id } = req.params;
  const info = await visitorInfoService(appointment_id,req.user);
  sendResponse(res, 201, info, "Visitor info");
});

export {
  checkIn,
  getAllDepartments,
  getOrganizationDepartments,
  getEmployees,
  verifyOtp,
  sendOtp,
  visitorInfo,
};
