import { Server } from "socket.io";
import sql from "../db/database.js";
import { notifyOrganizationPlanAlerts } from "../services/inAppNotification.service.js";
import { logSafeError } from "../utils/safeLogger.js";
import cron from "node-cron";
import { getAllowedOrigins } from "./runtimeUrls.js";
import { registerUserSocket } from "../sockets/sessionRegistry.js";
import { createSocketAuthMiddleware } from "../sockets/socketAuth.js";
import { processPendingSubscriptionEmails } from "../services/subscriptionEmail.service.js";
import { sendMonthlyVisitorReports } from "../services/monthlyVisitorReport.service.js";

let io;
const organizationRoom = (organizationId) => `organization:${organizationId}`;
const userRoom = (userId) => `user:${userId}`;

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: getAllowedOrigins(),
      credentials: true,
    },
  });

  io.use(createSocketAuthMiddleware({
    getUserById: async (decoded) => {
      const [user] = await sql`
        SELECT u.id, u.organization_id, u.role, u.is_active, u.session_version, u.mfa_enrollment_required,
               o.is_active AS organization_is_active,
               p.is_active AS plan_is_active
        FROM "Users" u
        LEFT JOIN "Organizations" o ON o.id = u.organization_id
        LEFT JOIN "Plans" p ON p.id = o.plan_id
        WHERE u.id = ${decoded.id}
      `;
      return user;
    },
    isSessionActive: async (sessionId, userId, sessionVersion) => {
      const [session] = await sql`
        SELECT 1 FROM "AuthSessions"
        WHERE id = ${sessionId}::uuid AND user_id = ${userId}
          AND session_version = ${sessionVersion}
          AND revoked_at IS NULL AND expires_at > now()
      `;
      return Boolean(session);
    },
  }));

  io.on("connection", (socket) => {
    const { id, organization_id } = socket.data.user;
    registerUserSocket(id, socket, socket.data.sessionId);
    socket.join(userRoom(id));
    if (organization_id) socket.join(organizationRoom(organization_id));
    socket.on("disconnect", (reason) => {
      // connection closed
    });
  });
};

const getIO = () => io;

const emitToOrganization = (organizationId, event, payload) => {
  if (io && organizationId) io.to(organizationRoom(organizationId)).emit(event, payload);
};

const emitToUser = (userId, event, payload) => {
  if (io && userId) io.to(userRoom(userId)).emit(event, payload);
};

if (process.env.NODE_ENV !== "test") {
  cron.schedule("* * * * *", async () => {
    await processPendingSubscriptionEmails().catch((error) => {
      logSafeError("subscription_email_queue_failed", error, { operation: "subscription_email_delivery" });
    });
  }, { timezone: "Asia/Kolkata" });

  cron.schedule("0 9 * * *", async () => {
    await notifyOrganizationPlanAlerts().catch((error) => {
      logSafeError("organization_plan_alerts_failed", error, { operation: "daily_plan_alerts" });
    });
  }, { timezone: "Asia/Kolkata" });

  // Monthly visitor report to organization admins at 8:00 PM on the last day of each month
  cron.schedule("0 20 28-31 * *", async () => {
    await sendMonthlyVisitorReports().catch((error) => {
      logSafeError("monthly_visitor_report_cron_failed", error, { operation: "monthly_visitor_reports" });
    });
  }, { timezone: "Asia/Kolkata" });
}

export { initSocket, getIO, emitToOrganization, emitToUser };
