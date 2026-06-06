import postgres from "postgres";

// Validate required environment variables before connecting
const required = {
  POSTGRES_HOST: (
    process.env.POSTGRES_HOST ||
    process.env.DB_HOST ||
    ""
  ).trim(),
  POSTGRES_DB: (process.env.POSTGRES_DB || process.env.DB_NAME || "").trim(),
  POSTGRES_USER: (
    process.env.POSTGRES_USER ||
    process.env.DB_USER ||
    ""
  ).trim(),
  POSTGRES_PASSWORD: (
    process.env.POSTGRES_PASSWORD ||
    process.env.DB_PASSWORD ||
    ""
  ).trim(),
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
  port: Number((process.env.POSTGRES_PORT || "5432").trim()),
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
