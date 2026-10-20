import { Server } from "socket.io";
import sql from "../db/database.js";
import { processtBirthday } from "../contollers/notificationController.js";
import { notifyBirthday } from "../sockets/notify.socket.js";
import { notifyOrganizationPlanAlerts } from "../services/inAppNotification.service.js";
import { logSafeError } from "../utils/safeLogger.js";
import cron from "node-cron";
import { getAllowedOrigins } from "./runtimeUrls.js";
import { registerUserSocket } from "../sockets/sessionRegistry.js";
import { createSocketAuthMiddleware } from "../sockets/socketAuth.js";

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
        SELECT u.id, u.organization_id, u.role, u.is_active, u.session_version,
               o.is_active AS organization_is_active,
               p.is_active AS plan_is_active
        FROM "Users" u
        LEFT JOIN "Organizations" o ON o.id = u.organization_id
        LEFT JOIN "Plans" p ON p.id = o.plan_id
        WHERE u.id = ${decoded.id}
      `;
      return user;
    },
  }));

  io.on("connection", (socket) => {
    const { id, organization_id } = socket.data.user;
    registerUserSocket(id, socket);
    socket.join(userRoom(id));
    if (organization_id) socket.join(organizationRoom(organization_id));
    void notifyBirthday(socket);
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
  cron.schedule("0 9 * * *", async () => {
    await notifyOrganizationPlanAlerts().catch((error) => {
      logSafeError("organization_plan_alerts_failed", error, { operation: "daily_plan_alerts" });
    });
    // cron.schedule("*/25 * * * * *", async () => {

  // Running scheduled birthday cron

  console.log("cron");
  

  const users = await processtBirthday();
    for (const user of users || []) {
      emitToUser(user.id, "birthdayNotification", {
        title: "🎉 Happy Birthday!",
        message: `🎉 Wish Happy Birthday ${user.name}! 🎉 (${user.position || ""} - ${user.department || ""})`,
      });
    }
  }, { timezone: "Asia/Kolkata" });
}

export { initSocket, getIO, emitToOrganization, emitToUser };
