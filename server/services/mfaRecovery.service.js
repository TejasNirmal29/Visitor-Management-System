import crypto from "node:crypto";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { takeSecurityAttempt, reauthenticate, enqueueSecurityNotice, recoveryInvalid } from "./accountRecoverySecurity.service.js";

const challengeDigest = token => {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw recoveryInvalid();
  return crypto.createHash("sha256").update(token).digest("hex");
};
const getChallengeUser = async token => {
  const hash = challengeDigest(token);
  const [row] = await sql`SELECT user_id FROM "TotpLoginChallenges" WHERE challenge_hash = ${hash}
    AND consumed_at IS NULL AND expires_at > now() AND purpose = 'totp_login'`;
  if (!row) throw recoveryInvalid();
  return { hash, userId: row.user_id };
};
const withChallenge = async ({hash, userId}, action) => sql.begin(async tx => {
  const [user] = await tx`SELECT u.*, o.is_active AS org_active, p.is_active AS plan_active FROM "Users" u
    LEFT JOIN "Organizations" o ON o.id = u.organization_id LEFT JOIN "Plans" p ON p.id = o.plan_id
    WHERE u.id = ${userId} FOR UPDATE OF u`;
  const [challenge] = await tx`SELECT * FROM "TotpLoginChallenges" WHERE challenge_hash = ${hash}
    AND user_id = ${userId} AND purpose = 'totp_login' AND consumed_at IS NULL AND expires_at > now() FOR UPDATE`;
  if (!user?.is_active || !user.is_2fa_enabled || !challenge ||
      (user.organization_id && (!user.org_active || !user.plan_active)) ||
      Number(user.session_version) !== Number(challenge.session_version)) throw recoveryInvalid();
  const result = await action(tx, user);
  if (result !== false) await tx`UPDATE "TotpLoginChallenges" SET consumed_at = now() WHERE challenge_hash = ${hash}`;
  return result;
});

export const loginWithBackupCode = async (token, code) => {
  const challenge = await getChallengeUser(token);
  await takeSecurityAttempt(challenge.userId, "backup_login", 5, 300);
  const raw = String(code ?? "").trim().replaceAll("-", "").toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(raw)) throw recoveryInvalid();
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  const user = await withChallenge(challenge, async (tx, locked) => {
    const [used] = await tx`DELETE FROM "MfaBackupCodes" WHERE user_id = ${locked.id} AND code_hash = ${hash} RETURNING user_id`;
    return used ? locked : false;
  });
  if (!user) throw recoveryInvalid();
  return user;
};

export const requestMfaRecovery = async token => {
  const challenge = await getChallengeUser(token);
  await takeSecurityAttempt(challenge.userId, "mfa_recovery_request", 3, 3600);
  await withChallenge(challenge, async (tx, user) => {
    if (user.role === "super_admin") throw new ApiError(403, "Contact platform support for an independently verified recovery.");
    const [pending] = await tx`SELECT id FROM "MfaRecoveryRequests" WHERE user_id = ${user.id}
      AND status = 'pending' AND expires_at > now() AND session_version = ${user.session_version} LIMIT 1`;
    if (!pending) {
      await tx`INSERT INTO "MfaRecoveryRequests" (user_id, organization_id, session_version, expires_at)
        VALUES (${user.id}, ${user.organization_id}, ${user.session_version}, now() + interval '24 hours')`;
      await enqueueSecurityNotice(tx, user, "mfa_recovery_requested");
    }
    return true;
  });
};

const requirePlatformAdmin = async id => {
  const [admin] = await sql`SELECT id, role, is_active, is_2fa_enabled FROM "Users" WHERE id = ${id}`;
  if (!admin?.is_active || admin.role !== "super_admin" || !admin.is_2fa_enabled)
    throw new ApiError(403, "A platform administrator with MFA is required.");
};
export const listMfaRecoveryRequests = async adminId => {
  await requirePlatformAdmin(adminId);
  return sql`SELECT r.id, r.created_at, r.expires_at, u.email, u.first_name, u.last_name, u.role,
    o.name AS organization_name FROM "MfaRecoveryRequests" r JOIN "Users" u ON u.id = r.user_id
    LEFT JOIN "Organizations" o ON o.id = r.organization_id
    WHERE r.status = 'pending' AND r.expires_at > now() AND u.role <> 'super_admin'
      AND u.is_active AND u.session_version = r.session_version
    ORDER BY r.created_at LIMIT 100`;
};
export const approveMfaRecovery = async (adminId, requestId, { password, otp, identityVerified, reference }) => {
  await requirePlatformAdmin(adminId);
  if (identityVerified !== true || typeof reference !== "string" || !/^[A-Za-z0-9._/-]{4,80}$/.test(reference))
    throw new ApiError(400, "Confirm independent identity verification and provide a case reference.");
  const proof = await reauthenticate(adminId, password, otp, "totp_recovery_approve");
  return sql.begin(async tx => {
    const [admin] = await tx`SELECT id, role, is_active, is_2fa_enabled, session_version FROM "Users" WHERE id = ${adminId} FOR UPDATE`;
    if (!admin?.is_active || admin.role !== "super_admin" || !admin.is_2fa_enabled ||
        Number(admin.session_version) !== Number(proof.session_version)) throw new ApiError(403, "Approval is unavailable.");
    const [lookup] = await tx`SELECT user_id FROM "MfaRecoveryRequests" WHERE id = ${requestId}`;
    if (!lookup || lookup.user_id === adminId) throw recoveryInvalid();
    const [user] = await tx`SELECT u.*, o.is_active AS org_active FROM "Users" u LEFT JOIN "Organizations" o
      ON o.id = u.organization_id WHERE u.id = ${lookup.user_id} FOR UPDATE OF u`;
    const [request] = await tx`SELECT * FROM "MfaRecoveryRequests" WHERE id = ${requestId}
      AND status = 'pending' AND expires_at > now() FOR UPDATE`;
    if (!request || !user?.is_active || user.role === "super_admin" || !user.is_2fa_enabled ||
        (user.organization_id && !user.org_active) || user.organization_id !== request.organization_id ||
        Number(user.session_version) !== Number(request.session_version)) throw recoveryInvalid();
    await tx`UPDATE "Users" SET is_2fa_enabled = false, totp_secret = NULL, totp_secret_enc = NULL,
      totp_pending_secret_enc = NULL, totp_pending_expires_at = NULL, totp_attempts = 0,
      totp_locked_until = NULL, totp_last_verified_step = NULL, mfa_enrollment_required = true,
      session_version = session_version + 1 WHERE id = ${user.id}`;
    await tx`DELETE FROM "MfaBackupCodes" WHERE user_id = ${user.id}`;
    await tx`DELETE FROM "PasswordRecoveryTokens" WHERE user_id = ${user.id}`;
    await tx`DELETE FROM "RecoveryEmailChallenges" WHERE user_id = ${user.id}`;
    await tx`UPDATE "AuthSessions" SET revoked_at = now() WHERE user_id = ${user.id} AND revoked_at IS NULL`;
    await tx`UPDATE "MfaRecoveryRequests" SET status = 'approved', approved_at = now(), approved_by = ${adminId},
      verification_reference = ${reference} WHERE id = ${requestId}`;
    await enqueueSecurityNotice(tx, user, "mfa_reset");
    return { userId: user.id };
  });
};
