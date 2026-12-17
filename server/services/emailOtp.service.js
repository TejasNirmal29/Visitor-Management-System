import crypto from "node:crypto";
import sql from "../db/database.js";
import { authenticator } from "@otplib/preset-default";
import { decryptSecret } from "../utils/cryptoSecrets.js";
import ApiError from "../utils/ApiError.js";
import { logSafeError } from "../utils/safeLogger.js";

export const OTP_TTL_SECONDS = 5 * 60;
export const PASSWORD_RESET_LINK_TTL_SECONDS = 15 * 60;
const OTP_RESEND_SECONDS = 30;
const MAX_ATTEMPTS = 5;
const PURPOSES = new Set([
  "email_login",
  "password_reset",
  "password_reset_link",
  "visitor_check_in",
  "visitor_preschedule",
  "employee_preschedule",
]);

export const generateEmailOtp = () => String(crypto.randomInt(100000, 1000000));
export const generatePasswordResetToken = () => crypto.randomBytes(32).toString("base64url");

const normalizeEmail = (email) => String(email ?? "").trim().toLowerCase();

const getOtpSecret = () => {
  const secret = process.env.OTP_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("OTP_SECRET must be configured with at least 32 bytes");
  }
  return secret;
};

const hashOtp = (otp) =>
  crypto.createHmac("sha256", getOtpSecret()).update(String(otp).trim()).digest();

const validateScope = (email, purpose) => {
  const normalizedEmail = normalizeEmail(email);
  const receptionistPurpose = typeof purpose === "string" &&
    /^receptionist_(visitor|appointment)_check_in:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(purpose);
  if (!normalizedEmail || (!PURPOSES.has(purpose) && !receptionistPurpose)) {
    throw new ApiError(400, "Valid email and verification purpose are required");
  }
  return normalizedEmail;
};

/** Store only an HMAC of the code. Resends are serialized in the database. */
export const issueEmailOtp = async (
  email,
  otp,
  organizationId = null,
  purpose,
  ttlSeconds = purpose === "password_reset_link"
    ? PASSWORD_RESET_LINK_TTL_SECONDS
    : OTP_TTL_SECONDS,
) => {
  const normalizedEmail = validateScope(email, purpose);
  const codeHash = hashOtp(otp).toString("hex");
  const [record] = await sql`
    INSERT INTO "EmailOtp" (
      email, otp, otp_hash, attempts, max_attempts, expires_at,
      cooldown_until, organization_id, purpose, verified_at
    )
    VALUES (
      ${normalizedEmail}, NULL, ${codeHash}, 0, ${MAX_ATTEMPTS},
      NOW() + (${ttlSeconds} * INTERVAL '1 second'),
      NOW() + (${OTP_RESEND_SECONDS} * INTERVAL '1 second'),
      ${organizationId}, ${purpose}, NULL
    )
    ON CONFLICT (
      email,
      (COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid))
    ) DO UPDATE SET
      otp = NULL,
      otp_hash = EXCLUDED.otp_hash,
      purpose = EXCLUDED.purpose,
      attempts = 0,
      max_attempts = EXCLUDED.max_attempts,
      expires_at = EXCLUDED.expires_at,
      cooldown_until = EXCLUDED.cooldown_until,
      verified_at = NULL
    WHERE "EmailOtp".cooldown_until <= NOW()
    RETURNING id, otp_hash, expires_at::text AS issue_expires_at
  `;
  if (!record) throw new ApiError(429, "Please wait before requesting another code");
  return record;
};

/**
 * Release a resend reservation only when it still belongs to the code whose
 * email delivery failed. A newer resend may have replaced the row meanwhile.
 */
export const releaseUndeliveredEmailOtp = async (record) => {
  if (!record?.id || !record?.otp_hash || !record?.issue_expires_at) return false;
  try {
    const deleted = await sql`
      DELETE FROM "EmailOtp"
      WHERE id = ${record.id}
        AND otp_hash = ${record.otp_hash}
        AND expires_at::text = ${record.issue_expires_at}
      RETURNING id
    `;
    return deleted.length > 0;
  } catch (error) {
    logSafeError("email_otp_delivery_cleanup_failed", error, {
      operation: "release_undelivered_otp",
    });
    return false;
  }
};

/**
 * The single OTP verifier. The row lock makes attempts and single-use
 * consumption safe when concurrent requests submit the same code.
 */
export const verifyEmailOtp = async (
  email,
  enteredOtp,
  organizationId = null,
  purpose,
  { consume = false, onConsumed, verifiedTtlSeconds = 0, allowAlreadyVerified = false } = {},
) => {
  const normalizedEmail = validateScope(email, purpose);
  const rawOtp = String(enteredOtp ?? "").trim();
  const candidateHash = hashOtp(rawOtp);

  const result = await sql.begin(async (tx) => {
    const [candidate] = await tx`
      SELECT id, otp_hash, attempts, max_attempts, expires_at, verified_at
      FROM "EmailOtp"
      WHERE lower(email) = ${normalizedEmail}
        AND organization_id IS NOT DISTINCT FROM ${organizationId}
        AND purpose = ${purpose}
      FOR UPDATE
    `;

    if (!candidate) return { status: "NOT_FOUND" };
    if (new Date(candidate.expires_at) <= new Date()) {
      await tx`DELETE FROM "EmailOtp" WHERE id = ${candidate.id}`;
      return { status: "EXPIRED" };
    }
    if (candidate.attempts >= candidate.max_attempts) {
      await tx`DELETE FROM "EmailOtp" WHERE id = ${candidate.id}`;
      return { status: "LOCKED" };
    }

    const storedHash = Buffer.from(candidate.otp_hash ?? "", "hex");
    const matches = storedHash.length === candidateHash.length &&
      crypto.timingSafeEqual(candidateHash, storedHash);
    if (!matches) {
      const attempts = candidate.attempts + 1;
      if (attempts >= candidate.max_attempts) {
        await tx`DELETE FROM "EmailOtp" WHERE id = ${candidate.id}`;
        return { status: "LOCKED" };
      }
      await tx`UPDATE "EmailOtp" SET attempts = ${attempts} WHERE id = ${candidate.id}`;
      return { status: "INVALID", remaining: candidate.max_attempts - attempts };
    }

    if (candidate.verified_at && !consume) {
      if (allowAlreadyVerified) return { status: "SUCCESS", id: candidate.id };
      return { status: "REPLAY" };
    }
    if (consume) {
      await tx`DELETE FROM "EmailOtp" WHERE id = ${candidate.id}`;
      const value = onConsumed ? await onConsumed(tx) : undefined;
      return { status: "SUCCESS", id: candidate.id, value };
    } else if (Number.isInteger(verifiedTtlSeconds) && verifiedTtlSeconds > 0) {
      // After successful OTP entry, keep a short-lived one-time action grant.
      await tx`
        UPDATE "EmailOtp"
        SET verified_at = NOW(),
            expires_at = NOW() + (${verifiedTtlSeconds} * INTERVAL '1 second')
        WHERE id = ${candidate.id}
      `;
    } else {
      await tx`UPDATE "EmailOtp" SET verified_at = NOW() WHERE id = ${candidate.id}`;
    }
    return { status: "SUCCESS", id: candidate.id };
  });

  if (result.status === "NOT_FOUND" || result.status === "EXPIRED") return null;
  if (result.status === "REPLAY") throw new ApiError(409, "Verification code has already been verified");
  if (result.status === "LOCKED") throw new ApiError(403, "Maximum verification attempts exceeded. Request a new code.");
  if (result.status === "INVALID") throw new ApiError(401, `Invalid verification code. ${result.remaining} attempt(s) remaining.`);
  return { id: result.id, verified: true, value: result.value };
};

export const consumeEmailOtp = (email, otp, organizationId = null, purpose, onConsumed) =>
  verifyEmailOtp(email, otp, organizationId, purpose, { consume: true, onConsumed });

/** Consume a single-use reset link token and perform the password update atomically. */
export const consumePasswordResetToken = async (token, onConsumed) => {
  const rawToken = String(token ?? "").trim();
  if (!/^[A-Za-z0-9_-]{43}$/.test(rawToken)) return null;
  const tokenHash = hashOtp(rawToken).toString("hex");

  const result = await sql.begin(async (tx) => {
    const [candidate] = await tx`
      SELECT id, email, organization_id, expires_at,
             (expires_at <= NOW()) AS is_expired
      FROM "EmailOtp"
      WHERE purpose = 'password_reset_link'
        AND otp_hash = ${tokenHash}
      FOR UPDATE
    `;
    if (!candidate) return { status: "NOT_FOUND" };
    if (candidate.is_expired || new Date(candidate.expires_at) <= new Date()) {
      await tx`DELETE FROM "EmailOtp" WHERE id = ${candidate.id}`;
      return { status: "EXPIRED" };
    }

    await tx`DELETE FROM "EmailOtp" WHERE id = ${candidate.id}`;
    const value = onConsumed ? await onConsumed(tx, candidate) : undefined;
    return { status: "SUCCESS", id: candidate.id, value };
  });

  if (result.status !== "SUCCESS") return null;
  return { id: result.id, value: result.value };
};

/** Consume a previously verified, scoped OTP as a one-time action grant. */
export const consumeVerifiedEmailOtp = async (email, organizationId = null, purpose, onConsumed) => {
  const normalizedEmail = validateScope(email, purpose);
  const result = await sql.begin(async (tx) => {
    const [grant] = await tx`
      SELECT id, verified_at, expires_at
      FROM "EmailOtp"
      WHERE lower(email) = ${normalizedEmail}
        AND organization_id IS NOT DISTINCT FROM ${organizationId}
        AND purpose = ${purpose}
      FOR UPDATE
    `;

    if (!grant) return { status: "NOT_FOUND" };
    if (new Date(grant.expires_at) <= new Date()) {
      await tx`DELETE FROM "EmailOtp" WHERE id = ${grant.id}`;
      return { status: "EXPIRED" };
    }
    if (!grant.verified_at) return { status: "NOT_VERIFIED" };

    await tx`DELETE FROM "EmailOtp" WHERE id = ${grant.id}`;
    const value = onConsumed ? await onConsumed(tx) : undefined;
    return { status: "SUCCESS", id: grant.id, value };
  });

  if (result.status !== "SUCCESS") return null;
  return { id: result.id, verified: true, value: result.value };
};

// Compatibility name for existing two-step UIs. The action endpoint must
// still consume the same scoped code before making the protected change.
export const extendEmailOtp = (email, otp, organizationId = null, purpose, options = {}) =>
  verifyEmailOtp(email, otp, organizationId, purpose, options);

const TOTP_PURPOSES = new Set(["totp_login", "totp_setup", "totp_disable", "totp_revoke", "totp_revoke_all_devices",
  "totp_recovery_change", "totp_backup_regenerate", "totp_recovery_approve"]);
const TOTP_MAX_ATTEMPTS = 5;
const TOTP_LOCK_SECONDS = 5 * 60;
const TOTP_STEP_SECONDS = 30;

/**
 * Verify an authenticator code under the same transactional OTP boundary.
 * A successful time step can be used only once per account across all purposes.
 */
export const verifyAuthenticatorOtp = async (userId, enteredOtp, purpose, onVerified) => {
  if (!userId || !TOTP_PURPOSES.has(purpose)) {
    throw new ApiError(400, "Valid account and authenticator purpose are required");
  }
  const token = String(enteredOtp ?? "").trim();

  const result = await sql.begin(async (tx) => {
    const [user] = await tx`
      SELECT id, email, recovery_email, is_recovery_email_verified, is_active, organization_id, session_version, is_2fa_enabled, totp_secret, totp_secret_enc,
             totp_pending_secret_enc, totp_pending_expires_at,
             totp_attempts, totp_locked_until, totp_last_verified_step
      FROM "Users"
      WHERE id = ${userId}
      FOR UPDATE
    `;
    if (!user || !user.is_active) return { status: "NOT_FOUND" };
    if (user.totp_locked_until && new Date(user.totp_locked_until) > new Date()) {
      return { status: "LOCKED" };
    }
    if (purpose !== "totp_setup" && !user.is_2fa_enabled) {
      return { status: "NOT_ENABLED" };
    }
    if (purpose === "totp_setup" && user.is_2fa_enabled) {
      return { status: "ALREADY_ENABLED" };
    }

    if (purpose === "totp_setup" && (!user.totp_pending_secret_enc ||
        !user.totp_pending_expires_at || new Date(user.totp_pending_expires_at) <= new Date())) {
      return { status: "SETUP_EXPIRED" };
    }

    const secretEnc = purpose === "totp_setup" ? user.totp_pending_secret_enc : user.totp_secret_enc;
    const secret = secretEnc
      ? decryptSecret(secretEnc, user.id)
      : user.totp_secret;
    const delta = secret ? authenticator.checkDelta(token, secret) : null;
    if (delta === null) {
      const attempts = Number(user.totp_attempts || 0) + 1;
      const locked = attempts >= TOTP_MAX_ATTEMPTS;
      await tx`
        UPDATE "Users"
        SET totp_attempts = ${attempts},
            totp_locked_until = CASE WHEN ${locked}
              THEN NOW() + (${TOTP_LOCK_SECONDS} * INTERVAL '1 second')
              ELSE NULL END
        WHERE id = ${user.id}
      `;
      if (locked) {
        const recipients = new Set([user.email, user.is_recovery_email_verified ? user.recovery_email : null]
          .filter(Boolean).map(value => value.trim().toLowerCase()));
        for (const recipient of recipients) {
          await tx`INSERT INTO "SecurityNotifications" (recipient, event) VALUES (${recipient}, 'authenticator_locked')`;
        }
      }
      return { status: locked ? "LOCKED" : "INVALID", remaining: TOTP_MAX_ATTEMPTS - attempts };
    }

    const verifiedStep = Math.floor(Date.now() / 1000 / TOTP_STEP_SECONDS) + delta;
    if (user.totp_last_verified_step !== null && user.totp_last_verified_step !== undefined &&
        verifiedStep <= Number(user.totp_last_verified_step)) {
      return { status: "REPLAY" };
    }

    await tx`
      UPDATE "Users"
      SET totp_last_verified_step = ${verifiedStep},
          totp_attempts = 0,
          totp_locked_until = NULL
      WHERE id = ${user.id}
    `;
    const value = onVerified ? await onVerified(tx, user) : undefined;
    return { status: "SUCCESS", userId: user.id, organizationId: user.organization_id, value };
  });

  if (result.status === "NOT_FOUND") throw new ApiError(404, "User not found");
  if (result.status === "LOCKED") throw new ApiError(403, "Too many authenticator attempts. Wait five minutes and try again.");
  if (result.status === "NOT_ENABLED") throw new ApiError(401, "Authenticator is not enabled for this account");
  if (result.status === "ALREADY_ENABLED") throw new ApiError(409, "Authenticator is already enabled");
  if (result.status === "SETUP_EXPIRED") throw new ApiError(401, "Authenticator setup expired. Start setup again.");
  if (result.status === "REPLAY") throw new ApiError(409, "Authenticator code has already been used");
  if (result.status === "INVALID") throw new ApiError(401, `Invalid authenticator code. ${result.remaining} attempt(s) remaining.`);
  return { userId: result.userId, organizationId: result.organizationId, value: result.value, verified: true };
};
