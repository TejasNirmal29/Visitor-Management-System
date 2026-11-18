import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { randomBytes } from "node:crypto";
import { google } from "googleapis";
import { globalErrorHandler } from "./middlewares/globalErrorHandler.js";
import authRoute from "./routers/authRoutes.js";
import feedbackRoutes from "./routers/feedbackRoutes.js";
import visitorRoutes from "./routers/visitorRoutes.js";
import employeeRoutes from "./routers/employeeRoutes.js";
import notificationRoutes from "./routers/notificationRoutes.js";
import dashboardRoutes from "./routers/dashboardRoutes.js";
import receptionistRoutes from "./routers/receptionistRoutes.js";
import appointmentRoutes from "./routers/appointmentRoutes.js";
import analyticsRoutes from "./routers/analyticsRoutes.js";
import superAdminsRoutes from "./routers/superAdminsRoutes.js";
import org_superAdminRoutes from "./routers/org_superAdminRoutes.js"
import { getAllowedOrigins } from "./config/runtimeUrls.js";
import { createOAuth2Client, oauth2Client } from "./config/googleCalender.js";
import { protect } from "./middlewares/authmiddleware.js";
import { authorize } from "./middlewares/authoriseRoleMiddleware.js";
import { createCsrfProtection } from "./middlewares/csrfProtection.js";
import { getVisitorPhoto, getVisitorDocument } from "./contollers/visitorController.js";
import sql from "./db/database.js";
import path from "path";
import { encryptSecret } from "./utils/cryptoSecrets.js";
import { logSafeError } from "./utils/safeLogger.js";
import { razorpaySubscriptionWebhook } from "./contollers/saasSignup.controller.js";

// ─── Constants ────────────────────────────────────────────────────────────────

const IS_PRODUCTION = process.env.NODE_ENV === "production";
const FRONTEND_URL = process.env.APP_URL;

// ─── App ──────────────────────────────────────────────────────────────────────

const app = express();

// ─── Core Middleware ──────────────────────────────────────────────────────────

app.set("trust proxy", 1);

app.use(cors({ origin: getAllowedOrigins(), credentials: true }));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    // Local development uses several authenticated API calls per page load
    // and often shares one IP across multiple open browser tabs.
    max: IS_PRODUCTION ? 300 : 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later." },
  }),
);

app.use(express.json({
  limit: "16kb",
  verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); },
}));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(express.static("public"));
app.use(cookieParser());
// Browser mutations authenticated by the VisitMI cookie must originate from
// an explicitly trusted frontend origin. This protects cookie-authenticated
// APIs without changing the public visitor/approval form workflows.
app.use(createCsrfProtection(getAllowedOrigins()));

// Static file serving
app.use("/export", express.static(path.join(process.cwd(), "data", "export")));

// Visitor photos contain personal data and are checked against the requesting
// user's organization before the file is returned.
app.get("/uploads/visitor_photos/:filename", protect, authorize("admin", "user", "receptionist"), getVisitorPhoto);
app.get("/uploads/visitor_documents/:filename", protect, authorize("admin", "user", "receptionist"), getVisitorDocument);

// Uploads served by nginx in production
if (!IS_PRODUCTION) {
  app.use("/uploads", express.static("uploads", { dotfiles: "deny", index: false }));
}

// ─── Health Checks ────────────────────────────────────────────────────────────

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "OK" });
});

app.get("/api/v1/health", async (_req, res) => {
  try {
    await sql`SELECT 1`;
    res.status(200).json({ status: "OK" });
  } catch {
    res.status(503).json({ status: "DB unavailable" });
  }
});

app.post("/api/v1/webhooks/razorpay", razorpaySubscriptionWebhook);

// ─── API Routes ───────────────────────────────────────────────────────────────

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many verification codes requested. Try again later." },
});
const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many verification attempts. Try again later." },
});
const visitorCheckInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many check-in attempts. Try again later." },
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Try again later." },
});
const employeeLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many employee lookups. Try again later." },
});
const receptionistLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many receptionist lookups. Try again later." },
});

app.use("/api/v1/auth/send-otp", otpSendLimiter);
app.use("/api/v1/auth/signin", loginLimiter);
app.use("/api/v1/auth/ask-auth-ways", loginLimiter);
app.use("/api/v1/auth/verify-otp", otpVerifyLimiter);
app.use("/api/v1/auth/otp-verify", otpVerifyLimiter);
app.use("/api/v1/auth/login/verify", otpVerifyLimiter);
app.use("/api/v1/auth/2fa/enable", otpVerifyLimiter);
app.use("/api/v1/auth/mfa/disable", otpVerifyLimiter);
app.use("/api/v1/auth/reset-password", otpVerifyLimiter);
app.use("/api/v1/visitors/send-otp", otpSendLimiter);
app.use("/api/v1/visitors/verify-otp", otpVerifyLimiter);
app.use("/api/v1/visitors/check-in", visitorCheckInLimiter);
app.use("/api/v1/receptionist/visitors/search", receptionistLookupLimiter);
app.use("/api/v1/receptionist/appointments/lookup", receptionistLookupLimiter);
app.use("/api/v1/receptionist/visitors/:visitor_id/otp/send", otpSendLimiter);
app.use("/api/v1/receptionist/appointments/:appointment_id/otp/send", otpSendLimiter);
app.use("/api/v1/receptionist/visitors/:visitor_id/otp/verify", otpVerifyLimiter);
app.use("/api/v1/receptionist/appointments/:appointment_id/otp/verify", otpVerifyLimiter);
app.use("/api/v1/receptionist/visitors/:visitor_id/check-in", visitorCheckInLimiter);
app.use("/api/v1/receptionist/appointments/:appointment_id/check-in", visitorCheckInLimiter);
app.use("/api/v1/employee/send-otp", otpSendLimiter);
app.use("/api/v1/employee/verify-otp", otpVerifyLimiter);
app.use("/api/v1/employee/google-calendar-status", employeeLookupLimiter);
app.use("/api/v1/auth", authRoute);
app.use("/api/v1/feedback", feedbackRoutes);
app.use("/api/v1/visitors", visitorRoutes);
app.use("/api/v1/employee", employeeRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/appointments", appointmentRoutes);
app.use("/api/v1/receptionist", receptionistRoutes);
app.use("/api/v1/super-admin", superAdminsRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/admin", org_superAdminRoutes)

// ─── Google OAuth ─────────────────────────────────────────────────────────────

const googleOAuthStateCookie = "google_oauth_state";
const googleOAuthStateCookieOptions = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: "lax",
  path: "/api/v1/auth/google",
  maxAge: 10 * 60 * 1000,
};

const getSafeFrontendPath = (value) => {
  if (typeof value !== "string" || !FRONTEND_URL) return "/";
  try {
    const frontend = new URL(FRONTEND_URL);
    const target = new URL(value, frontend);
    if (target.origin !== frontend.origin) return "/";
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/";
  }
};

app.get("/api/v1/auth/google", protect, async (req, res) => {
  const { redirect } = req.query;
  if (!req.user.organization_id) {
    return res.status(403).json({ error: "Organization account required." });
  }

  const [calendarUser] = await sql`
    SELECT u.id, u.email, u.role, u.organization_id
    FROM "Users" u
    JOIN "Organizations" o ON o.id = u.organization_id AND o.is_active = true
    JOIN "Plans" p ON p.id = o.plan_id AND p.is_active = true
    WHERE u.id = ${req.user.id}
      AND u.organization_id = ${req.user.organization_id}
      AND u.is_active = true
      AND u.role IN ('admin', 'user', 'employee')
  `;
  if (!calendarUser) {
    return res.status(404).json({ error: "Calendar account not found in your organization." });
  }

  const safePath = getSafeFrontendPath(redirect);
  const nonce = randomBytes(32).toString("base64url");
  const stateCookie = jwt.sign({
    purpose: "google_calendar_oauth",
    userId: calendarUser.id,
    organizationId: calendarUser.organization_id,
    email: calendarUser.email,
    redirect: safePath,
    nonce,
  }, process.env.JWT_SECRET, { expiresIn: "10m" });
  res.cookie(googleOAuthStateCookie, stateCookie, googleOAuthStateCookieOptions);

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["openid", "email", "https://www.googleapis.com/auth/calendar.events"],
    prompt: "consent select_account",
    login_hint: calendarUser.email,
    state: nonce,
  });

  res.redirect(authUrl);
});

app.get("/api/v1/auth/google/callback", async (req, res) => {
  let status = "failed";
  let redirectPath = "/";
  res.clearCookie(googleOAuthStateCookie, googleOAuthStateCookieOptions);

  try {
    const { code, state, error: oauthError } = req.query;
    const stateCookie = req.cookies?.[googleOAuthStateCookie];
    const parsedState = typeof stateCookie === "string"
      ? jwt.verify(stateCookie, process.env.JWT_SECRET)
      : null;
    const validState = typeof state === "string" &&
      parsedState?.purpose === "google_calendar_oauth" &&
      typeof parsedState.nonce === "string" &&
      state === parsedState.nonce;

    if (typeof oauthError === "string") {
      if (validState) {
        redirectPath = getSafeFrontendPath(parsedState.redirect);
      }
      if (validState && oauthError === "access_denied") {
        status = "denied";
        return;
      }
      throw new Error("Google authorization provider returned an error");
    }

    if (!code || typeof code !== "string" || !validState) {
      throw new Error("OAuth state is invalid or expired");
    }

    if (!parsedState.userId || !parsedState.organizationId || !parsedState.email) {
      throw new Error("OAuth state is invalid");
    }
    redirectPath = getSafeFrontendPath(parsedState.redirect);

    const userOAuthClient = createOAuth2Client();
    const { tokens } = await userOAuthClient.getToken(code);

    if (!tokens?.access_token) {
      throw new Error("No access token returned from Google");
    }
    userOAuthClient.setCredentials(tokens);
    const { data: googleAccount } = await google.oauth2({
      version: "v2",
      auth: userOAuthClient,
    }).userinfo.get();
    if (!googleAccount.verified_email ||
        googleAccount.email?.trim().toLowerCase() !== parsedState.email.trim().toLowerCase()) {
      throw new Error("Authorized Google account does not match the selected organization account");
    }

    const [user] = await sql`
      SELECT u.id
      FROM "Users" u
      JOIN "Organizations" o ON o.id = u.organization_id AND o.is_active = true
      JOIN "Plans" p ON p.id = o.plan_id AND p.is_active = true
      WHERE u.id = ${parsedState.userId}
        AND u.organization_id = ${parsedState.organizationId}
        AND LOWER(u.email) = LOWER(${parsedState.email})
        AND u.is_active = true
    `;

    if (!user) {
      throw new Error("Organization account is unavailable");
    }

    const accessTokenEnc = encryptSecret(tokens.access_token, user.id);
    const refreshTokenEnc = tokens.refresh_token
      ? encryptSecret(tokens.refresh_token, user.id)
      : null;

    await sql.begin(async (tx) => {
      await tx`
        UPDATE "Users"
        SET google_access_token = NULL,
            google_access_token_enc = ${accessTokenEnc},
            google_token_expiry = ${tokens.expiry_date},
            google_calendar_connected = true,
            google_refresh_token = NULL,
            google_refresh_token_enc = COALESCE(${refreshTokenEnc}, google_refresh_token_enc)
        WHERE id = ${user.id}
          AND organization_id = ${parsedState.organizationId}
          AND is_active = true
      `;

      await tx`
        UPDATE "Employee"
        SET google_access_token = NULL,
            google_access_token_enc = ${accessTokenEnc},
            google_token_expiry = ${tokens.expiry_date},
            google_calendar_connected = true,
            google_refresh_token = NULL,
            google_refresh_token_enc = COALESCE(${refreshTokenEnc}, google_refresh_token_enc)
        WHERE user_id = ${user.id}
          AND organization_id = ${parsedState.organizationId}
      `;
    });

    status = "success";
  } catch (err) {
    logSafeError("oauth_callback_failed", err, { operation: "oauth_callback" });
    if (!IS_PRODUCTION) {
      console.error("[Google OAuth Callback Error]:", err?.message || err);
    }
    status = "failed";
  } finally {
    if (!FRONTEND_URL) return res.status(500).send("Application URL is not configured");
    const redirectUrl = new URL(getSafeFrontendPath(redirectPath), FRONTEND_URL);
    redirectUrl.searchParams.set("status", status);
    res.redirect(redirectUrl.toString());
  }
});

// ─── Dev Only ─────────────────────────────────────────────────────────────────

if (!IS_PRODUCTION) {
  app.get("/test", (req, res) => {
    res.json({ ip: req.ip, userAgent: req.get("User-Agent") });
  });
}

// ─── Global Error Handler ─────────────────────────────────────────────────────

app.use(globalErrorHandler);

export default app;

