import crypto from "node:crypto";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { verifyAuthenticatorOtp } from "./emailOtp.service.js";

const PURPOSE = "totp_login";
const TTL_SECONDS = 5 * 60;
const CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const invalidChallenge = () => new ApiError(401, "Sign-in challenge is invalid or expired. Please sign in again.");
const hashChallengeId = (challengeId) => crypto.createHash("sha256").update(challengeId).digest("hex");

/** Issue an opaque random challenge; only its SHA-256 digest is persisted. */
export const issueTotpLoginChallenge = async (user) => {
  const challengeId = crypto.randomBytes(32).toString("base64url");
  const challengeHash = hashChallengeId(challengeId);

  await sql.begin(async (tx) => {
    await tx`
      DELETE FROM public."TotpLoginChallenges"
      WHERE expires_at <= NOW()
         OR consumed_at < NOW() - INTERVAL '1 day'
    `;
    await tx`
      INSERT INTO public."TotpLoginChallenges"
        (challenge_hash, user_id, purpose, session_version, expires_at)
      VALUES
        (${challengeHash}, ${user.id}, ${PURPOSE}, ${Number(user.session_version ?? 0)},
         NOW() + (${TTL_SECONDS} * INTERVAL '1 second'))
    `;
  });

  return challengeId;
};

/** Verify password-issued challenge and TOTP, consuming the challenge atomically. */
export const verifyTotpLoginChallenge = async (challengeId, otp) => {
  if (typeof challengeId !== "string" || !CHALLENGE_PATTERN.test(challengeId)) {
    throw invalidChallenge();
  }

  const challengeHash = hashChallengeId(challengeId);
  const [challenge] = await sql`
    SELECT user_id, purpose, session_version
    FROM public."TotpLoginChallenges"
    WHERE challenge_hash = ${challengeHash}
      AND purpose = ${PURPOSE}
      AND consumed_at IS NULL
      AND expires_at > NOW()
  `;
  if (!challenge) throw invalidChallenge();

  const [user] = await sql`
    SELECT u.*,
           o.is_active AS organization_is_active,
           p.is_active AS plan_is_active
    FROM "Users" u
    LEFT JOIN "Organizations" o ON o.id = u.organization_id
    LEFT JOIN "Plans" p ON p.id = o.plan_id
    WHERE u.id = ${challenge.user_id} AND u.is_active = true
  `;
  if (!user) throw invalidChallenge();
  if (user.organization_id && (!user.organization_is_active || !user.plan_is_active)) {
    throw new ApiError(403, "Account or organization access is unavailable");
  }
  if (Number(user.session_version ?? 0) !== Number(challenge.session_version)) {
    throw invalidChallenge();
  }

  await verifyAuthenticatorOtp(user.id, otp, PURPOSE, async (tx, lockedUser) => {
    if (Number(lockedUser.session_version ?? 0) !== Number(challenge.session_version)) {
      throw invalidChallenge();
    }
    const [consumed] = await tx`
      UPDATE public."TotpLoginChallenges"
      SET consumed_at = NOW()
      WHERE challenge_hash = ${challengeHash}
        AND user_id = ${lockedUser.id}
        AND purpose = ${PURPOSE}
        AND session_version = ${Number(lockedUser.session_version ?? 0)}
        AND consumed_at IS NULL
        AND expires_at > NOW()
      RETURNING challenge_hash
    `;
    if (!consumed) throw invalidChallenge();
  });

  return user;
};
