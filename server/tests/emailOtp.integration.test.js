import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import { authenticator } from "@otplib/preset-default";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(".env") });

const parseConnection = () => {
  let parsed;
  if (process.env.POSTGRES_URL) {
    parsed = new URL(process.env.POSTGRES_URL);
  } else {
    parsed = new URL(
      `postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`,
    );
  }
  const host = parsed.hostname;
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(host)) {
    throw new Error("OTP integration tests refuse any non-local PostgreSQL host");
  }
  const baseDatabase = decodeURIComponent(parsed.pathname.slice(1));
  if (!baseDatabase || /prod|production/i.test(baseDatabase)) {
    throw new Error("OTP integration tests require a local development database");
  }
  return {
    host,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    baseDatabase,
  };
};

let admin;
let db;
let testDatabase;
let issueEmailOtp;
let consumeEmailOtp;
let verifyEmailOtp;

before(async () => {
  const connection = parseConnection();
  testDatabase = `visitmi_otp_test_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  admin = postgres({ ...connection, database: connection.baseDatabase, max: 1 });
  const [existing] = await admin`SELECT 1 FROM pg_database WHERE datname = ${testDatabase}`;
  assert.equal(existing, undefined, "random disposable database must not already exist");
  await admin.unsafe(`CREATE DATABASE "${testDatabase}"`);

  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDatabase;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;
  process.env.OTP_SECRET = crypto.randomBytes(32).toString("hex");
  db = (await import("../db/database.js")).default;
  await db`
    CREATE TABLE "EmailOtp" (
      id bigserial PRIMARY KEY,
      email text NOT NULL,
      otp text,
      otp_hash varchar(64),
      attempts integer NOT NULL DEFAULT 0,
      max_attempts integer NOT NULL DEFAULT 5,
      expires_at timestamptz NOT NULL,
      cooldown_until timestamptz,
      organization_id uuid,
      purpose text NOT NULL,
      verified_at timestamptz
    )
  `;
  await db`CREATE TABLE "OtpProtectedActions" (id bigserial PRIMARY KEY, email text NOT NULL)`;
  await db`CREATE TABLE "Users" (
    id uuid PRIMARY KEY, organization_id uuid, is_2fa_enabled boolean NOT NULL DEFAULT false,
    totp_secret text, totp_secret_enc text, totp_attempts integer NOT NULL DEFAULT 0,
    totp_locked_until timestamptz, totp_last_verified_step bigint
  )`;
  await db`
    CREATE UNIQUE INDEX "EmailOtp_email_organization_key"
    ON "EmailOtp" (
      email,
      (COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid))
    )
  `;
  ({ issueEmailOtp, consumeEmailOtp, verifyEmailOtp } = await import("../services/emailOtp.service.js"));
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (admin && testDatabase) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
    await admin.end({ timeout: 1 });
  }
});

test("stores only an HMAC, then verifies and consumes once", async () => {
  await issueEmailOtp("Person@Example.com", "123456", null, "email_login");
  const [record] = await db`SELECT email, otp, otp_hash FROM "EmailOtp"`;
  assert.equal(record.email, "person@example.com");
  assert.equal(record.otp, null);
  assert.match(record.otp_hash, /^[a-f0-9]{64}$/);
  assert.ok(await consumeEmailOtp("person@example.com", "123456", null, "email_login"));
  assert.equal(await consumeEmailOtp("person@example.com", "123456", null, "email_login"), null);
});

test("scopes codes by organization and purpose", async () => {
  const orgA = "10000000-0000-4000-8000-000000000001";
  const orgB = "10000000-0000-4000-8000-000000000002";
  await issueEmailOtp("scope@example.com", "234567", orgA, "visitor_check_in");
  assert.equal(await consumeEmailOtp("scope@example.com", "234567", orgB, "visitor_check_in"), null);
  assert.equal(await consumeEmailOtp("scope@example.com", "234567", orgA, "employee_preschedule"), null);
  assert.ok(await consumeEmailOtp("scope@example.com", "234567", orgA, "visitor_check_in"));
});

test("commits failed attempt counts and locks after the configured limit", async () => {
  await issueEmailOtp("attempts@example.com", "345678", null, "password_reset");
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    await assert.rejects(
      consumeEmailOtp("attempts@example.com", "000000", null, "password_reset"),
      /Invalid verification code/,
    );
    const [record] = await db`SELECT attempts FROM "EmailOtp" WHERE email = 'attempts@example.com'`;
    assert.equal(record.attempts, attempt);
  }
  await assert.rejects(
    consumeEmailOtp("attempts@example.com", "000000", null, "password_reset"),
    /Maximum verification attempts/,
  );
  assert.equal(await db`SELECT id FROM "EmailOtp" WHERE email = 'attempts@example.com'`.then((rows) => rows.length), 0);
});

test("expired codes are rejected and deleted", async () => {
  await issueEmailOtp("expired@example.com", "456001", null, "email_login");
  await db`UPDATE "EmailOtp" SET expires_at = NOW() - INTERVAL '1 second' WHERE email = 'expired@example.com'`;
  assert.equal(await consumeEmailOtp("expired@example.com", "456001", null, "email_login"), null);
  assert.equal(await db`SELECT count(*)::int AS count FROM "EmailOtp" WHERE email = 'expired@example.com'`.then(([row]) => row.count), 0);
});

test("only one concurrent consumer can redeem a code", async () => {
  await issueEmailOtp("race@example.com", "456789", null, "email_login");
  const results = await Promise.all([
    consumeEmailOtp("race@example.com", "456789", null, "email_login"),
    consumeEmailOtp("race@example.com", "456789", null, "email_login"),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
});

test("a resend is serialized and throttled", async () => {
  const outcomes = await Promise.allSettled([
    issueEmailOtp("resend@example.com", "567890", null, "email_login"),
    issueEmailOtp("resend@example.com", "678901", null, "email_login"),
  ]);
  assert.equal(outcomes.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter((result) => result.status === "rejected").length, 1);
});

test("verification without consumption still enforces the same bounded verifier", async () => {
  await issueEmailOtp("verify@example.com", "789012", null, "password_reset");
  assert.ok(await verifyEmailOtp("verify@example.com", "789012", null, "password_reset"));
  await assert.rejects(
    verifyEmailOtp("verify@example.com", "789012", null, "password_reset"),
    /already been verified/,
  );
  assert.ok(await consumeEmailOtp("verify@example.com", "789012", null, "password_reset"));
  assert.equal(await consumeEmailOtp("verify@example.com", "789012", null, "password_reset"), null);
});

test("OTP consumption rolls back with a failed protected action", async () => {
  await issueEmailOtp("atomic@example.com", "890123", null, "visitor_check_in");
  await assert.rejects(consumeEmailOtp(
    "atomic@example.com",
    "890123",
    null,
    "visitor_check_in",
    async (tx) => {
      await tx`INSERT INTO "OtpProtectedActions" (email) VALUES ('atomic@example.com')`;
      throw new Error("simulated check-in failure");
    },
  ), /simulated check-in failure/);
  assert.equal(await db`SELECT count(*)::int AS count FROM "OtpProtectedActions"`.then(([row]) => row.count), 0);
  assert.equal(await db`SELECT count(*)::int AS count FROM "EmailOtp" WHERE email = 'atomic@example.com'`.then(([row]) => row.count), 1);

  const consumed = await consumeEmailOtp(
    "atomic@example.com",
    "890123",
    null,
    "visitor_check_in",
    async (tx) => {
      const [row] = await tx`INSERT INTO "OtpProtectedActions" (email) VALUES ('atomic@example.com') RETURNING email`;
      return row.email;
    },
  );
  assert.equal(consumed.value, "atomic@example.com");
  assert.equal(await db`SELECT count(*)::int AS count FROM "EmailOtp" WHERE email = 'atomic@example.com'`.then(([row]) => row.count), 0);
});

test("authenticator OTPs are limited, account scoped, and replay protected under concurrency", async () => {
  const { verifyAuthenticatorOtp } = await import("../services/emailOtp.service.js");
  const userId = "20000000-0000-4000-8000-000000000001";
  const secret = authenticator.generateSecret();
  await db`INSERT INTO "Users" (id, organization_id, is_2fa_enabled, totp_secret)
    VALUES (${userId}, '10000000-0000-4000-8000-000000000001', true, ${secret})`;
  const code = authenticator.generate(secret);
  const results = await Promise.allSettled([
    verifyAuthenticatorOtp(userId, code, "totp_login"),
    verifyAuthenticatorOtp(userId, code, "totp_login"),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected" && /already been used/.test(result.reason.message)).length, 1);
  await assert.rejects(verifyAuthenticatorOtp(userId, code, "totp_disable"), /already been used/);

  const limitedUserId = "20000000-0000-4000-8000-000000000002";
  const limitedSecret = authenticator.generateSecret();
  await db`INSERT INTO "Users" (id, is_2fa_enabled, totp_secret)
    VALUES (${limitedUserId}, true, ${limitedSecret})`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await assert.rejects(verifyAuthenticatorOtp(limitedUserId, "000000", "totp_login"), /Invalid authenticator code/);
  }
  await assert.rejects(verifyAuthenticatorOtp(limitedUserId, "000000", "totp_login"), /Too many authenticator attempts/);
  const [locked] = await db`SELECT totp_attempts, totp_locked_until FROM "Users" WHERE id = ${limitedUserId}`;
  assert.equal(locked.totp_attempts, 5);
  assert.ok(new Date(locked.totp_locked_until) > new Date());
});

test("migration 002 only schedules drops for catalog-invalid named indexes", async () => {
  const migration = await fs.readFile(path.resolve("db/migrations/002_concurrent_indexes.sql"), "utf8");
  assert.match(migration, /AND NOT i\.indisvalid/);
  assert.doesNotMatch(migration, /DROP INDEX CONCURRENTLY IF EXISTS/);
  assert.match(migration, /CREATE INDEX CONCURRENTLY IF NOT EXISTS/);
});
