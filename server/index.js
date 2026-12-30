import dotenv from "dotenv";

// Must be first — before any other imports that may read env vars
dotenv.config({
  path:     process.env.NODE_ENV === "production" ? "./.env.production" : "./.env",
  override: process.env.NODE_ENV !== "test",
});

import sql  from "./db/database.js";
import { logSafeError } from "./utils/safeLogger.js";
import http from "http";

const PORT = Number(process.env.PORT ?? 5000);

const { default: app }      = await import("./app.js");
const { initSocket }        = await import("./config/socket.js");
const { deliverSecurityNotifications, cleanExpiredRecoveryRecords } = await import("./services/accountRecoverySecurity.service.js");
let securityWorker, cleanupWorker;

const server = http.createServer(app);
initSocket(server);

// ─── Graceful Shutdown ────────────────────────────────────────────────────────

const shutdown = async (signal) => {
  clearInterval(securityWorker);
  clearInterval(cleanupWorker);
  console.log(`${signal} received — shutting down gracefully`);

  server.close(async () => {
    try {
      await sql.end({ timeout: 5 });
      console.log("DB connection closed");
    } catch (err) {
      logSafeError("database_close_failed", err, { operation: "shutdown" });
    }
    process.exit(0);
  });

  // Force kill if graceful shutdown hangs
  setTimeout(() => {
    console.error("Shutdown timeout — forcing exit");
    process.exit(1);
  }, 10_000).unref();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
  logSafeError("unhandled_rejection", reason, { operation: "process" });
  process.exit(1);
});

process.on("uncaughtException", (err) => {
  logSafeError("uncaught_exception", err, { operation: "process" });
  process.exit(1);
});

server.on("error", (err) => {
  logSafeError("http_server_error", err, { operation: "listen" });
  process.exit(1);
});

// ─── Start ────────────────────────────────────────────────────────────────────

async function startServer() {
  const maxAttempts = Number(process.env.STARTUP_DB_RETRIES    ?? 10);
  const delayMs     = Number(process.env.STARTUP_RETRY_DELAY_MS ?? 3000);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await sql`SELECT 1`;
      server.listen(PORT, "0.0.0.0", () => {
        console.log(`✅ Server running on port ${PORT} [${process.env.NODE_ENV ?? "development"}]`);
      });
      let delivering = false;
      const deliver = async () => {
        if (delivering) return;
        delivering = true;
        try { await deliverSecurityNotifications(); }
        catch (err) { logSafeError("security_notification_worker_failed", err, { operation: "deliver_security_notifications" }); }
        finally { delivering = false; }
      };
      securityWorker = setInterval(deliver, 30000);
      securityWorker.unref();
      void deliver();
      const cleanup = () => cleanExpiredRecoveryRecords().catch(err =>
        logSafeError("recovery_cleanup_failed", err, { operation: "clean_expired_recovery_records" }));
      cleanupWorker = setInterval(cleanup, 60 * 60 * 1000);
      cleanupWorker.unref();
      void cleanup();
      return;
    } catch (err) {
      logSafeError("database_connection_failed", err, { operation: "startup", attempt });

      if (attempt < maxAttempts) {
        await new Promise((res) => setTimeout(res, delayMs));
        continue;
      }

      console.error("❌ Max retries reached — exiting");
      process.exit(1);
    }
  }
}

startServer();
