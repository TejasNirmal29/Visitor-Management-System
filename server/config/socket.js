import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import sql from "../db/database.js";
import { processtBirthday } from "../contollers/notificationController.js";
import { notifyBirthday } from "../sockets/notify.socket.js";
import cron from "node-cron";
import { getAllowedOrigins } from "./runtimeUrls.js";

let io;
const organizationRoom = (organizationId) => `organization:${organizationId}`;
const userRoom = (userId) => `user:${userId}`;

const readCookie = (header, name) => {
  const cookie = String(header || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
};

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: getAllowedOrigins(),
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie, "token");
      if (!token) return next(new Error("Authentication required"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const [user] = await sql`
        SELECT u.id, u.organization_id, u.role, u.is_active,
               o.is_active AS organization_is_active,
               p.is_active AS plan_is_active
        FROM "Users" u
        LEFT JOIN "Organizations" o ON o.id = u.organization_id
        LEFT JOIN "Plans" p ON p.id = o.plan_id
        WHERE u.id = ${decoded.id}
      `;
      if (!user || !user.is_active) return next(new Error("Account is inactive or missing"));
      if (user.organization_id && (!user.organization_is_active || !user.plan_is_active)) {
        return next(new Error("Organization subscription is unavailable"));
      }

      socket.data.user = user;
      return next();
    } catch {
      return next(new Error("Authentication required"));
    }
  });

  io.on("connection", (socket) => {
    const { id, organization_id } = socket.data.user;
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

cron.schedule("0 9 * * *", async () => {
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
});

export { initSocket, getIO, emitToOrganization, emitToUser };
