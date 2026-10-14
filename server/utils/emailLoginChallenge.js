import jwt from "jsonwebtoken";
import ApiError from "./ApiError.js";

const ISSUER = "visitmi";
const AUDIENCE = "visitmi-email-login";
const normalizeEmail = (email) => String(email ?? "").trim().toLowerCase();

export const createEmailLoginChallenge = (user) => jwt.sign(
  {
    userId: user.id,
    email: normalizeEmail(user.email),
    organizationId: user.organization_id ?? null,
    sessionVersion: Number(user.session_version ?? 0),
    purpose: "email_login",
  },
  process.env.JWT_SECRET,
  {
    algorithm: "HS256",
    expiresIn: "5m",
    issuer: ISSUER,
    audience: AUDIENCE,
  },
);

/** Validate the proof issued only after password verification. */
export const verifyEmailLoginChallenge = (token, email) => {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (
      payload.purpose !== "email_login" ||
      !payload.userId ||
      normalizeEmail(payload.email) !== normalizeEmail(email)
    ) {
      throw new Error("Invalid email login challenge");
    }
    return payload;
  } catch {
    throw new ApiError(401, "Sign-in verification could not be completed. Please sign in again.");
  }
};
