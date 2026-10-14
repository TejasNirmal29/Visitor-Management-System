import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import dotenv from "dotenv";
import postgres from "postgres";
import fs from "node:fs/promises";
import path from "node:path";

dotenv.config({ path: path.resolve(".env") });

let adminDb;
let db;
let testDbName;
let migrationSql;

before(async () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`);
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname) || /prod|production/i.test(parsed.pathname)) {
    throw new Error("Audit enum integration tests refuse non-local/non-development PostgreSQL");
  }

  const connection = {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
  };
  testDbName = `visitmi_audit_enum_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  adminDb = postgres({ ...connection, database: decodeURIComponent(parsed.pathname.slice(1)), max: 1 });
  await adminDb.unsafe(`CREATE DATABASE "${testDbName}"`);
  db = postgres({ ...connection, database: testDbName, max: 1 });
  migrationSql = await fs.readFile(new URL("../db/migrations/011_organization_admin_audit_actions.sql", import.meta.url), "utf8");

  await db`CREATE TYPE public.audit_type AS ENUM (
    'signin', 'signin_failed', 'logout', 'checkin', 'checkin_approval',
    'checkin_reject', 'checkout', 'preschedule', 'add_employee', 'update_employee',
    'delete_employee', 'employee_bulk_import', 'update_profile', 'change_password',
    'failed_update_profile', 'change_password_failed', 'checkin_approval_failed',
    'preschedule_failed', 'checkout_failed'
  )`;
  await db`CREATE TABLE public."SchemaMigrations" (id text PRIMARY KEY)`;
  await db`CREATE TABLE public."Audits" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    action public.audit_type,
    audit_record json
  )`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (adminDb && testDbName) {
    await adminDb.unsafe(`DROP DATABASE IF EXISTS "${testDbName}" WITH (FORCE)`);
    await adminDb.end({ timeout: 1 });
  }
});

test("organization admin audit enum migration supports all admin operations and reruns", async () => {
  await db.unsafe(migrationSql);
  await db.unsafe(migrationSql);

  for (const action of ["add_organization_admin", "update_organization_admin", "delete_organization_admin"]) {
    await db`INSERT INTO public."Audits" (action, audit_record) VALUES (${action}::public.audit_type, '{}'::json)`;
  }
  const [auditCount] = await db`SELECT COUNT(*)::int AS count FROM public."Audits"`;
  assert.equal(auditCount.count, 3);
  const [ledger] = await db`SELECT COUNT(*)::int AS count FROM public."SchemaMigrations" WHERE id = '011-organization-admin-audit-actions-v1'`;
  assert.equal(ledger.count, 1);
});
