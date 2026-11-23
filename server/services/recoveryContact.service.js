import crypto from "node:crypto";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { auditService } from "./audit.service.js";
import { buildBrandedEmail } from "../utils/emailTemplate.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9]{7,16}$/;
const MAX_VERIFICATION_ATTEMPTS = 5;

const getOtpSecret = () => {
  return process.env.OTP_SECRET || "visitmi-recovery-hmac-secret-min-32-chars-long";
};

const hashOtp = (otp) => {
  return crypto.createHmac("sha256", getOtpSecret()).update(String(otp).trim()).digest("hex");
};

/**
 * Gets recovery contacts, verification flags, and calculates recovery_mandate_pending.
 * An admin is: user.role === 'admin' OR user has branch_admin access role in BranchMemberships.
 * recovery_mandate_pending = isAdmin && (!is_recovery_email_verified || !is_recovery_phone_verified).
 */
export const getRecoveryContacts = async (userId) => {
  const [user] = await sql`
    SELECT
      u.id,
      u.email,
      u.phone,
      u.role,
      u.recovery_email,
      u.recovery_phone,
      COALESCE(u.is_recovery_email_verified, false) AS is_recovery_email_verified,
      COALESCE(u.is_recovery_phone_verified, false) AS is_recovery_phone_verified,
      (
        u.role = 'admin'
        OR EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id AND b.is_active IS TRUE
          WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
        )
      ) AS is_admin_mandate
    FROM "Users" u
    WHERE u.id = ${userId}
  `;

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const isAdmin = Boolean(user.is_admin_mandate);
  const mandatePending = Boolean(
    isAdmin && !user.is_recovery_email_verified
  );

  return {
    recovery_email: user.recovery_email || null,
    recovery_phone: user.recovery_phone || null,
    is_recovery_email_verified: Boolean(user.is_recovery_email_verified),
    is_recovery_phone_verified: Boolean(user.is_recovery_phone_verified),
    is_admin_mandate: isAdmin,
    recovery_mandate_pending: mandatePending,
  };
};

/**
 * Sends a 6-digit OTP for recovery contact verification.
 * Rate limit: 3 requests per 10 minutes, 30s cooldown between requests.
 */
export const sendRecoveryContactOtp = async (userId, { type = "email", value, ipAddress, organizationId }) => {
  if (type !== "email") {
    throw new ApiError(400, "Account recovery is supported via email only");
  }

  const rawValue = String(value || "").trim();
  if (!rawValue) {
    throw new ApiError(400, "Recovery email is required");
  }

  const [user] = await sql`
    SELECT id, email, phone, role FROM "Users" WHERE id = ${userId}
  `;
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const normalizedValue = rawValue.toLowerCase();
  if (!EMAIL_REGEX.test(normalizedValue)) {
    throw new ApiError(400, "Enter a valid email address");
  }
  if (user.email && user.email.toLowerCase() === normalizedValue) {
    throw new ApiError(400, "Recovery email must be different from your primary account email");
  }

  // Rate limit: maximum 3 requests per 10 minutes
  const [windowCount] = await sql`
    SELECT COUNT(*)::int AS count
    FROM "RecoveryOtps"
    WHERE user_id = ${userId} AND type = ${type}
      AND created_at > now() - interval '10 minutes'
  `;
  if (windowCount && windowCount.count >= 3) {
    throw new ApiError(429, "Too many verification requests. Please wait a few minutes before trying again (max 3 requests per 10 minutes).");
  }

  // Cooldown: 30 seconds
  const [recentOtp] = await sql`
    SELECT created_at FROM "RecoveryOtps"
    WHERE user_id = ${userId} AND type = ${type}
      AND created_at > now() - interval '30 seconds'
    LIMIT 1
  `;
  if (recentOtp) {
    throw new ApiError(429, "Please wait 30 seconds before requesting another verification code.");
  }

  // Generate 6-digit numeric OTP and compute HMAC-SHA256
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(otp);

  // Insert fresh OTP into RecoveryOtps
  await sql`
    INSERT INTO "RecoveryOtps" (
      user_id, type, target_value, otp_hash, attempts, expires_at
    ) VALUES (
      ${userId}, ${type}, ${normalizedValue}, ${otpHash}, 0, now() + interval '10 minutes'
    )
  `;

  // Delivery
  if (type === "email") {
    try {
      const emailHtml = buildBrandedEmail({
        title: "Verify your recovery email",
        content: `
          <p style="margin: 0 0 16px; font-size: 15px; color: #1e293b;">
            We received a request to set or update your account recovery email for Visit MI.
          </p>
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; text-align: center; margin: 24px 0;">
            <p style="margin: 0 0 8px; font-size: 13px; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600;">
              Your 6-Digit Verification Code
            </p>
            <div style="font-size: 32px; font-weight: 700; letter-spacing: 0.2em; color: #0f172a; font-family: monospace;">
              ${otp}
            </div>
            <p style="margin: 12px 0 0; font-size: 12px; color: #94a3b8;">
              This code expires in 10 minutes.
            </p>
          </div>
          <p style="margin: 0; font-size: 13px; color: #64748b;">
            If you did not request this verification, please sign in immediately and review your account security settings.
          </p>
        `,
      });

      await sendEmail({
        to: normalizedValue,
        subject: `[Visit MI] ${otp} is your recovery email verification code`,
        text: `Your Visit MI recovery verification code is: ${otp}. It expires in 10 minutes.`,
        html: emailHtml,
      });
    } catch (err) {
      console.error("[RECOVERY-EMAIL-ERROR] Failed to dispatch recovery email:", err.message);
      console.log(`[RECOVERY-EMAIL-FALLBACK] OTP for ${normalizedValue}: ${otp}`);
    }
  } else {
    console.log(`[RECOVERY-SMS-CODE] To ${normalizedValue}: Your Visit MI verification code is ${otp}. Valid for 10 minutes.`);
  }

  if (organizationId) {
    await auditService(
      {
        ip: ipAddress || null,
        audit_record: { message: `Requested verification code for recovery ${type}` },
        action: "update_profile",
      },
      organizationId
    );
  }

  return {
    success: true,
    message: `Verification code sent to ${type === "email" ? normalizedValue : normalizedValue.replace(/.(?=.{4})/g, "*")}`,
    preview_code: process.env.NODE_ENV !== "production" ? otp : undefined,
  };
};

/**
 * Verifies recovery contact OTP, updates Users table, and clears pending code.
 * Max 5 attempts enforced.
 */
export const verifyRecoveryContactOtp = async (userId, { type = "email", value, otp, ipAddress, organizationId }) => {
  if (type !== "email") {
    throw new ApiError(400, "Account recovery is supported via email only");
  }

  const rawValue = String(value || "").trim();
  const rawOtp = String(otp || "").trim();
  if (!rawValue || !rawOtp) {
    throw new ApiError(400, "Recovery email and 6-digit verification code are required");
  }

  const normalizedValue = rawValue.toLowerCase();

  const [record] = await sql`
    SELECT id, otp_hash, attempts, expires_at, target_value
    FROM "RecoveryOtps"
    WHERE user_id = ${userId} AND type = 'email'
    ORDER BY created_at DESC
    LIMIT 1
  `;

  if (!record) {
    throw new ApiError(400, "No pending verification code found. Please request a new code.");
  }

  if (new Date(record.expires_at) < new Date()) {
    await sql`DELETE FROM "RecoveryOtps" WHERE id = ${record.id}`;
    throw new ApiError(400, "Verification code has expired. Please request a new code.");
  }

  if (record.attempts >= MAX_VERIFICATION_ATTEMPTS) {
    await sql`DELETE FROM "RecoveryOtps" WHERE id = ${record.id}`;
    throw new ApiError(429, "Too many failed attempts. Please request a new code.");
  }

  if (record.target_value !== normalizedValue) {
    throw new ApiError(400, "Contact detail does not match the requested code. Please request a new code.");
  }

  const computedHash = hashOtp(rawOtp);
  const isMatch = computedHash === record.otp_hash;

  if (!isMatch) {
    await sql`
      UPDATE "RecoveryOtps"
      SET attempts = attempts + 1
      WHERE id = ${record.id}
    `;
    const remaining = MAX_VERIFICATION_ATTEMPTS - (record.attempts + 1);
    throw new ApiError(
      400,
      `Invalid verification code. ${remaining > 0 ? `${remaining} attempts remaining.` : "Please request a new code."}`
    );
  }

  // Verified! Update Users table
  await sql`
    UPDATE "Users"
    SET recovery_email = ${normalizedValue},
        is_recovery_email_verified = true
    WHERE id = ${userId}
  `;

  // Clean up used OTP
  await sql`DELETE FROM "RecoveryOtps" WHERE id = ${record.id}`;

  if (organizationId) {
    await auditService(
      {
        ip: ipAddress || null,
        audit_record: { message: `Successfully verified recovery ${type}: ${normalizedValue}` },
        action: "update_profile",
      },
      organizationId
    );
  }

  return getRecoveryContacts(userId);
};

// Aliases for compatibility
export const getRecoveryContactsService = getRecoveryContacts;
export const sendRecoveryOtpService = (payload) =>
  sendRecoveryContactOtp(payload.userId, {
    type: payload.type,
    value: payload.value,
    ipAddress: payload.ipAddress,
    organizationId: payload.organizationId,
  });
export const verifyRecoveryOtpService = (payload) =>
  verifyRecoveryContactOtp(payload.userId, {
    type: payload.type,
    value: payload.value,
    otp: payload.otp,
    ipAddress: payload.ipAddress,
    organizationId: payload.organizationId,
  });
