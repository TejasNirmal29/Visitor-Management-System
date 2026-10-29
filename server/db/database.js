import postgres from "postgres";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

// Load env relative to this file's location — works regardless of where you run from
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({
  path: join(
    __dirname,
    "..",
    process.env.NODE_ENV === "production" ? ".env.production" : ".env",
  ),
  // Integration tests target a generated disposable database by setting
  // POSTGRES_DB before module loading; do not overwrite those test variables.
  override: process.env.NODE_ENV !== "test",
});

// Safety: decode URL-encoded passwords (e.g., %21 → !)
const decode = (val = "") => {
  try {
    return decodeURIComponent(val.trim());
  } catch {
    return val.trim(); // fallback if not URL-encoded
  }
};

let urlConfig = {};
if (process.env.POSTGRES_URL) {
  try {
    const url = new URL(process.env.POSTGRES_URL);
    if (!["postgres:", "postgresql:"].includes(url.protocol)) {
      throw new Error("Unsupported database URL protocol");
    }
    urlConfig = {
      host: url.hostname,
      port: url.port,
      database: decode(url.pathname.slice(1)),
      username: decode(url.username),
      password: decode(url.password),
    };
  } catch {
    throw new Error("POSTGRES_URL must be a valid PostgreSQL connection URL");
  }
}

const required = {
  POSTGRES_HOST: (
    process.env.POSTGRES_HOST ||
    process.env.DB_HOST ||
    urlConfig.host ||
    ""
  ).trim(),
  POSTGRES_DB: (process.env.POSTGRES_DB || process.env.DB_NAME || urlConfig.database || "").trim(),
  POSTGRES_USER: (
    process.env.POSTGRES_USER ||
    process.env.DB_USER ||
    urlConfig.username ||
    ""
  ).trim(),
  POSTGRES_PASSWORD: decode(
    process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD || urlConfig.password || "",
  ),
};

const missing = Object.entries(required)
  .filter(([, val]) => !val)
  .map(([key]) => key);

if (missing.length > 0) {
  console.error(`❌ Missing required database config: ${missing.join(", ")}`);
  process.exit(1);
}

const sql = postgres({
  host: required.POSTGRES_HOST || "localhost",
  port: Number((process.env.POSTGRES_PORT || urlConfig.port || "5432").trim()),
  database: required.POSTGRES_DB,
  username: required.POSTGRES_USER,
  password: required.POSTGRES_PASSWORD,
  ssl:
    process.env.POSTGRES_SSL === "true" ? { rejectUnauthorized: false } : false,
  max: Number((process.env.POSTGRES_POOL_MAX || "10").trim()),
  idle_timeout: 30,
  connect_timeout: 10,
});

export default sql;
