import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { Pool } from "pg";

dotenv.config({
  path: process.env.NODE_ENV === "production" ? "./.env.production" : "./.env",
  override: true,
});

const getConnectionString = () => {
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  // Do not use DATABASE_URL; prefer explicit POSTGRES_* env vars for security

  const host = process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost";
  const port = process.env.POSTGRES_PORT || process.env.DB_PORT || "5432";
  const database = process.env.POSTGRES_DB || process.env.DB_NAME;
  const user = process.env.POSTGRES_USER || process.env.DB_USER;
  const password = process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD;

  if (!host || !port || !database || !user || !password) {
    throw new Error(
      "Database connection environment variables are not fully defined.",
    );
  }

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
};

const getAdminConnectionString = () => {
  // If POSTGRES_URL is available, extract credentials from it
  if (process.env.POSTGRES_URL) {
    return process.env.POSTGRES_URL.replace(/\/[^/?]+(\?|$)/, "/postgres$1");
  }

  const host = process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost";
  const port = process.env.POSTGRES_PORT || process.env.DB_PORT || "5432";
  const user = process.env.POSTGRES_USER || process.env.DB_USER;
  const password = process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD;

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/postgres`;
};

const connectionString = getConnectionString();
const adminConnectionString = getAdminConnectionString();
const pool = new Pool({ connectionString });

const initFilePath = path.resolve("db/init/init.sql");
const sql = fs.readFileSync(initFilePath, "utf8");

const run = async () => {
  let client;
  try {
    const dbName = process.env.POSTGRES_DB || process.env.DB_NAME || "visitmi";

    // Step 1: Connect to postgres database to create the database if it doesn't exist
    const adminPool = new Pool({ connectionString: adminConnectionString });
    const adminClient = await adminPool.connect();

    try {
      await adminClient.query(`CREATE DATABASE "${dbName}";`);
      console.log(`✅ Database "${dbName}" created.`);
    } catch (dbErr) {
      if (dbErr.code === "42P04") {
        // Database already exists
        console.log(`✅ Database "${dbName}" already exists.`);
      } else {
        throw dbErr;
      }
    } finally {
      adminClient.release();
      await adminPool.end();
    }

    // Step 2: Connect to the actual database and run schema
    console.log(
      "Using database connection string:",
      connectionString.replace(/:\/\/.*@/, "://***@"),
    );
    client = await pool.connect();
    await client.query(sql);
    console.log("✅ Database initialization completed.");
  } catch (err) {
    console.error("❌ Database initialization failed:", err);
    process.exit(1);
  } finally {
    if (client) client.release();
    await pool.end();
    process.exit(0);
  }
};

run();
