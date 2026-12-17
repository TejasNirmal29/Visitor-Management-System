import crypto from "node:crypto";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { normalizeAddress, hashRecoveryOtp, compareRecoveryHash, reauthenticate, enqueueSecurityNotice } from "./accountRecoverySecurity.service.js";

export const getRecoveryContacts = async userId => {
  const [user] = await sql`SELECT u.recovery_email, u.recovery_phone,
    coalesce(u.is_recovery_email_verified, false) AS is_recovery_email_verified,
    coalesce(u.is_recovery_phone_verified, false) AS is_recovery_phone_verified,
    (u.role = 'admin' OR EXISTS (SELECT 1 FROM "BranchMemberships" bm JOIN "Branches" b
      ON b.id = bm.branch_id AND b.organization_id = bm.organization_id AND b.is_active
      WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin')) AS is_admin_mandate
    FROM "Users" u WHERE u.id = ${userId}`;
  if (!user) throw new ApiError(404, "User not found");
  return { ...user, recovery_mandate_pending: user.is_admin_mandate && !user.is_recovery_email_verified };
};

export const sendRecoveryContactOtp = async (userId, { type = "email", value, password, authenticatorCode, sessionId }, { deliver = sendEmail } = {}) => {
  const email = normalizeAddress(value);
  if (type !== "email" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !sessionId)
    throw new ApiError(400, "Enter a valid recovery email");
  const proof = await reauthenticate(userId, password, authenticatorCode, "totp_recovery_change");
  const otp = String(crypto.randomInt(100000, 1000000));
  const hash = hashRecoveryOtp(otp);
  const id = await sql.begin(async tx => {
    const [user] = await tx`SELECT * FROM "Users" WHERE id = ${userId} FOR UPDATE`;
    if (!user?.is_active || Number(user.session_version) !== Number(proof.session_version)) throw new ApiError(401, "Sign in again");
    if (normalizeAddress(user.email) === email) throw new ApiError(400, "Use an email different from your primary email");
    const [rate] = await tx`SELECT count(*)::int AS count, max(created_at) > now() - interval '30 seconds' AS cooling
      FROM "RecoveryEmailChallenges" WHERE user_id = ${userId} AND created_at > now() - interval '10 minutes'`;
    if (rate.count >= 3 || rate.cooling) throw new ApiError(429, "Please wait before requesting another code");
    await tx`UPDATE "RecoveryEmailChallenges" SET attempts = 5 WHERE user_id = ${userId}`;
    const [challenge] = await tx`INSERT INTO "RecoveryEmailChallenges" (user_id, session_id, session_version, email, otp_hash, expires_at)
      VALUES (${userId}, ${sessionId}, ${user.session_version}, ${email}, ${hash}, now() + interval '10 minutes') RETURNING id`;
    return challenge.id;
  });
  const result = await deliver({ to: email, subject: "[Visit MI] Verify your recovery email",
    text: "Your VisitMi verification code is " + otp + ". It expires in 10 minutes.",
    html: "<p>Your recovery email verification code is <strong>" + otp + "</strong>.</p><p>It expires in 10 minutes.</p>" });
  if (!result.success) {
    // Retain the request for cooldown accounting, while invalidating the code.
    await sql`UPDATE "RecoveryEmailChallenges" SET attempts = 5 WHERE id = ${id}`;
    throw new ApiError(503, "Could not send the verification email. Please try again later.");
  }
  return { success: true, message: "Verification code sent to your recovery email" };
};

export const verifyRecoveryContactOtp = async (userId, { type = "email", value, otp, sessionId }) => {
  const email = normalizeAddress(value);
  if (type !== "email" || !sessionId || !/^\d{6}$/.test(String(otp ?? ""))) throw new ApiError(400, "Enter a valid verification code");
  const hash = hashRecoveryOtp(String(otp));
  const result = await sql.begin(async tx => {
    const [user] = await tx`SELECT * FROM "Users" WHERE id = ${userId} FOR UPDATE`;
    if (!user?.is_active) return "invalid";
    const [challenge] = await tx`SELECT * FROM "RecoveryEmailChallenges"
      WHERE user_id = ${userId} AND session_id = ${sessionId} AND session_version = ${user.session_version}
        AND email = ${email} AND expires_at > now() AND attempts < 5
      ORDER BY created_at DESC LIMIT 1 FOR UPDATE`;
    if (!challenge) return "invalid";
    if (!compareRecoveryHash(hash, challenge.otp_hash)) {
      await tx`UPDATE "RecoveryEmailChallenges" SET attempts = attempts + 1 WHERE id = ${challenge.id}`;
      return "invalid";
    }
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
    const [conflict] = await tx`SELECT id FROM "Users" WHERE id <> ${userId}
      AND (lower(btrim(email)) = ${email} OR (is_recovery_email_verified AND lower(btrim(recovery_email)) = ${email})) LIMIT 1`;
    if (conflict) return "conflict";
    await tx`UPDATE "Users" SET recovery_email = ${email}, is_recovery_email_verified = true WHERE id = ${userId}`;
    await tx`DELETE FROM "RecoveryEmailChallenges" WHERE user_id = ${userId}`;
    await tx`DELETE FROM "PasswordRecoveryTokens" WHERE user_id = ${userId}`;
    await enqueueSecurityNotice(tx, user, "recovery_email_changed", [email]);
    return "ok";
  });
  if (result === "conflict") throw new ApiError(409, "This email is already associated with another account.");
  if (result !== "ok") throw new ApiError(400, "Verification code is invalid, expired or already used.");
  return getRecoveryContacts(userId);
};

export const getRecoveryContactsService = getRecoveryContacts;
export const sendRecoveryOtpService = payload => sendRecoveryContactOtp(payload.userId, payload);
export const verifyRecoveryOtpService = payload => verifyRecoveryContactOtp(payload.userId, payload);
