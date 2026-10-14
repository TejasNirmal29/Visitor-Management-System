import dotenv from "dotenv";

// Must be first — before any other imports that may read env vars
dotenv.config({
  path:     process.env.NODE_ENV === "production" ? "./.env.production" : "./.env",
  override: true,
});

import sql  from "./db/database.js";
import { logSafeError } from "./utils/safeLogger.js";
import http from "http";

const PORT = Number(process.env.PORT ?? 5000);

const { default: app }      = await import("./app.js");
const { initSocket }        = await import("./config/socket.js");

const server = http.createServer(app);
initSocket(server);

// ─── Graceful Shutdown ────────────────────────────────────────────────────────

const shutdown = async (signal) => {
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
