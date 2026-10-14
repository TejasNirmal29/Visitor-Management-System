import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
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
let runtimeClient;
let migrationClient;
let testDatabase;
let roleName;
let rolePassword;
let runtimeRoleName;
let runtimeRolePassword;
let rolesCreatedByTest = [];
let applyConcurrentIndexes;
let concurrentIndexDriftGuard;

before(async () => {
  const conn = getLocalConnection();
  testDatabase = `visitmi_migration_test_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  roleName = `visitmi_migrator_test_${process.pid}`;
  rolePassword = crypto.randomBytes(32).toString("hex");
  runtimeRoleName = `visitmi_runtime_test_${process.pid}`;
  runtimeRolePassword = crypto.randomBytes(32).toString("hex");
  admin = postgres({ ...conn, database: conn.baseDatabase, max: 1 });

  for (const role of ["visitmi_audit_owner", "visitmi_app", "visitmi_audit_maintenance", roleName, runtimeRoleName]) {
    const [found] = await admin`SELECT 1 FROM pg_roles WHERE rolname = ${role}`;
    if (!found) rolesCreatedByTest.push(role);
  }
  if (rolesCreatedByTest.includes("visitmi_audit_owner")) await admin`CREATE ROLE visitmi_audit_owner NOLOGIN`;
  if (rolesCreatedByTest.includes("visitmi_app")) await admin`CREATE ROLE visitmi_app NOLOGIN`;
  if (rolesCreatedByTest.includes("visitmi_audit_maintenance")) await admin`CREATE ROLE visitmi_audit_maintenance NOLOGIN`;
  await admin.unsafe(`CREATE ROLE "${roleName}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '${rolePassword}'`);
  await admin.unsafe(`CREATE ROLE "${runtimeRoleName}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '${runtimeRolePassword}'`);
  await admin.unsafe(`CREATE DATABASE "${testDatabase}" OWNER "${roleName}"`);
  const databaseAdmin = postgres({ ...conn, database: testDatabase, max: 1 });
  await databaseAdmin.unsafe(`GRANT USAGE, CREATE ON SCHEMA public TO "${roleName}"`);
  await databaseAdmin`GRANT USAGE, CREATE ON SCHEMA public TO visitmi_audit_owner`;
  await databaseAdmin.end();
  await admin.unsafe(`GRANT visitmi_app TO "${roleName}"`);
  await admin.unsafe(`GRANT visitmi_app TO "${runtimeRoleName}"`);
  await admin.unsafe(`GRANT visitmi_audit_owner TO "${roleName}"`);
  await admin.unsafe(`GRANT visitmi_audit_maintenance TO "${roleName}"`);

  migrator = postgres({ ...conn, database: testDatabase, username: roleName, password: rolePassword, max: 1 });
  runtimeClient = postgres({ ...conn, database: testDatabase, username: runtimeRoleName, password: runtimeRolePassword, max: 1 });
  auditAdmin = postgres({ ...conn, database: testDatabase, max: 1 });
  await migrator`CREATE TABLE "SchemaMigrations" (id text PRIMARY KEY, applied_at timestamptz DEFAULT now())`;
  await migrator`CREATE TABLE "Organizations" (id uuid PRIMARY KEY, org_admin_id uuid)`;
  await migrator`CREATE TABLE "Users" (
    id uuid PRIMARY KEY, organization_id uuid, role text, phone bigint,
    first_name text, last_name text, email text, birth_date date, is_active boolean DEFAULT true,
    totp_secret text, is_2fa_enabled boolean NOT NULL DEFAULT false,
    google_access_token text, google_refresh_token text
  )`;
  await migrator`CREATE TABLE "Departments" (id uuid PRIMARY KEY, organization_id uuid NOT NULL, name text)`;
  await migrator`CREATE TABLE "Employee" (
    id uuid PRIMARY KEY, user_id uuid, organization_id uuid, department uuid,
    google_access_token text, google_refresh_token text
  )`;
  await migrator`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY, employee_id uuid, visitor_id uuid, organization_id uuid,
    check_in timestamptz, check_out timestamptz, date_time timestamptz,
    is_preschedule boolean, is_approve boolean, is_rejected boolean
  )`;
  await migrator`CREATE TABLE "Visitors" (id uuid PRIMARY KEY, organization_id uuid NOT NULL)`;
  await migrator`CREATE TABLE "Audits" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(), audit_record jsonb)`;
  await migrator`CREATE TABLE "EmailOtp" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar(255), otp bigint,
    expires_at timestamptz, organization_id uuid
  )`;

  // Synthetic legacy rows exercise the ordered backfill and OTP invalidation
  // without importing any production records.
  await migrator`INSERT INTO "Organizations" (id) VALUES
    ('41000000-0000-4000-8000-000000000001'),
    ('41000000-0000-4000-8000-000000000002')`;
  await migrator`INSERT INTO "Users" (id, organization_id, role, phone) VALUES
    ('41000000-0000-4000-8000-000000000011', '41000000-0000-4000-8000-000000000001', 'employee', 9876543210)`;
  await migrator`INSERT INTO "Employee" (id, user_id, organization_id) VALUES
    ('41000000-0000-4000-8000-000000000021', '41000000-0000-4000-8000-000000000011', NULL)`;
  await migrator`INSERT INTO "Visitors" (id, organization_id) VALUES
    ('41000000-0000-4000-8000-000000000041', '41000000-0000-4000-8000-000000000001')`;
  await migrator`INSERT INTO "Appointments"
    (id, employee_id, visitor_id, organization_id, is_preschedule, is_approve, is_rejected)
    VALUES ('41000000-0000-4000-8000-000000000051',
      '41000000-0000-4000-8000-000000000021', '41000000-0000-4000-8000-000000000041',
      '41000000-0000-4000-8000-000000000001', false, false, false)`;
  await migrator`INSERT INTO "EmailOtp" (id, email, otp, expires_at, organization_id)
    VALUES ('41000000-0000-4000-8000-000000000061', 'legacy@example.invalid', 123456,
      now() + interval '5 minutes', '41000000-0000-4000-8000-000000000001')`;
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
  const appointmentValidationSql = await fs.readFile(path.resolve("db/migrations/005_validate_appointment_constraints.sql"), "utf8");
  const approvalTokenSql = await fs.readFile(path.resolve("db/migrations/006_appointment_approval_tokens.sql"), "utf8");
  const tenantRelationshipsSql = await fs.readFile(path.resolve("db/migrations/007_tenant_relationship_constraints.sql"), "utf8");
  const staffPhoneSql = await fs.readFile(path.resolve("db/migrations/008_tenant_staff_phone_uniqueness.sql"), "utf8");
  const employeeVehiclesSql = await fs.readFile(path.resolve("db/migrations/003_employee_vehicles.sql"), "utf8");
  const employeeTenantSql = await fs.readFile(path.resolve("db/migrations/004_employee_tenant_backfill.sql"), "utf8");
  await migrationClient.query(employeeVehiclesSql);
  await migrationClient.query(employeeVehiclesSql);
  await migrationClient.query(employeeTenantSql);
  await migrationClient.query(employeeTenantSql);
  await migrationClient.query(appointmentValidationSql);
  await migrationClient.query(appointmentValidationSql);
  await migrationClient.query(approvalTokenSql);
  await migrationClient.query(approvalTokenSql);
  await migrationClient.query(tenantRelationshipsSql);
  await migrationClient.query(tenantRelationshipsSql);
  await migrationClient.query(staffPhoneSql);
  await migrationClient.query(staffPhoneSql);
  const mfaSessionSql = await fs.readFile(path.resolve("db/migrations/009_mfa_session_hardening.sql"), "utf8");
  await migrator`UPDATE "Users" SET totp_secret_enc = 'synthetic-pending-ciphertext'
    WHERE id = '41000000-0000-4000-8000-000000000011'`;
  await migrationClient.query(mfaSessionSql);
  await migrationClient.query(mfaSessionSql);
  const [mfaMigrationState] = await migrator`
    SELECT session_version, totp_secret_enc, totp_pending_secret_enc,
           totp_pending_expires_at < NOW() AS pending_expired
    FROM "Users" WHERE id = '41000000-0000-4000-8000-000000000011'
  `;
  assert.equal(mfaMigrationState.session_version, "0");
  assert.equal(mfaMigrationState.totp_secret_enc, null);
  assert.equal(mfaMigrationState.totp_pending_secret_enc, "synthetic-pending-ciphertext");
  assert.equal(mfaMigrationState.pending_expired, true);
  const [sessionMigrationLedger] = await migrator`
    SELECT count(*)::int AS count FROM "SchemaMigrations"
    WHERE id = '009-mfa-session-hardening-v1'
  `;
  assert.equal(sessionMigrationLedger.count, 1);
  const totpChallengesSql = await fs.readFile(path.resolve("db/migrations/010_totp_login_challenges.sql"), "utf8");
  await migrationClient.query(totpChallengesSql);
  await migrationClient.query(totpChallengesSql);
  ({ applyConcurrentIndexes } = await import("../db/migrations/applyConcurrentIndexes.js"));
  await applyConcurrentIndexes(migrationClient);
  await applyConcurrentIndexes(migrationClient);
  const concurrentMigrationSql = await fs.readFile(path.resolve("db/migrations/002_concurrent_indexes.sql"), "utf8");
  [concurrentIndexDriftGuard] = concurrentMigrationSql.match(/DO \$\$[\s\S]*?END \$\$;/) ?? [];
  assert.ok(concurrentIndexDriftGuard, "migration 002 must include its catalog drift guard");
  await migrationClient.query(concurrentIndexDriftGuard);
});

after(async () => {
  if (migrationClient) await migrationClient.end().catch(() => {});
  if (runtimeClient) await runtimeClient.end({ timeout: 1 });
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
  const [runtimeRole] = await auditAdmin`
    SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls,
      pg_has_role(rolname, 'visitmi_app', 'MEMBER') AS has_app_role
    FROM pg_roles WHERE rolname = ${runtimeRoleName}
  `;
  assert.deepEqual(runtimeRole, {
    rolcanlogin: true,
    rolsuper: false,
    rolcreatedb: false,
    rolcreaterole: false,
    rolbypassrls: false,
    has_app_role: true,
  });
  await runtimeClient`INSERT INTO "Audits" (audit_record) VALUES ('{"source":"synthetic-runtime-test"}')`;
  await runtimeClient`SELECT count(*) FROM "Audits"`;
  for (const operation of [
    runtimeClient`UPDATE "Audits" SET audit_record = '{}'`,
    runtimeClient`DELETE FROM "Audits"`,
    runtimeClient`TRUNCATE "Audits"`,
    runtimeClient`CREATE TABLE public.runtime_schema_change_must_fail (id integer)`,
    runtimeClient`ALTER TABLE public."SchemaMigrations" ADD COLUMN runtime_schema_change_must_fail integer`,
  ]) {
    await assert.rejects(operation, (error) => error.code === "42501");
  }

  await migrator`SET ROLE visitmi_app`;
  await migrator`INSERT INTO "Audits" (audit_record) VALUES ('{}')`;
  await assert.rejects(migrator`UPDATE "Audits" SET audit_record = '{}'`);
  await assert.rejects(migrator`DELETE FROM "Audits"`);
  await assert.rejects(migrator`TRUNCATE "Audits"`);
  await migrator`RESET ROLE`;
});

test("ordered migrations preserve synthetic legacy rows and validate required constraints", async () => {
  const [employee] = await auditAdmin`
    SELECT organization_id FROM "Employee"
    WHERE id = '41000000-0000-4000-8000-000000000021'
  `;
  assert.equal(employee.organization_id, "41000000-0000-4000-8000-000000000001");

  const [otp] = await auditAdmin`
    SELECT id, otp, otp_hash, expires_at <= now() AS expired
    FROM "EmailOtp" WHERE id = '41000000-0000-4000-8000-000000000061'
  `;
  assert.equal(otp.id, "41000000-0000-4000-8000-000000000061");
  assert.equal(otp.otp, null);
  assert.equal(otp.otp_hash, null);
  assert.equal(otp.expired, true);

  const [counts] = await auditAdmin`
    SELECT
      (SELECT count(*)::int FROM "Appointments" WHERE id = '41000000-0000-4000-8000-000000000051') AS appointments,
      (SELECT count(*)::int FROM "EmployeeVehicles") AS employee_vehicles
  `;
  assert.equal(counts.appointments, 1);
  assert.equal(counts.employee_vehicles, 0);

  const [constraints] = await auditAdmin`
    SELECT count(*)::int AS count
    FROM pg_constraint
    WHERE conrelid = 'public."Appointments"'::regclass
      AND conname = ANY(${auditAdmin.array([
        "Appointments_employee_org_fkey",
        "chk_appointment_approve_reject_conflict",
        "chk_appointment_checkin_checkout_order",
        "appointments_visitor_tenant_fkey",
      ])}::text[])
      AND convalidated
  `;
  assert.equal(constraints.count, 4);
});

test("staff phone uniqueness is tenant scoped and leaves other tenant phone use valid", async () => {
  await assert.rejects(
    migrator`INSERT INTO "Users" (id, organization_id, role, phone)
      VALUES ('41000000-0000-4000-8000-000000000012', '41000000-0000-4000-8000-000000000001', 'admin', 9876543210)`,
    (error) => error.code === "23505" && (error.constraint_name || error.constraint) === "Users_org_staff_phone_key",
  );
  await migrator`INSERT INTO "Users" (id, organization_id, role, phone)
    VALUES ('41000000-0000-4000-8000-000000000013', '41000000-0000-4000-8000-000000000002', 'employee', 9876543210)`;
  const [index] = await migrator`
    SELECT i.indisvalid
    FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'Users_org_staff_phone_key'
  `;
  assert.equal(index.indisvalid, true);
});

test("migration 008 preserves and rejects a valid mismatched index, then repairs an interrupted invalid index", async () => {
  const migrationSql = await fs.readFile(path.resolve("db/migrations/008_tenant_staff_phone_uniqueness.sql"), "utf8");

  await migrationClient.query('DROP INDEX CONCURRENTLY public."Users_org_staff_phone_key"');
  await migrationClient.query('CREATE UNIQUE INDEX CONCURRENTLY "Users_org_staff_phone_key" ON public."Users" (email) WHERE email IS NOT NULL');
  await assert.rejects(migrationClient.query(migrationSql), /Valid public\.Users_org_staff_phone_key has drifted/);
  await migrationClient.query("ROLLBACK");
  const [preservedMismatch] = await migrationClient.query(`
    SELECT i.indisvalid, i.indisunique, pg_get_indexdef(i.indexrelid) AS definition
    FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'Users_org_staff_phone_key'
  `).then(({ rows }) => rows);
  assert.equal(preservedMismatch.indisvalid, true);
  assert.equal(preservedMismatch.indisunique, true);
  assert.match(preservedMismatch.definition, /\(email\)/);

  await migrationClient.query('DROP INDEX CONCURRENTLY public."Users_org_staff_phone_key"');
  await migrationClient.query(`CREATE UNIQUE INDEX CONCURRENTLY "Users_org_staff_phone_key" ON public."Users" (organization_id, phone) WHERE organization_id IS NOT NULL AND phone IS NOT NULL AND role IN ('admin', 'employee', 'user', 'receptionist')`);
  const [validAfterRetry] = await migrationClient.query(`
    SELECT i.indisvalid, pg_get_indexdef(i.indexrelid) AS definition
    FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'Users_org_staff_phone_key'
  `).then(({ rows }) => rows);
  assert.equal(validAfterRetry.indisvalid, true);
  assert.match(validAfterRetry.definition, /organization_id, phone/);

  await migrationClient.query('DROP INDEX CONCURRENTLY public."Users_org_staff_phone_key"');
  await migrationClient.query(`INSERT INTO public."Users" (id, organization_id, role, phone) VALUES ('41000000-0000-4000-8000-000000000015', '41000000-0000-4000-8000-000000000001', 'employee', 9876543210)`);
  await assert.rejects(
    migrationClient.query(`CREATE UNIQUE INDEX CONCURRENTLY "Users_org_staff_phone_key" ON public."Users" (organization_id, phone) WHERE organization_id IS NOT NULL AND phone IS NOT NULL AND role IN ('admin', 'employee', 'user', 'receptionist')`),
    (error) => error.code === "23505",
  );
  await migrationClient.query(`DELETE FROM public."Users" WHERE id = '41000000-0000-4000-8000-000000000015'`);
  const [invalidIndex] = await migrationClient.query(`
    SELECT i.indisvalid FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'Users_org_staff_phone_key'
  `).then(({ rows }) => rows);
  assert.equal(invalidIndex.indisvalid, false);
  await migrationClient.query(migrationSql);
  const [repairedIndex] = await migrationClient.query(`
    SELECT i.indisvalid FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'Users_org_staff_phone_key'
  `).then(({ rows }) => rows);
  assert.equal(repairedIndex.indisvalid, true);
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
  const [before] = await auditAdmin`SELECT count(*)::int AS count FROM "Audits"`;
  await auditAdmin`INSERT INTO "Audits" (created_at, audit_record)
    VALUES (now() - interval '366 days', '{}'), (now(), '{}')`;
  await migrator`SET ROLE visitmi_audit_maintenance`;
  const [pruned] = await migrator`SELECT public.visitmi_prune_audits() AS count`;
  await migrator`RESET ROLE`;
  assert.equal(Number(pruned.count), 1);
  const [remaining] = await auditAdmin`SELECT count(*)::int AS count FROM "Audits"`;
  assert.equal(remaining.count, before.count + 1);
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

test("encrypted-secret backfill encrypts synthetic legacy credentials and is idempotent", async () => {
  const userId = "41000000-0000-4000-8000-000000000011";
  const employeeId = "41000000-0000-4000-8000-000000000021";
  const credentials = {
    totp: "synthetic-totp-secret",
    userAccess: "synthetic-user-access-token",
    userRefresh: "synthetic-user-refresh-token",
    employeeAccess: "synthetic-employee-access-token",
    employeeRefresh: "synthetic-employee-refresh-token",
  };
  await migrator`
    UPDATE "Users"
    SET is_2fa_enabled = true,
        totp_secret = ${credentials.totp},
        google_access_token = ${credentials.userAccess},
        google_refresh_token = ${credentials.userRefresh}
    WHERE id = ${userId}
  `;
  await migrator`
    UPDATE "Employee"
    SET google_access_token = ${credentials.employeeAccess},
        google_refresh_token = ${credentials.employeeRefresh}
    WHERE id = ${employeeId}
  `;

  const connection = getLocalConnection();
  const encryptionKey = crypto.randomBytes(48).toString("base64");
  const childEnv = {
    ...process.env,
    NODE_ENV: "test",
    POSTGRES_HOST: connection.host,
    POSTGRES_PORT: String(connection.port),
    POSTGRES_DB: testDatabase,
    POSTGRES_USER: roleName,
    POSTGRES_PASSWORD: rolePassword,
    DB_NAME: testDatabase,
    DB_USER: roleName,
    DB_PASSWORD: rolePassword,
    APP_ENCRYPTION_KEY: encryptionKey,
  };
  const runBackfill = () => execFileSync(
    process.execPath,
    ["scripts/backfillEncryptedSecrets.js"],
    { cwd: process.cwd(), env: childEnv, stdio: "pipe" },
  );

  runBackfill();
  const [firstRun] = await auditAdmin`
    SELECT u.totp_secret, u.totp_secret_enc,
           u.google_access_token, u.google_access_token_enc,
           u.google_refresh_token, u.google_refresh_token_enc,
           e.google_access_token AS employee_access,
           e.google_access_token_enc AS employee_access_enc,
           e.google_refresh_token AS employee_refresh,
           e.google_refresh_token_enc AS employee_refresh_enc
    FROM "Users" u JOIN "Employee" e ON e.user_id = u.id
    WHERE u.id = ${userId} AND e.id = ${employeeId}
  `;
  assert.equal(firstRun.totp_secret, null);
  assert.equal(firstRun.google_access_token, null);
  assert.equal(firstRun.google_refresh_token, null);
  assert.equal(firstRun.employee_access, null);
  assert.equal(firstRun.employee_refresh, null);
  const encryptedValues = [
    firstRun.totp_secret_enc,
    firstRun.google_access_token_enc,
    firstRun.google_refresh_token_enc,
    firstRun.employee_access_enc,
    firstRun.employee_refresh_enc,
  ];
  assert.equal(encryptedValues.every((value) => value?.startsWith("v2:")), true);

  const previousKey = process.env.APP_ENCRYPTION_KEY;
  process.env.APP_ENCRYPTION_KEY = encryptionKey;
  try {
    const { decryptSecret } = await import("../utils/cryptoSecrets.js");
    assert.equal(decryptSecret(firstRun.totp_secret_enc, userId), credentials.totp);
    assert.equal(decryptSecret(firstRun.google_access_token_enc, userId), credentials.userAccess);
    assert.equal(decryptSecret(firstRun.google_refresh_token_enc, userId), credentials.userRefresh);
    assert.equal(decryptSecret(firstRun.employee_access_enc, userId), credentials.employeeAccess);
    assert.equal(decryptSecret(firstRun.employee_refresh_enc, userId), credentials.employeeRefresh);
  } finally {
    if (previousKey === undefined) delete process.env.APP_ENCRYPTION_KEY;
    else process.env.APP_ENCRYPTION_KEY = previousKey;
  }

  runBackfill();
  const [secondRun] = await auditAdmin`
    SELECT totp_secret_enc, google_access_token_enc, google_refresh_token_enc
    FROM "Users" WHERE id = ${userId}
  `;
  const [secondEmployeeRun] = await auditAdmin`
    SELECT google_access_token_enc, google_refresh_token_enc
    FROM "Employee" WHERE id = ${employeeId}
  `;
  assert.deepEqual([
    secondRun.totp_secret_enc,
    secondRun.google_access_token_enc,
    secondRun.google_refresh_token_enc,
    secondEmployeeRun.google_access_token_enc,
    secondEmployeeRun.google_refresh_token_enc,
  ], encryptedValues);
});

test("tenant composite constraints reject cross-organization employee and visitor links", async () => {
  const orgA = "41000000-0000-4000-8000-000000000001";
  const orgB = "41000000-0000-4000-8000-000000000002";
  const userA = "41000000-0000-4000-8000-000000000014";
  const employeeA = "41000000-0000-4000-8000-000000000022";
  const departmentA = "41000000-0000-4000-8000-000000000031";
  const visitorB = "41000000-0000-4000-8000-000000000042";

  // Both organizations were already created as synthetic fixtures above.
  await migrator`INSERT INTO "Users" (id, organization_id) VALUES (${userA}, ${orgA})`;
  await migrator`INSERT INTO "Departments" (id, organization_id) VALUES (${departmentA}, ${orgA})`;
  await migrator`INSERT INTO "Employee" (id, user_id, organization_id, department)
    VALUES (${employeeA}, ${userA}, ${orgA}, ${departmentA})`;
  await migrator`INSERT INTO "Visitors" (id, organization_id) VALUES (${visitorB}, ${orgB})`;

  await assert.rejects(
    migrator`INSERT INTO "Employee" (id, user_id, organization_id)
      VALUES ('41000000-0000-4000-8000-000000000023', ${userA}, ${orgB})`,
    (error) => error.code === "23503",
  );
  await assert.rejects(
    migrator`INSERT INTO "Appointments" (id, visitor_id, organization_id)
      VALUES ('41000000-0000-4000-8000-000000000052', ${visitorB}, ${orgA})`,
    (error) => error.code === "23503",
  );

  const [validated] = await auditAdmin`
    SELECT count(*)::int AS count FROM pg_constraint
    WHERE conname = ANY(${auditAdmin.array([
      "Employee_user_tenant_fkey",
      "Employee_department_tenant_fkey",
      "appointments_visitor_tenant_fkey",
    ])}::text[]) AND convalidated
  `;
  assert.equal(validated.count, 3);
});

test("appointment checks reject conflicting decisions and checkout before check-in", async () => {
  await assert.rejects(
    migrator`INSERT INTO "Appointments" (id, is_approve, is_rejected)
      VALUES ('41000000-0000-4000-8000-000000000071', true, true)`,
    (error) => error.code === "23514",
  );
  await assert.rejects(
    migrator`INSERT INTO "Appointments" (id, check_out)
      VALUES ('41000000-0000-4000-8000-000000000072', now())`,
    (error) => error.code === "23514",
  );
});
