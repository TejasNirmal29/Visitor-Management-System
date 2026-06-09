import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { globalErrorHandler } from "./middlewares/globalErrorHandler.js";
import authRoute from "./routers/authRoutes.js";
import visitorRoutes from "./routers/visitorRoutes.js";
import employeeRoutes from "./routers/employeeRoutes.js";
import dashboardRoutes from "./routers/dashboardRoutes.js";
import receptionistRoutes from "./routers/receptionistRoutes.js";
import appointmentRoutes from "./routers/appointmentRoutes.js";
import analyticsRoutes from "./routers/analyticsRoutes.js";
import superAdminsRoutes from "./routers/superAdminsRoutes.js";
import { getAllowedOrigins } from "./config/runtimeUrls.js";
import { oauth2Client } from "./config/googleCalender.js";
import sql from "./db/database.js";
import path from "path";

// ─── Constants ────────────────────────────────────────────────────────────────

const IS_PRODUCTION = process.env.NODE_ENV === "production";
const FRONTEND_URL = process.env.APP_URL;

// ─── App ──────────────────────────────────────────────────────────────────────

const app = express();

// ─── Core Middleware ──────────────────────────────────────────────────────────

app.set("trust proxy", 1);

app.use(
  cors({
    origin: getAllowedOrigins(),
    credentials: true,
  }),
);

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later." },
  }),
);

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(express.static("public"));
app.use(cookieParser());
app.set('trust proxy', true);
app.use('/uploads', express.static('uploads'));

app.use(
    "/export",
    express.static(
        path.join(process.cwd(), "static", "export")
    )
);

// Uploads served by nginx in production
if (!IS_PRODUCTION) {
  app.use("/uploads", express.static("uploads"));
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

// ─── API Routes ───────────────────────────────────────────────────────────────

app.use("/api/v1/auth", authRoute);
app.use("/api/v1/visitors", visitorRoutes);
app.use("/api/v1/employee", employeeRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/appointments", appointmentRoutes);
app.use("/api/v1/receptionist", receptionistRoutes);
app.use("/api/v1/super-admin", superAdminsRoutes);
app.use("/api/v1/analytics", analyticsRoutes);

// ─── Google OAuth ─────────────────────────────────────────────────────────────

// Initiate OAuth flow
app.get("/api/v1/auth/google", (req, res) => {
  const { email, redirect } = req.query;

  if (!email || typeof email !== "string" || !email.includes("@")) {
    return res.status(400).json({ error: "Valid email is required." });
  }

  // Only allow relative paths to prevent open redirect attacks
  const safePath =
    typeof redirect === "string" && redirect.startsWith("/") ? redirect : "/";

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/calendar"],
    prompt: "consent",
    state: JSON.stringify({ email, redirect: safePath }),
  });

  res.redirect(authUrl);
});

// OAuth callback
app.get("/api/v1/auth/google/callback", async (req, res) => {
  let status = "failed";
  let redirectPath = "";

  try {
    const { code, state } = req.query;

    if (!code || !state) {
      return res.redirect(`${FRONTEND_URL}?status=failed`);
    }

    // Parse and validate state
    let parsedState;
    try {
      parsedState = JSON.parse(state);
      if (!parsedState?.email || !parsedState.email.includes("@")) {
        throw new Error("Invalid state");
      }
    } catch {
      return res.redirect(`${FRONTEND_URL}?status=failed`);
    }

    const { email } = parsedState;

    // Only allow relative paths to prevent open redirect
    redirectPath =
      typeof parsedState.redirect === "string" &&
      parsedState.redirect.startsWith("/")
        ? parsedState.redirect
        : "";

    // Exchange code for tokens
    const { tokens } = await oauth2Client.getToken(code);

    if (!tokens?.access_token) {
      throw new Error("No access token returned from Google");
    }

    // Find user
    const [user] = await sql`
      SELECT id FROM "Users" WHERE email = ${email}
    `;

    if (!user) {
      throw new Error(`User not found: ${email}`);
    }

    // Persist tokens — preserve existing refresh token if Google omits it
    await sql`
      UPDATE "Users"
      SET
        google_access_token       = ${tokens.access_token},
        google_token_expiry       = ${tokens.expiry_date},
        google_calendar_connected = true,
        google_refresh_token      = COALESCE(
          ${tokens.refresh_token ?? null},
          google_refresh_token
        )
      WHERE id = ${user.id}
    `;

    status = "success";
  } catch (err) {
    console.error("OAuth callback error:", err.message);
    status = "failed";
  } finally {
    res.redirect(`${FRONTEND_URL}${redirectPath}?status=${status}`);
  }
});

// ─── Dev Only ─────────────────────────────────────────────────────────────────

if (!IS_PRODUCTION) {
  app.get("/test", (req, res) => {
    res.json({
      ip: req.ip,
      userAgent: req.get("User-Agent"),
    });
  });
}

// ─── Global Error Handler ─────────────────────────────────────────────────────

app.use(globalErrorHandler);

export default app;
