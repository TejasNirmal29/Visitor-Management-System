import jwt from "jsonwebtoken"
import asyncHandler from "../utils/asyncHandler.js"
import sql from "../db/database.js"// your postgres connection
import ApiError from "../utils/ApiError.js";

const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.token;

  if (!token) {
    throw new ApiError(401, "Not Authorized")
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new ApiError(401, "Session is invalid or expired");
  }

  const users = await sql`
        SELECT u."id", u."first_name", u."last_name", u."last_login", u."phone", u."email", u."created_at", u."role", u."organization_id", u."is_active", u.session_version, u.mfa_enrollment_required,
               o.is_active AS organization_is_active, o.subscription_ends_on, o.org_admin_id,
               (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE) AS subscription_expired,
               (
                 u.organization_id IS NOT NULL
                 AND (
                   (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE)
                   OR p.id IS NULL
                   OR p.is_active IS FALSE
                   OR (o.subscription_ends_on IS NULL AND p.is_public IS FALSE)
                   OR EXISTS (
                     SELECT 1 FROM "OrganizationSubscriptions" history
                     WHERE history.organization_id = o.id
                   )
                 )
                 AND NOT EXISTS (
                   SELECT 1 FROM "OrganizationSubscriptions" os
                   WHERE os.organization_id = o.id
                     AND (
                       (os.status IN ('authenticated', 'active', 'pending', 'halted') AND (
                         os.current_end >= now()
                         OR (os.current_end IS NULL
                           AND (o.subscription_ends_on IS NULL OR o.subscription_ends_on >= CURRENT_DATE)
                           AND (os.start_at IS NULL OR os.start_at <= os.created_at + interval '60 seconds'
                             OR os.start_at >= now()
                             OR o.subscription_ends_on >= CURRENT_DATE))
                       ))
                       OR (os.status IN ('cancelled', 'completed', 'expired') AND (
                         os.current_end >= now()
                         OR (os.current_end IS NULL AND o.subscription_ends_on >= CURRENT_DATE)
                       ))
                     )
                 )
               ) AS billing_only,
               p.is_active AS plan_is_active,
               EXISTS (
                 SELECT 1 FROM "AuthSessions" s
                 WHERE s.id = ${decoded.sessionId ?? null}::uuid AND s.user_id = u.id
                   AND s.revoked_at IS NULL AND s.expires_at > now()
                   AND s.session_version = u.session_version
               ) AS session_active,
               branch_admin.branch_id,
               branch_admin.access_role AS branch_access_role,
               branch_admin.name AS branch_name
        FROM "Users" u
        LEFT JOIN "Organizations" o ON o.id = u.organization_id
        LEFT JOIN "Plans" p ON p.id = o.plan_id
        LEFT JOIN LATERAL (
          SELECT bm.branch_id, bm.access_role, b.name FROM "BranchMemberships" bm
          JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id AND b.is_active IS TRUE
          WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
          ORDER BY bm.created_at, bm.branch_id LIMIT 1
        ) branch_admin ON true
        WHERE u."id" = ${decoded.id} AND u."is_active" = true
  `;

  if (!users.length) {
    res.status(401);
    throw new Error('User not found');
  }

  if (Number(decoded.sessionVersion ?? 0) !== Number(users[0].session_version ?? 0)) {
    throw new ApiError(401, "Session has been revoked. Please sign in again.");
  }
  if (!decoded.sessionId || !users[0].session_active) {
    throw new ApiError(401, "This device session has ended. Please sign in again.");
  }

  await sql`
    UPDATE "AuthSessions" SET last_seen_at = now()
    WHERE id = ${decoded.sessionId}::uuid AND user_id = ${decoded.id}
      AND last_seen_at < now() - interval '5 minutes'
  `;

  if (users[0].organization_id && !users[0].organization_is_active) {
    throw new ApiError(403, "Organization access is unavailable");
  }
  const enrollmentRequest = req.baseUrl === "/api/v1/auth" && (
    (req.method === "GET" && req.path === "/me") ||
    (req.method === "POST" && ["/signout", "/2fa/reauthenticate", "/2fa/setup", "/2fa/enable", "/2fa/cancel-setup"].includes(req.path))
  );
  if (users[0].mfa_enrollment_required && !enrollmentRequest) {
    throw new ApiError(403, "Set up your authenticator before accessing your account.");
  }
  const isBillingSetupRequest = users[0].role === "admin" && (
    (req.baseUrl === "/api/v1/auth" && req.method === "GET" && req.path === "/me") ||
    (req.baseUrl === "/api/v1/auth" && req.method === "POST" && req.path === "/signout") ||
    (req.baseUrl === "/api/v1/notifications" && req.method === "GET" && req.path === "/") ||
    (req.baseUrl === "/api/v1/notifications" && req.method === "PATCH" && (
      req.path === "/read-all" || /^\/[0-9a-f-]+\/read$/i.test(req.path)
    )) ||
    (req.baseUrl === "/api/v1/admin" && req.method === "GET" && [
      "/my-organization",
      "/my-organization/billing",
      "/employees",
      "/branches",
    ].includes(req.path)) ||
    (req.baseUrl === "/api/v1/visitors" && req.method === "GET" && req.path === "/admin/departments") ||
    (req.baseUrl === "/api/v1/admin" && req.method === "DELETE" && (
      /^\/delete-emp\/[0-9a-f-]+$/i.test(req.path) ||
      /^\/organization-admins\/[0-9a-f-]+$/i.test(req.path)
    )) ||
    (req.baseUrl === "/api/v1/admin" && req.method === "PATCH" && (
      /^\/organization-admins\/[0-9a-f-]+\/status$/i.test(req.path)
    )) ||
    (req.baseUrl === "/api/v1/admin" && req.method === "PUT" && (
      /^\/branches\/[0-9a-f-]+$/i.test(req.path)
    )) ||
    (req.baseUrl === "/api/v1/admin" && req.method === "POST" && [
      "/my-organization/subscription/cancel",
      "/my-organization/subscription/renew",
      "/my-organization/subscription/start",
      "/my-organization/subscription/start/verify",
      "/my-organization/subscription/renew/verify",
      "/my-organization/billing/payment-method/verify",
    ].includes(req.path))
  );
  if (users[0].billing_only && !isBillingSetupRequest && !(users[0].mfa_enrollment_required && enrollmentRequest)) {
    throw new ApiError(403, "Your organization needs an active subscription. Complete billing setup to continue.");
  }

  req.user = { ...users[0], session_id: decoded.sessionId };
  // if (users[0].user_status !== "active") {
  //   throw new ApiError(403, "Account is inactive");
  // }

  next();

});

const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) return next();

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    // A stale portal cookie should not prevent an otherwise valid
    // OTP-verified public visitor check-in.
    return next();
  }

  const [user] = await sql`
    SELECT u.id, u.first_name, u.last_name, u.last_login, u.phone, u.email,
           u.created_at, u.role, u.organization_id, u.is_active, u.session_version, u.mfa_enrollment_required,
           o.is_active AS organization_is_active, o.subscription_ends_on, o.org_admin_id,
           (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE) AS subscription_expired,
           p.is_active AS plan_is_active,
           EXISTS (
             SELECT 1 FROM "AuthSessions" s
             WHERE s.id = ${decoded.sessionId ?? null}::uuid AND s.user_id = u.id
               AND s.revoked_at IS NULL AND s.expires_at > now()
               AND s.session_version = u.session_version
           ) AS session_active,
           branch_admin.branch_id, branch_admin.access_role AS branch_access_role,
           branch_admin.name AS branch_name
    FROM "Users" u
    LEFT JOIN "Organizations" o ON o.id = u.organization_id
    LEFT JOIN "Plans" p ON p.id = o.plan_id
    LEFT JOIN LATERAL (
      SELECT bm.branch_id, bm.access_role, b.name FROM "BranchMemberships" bm
      JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id AND b.is_active IS TRUE
      WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
      ORDER BY bm.created_at, bm.branch_id LIMIT 1
    ) branch_admin ON true
    WHERE u.id = ${decoded.id} AND u.is_active = true
  `;
  if (!user || user.mfa_enrollment_required) return next();
  if (Number(decoded.sessionVersion ?? 0) !== Number(user.session_version ?? 0)) return next();
  if (!decoded.sessionId || !user.session_active) return next();
  if (user.organization_id && !user.organization_is_active) {
    return next();
  }
  if (user.subscription_expired) {
    return next();
  }
  req.user = user;
  next();
});

export { protect, optionalAuth };
