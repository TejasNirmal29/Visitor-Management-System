import {
  generateToken,
  getPlanDetailsService,
  requirePlanFeature,
} from "../services/token.service.js";
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import jwt from "jsonwebtoken";
// import redisClient from '../config/redis.js'
import { auditService } from "../services/audit.service.js";
import { logSafeError } from "../utils/safeLogger.js";

import {
  userExistbyemailService,
  registerUserService,
  loginUserService,
  getMeService,
  changePasswordService,
  updateMeService,
  verifySetupService,
  setupAuthenticatorService,
  cancelAuthenticatorSetupService,
  disableMFAService,
  resetPasswordService,
  setAuthenticationWaysService,
} from "../services/auth.service.js";
import { sendEmail, sendPasswordResetLinkEmail, sendVerificationCodeEmail } from "../utils/mailer.js";
import { error } from "console";
import {
  issueEmailOtp,
  releaseUndeliveredEmailOtp,
  consumeEmailOtp,
  verifyAuthenticatorOtp,
  generateEmailOtp,
  generatePasswordResetToken,
} from "../services/emailOtp.service.js";
import {
  issueTotpLoginChallenge,
  verifyTotpLoginChallenge,
} from "../services/totpLoginChallenge.service.js";
import {
  createEmailLoginChallenge,
  verifyEmailLoginChallenge,
} from "../utils/emailLoginChallenge.js";
import {
  disconnectSessionSockets,
  disconnectUserSockets,
} from "../sockets/sessionRegistry.js";
import { encryptSecret } from "../utils/cryptoSecrets.js";
import { authenticator } from "@otplib/preset-default";
import QRCode from "qrcode";
import { randomUUID } from "node:crypto";

const authCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/",
  maxAge: 24 * 60 * 60 * 1000,
};

const setAuthCookie = async (res, user, req, sessionId = randomUUID()) => {
  const expiresAt = new Date(Date.now() + authCookieOptions.maxAge);
  await sql`
      INSERT INTO "AuthSessions" (id, user_id, session_version, user_agent, ip_address, expires_at)
      VALUES (${sessionId}::uuid, ${user.id}, ${Number(user.session_version ?? 0)}, ${req.get("user-agent") ?? null}, ${req.ip ?? null}, ${expiresAt})
      ON CONFLICT (id) DO UPDATE SET
        session_version = EXCLUDED.session_version,
        user_agent = EXCLUDED.user_agent,
        ip_address = EXCLUDED.ip_address,
        last_seen_at = now(),
        expires_at = EXCLUDED.expires_at,
        revoked_at = NULL
    `;
  const token = generateToken(
    user.id,
    user.email,
    user.role,
    user.session_version,
    sessionId,
  );
  res.cookie("token", token, authCookieOptions);
  return sessionId;
};

const getMe = asyncHandler(async (req, res) => {
  // const responseData = await buildUserResponse(req.user)
  const user = await getMeService(req.user.id);
  // removed getMe debug log

  sendResponse(res, 200, user[0], "");
});

const updateMe = asyncHandler(async (req, res) => {
  const profile = await updateMeService(req.body, req.user, req.ip);

  if (profile) {
    const audit_data = {
      ip: req.ip,
      action: "update_profile",
      audit_record: {
        updated_by: {
          email: req.user.email,
          name: `${req.user.first_name} ${req.user.last_name}`,
          phone: req.user.phone,
        },
        ...profile,
        message: "Data is updated successfully",
      },
    };

    await auditService(audit_data, req.user.organization_id);
    sendResponse(res, 200, profile, "Data is updated successfully");
  } else {
    const audit_data = {
      ip: req.ip,
      action: "failed_update_profile",
      audit_record: {
        updated_by: {
          email: req.user.email,
          name: `${req.user.first_name} ${req.user.last_name}`,
          phone: req.user.phone,
        },
        ...req.body,
        error: "Bad request",
      },
    };
    await auditService(audit_data, req.user.organization_id);
    throw new ApiError(400, "Bad request");
  }
});

const registerUser = asyncHandler(async (req, res) => {
  const { email } = req.body;

  const userExists = await userExistbyemailService(email);
  if (userExists.length) {
    throw new ApiError(409, "Email already in use");
  }

  // Platform create-admin always creates a super_admin — never trust client role.
  let user;
  try {
    user = await registerUserService({
      ...req.body,
      role: "super_admin",
      birth_date: req.body.birth_date || null,
      phone: req.body.phone || null,
    });
  } catch (error) {
    if (error?.code === "23505")
      throw new ApiError(409, "That email or phone number is already in use");
    throw error;
  }

  sendResponse(res, 201, user, "Platform admin registered successfully");
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // VALIDATE PASSWORD
  const user = await loginUserService(email, password, req.ip);

  if (!user) {
    const audit_data = {
      ip: req.ip,
      action: "signin_failed",
      audit_record: {
        email: email,
        error: "Invalid credentials",
      },
    };

    await auditService(audit_data);
    throw new ApiError(401, "Invalid credentials");
  }

  if (user.is_2fa_enabled) {
    const loginToken = await issueTotpLoginChallenge(user);
    return sendResponse(
      res,
      200,
      { requires2FA: true, loginToken },
      "Enter your authenticator code",
    );
  }

  if (user.is_otp_authentication_email) {
    const loginToken = createEmailLoginChallenge(user);
    const otp = generateEmailOtp();
    const otpIssue = await issueEmailOtp(
      user.email,
      otp,
      user.organization_id,
      "email_login",
    );
    const emailResult = await sendVerificationCodeEmail({
      to: user.email,
      code: otp,
      purpose: "email_login",
    });
    if (!emailResult.success) {
      await releaseUndeliveredEmailOtp(otpIssue);
      throw new ApiError(
        503,
        "Could not send a sign-in code. Please try again.",
      );
    }
    return sendResponse(
      res,
      200,
      { otpRequired: true, email: user.email, loginToken },
      "Verification code sent",
    );
  }

  await setAuthCookie(res, user, req);
  const profile = await getMeService(user.id);
  const userProfile = {
    ...profile[0],
    is_first_login: Boolean(user?.is_first_login),
  };
  await auditService(
    {
      ip: req.ip,
      action: "signin",
      audit_record: {
        email: user.email,
        name: `${user.first_name} ${user.last_name}`,
        message: "Sign-in successful",
      },
    },
    user.organization_id,
  );
  sendResponse(res, 200, userProfile, `Welcome back, ${userProfile.first_name}`);
});

const logoutUser = asyncHandler(async (req, res) => {
  await sql`
      UPDATE "AuthSessions" SET revoked_at = now()
      WHERE id = ${req.user.session_id}::uuid AND user_id = ${req.user.id} AND revoked_at IS NULL
    `;
  disconnectSessionSockets(req.user.id, req.user.session_id);
  res.clearCookie("token", {
    httpOnly: authCookieOptions.httpOnly,
    secure: authCookieOptions.secure,
    sameSite: authCookieOptions.sameSite,
    path: "/",
  });

  const audit_data = {
    ip: req.ip,
    action: "logout",
    audit_record: {
      updated_by: {
        email: req.user.email,
        name: `${req.user.first_name} ${req.user.last_name}`,
        phone: req.user.phone,
      },
      message: "User logged out successfully",
    },
  };

  await auditService(audit_data, req.user.organization_id);

  sendResponse(res, 200, {}, "User logged out successfully");
});

const revokeSessions = asyncHandler(async (req, res) => {
  const [account] =
    await sql`SELECT password, is_2fa_enabled FROM "Users" WHERE id = ${req.user.id} AND is_active = true`;
  if (
    !account ||
    !(await bcrypt.compare(String(req.body.password ?? ""), account.password))
  ) {
    throw new ApiError(401, "Password verification failed");
  }
  let nextVersion;
  if (account.is_2fa_enabled) {
    if (!/^\d{6}$/.test(String(req.body.otp ?? "")))
      throw new ApiError(
        400,
        "Enter a current authenticator code to revoke sessions",
      );
    const verified = await verifyAuthenticatorOtp(
      req.user.id,
      req.body.otp,
      "totp_revoke",
      async (tx, user) => {
        const [updated] =
          await tx`UPDATE "Users" SET session_version = session_version + 1 WHERE id = ${user.id} RETURNING session_version`;
        await tx`UPDATE "AuthSessions" SET revoked_at = now() WHERE user_id = ${user.id} AND id <> ${req.user.session_id}::uuid AND revoked_at IS NULL`;
        await tx`UPDATE "AuthSessions" SET session_version = ${Number(updated.session_version)}, last_seen_at = now(), expires_at = now() + interval '24 hours' WHERE id = ${req.user.session_id}::uuid AND user_id = ${user.id}`;
        return Number(updated.session_version);
      },
    );
    nextVersion = verified.value;
  } else {
    nextVersion = await sql.begin(async (tx) => {
      const [updated] =
        await tx`UPDATE "Users" SET session_version = session_version + 1 WHERE id = ${req.user.id} RETURNING session_version`;
      await tx`UPDATE "AuthSessions" SET revoked_at = now() WHERE user_id = ${req.user.id} AND id <> ${req.user.session_id}::uuid AND revoked_at IS NULL`;
      await tx`UPDATE "AuthSessions" SET session_version = ${Number(updated.session_version)}, last_seen_at = now(), expires_at = now() + interval '24 hours' WHERE id = ${req.user.session_id}::uuid AND user_id = ${req.user.id}`;
      return Number(updated.session_version);
    });
  }
  await setAuthCookie(
    res,
    { ...req.user, session_version: nextVersion },
    req,
    req.user.session_id,
  );
  disconnectUserSockets(req.user.id);
  await auditService(
    {
      ip: req.ip,
      action: "sessions_revoked",
      audit_record: {
        user_id: req.user.id,
        message: "Existing sessions revoked after recent password verification",
      },
    },
    req.user.organization_id,
  );
  sendResponse(res, 200, {}, "Other sessions have been revoked");
});

const listSessions = asyncHandler(async (req, res) => {
  const sessions = await sql`
      SELECT id, user_agent, host(ip_address) AS ip_address, created_at, last_seen_at, expires_at,
             id = ${req.user.session_id}::uuid AS is_current
      FROM "AuthSessions"
      WHERE user_id = ${req.user.id} AND revoked_at IS NULL AND expires_at > now()
        AND session_version = ${Number(req.user.session_version ?? 0)}
      ORDER BY is_current DESC, last_seen_at DESC
    `;
  sendResponse(res, 200, { sessions }, "Active device sessions loaded");
});

const revokeDeviceSession = asyncHandler(async (req, res) => {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      req.params.sessionId,
    )
  ) {
    throw new ApiError(400, "Invalid device session");
  }
  const [revoked] = await sql`
      UPDATE "AuthSessions" SET revoked_at = now()
      WHERE id = ${req.params.sessionId}::uuid AND user_id = ${req.user.id}
        AND revoked_at IS NULL AND expires_at > now()
      RETURNING id
    `;
  if (!revoked) throw new ApiError(404, "Active device session not found");
  disconnectSessionSockets(req.user.id, revoked.id);
  const isCurrent = revoked.id === req.user.session_id;
  if (isCurrent) {
    res.clearCookie("token", {
      httpOnly: authCookieOptions.httpOnly,
      secure: authCookieOptions.secure,
      sameSite: authCookieOptions.sameSite,
      path: "/",
    });
  }
  sendResponse(
    res,
    200,
    { current_session_revoked: isCurrent },
    isCurrent ? "This device has been signed out" : "Device signed out",
  );
});

const logoutAllDevices = asyncHandler(async (req, res) => {
  const [account] =
    await sql`SELECT password, is_2fa_enabled FROM "Users" WHERE id = ${req.user.id} AND is_active = true`;
  if (
    !account ||
    !(await bcrypt.compare(String(req.body.password ?? ""), account.password))
  ) {
    throw new ApiError(401, "Password verification failed");
  }
  const revokeAll = async (tx) => {
    const [updated] =
      await tx`UPDATE "Users" SET session_version = session_version + 1 WHERE id = ${req.user.id} RETURNING session_version`;
    await tx`UPDATE "AuthSessions" SET revoked_at = now() WHERE user_id = ${req.user.id} AND revoked_at IS NULL`;
    return Number(updated.session_version);
  };
  if (account.is_2fa_enabled) {
    if (!/^\d{6}$/.test(String(req.body.otp ?? "")))
      throw new ApiError(
        400,
        "Enter a current authenticator code to sign out all devices",
      );
    await verifyAuthenticatorOtp(
      req.user.id,
      req.body.otp,
      "totp_revoke_all_devices",
      revokeAll,
    );
  } else {
    await sql.begin(revokeAll);
  }
  disconnectUserSockets(req.user.id);
  res.clearCookie("token", {
    httpOnly: authCookieOptions.httpOnly,
    secure: authCookieOptions.secure,
    sameSite: authCookieOptions.sameSite,
    path: "/",
  });
  await auditService(
    {
      ip: req.ip,
      action: "sessions_revoked",
      audit_record: {
        user_id: req.user.id,
        message:
          "All device sessions were signed out after recent password verification",
      },
    },
    req.user.organization_id,
  );
  sendResponse(res, 200, {}, "All devices have been signed out");
});

const changePassword = asyncHandler(async (req, res) => {
  const user = await changePasswordService(req.body, req.user, req.ip);
  if (user) {
    disconnectUserSockets(req.user.id);
    if (user[0]?.session_version !== undefined) {
      await setAuthCookie(
        res,
        { ...req.user, session_version: user[0].session_version },
        req,
        req.user.session_id,
      );
    }
    const audit_data = {
      ip: req.ip,
      action: "change_password",
      audit_record: {
        updated_by: {
          email: req.user.email,
          name: `${req.user.first_name} ${req.user.last_name}`,
          phone: req.user.phone,
        },
        ...user,
        message: "Password Change",
      },
    };

    await auditService(audit_data, req.user.organization_id);
    sendResponse(res, 200, user, "Password Change");
  } else {
    const audit_data = {
      ip: req.ip,
      action: "change_password_failed",
      audit_record: {
        updated_by: {
          email: req.user.email,
          name: `${req.user.first_name} ${req.user.last_name}`,
          phone: req.user.phone,
        },
        ...user,
        message: "Bad requests",
      },
    };
    await auditService(audit_data, req.user.organization_id);
    throw new ApiError(400, "Bad request");
  }
});

const sendOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email ?? "")
    .trim()
    .toLowerCase();
  const isPasswordReset = req.body.type === "reset";
  let user;

  if (isPasswordReset) {
    // Avoid account enumeration in the recovery request. The same generic
    // response is returned whether an eligible account exists or not.
    const matches = await sql`
        SELECT id, email, organization_id
        FROM "Users"
        WHERE LOWER(BTRIM(email)) = ${email} AND is_active = true
        LIMIT 2
      `;
    if (matches.length === 1) [user] = matches;
  } else {
    // Email login codes may only be issued using proof returned after a
    // successful password check. A TOTP-enabled account never receives this
    // alternative challenge; its password flow requires TOTP instead.
    const challenge = verifyEmailLoginChallenge(req.body.loginToken, email);
    [user] = await sql`
        SELECT u.id, u.email, u.organization_id,
               u.is_otp_authentication_email, u.is_2fa_enabled,
               o.is_active AS organization_is_active,
               p.is_active AS plan_is_active
        FROM "Users" u
        LEFT JOIN "Organizations" o ON o.id = u.organization_id
        LEFT JOIN "Plans" p ON p.id = o.plan_id
        WHERE u.id = ${challenge.userId}
          AND LOWER(BTRIM(u.email)) = ${challenge.email}
          AND u.is_active = true
      `;
    if (
      !user ||
      !user.is_otp_authentication_email ||
      user.is_2fa_enabled ||
      (user.organization_id &&
        (!user.organization_is_active || !user.plan_is_active))
    ) {
      throw new ApiError(
        401,
        "Sign-in verification could not be completed. Please sign in again.",
      );
    }
  }

  if (user && isPasswordReset) {
    const token = generatePasswordResetToken();
    let tokenIssue;
    try {
      tokenIssue = await issueEmailOtp(
        user.email,
        token,
        user.organization_id,
        "password_reset_link",
      );
      const emailResult = await sendPasswordResetLinkEmail({ to: user.email, token });
      if (!emailResult.success) await releaseUndeliveredEmailOtp(tokenIssue);
    } catch (error) {
      // Keep the response indistinguishable for unknown accounts and delivery throttles.
      if (error?.statusCode !== 429) {
        logSafeError("password_reset_link_request_failed", error, { operation: "send_password_reset_link" });
      }
    }
  } else if (user) {
    const otp = generateEmailOtp();
    const otpIssue = await issueEmailOtp(user.email, otp, user.organization_id, "email_login");
    const emailResult = await sendVerificationCodeEmail({ to: user.email, code: otp, purpose: "email_login" });
    if (!emailResult.success) {
      await releaseUndeliveredEmailOtp(otpIssue);
      throw new ApiError(503, "Could not send a sign-in code. Please try again.");
    }
  }

  return sendResponse(
    res,
    200,
    [],
    isPasswordReset
      ? "If an active account uses this email, a password reset link will be sent."
      : "Verification code sent",
  );
});

export const reauthenticateForMfaSetup = asyncHandler(async (req, res) => {
  if (!req.body.password || typeof req.body.password !== "string") {
    throw new ApiError(401, "Password verification failed");
  }
  const [account] =
    await sql`SELECT password, session_version, is_2fa_enabled FROM "Users" WHERE id = ${req.user.id} AND is_active = true`;
  if (
    !account ||
    !(await bcrypt.compare(String(req.body.password ?? ""), account.password))
  ) {
    throw new ApiError(401, "Password verification failed");
  }
  if (account.is_2fa_enabled)
    throw new ApiError(409, "Authenticator MFA is already enabled");
  const reauthToken = jwt.sign(
    {
      userId: req.user.id,
      sessionVersion: Number(account.session_version ?? 0),
      purpose: "mfa_setup_reauth",
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "5m",
      issuer: "visitmi",
      audience: "visitmi-mfa-setup",
      algorithm: "HS256",
    },
  );
  await auditService(
    {
      ip: req.ip,
      action: "mfa_setup_reauthenticated",
      audit_record: {
        user_id: req.user.id,
        message:
          "Recent password verification succeeded for authenticator enrollment",
      },
    },
    req.user.organization_id,
  );
  res.set("Cache-Control", "no-store");
  sendResponse(res, 200, { reauthToken }, "Reauthentication successful");
});

export const setupAuthenticator = asyncHandler(async (req, res) => {
  let proof;
  try {
    proof = jwt.verify(req.body.reauthToken, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "visitmi",
      audience: "visitmi-mfa-setup",
    });
  } catch {
    throw new ApiError(
      401,
      "Reauthenticate before setting up an authenticator",
    );
  }
  if (
    proof.purpose !== "mfa_setup_reauth" ||
    proof.userId !== req.user.id ||
    Number(proof.sessionVersion ?? -1) !== Number(req.user.session_version ?? 0)
  ) {
    throw new ApiError(
      401,
      "Reauthenticate before setting up an authenticator",
    );
  }
  const secret = authenticator.generateSecret();
  const result = await setupAuthenticatorService(
    req.user.id,
    req.user.email,
    secret,
    encryptSecret(secret, req.user.id),
  );
  await auditService(
    {
      ip: req.ip,
      action: "mfa_setup_started",
      audit_record: {
        user_id: req.user.id,
        message: "Authenticator enrollment started",
      },
    },
    req.user.organization_id,
  );

  res.set("Cache-Control", "no-store");
  sendResponse(res, 200, result, "Scan QR with your authenticator app");
});

export const verifySetup = asyncHandler(async (req, res) => {
  const { otp } = req.body;
  if (!otp || !/^\d{6}$/.test(String(otp).trim())) {
    throw new ApiError(400, "Enter a valid 6-digit authenticator code");
  }

  const enabled = await verifySetupService(req.user.id, otp);
  disconnectUserSockets(req.user.id);
  if (enabled?.sessionVersion !== undefined)
    await setAuthCookie(
      res,
      { ...req.user, session_version: enabled.sessionVersion },
      req,
      req.user.session_id,
    );
  await auditService(
    {
      ip: req.ip,
      action: "mfa_enabled",
      audit_record: {
        user_id: req.user.id,
        message: "Authenticator MFA enabled",
      },
    },
    req.user.organization_id,
  );

  sendResponse(res, 200, {}, "Authenticator enabled successfully");
});

export const cancelAuthenticatorSetup = asyncHandler(async (req, res) => {
  await cancelAuthenticatorSetupService(req.user.id);
  await auditService(
    {
      ip: req.ip,
      action: "mfa_setup_cancelled",
      audit_record: {
        user_id: req.user.id,
        message: "Pending authenticator enrollment cancelled",
      },
    },
    req.user.organization_id,
  );
  sendResponse(res, 200, {}, "Pending authenticator setup cancelled");
});

export const verifyAuthenticator = asyncHandler(async (req, res) => {
  const { loginToken, otp } = req.body;
  const user = await verifyTotpLoginChallenge(loginToken, otp);

  await setAuthCookie(res, user, req);
  const profile = await getMeService(user.id);
  await auditService(
    {
      ip: req.ip,
      action: "signin_mfa",
      audit_record: {
        email: user.email,
        message: "Authenticator sign-in successful",
      },
    },
    user.organization_id,
  );

  sendResponse(
    res,
    200,
    {
      user: profile[0],
    },
    "Login successful",
  );
});

const verifyOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email ?? "")
    .trim()
    .toLowerCase();
  const challenge = verifyEmailLoginChallenge(req.body.loginToken, email);
  const { otp } = req.body;

  const [user] = await sql`
      SELECT u.*,
             o.is_active AS organization_is_active,
             p.is_active AS plan_is_active
      FROM "Users" u
      LEFT JOIN "Organizations" o ON o.id = u.organization_id
      LEFT JOIN "Plans" p ON p.id = o.plan_id
      WHERE u.id = ${challenge.userId}
        AND LOWER(BTRIM(u.email)) = ${challenge.email}
        AND u.is_active = true
    `;

  if (!user) {
    throw new ApiError(
      401,
      "Sign-in verification could not be completed. Please sign in again.",
    );
  }
  if (
    Number(challenge.sessionVersion ?? 0) !== Number(user.session_version ?? 0)
  ) {
    throw new ApiError(
      401,
      "Sign-in verification could not be completed. Please sign in again.",
    );
  }

  if (
    !user.is_otp_authentication_email ||
    user.is_2fa_enabled ||
    (user.organization_id &&
      (!user.organization_is_active || !user.plan_is_active))
  ) {
    throw new ApiError(
      401,
      "Sign-in verification could not be completed. Please sign in again.",
    );
  }

  // VERIFY OTP
  const verifiedOtp = await consumeEmailOtp(
    email,
    otp,
    user.organization_id ?? null,
    "email_login",
  );
  if (!verifiedOtp) {
    throw new ApiError(401, "OTP is invalid or expired");
  }

  const isFirstLogin = !user.last_login;
  await sql`
    UPDATE "Users"
    SET "last_login" = NOW()
    WHERE "id" = ${user.id}
  `;

  await setAuthCookie(res, user, req);

  const profile = await getMeService(user.id);
  const userProfile = {
    ...profile[0],
    is_first_login: Boolean(isFirstLogin),
  };

  await auditService(
    {
      ip: req.ip,
      action: "signin",
      audit_record: {
        email: user.email,
        message: "Email OTP sign-in successful",
      },
    },
    user.organization_id,
  );

  sendResponse(res, 200, userProfile, `Welcome back, ${userProfile.first_name}`);
});

// const calculateDBStorage = asyncHandler(async (req, res) => {
//     const storage = await calculateDBStorageService()
//     sendResponse(res, 200, storage, "Storage calculated")
// })

const disableMFA = asyncHandler(async (req, res) => {
  const { password, otp } = req.body;
  if (!password || typeof password !== "string") {
    throw new ApiError(401, "Invalid password");
  }
  if (!otp || !/^\d{6}$/.test(String(otp).trim())) {
    throw new ApiError(400, "Enter a valid 6-digit authenticator code");
  }

  const result = await disableMFAService(req.user.id, password, otp);
  disconnectUserSockets(req.user.id);
  if (result?.sessionVersion !== undefined)
    await setAuthCookie(
      res,
      { ...req.user, session_version: result.sessionVersion },
      req,
      req.user.session_id,
    );
  await auditService(
    {
      ip: req.ip,
      action: "mfa_disabled",
      audit_record: {
        user_id: req.user.id,
        message:
          "Authenticator MFA disabled after password and TOTP verification",
      },
    },
    req.user.organization_id,
  );

  sendResponse(res, 200, {}, "Authenticator MFA disabled");
});

const askAuthenticationWays = asyncHandler(async (_req, res) => {
  sendResponse(
    res,
    200,
    {},
    "If the account is eligible, password recovery instructions will be sent.",
  );
});

const resetPassword = asyncHandler(async (req, res) => {
  const reset = await resetPasswordService(req.body);
  if (reset?.user?.id) {
    try {
      disconnectUserSockets(reset.user.id);
    } catch (error) {
      // session_version was incremented transactionally; socket cleanup is best-effort.
      logSafeError("password_reset_socket_revoke_failed", error, { operation: "revoke_password_reset_sockets" });
    }
  }
  try {
    await auditService({
      ip: req.ip,
      action: "change_password",
      audit_record: {
        email: String(reset?.user?.email ?? "").trim().toLowerCase(),
        message: "Password reset completed; existing sessions revoked",
      },
    });
  } catch (error) {
    // A failed audit insert must not make a completed password reset look failed.
    logSafeError("password_reset_audit_failed", error, { operation: "audit_password_reset" });
  }
  sendResponse(res, 200, reset, "Password reset successfully");
});

const setAuthenticationWays = asyncHandler(async (req, res) => {
  const { user_id } = req.params;
  if (user_id !== req.user.id)
    throw new ApiError(
      403,
      "You can only update your own authentication settings",
    );
  if (req.body.is_2fa_enabled !== undefined) {
    throw new ApiError(
      400,
      "Use authenticator setup or disable to change authenticator MFA",
    );
  }
  if (
    req.body.is_otp_authentication_email === true &&
    req.user.organization_id
  ) {
    const plan = await getPlanDetailsService(req.user.organization_id);
    requirePlanFeature(plan, "mfa_security");
  }
  const updatedUser = await setAuthenticationWaysService(req.body, user_id);

  // Empty request: no response and no database update
  if (!updatedUser) {
    return;
  }
  sendResponse(
    res,
    201,
    updatedUser,
    "Authentication settings updated successfully",
  );
});

export {
  getMe,
  registerUser,
  loginUser,
  logoutUser,
  revokeSessions,
  listSessions,
  revokeDeviceSession,
  logoutAllDevices,
  changePassword,
  updateMe,
  sendOtp,
  verifyOtp,
  disableMFA,
  askAuthenticationWays,
  resetPassword,
  setAuthenticationWays,
};
