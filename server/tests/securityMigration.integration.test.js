import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import pg from "pg";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(".env") });

const getLocalConnection = () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`);
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname)) {
    throw new Error("Security migration tests refuse non-local PostgreSQL");
  }
  const baseDatabase = decodeURIComponent(parsed.pathname.slice(1));
  if (!baseDatabase || /prod|production/i.test(baseDatabase)) {
    throw new Error("Security migration tests require a local development database");
  }
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    baseDatabase,
  };
};

let admin;
let auditAdmin;
let migrator;
let migrationClient;
let testDatabase;
let roleName;
let rolePassword;
let rolesCreatedByTest = [];
let applyConcurrentIndexes;
let concurrentIndexDriftGuard;

before(async () => {
  const conn = getLocalConnection();
  testDatabase = `visitmi_migration_test_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  roleName = `visitmi_migrator_test_${process.pid}`;
  rolePassword = crypto.randomBytes(32).toString("hex");
  admin = postgres({ ...conn, database: conn.baseDatabase, max: 1 });

  for (const role of ["visitmi_audit_owner", "visitmi_app", "visitmi_audit_maintenance", roleName]) {
    const [found] = await admin`SELECT 1 FROM pg_roles WHERE rolname = ${role}`;
    if (!found) rolesCreatedByTest.push(role);
  }
  if (rolesCreatedByTest.includes("visitmi_audit_owner")) await admin`CREATE ROLE visitmi_audit_owner NOLOGIN`;
  if (rolesCreatedByTest.includes("visitmi_app")) await admin`CREATE ROLE visitmi_app NOLOGIN`;
  if (rolesCreatedByTest.includes("visitmi_audit_maintenance")) await admin`CREATE ROLE visitmi_audit_maintenance NOLOGIN`;
  await admin.unsafe(`CREATE ROLE "${roleName}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '${rolePassword}'`);
  await admin.unsafe(`CREATE DATABASE "${testDatabase}" OWNER "${roleName}"`);
  const databaseAdmin = postgres({ ...conn, database: testDatabase, max: 1 });
  await databaseAdmin.unsafe(`GRANT USAGE, CREATE ON SCHEMA public TO "${roleName}"`);
  await databaseAdmin`GRANT USAGE, CREATE ON SCHEMA public TO visitmi_audit_owner`;
  await databaseAdmin.end();
  await admin.unsafe(`GRANT visitmi_app TO "${roleName}"`);
  await admin.unsafe(`GRANT visitmi_audit_owner TO "${roleName}"`);
  await admin.unsafe(`GRANT visitmi_audit_maintenance TO "${roleName}"`);

  migrator = postgres({ ...conn, database: testDatabase, username: roleName, password: rolePassword, max: 1 });
  auditAdmin = postgres({ ...conn, database: testDatabase, max: 1 });
  await migrator`CREATE TABLE "SchemaMigrations" (id text PRIMARY KEY, applied_at timestamptz DEFAULT now())`;
  await migrator`CREATE TABLE "Organizations" (id uuid PRIMARY KEY)`;
  await migrator`CREATE TABLE "Users" (
    id uuid PRIMARY KEY, organization_id uuid, totp_secret text,
    google_access_token text, google_refresh_token text
  )`;
  await migrator`CREATE TABLE "Employee" (
    id uuid PRIMARY KEY, user_id uuid, organization_id uuid, department uuid,
    google_access_token text, google_refresh_token text
  )`;
  await migrator`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY, employee_id uuid, organization_id uuid,
    check_in timestamptz, check_out timestamptz, date_time timestamptz,
    is_preschedule boolean, is_approve boolean, is_rejected boolean
  )`;
  await migrator`CREATE TABLE "Audits" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(), audit_record jsonb)`;
  await migrator`CREATE TABLE "EmailOtp" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar(255), otp bigint,
    expires_at timestamptz, organization_id uuid
  )`;
  await migrator`GRANT USAGE ON SCHEMA public TO visitmi_app`;
  await migrator`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO visitmi_app`;
  await migrator`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO visitmi_app`;

  const migrationSql = await fs.readFile(path.resolve("db/migrations/001_security_and_constraints.sql"), "utf8");
  migrationClient = new pg.Client({
    host: conn.host,
    port: conn.port,
    database: testDatabase,
    user: roleName,
    password: rolePassword,
  });
  await migrationClient.connect();
  await migrationClient.query(migrationSql);
  await migrationClient.query(migrationSql);
  ({ applyConcurrentIndexes } = await import("../db/migrations/applyConcurrentIndexes.js"));
  await applyConcurrentIndexes(migrationClient);
  await applyConcurrentIndexes(migrationClient);
  const concurrentMigrationSql = await fs.readFile(path.resolve("db/migrations/002_concurrent_indexes.sql"), "utf8");
  [concurrentIndexDriftGuard] = concurrentMigrationSql.match(/DO \$\$[\s\S]*?END \$\$;/) ?? [];
  assert.ok(concurrentIndexDriftGuard, "migration 002 must include its catalog drift guard");
  await migrationClient.query(concurrentIndexDriftGuard);
  await migrationClient.end();
  migrationClient = null;
});

after(async () => {
  if (migrationClient) await migrationClient.end().catch(() => {});
  if (migrator) await migrator.end({ timeout: 1 });
  if (auditAdmin) await auditAdmin.end({ timeout: 1 });
  if (admin && testDatabase) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
    for (const role of rolesCreatedByTest.reverse()) {
      await admin.unsafe(`DROP ROLE IF EXISTS "${role}"`);
    }
    await admin.end({ timeout: 1 });
  }
});

test("runs migrations without elevated role attributes and denies audit modification", async () => {
  const [migrationRole] = await migrator`
    SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls
    FROM pg_roles WHERE rolname = current_user
  `;
  assert.deepEqual(migrationRole, {
    rolsuper: false,
    rolcreatedb: false,
    rolcreaterole: false,
    rolbypassrls: false,
  });
  const [permissions] = await auditAdmin`
    SELECT pg_get_userbyid(relowner) AS owner
    FROM pg_class WHERE oid = 'public."Audits"'::regclass
  `;
  assert.equal(permissions.owner, "visitmi_audit_owner");
  await migrator`SET ROLE visitmi_app`;
  await migrator`INSERT INTO "Audits" (audit_record) VALUES ('{}')`;
  await assert.rejects(migrator`UPDATE "Audits" SET audit_record = '{}'`);
  await assert.rejects(migrator`DELETE FROM "Audits"`);
  await assert.rejects(migrator`TRUNCATE "Audits"`);
  await migrator`RESET ROLE`;
});

test("security migration adds the replay and lockout state for authenticator OTPs", async () => {
  const [columns] = await auditAdmin`
    SELECT count(*)::int AS count
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Users'
      AND column_name = ANY(${auditAdmin.array([
        "totp_last_verified_step",
        "totp_attempts",
        "totp_locked_until",
      ])}::text[])
  `;
  assert.equal(columns.count, 3);
});

test("retention function removes only audit rows older than 365 days", async () => {
  await auditAdmin`INSERT INTO "Audits" (created_at, audit_record)
    VALUES (now() - interval '366 days', '{}'), (now(), '{}')`;
  await migrator`SET ROLE visitmi_audit_maintenance`;
  const [pruned] = await migrator`SELECT public.visitmi_prune_audits() AS count`;
  await migrator`RESET ROLE`;
  assert.equal(Number(pruned.count), 1);
  const [remaining] = await auditAdmin`SELECT count(*)::int AS count FROM "Audits"`;
  assert.equal(remaining.count, 2);
  const [oldRows] = await auditAdmin`SELECT count(*)::int AS count FROM "Audits" WHERE created_at < now() - interval '365 days'`;
  assert.equal(oldRows.count, 0);
});

test("concurrent indexes remain valid after repeat application", async () => {
  const [indexes] = await auditAdmin`
    SELECT count(*)::int AS count
    FROM pg_index i
    JOIN pg_class idx ON idx.oid = i.indexrelid
    JOIN pg_namespace ns ON ns.oid = idx.relnamespace
    WHERE ns.nspname = 'public'
      AND idx.relname = ANY(${auditAdmin.array([
        "Appointments_active_walkins_idx",
        "Appointments_pending_review_idx",
        "FileAssets_org_active_bytes_idx",
        "EmailOtp_email_purpose_lookup_idx",
      ])}::text[])
      AND i.indisvalid
  `;
  assert.equal(indexes.count, 4);

  const connection = getLocalConnection();
  const driftClient = new pg.Client({
    host: connection.host,
    port: connection.port,
    database: testDatabase,
    user: roleName,
    password: rolePassword,
  });
  await driftClient.connect();
  try {
    await driftClient.query('CREATE TABLE "WrongIndexTarget" (organization_id uuid, check_in timestamptz, is_preschedule boolean, check_out timestamptz)');
    await driftClient.query('DROP INDEX CONCURRENTLY public."Appointments_active_walkins_idx"');
    await driftClient.query('CREATE INDEX CONCURRENTLY "Appointments_active_walkins_idx" ON public."WrongIndexTarget" (organization_id, check_in) WHERE is_preschedule = false AND check_out IS NULL');
    await assert.rejects(applyConcurrentIndexes(driftClient), /Valid index Appointments_active_walkins_idx has drifted/);
    await assert.rejects(driftClient.query(concurrentIndexDriftGuard), /Valid index Appointments_active_walkins_idx has drifted/);
    const { rows: preserved } = await driftClient.query(`
      SELECT i.indisvalid, tbl.relname AS table_name
      FROM pg_index i JOIN pg_class idx ON idx.oid = i.indexrelid
      JOIN pg_class tbl ON tbl.oid = i.indrelid
      WHERE idx.relname = 'Appointments_active_walkins_idx'
    `);
    assert.equal(preserved[0].indisvalid, true);
    assert.equal(preserved[0].table_name, "WrongIndexTarget");
  } finally {
    await driftClient.end();
  }
});
