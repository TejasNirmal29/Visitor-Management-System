import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(".env") });

const localConnection = () => {
  const parsed = new URL(process.env.POSTGRES_URL);
  if (!["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)) {
    throw new Error("Migration 012 integration tests refuse non-local PostgreSQL");
  }
  const baseDatabase = decodeURIComponent(parsed.pathname.slice(1));
  if (!baseDatabase || /prod|production/i.test(baseDatabase)) {
    throw new Error("Migration 012 tests require a local development database");
  }
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    baseDatabase,
  };
};

let adminDb;
let db;
let testDatabase;
let migrationSql;
const existingLedgerIds = [
  "tenant-default-departments-v1",
  "001-security-hardening-v1",
  "002-concurrent-indexes-v1",
  "003-employee-vehicles-v1",
  "004-employee-tenant-backfill-v1",
  "005-validate-appointment-constraints-v1",
  "006-appointment-approval-tokens-v1",
  "007-tenant-relationship-constraints-v1",
  "008-tenant-staff-phone-uniqueness-v1",
  "009-mfa-session-hardening-v1",
  "010-totp-login-challenges-v1",
  "011-organization-admin-audit-actions-v1",
];

const applyMigration = async () => {
  try {
    return await db.unsafe(migrationSql);
  } catch (error) {
    // PostgreSQL correctly leaves the explicit migration transaction aborted
    // on an exception. Roll it back before the next isolated assertion.
    await db`ROLLBACK`.catch(() => {});
    throw error;
  }
};

before(async () => {
  const connection = localConnection();
  testDatabase = `visitmi_migration012_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  adminDb = postgres({ ...connection, database: connection.baseDatabase, max: 1 });
  const [existing] = await adminDb`SELECT 1 FROM pg_database WHERE datname = ${testDatabase}`;
  assert.equal(existing, undefined, "random disposable database must not already exist");
  await adminDb.unsafe(`CREATE DATABASE "${testDatabase}"`);
  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDatabase;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;
  process.env.POSTGRES_POOL_MAX = "1";
  db = (await import("../db/database.js")).default;
  migrationSql = await fs.readFile(path.join(process.cwd(), "db/migrations/012_checkin_idempotency.sql"), "utf8");
  await db`CREATE TABLE public."SchemaMigrations" (id text PRIMARY KEY)`;
  await db`CREATE TABLE public."Appointments" (
    id uuid NOT NULL, organization_id uuid NOT NULL, UNIQUE (id, organization_id)
  )`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (adminDb && testDatabase) {
    await adminDb.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
    await adminDb.end({ timeout: 1 });
  }
});

test("migration 012 applies to a fresh baseline and creates verified schema/grants", async () => {
  await applyMigration();
  const columns = await db`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'VisitorCheckInIdempotency'
    ORDER BY ordinal_position
  `;
  assert.deepEqual(columns.map(({ column_name }) => column_name), [
    "organization_id", "idempotency_key", "request_fingerprint", "appointment_id", "created_at", "expires_at",
  ]);
  const [primaryKey] = await db`
    SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
    WHERE conrelid = 'public."VisitorCheckInIdempotency"'::regclass AND contype = 'p'
  `;
  assert.equal(primaryKey.definition, "PRIMARY KEY (organization_id, idempotency_key)");
  const [foreignKey] = await db`
    SELECT confdeltype, convalidated, pg_get_constraintdef(oid) AS definition FROM pg_constraint
    WHERE conrelid = 'public."VisitorCheckInIdempotency"'::regclass AND contype = 'f'
  `;
  assert.equal(foreignKey.confdeltype, "c");
  assert.equal(foreignKey.convalidated, true);
  assert.match(foreignKey.definition, /FOREIGN KEY \(appointment_id, organization_id\) REFERENCES "?Appointments"?\(id, organization_id\) ON DELETE CASCADE/);

  const [index] = await db`
    SELECT i.indisvalid, i.indislive, i.indisunique, pg_get_indexdef(i.indexrelid) AS definition
    FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'visitor_checkin_idempotency_expiry_idx'
  `;
  assert.deepEqual({ valid: index.indisvalid, live: index.indislive, unique: index.indisunique }, { valid: true, live: true, unique: false });
  assert.match(index.definition, /USING btree \(expires_at\)/);
  const [grants] = await db`
    SELECT has_table_privilege('visitmi_app', 'public."VisitorCheckInIdempotency"', 'SELECT') AS can_select,
           has_table_privilege('visitmi_app', 'public."VisitorCheckInIdempotency"', 'INSERT') AS can_insert,
           has_table_privilege('visitmi_app', 'public."VisitorCheckInIdempotency"', 'UPDATE') AS can_update,
           has_table_privilege('visitmi_app', 'public."VisitorCheckInIdempotency"', 'DELETE') AS can_delete
  `;
  assert.deepEqual(grants, { can_select: true, can_insert: true, can_update: true, can_delete: true });
  const [ledger] = await db`SELECT count(*)::int AS count FROM public."SchemaMigrations"`;
  assert.equal(ledger.count, 1);
});

test("migration 012 upgrades a synthetic 011 ledger", async () => {
  await db`DROP TABLE public."VisitorCheckInIdempotency" CASCADE`;
  await db`DELETE FROM public."SchemaMigrations" WHERE id = '012-checkin-idempotency-v1'`;
  await db`INSERT INTO public."SchemaMigrations" (id) SELECT unnest(${existingLedgerIds}::text[])`;
  await applyMigration();
  const [ledger] = await db`SELECT count(*)::int AS count FROM public."SchemaMigrations"`;
  assert.equal(ledger.count, 13);
});

test("migration 012 reruns and gives receipts a 24-hour expiry default", async () => {
  await applyMigration();
  await db`INSERT INTO public."VisitorCheckInIdempotency" (organization_id, idempotency_key, request_fingerprint)
    VALUES ('74000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000002', ${"a".repeat(64)})`;
  const [receipt] = await db`SELECT created_at, expires_at FROM public."VisitorCheckInIdempotency"`;
  const lifetimeMs = new Date(receipt.expires_at).valueOf() - new Date(receipt.created_at).valueOf();
  assert.ok(lifetimeMs >= 23 * 60 * 60 * 1000 && lifetimeMs <= 25 * 60 * 60 * 1000, `expected 24 hour lifetime, got ${lifetimeMs}`);
  const [ledger] = await db`SELECT count(*)::int AS count FROM public."SchemaMigrations" WHERE id = '012-checkin-idempotency-v1'`;
  assert.equal(ledger.count, 1);
});

test("expired idempotency receipts are not replayable and are removed on lookup", async () => {
  const { lookupCheckInIdempotencyService } = await import("../services/receptionistCheckIn.service.js");
  const organizationId = "74000000-0000-4000-8000-000000000001";
  const key = "74000000-0000-4000-8000-000000000003";
  const fingerprint = "b".repeat(64);
  await db`INSERT INTO public."VisitorCheckInIdempotency" (organization_id, idempotency_key, request_fingerprint, expires_at)
    VALUES (${organizationId}, ${key}, ${fingerprint}, now() - interval '1 second')`;
  assert.equal(await lookupCheckInIdempotencyService(organizationId, key, fingerprint), null);
  const [remaining] = await db`SELECT count(*)::int AS count FROM public."VisitorCheckInIdempotency"
    WHERE organization_id = ${organizationId} AND idempotency_key = ${key}`;
  assert.equal(remaining.count, 0);
});

test("migration 012 fails safely on drifted table or index definitions", async () => {
  await db`DROP INDEX public.visitor_checkin_idempotency_expiry_idx`;
  await db`CREATE INDEX visitor_checkin_idempotency_expiry_idx ON public."VisitorCheckInIdempotency" (created_at)`;
  await assert.rejects(applyMigration(), /mismatched definition/i);
  const [index] = await db`
    SELECT pg_get_indexdef(i.indexrelid) AS definition
    FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'visitor_checkin_idempotency_expiry_idx'
  `;
  assert.match(index.definition, /\(created_at\)/, "migration must preserve the unexpected index rather than drop it");
  await db`DROP INDEX public.visitor_checkin_idempotency_expiry_idx`;
  await db`CREATE INDEX visitor_checkin_idempotency_expiry_idx ON public."VisitorCheckInIdempotency" (expires_at)`;
  await db`ALTER TABLE public."VisitorCheckInIdempotency" ALTER COLUMN request_fingerprint
    TYPE character(32) USING left(request_fingerprint::text, 32)`;
  await assert.rejects(applyMigration(), /mismatched required columns/i);
  await db`ALTER TABLE public."VisitorCheckInIdempotency" ALTER COLUMN request_fingerprint
    TYPE character(64) USING rpad(request_fingerprint::text, 64, 'a')`;
  await db`ALTER TABLE public."VisitorCheckInIdempotency" ALTER COLUMN expires_at SET DEFAULT now()`;
  await assert.rejects(applyMigration(), /expires_at default/i);
  await db`ALTER TABLE public."VisitorCheckInIdempotency" ALTER COLUMN expires_at SET DEFAULT (now() + interval '24 hours')`;
  await db`ALTER TABLE public."VisitorCheckInIdempotency" DROP COLUMN request_fingerprint`;
  await assert.rejects(applyMigration(), /mismatched required columns/i);
});
