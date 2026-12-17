import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import postgres from "postgres";
import path from "node:path";

dotenv.config({ path: path.resolve(".env") });
const userId = "44000000-0000-4000-8000-000000000011";
const orgId = "44000000-0000-4000-8000-000000000001";
const currentPassword = "CurrentPass1!";
let adminDb;
let db;
let testDbName;
let changePasswordService;
let currentHash;
const user = { id: userId, organization_id: orgId, email: "password-user@example.invalid", first_name: "Test", last_name: "User", phone: "9876543210" };

before(async () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`);
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname) || /prod|production/i.test(parsed.pathname)) {
    throw new Error("Password integration tests refuse non-local/non-development PostgreSQL");
  }
  const connection = { host: parsed.hostname, port: Number(parsed.port || 5432), username: decodeURIComponent(parsed.username), password: decodeURIComponent(parsed.password) };
  testDbName = `visitmi_password_test_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  adminDb = postgres({ ...connection, database: decodeURIComponent(parsed.pathname.slice(1)), max: 1 });
  await adminDb.unsafe(`CREATE DATABASE "${testDbName}"`);
  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDbName;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;
  db = (await import("../db/database.js")).default;
  ({ changePasswordService } = await import("../services/auth.service.js"));
  await db`CREATE TABLE "Users" (id uuid PRIMARY KEY, password text NOT NULL, first_name text, last_name text, email text, phone text, session_version bigint NOT NULL DEFAULT 0)`;
  await db`CREATE TABLE "AuthSessions" (id uuid, user_id uuid, revoked_at timestamptz)`;
  await db`CREATE TABLE "PasswordRecoveryTokens" (user_id uuid)`;
  await db`CREATE TABLE "SecurityNotifications" (recipient text, event text)`;
  await db`CREATE TABLE "Audits" (id uuid DEFAULT gen_random_uuid(), ip_address text, audit_record jsonb, action text, organization_id uuid)`;
  currentHash = await bcrypt.hash(currentPassword, 4);
  await db`INSERT INTO "Users"(id,password,first_name,last_name,email,phone) VALUES (${userId},${currentHash},'Test','User','password-user@example.invalid','9876543210')`;
});

beforeEach(async () => {
  await db`UPDATE "Users" SET password = ${currentHash}, session_version = 0 WHERE id = ${userId}`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (adminDb && testDbName) {
    await adminDb.unsafe(`DROP DATABASE IF EXISTS "${testDbName}" WITH (FORCE)`);
    await adminDb.end({ timeout: 1 });
  }
});

test("wrong current password returns an accurate error", async () => {
  await assert.rejects(changePasswordService({ old_pass: "Incorrect1!", new_pass: "NewPass2!" }, user, "127.0.0.1"),
    { statusCode: 400, message: "Old password is incorrect" });
});

test("reusing the current password returns a distinct validation error", async () => {
  await assert.rejects(changePasswordService({ old_pass: currentPassword, new_pass: currentPassword }, user, "127.0.0.1"),
    { statusCode: 400, message: "New password must be different from your current password" });
});

test("valid password change persists the new hash and keeps the session user unchanged", async () => {
  const result = await changePasswordService({ old_pass: currentPassword, new_pass: "BrandNew2!" }, user, "127.0.0.1");
  assert.equal(result[0].first_name, "Test");
  const [row] = await db`SELECT password, session_version FROM "Users" WHERE id = ${userId}`;
  assert.equal(await bcrypt.compare("BrandNew2!", row.password), true);
  assert.equal(await bcrypt.compare(currentPassword, row.password), false);
  assert.equal(Number(row.session_version), 1);
});
