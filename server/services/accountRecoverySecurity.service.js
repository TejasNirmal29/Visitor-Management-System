import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail, sendPasswordResetLinkEmail } from "../utils/mailer.js";
import { verifyAuthenticatorOtp } from "./emailOtp.service.js";
import { logSafeError } from "../utils/safeLogger.js";

export const normalizeAddress = value => String(value ?? "").trim().toLowerCase();
const digest = value => crypto.createHash("sha256").update(value).digest("hex");
const otpDigest = value => {
  const secret = process.env.OTP_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("OTP_SECRET must contain at least 32 bytes");
  return crypto.createHmac("sha256", secret).update(value).digest("hex");
};
const equalHash = (a, b) => {
  const x = Buffer.from(a || "", "hex"), y = Buffer.from(b || "", "hex");
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
};
const invalid = () => new ApiError(400, "This recovery request is invalid or expired. Start again.");
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const enqueueSecurityNotice = async (tx, user, event, extra = []) => {
  const addresses = new Set([user.email, user.is_recovery_email_verified ? user.recovery_email : null, ...extra]
    .map(normalizeAddress).filter(x => x && emailPattern.test(x)));
  for (const recipient of addresses) {
    await tx`INSERT INTO "SecurityNotifications" (recipient, event) VALUES (${recipient}, ${event})`;
  }
};

const messages = {
  password_changed: "Your password was changed.",
  password_reset: "Your password was reset. Existing sessions were revoked.",
  mfa_enabled: "Authenticator MFA was enabled.",
  mfa_disabled: "Authenticator MFA was disabled.",
  mfa_reset: "Authenticator MFA was reset after administrator approval. Enroll again at your next sign-in.",
  recovery_email_changed: "Your account recovery email was changed.",
  mfa_recovery_requested: "An administrator-assisted authenticator recovery was requested. Your MFA remains enabled until approval.",
  authenticator_locked: "Repeated incorrect authenticator codes temporarily locked authenticator verification."
};
export const deliverSecurityNotifications = async () => {
  const rows = await sql`
    UPDATE "SecurityNotifications" SET lease_until = now() + interval '5 minutes', attempts = attempts + 1
    WHERE id IN (SELECT id FROM "SecurityNotifications" WHERE sent_at IS NULL AND available_at <= now()
      AND (lease_until IS NULL OR lease_until < now()) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 20)
    RETURNING id, recipient, event, attempts
  `;
  for (const row of rows) {
    const message = messages[row.event];
    if (!message) continue;
    const result = await sendEmail({ to: row.recipient, subject: "[Visit MI] Account security alert",
      text: message + " If you did not expect this activity, contact your administrator or VisitMi support.",
      html: "<p>" + message + "</p><p>If you did not expect this activity, contact your administrator or VisitMi support.</p>" });
    if (result.success) {
      await sql`UPDATE "SecurityNotifications" SET sent_at = now(), lease_until = NULL WHERE id = ${row.id}`;
    } else {
      await sql`UPDATE "SecurityNotifications" SET lease_until = NULL,
        available_at = now() + (least(3600, 30 * power(2, least(attempts, 7))) * interval '1 second') WHERE id = ${row.id}`;
    }
  }
};

export const cleanExpiredRecoveryRecords = async () => {
  await sql.begin(async tx => {
    await tx`DELETE FROM "PasswordRecoveryTokens" WHERE expires_at < now() - interval '1 day'`;
    await tx`DELETE FROM "RecoveryEmailChallenges" WHERE expires_at < now() - interval '1 day'`;
    await tx`DELETE FROM "RecoverySecurityLimits" WHERE window_start < now() - interval '1 day'`;
    await tx`UPDATE "MfaRecoveryRequests" SET status = 'expired' WHERE status = 'pending' AND expires_at <= now()`;
    await tx`DELETE FROM "SecurityNotifications" WHERE sent_at < now() - interval '90 days'`;
  });
};

export const requestPasswordRecovery = async (entered, { deliver = sendPasswordResetLinkEmail } = {}) => {
  const destination = normalizeAddress(entered);
  if (!emailPattern.test(destination) || destination.length > 254) return;
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = digest(token);
  const issued = await sql.begin(async tx => {
    // Count all matching identities, including inactive ones, to avoid ambiguous routing.
    const matches = await tx`SELECT id FROM "Users" WHERE lower(btrim(email)) = ${destination}
      OR (is_recovery_email_verified AND lower(btrim(recovery_email)) = ${destination}) LIMIT 2`;
    if (matches.length !== 1) return false;
    const [user] = await tx`SELECT u.*, o.is_active AS org_active FROM "Users" u
      LEFT JOIN "Organizations" o ON o.id = u.organization_id WHERE u.id = ${matches[0].id} FOR UPDATE OF u`;
    if (!user?.is_active || (user.organization_id && !user.org_active) ||
        !(normalizeAddress(user.email) === destination ||
          (user.is_recovery_email_verified && normalizeAddress(user.recovery_email) === destination))) return false;
    const [recent] = await tx`SELECT count(*)::int AS count, max(created_at) > now() - interval '30 seconds' AS cooling
      FROM "PasswordRecoveryTokens" WHERE user_id = ${user.id} AND created_at > now() - interval '15 minutes'`;
    if (recent.cooling || recent.count >= 5) return false;
    // Keep previous links until expiry; reset invalidates all of them.
    await tx`INSERT INTO "PasswordRecoveryTokens" (token_hash, user_id, organization_id, session_version, destination, expires_at)
      VALUES (${tokenHash}, ${user.id}, ${user.organization_id}, ${user.session_version ?? 0}, ${destination}, now() + interval '15 minutes')`;
    return true;
  });
  if (!issued) return;
  const result = await deliver({ to: destination, token });
  if (!result.success) await sql`DELETE FROM "PasswordRecoveryTokens" WHERE token_hash = ${tokenHash}`;
};

export const consumeRecoveryToken = async (token, passwordHash) => {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw invalid();
  const hash = digest(token);
  return sql.begin(async tx => {
    // Lock the user first everywhere to serialize resets and settings changes.
    const [lookup] = await tx`SELECT user_id FROM "PasswordRecoveryTokens" WHERE token_hash = ${hash}`;
    if (!lookup) throw invalid();
    const [user] = await tx`SELECT u.*, o.is_active AS org_active FROM "Users" u LEFT JOIN "Organizations" o
      ON o.id = u.organization_id WHERE u.id = ${lookup.user_id} FOR UPDATE OF u`;
    const [link] = await tx`SELECT * FROM "PasswordRecoveryTokens" WHERE token_hash = ${hash} AND expires_at > now() FOR UPDATE`;
    if (!user?.is_active || !link || (user.organization_id && !user.org_active) ||
        user.organization_id !== link.organization_id || Number(user.session_version ?? 0) !== Number(link.session_version) ||
        !(normalizeAddress(user.email) === link.destination ||
          (user.is_recovery_email_verified && normalizeAddress(user.recovery_email) === link.destination))) throw invalid();
    await tx`UPDATE "Users" SET password = ${passwordHash}, session_version = session_version + 1 WHERE id = ${user.id}`;
    await tx`UPDATE "AuthSessions" SET revoked_at = now() WHERE user_id = ${user.id} AND revoked_at IS NULL`;
    await tx`DELETE FROM "PasswordRecoveryTokens" WHERE user_id = ${user.id}`;
    await tx`DELETE FROM "RecoveryEmailChallenges" WHERE user_id = ${user.id}`;
    await enqueueSecurityNotice(tx, user, "password_reset");
    return { id: user.id, email: user.email, organization_id: user.organization_id };
  });
};

// A bounded, database-serialized budget for password reauthentication and backup-code attempts.
export const takeSecurityAttempt = async (userId, purpose, max = 5, seconds = 300) => {
  const [row] = await sql`INSERT INTO "RecoverySecurityLimits" (user_id, purpose, attempts, window_start)
    VALUES (${userId}, ${purpose}, 1, now())
    ON CONFLICT (user_id, purpose) DO UPDATE SET
      attempts = CASE WHEN "RecoverySecurityLimits".window_start <= now() - (${seconds} * interval '1 second')
        THEN 1 ELSE "RecoverySecurityLimits".attempts + 1 END,
      window_start = CASE WHEN "RecoverySecurityLimits".window_start <= now() - (${seconds} * interval '1 second')
        THEN now() ELSE "RecoverySecurityLimits".window_start END
    RETURNING attempts`;
  if (row.attempts > max) throw new ApiError(429, "Too many attempts. Please try again later.");
};
export const reauthenticate = async (userId, password, otp, purpose) => {
  await takeSecurityAttempt(userId, purpose);
  const [user] = await sql`SELECT id, password, is_2fa_enabled, session_version FROM "Users" WHERE id = ${userId} AND is_active = true`;
  if (!user || typeof password !== "string" || !(await bcrypt.compare(password, user.password))) {
    throw new ApiError(401, "Password verification failed.");
  }
  if (user.is_2fa_enabled) {
    await verifyAuthenticatorOtp(userId, otp, purpose, async (_tx, locked) => {
      if (Number(locked.session_version) !== Number(user.session_version)) throw invalid();
    });
  }
  return user;
};

export const createBackupCodes = async (tx, userId) => {
  const codes = Array.from({length: 8}, () => crypto.randomBytes(16).toString("hex").toUpperCase().match(/.{4}/g).join("-"));
  await tx`DELETE FROM "MfaBackupCodes" WHERE user_id = ${userId}`;
  for (const code of codes) {
    await tx`INSERT INTO "MfaBackupCodes" (user_id, code_hash) VALUES (${userId}, ${digest(code.replaceAll("-", "").toLowerCase())})`;
  }
  return codes;
};
export const regenerateBackupCodes = async (userId, password, otp) => {
  const user = await reauthenticate(userId, password, otp, "totp_backup_regenerate");
  if (!user.is_2fa_enabled) throw invalid();
  return sql.begin(async tx => {
    const [locked] = await tx`SELECT * FROM "Users" WHERE id = ${userId} FOR UPDATE`;
    if (!locked?.is_active || !locked.is_2fa_enabled || Number(locked.session_version) !== Number(user.session_version)) throw invalid();
    return createBackupCodes(tx, userId);
  });
};
export const clearBackupCodes = async (tx, userId) => {
  await tx`DELETE FROM "MfaBackupCodes" WHERE user_id = ${userId}`;
};
export const hashRecoveryOtp = otpDigest;
export const compareRecoveryHash = equalHash;
export const recoveryInvalid = invalid;
