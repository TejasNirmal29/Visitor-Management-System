import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import dotenv from "dotenv";
import postgres from "postgres";
import path from "node:path";

dotenv.config({ path: path.resolve(".env") });

let adminDb;
let db;
let testDbName;
let setPassIdService;
let checkOutService;
let chekIsApproveService;
const orgId = "d6100000-0000-4000-8000-000000000001";
const otherOrgId = "d6100000-0000-4000-8000-000000000002";
const appointmentId = "d6100000-0000-4000-8000-000000000010";
const orgAdmin = { id: "d6100000-0000-4000-8000-000000000030", role: "admin", organization_id: orgId };

before(async () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`);
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname) || /prod|production/i.test(parsed.pathname)) {
    throw new Error("Visitor pass integration tests refuse non-local/non-development PostgreSQL");
  }

  const connection = {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
  };
  testDbName = `visitmi_pass_id_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  adminDb = postgres({ ...connection, database: decodeURIComponent(parsed.pathname.slice(1)), max: 1 });
  await adminDb.unsafe(`CREATE DATABASE "${testDbName}"`);
  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDbName;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;
  db = (await import("../db/database.js")).default;
  ({ setPassIdService, checkOutService, chekIsApproveService } = await import("../services/receptionist.service.js"));

  await db`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL,
    branch_id uuid,
    employee_id uuid,
    visitor_id uuid,
    entry_decision text NOT NULL DEFAULT 'pending',
    pass_id text,
    is_approve boolean DEFAULT false,
    is_rejected boolean DEFAULT false,
    check_in timestamptz,
    check_out timestamptz,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    visitor_category varchar(100) DEFAULT 'guest'
  )`;
  await db`CREATE TABLE "Audits" (
    id bigserial PRIMARY KEY,
    ip_address text,
    audit_record jsonb,
    action text,
    organization_id uuid
  )`;
  await db`CREATE TABLE "Users" (
    id uuid PRIMARY KEY, first_name text, last_name text, email text, phone text, organization_id uuid
  )`;
  await db`CREATE TABLE "Employee" (
    id uuid PRIMARY KEY, user_id uuid, organization_id uuid
  )`;
  await db`CREATE TABLE "BranchMemberships" (
    user_id uuid NOT NULL, organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    access_role text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "Visitors" (
    id uuid PRIMARY KEY, first_name text, last_name text, email text, phone text,
    company text, position text, user_id uuid, organization_id uuid,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    visitor_category varchar(100) DEFAULT 'guest'
  )`;
  await db`CREATE TABLE "VisitorBlacklist" (
    organization_id uuid NOT NULL, visitor_id uuid NOT NULL, revoked_at timestamptz,
    PRIMARY KEY (organization_id, visitor_id)
  )`;
  await db`INSERT INTO "Users" (id, first_name, last_name, email, phone, organization_id)
    VALUES ('d6100000-0000-4000-8000-000000000020', 'Host', 'User', 'host@example.test', '9000000000', ${orgId})`;
  await db`INSERT INTO "Employee" (id, user_id, organization_id)
    VALUES ('d6100000-0000-4000-8000-000000000021', 'd6100000-0000-4000-8000-000000000020', ${orgId})`;
  await db`INSERT INTO "Visitors" (id, first_name, last_name, email, phone, organization_id)
    VALUES ('d6100000-0000-4000-8000-000000000022', 'Test', 'Visitor', 'visitor@example.test', '9000000001', ${orgId})`;
  await db`INSERT INTO "Appointments" (id, organization_id, is_approve)
    VALUES (${appointmentId}, ${orgId}, true)`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (adminDb && testDbName) {
    await adminDb.unsafe(`DROP DATABASE IF EXISTS "${testDbName}" WITH (FORCE)`);
    await adminDb.end({ timeout: 1 });
  }
});

test("pass ID assignment is tenant-scoped and cannot overwrite an existing ID", async () => {
  const assigned = await setPassIdService(appointmentId, { pass_id: "  VM-1001  " }, orgAdmin);
  assert.equal(assigned.pass_id, "VM-1001");

  await assert.rejects(
    setPassIdService(appointmentId, { pass_id: "VM-1002" }, orgAdmin),
    (error) => error.statusCode === 409,
  );
  await assert.rejects(
    setPassIdService(appointmentId, { pass_id: "VM-1002" }, { ...orgAdmin, organization_id: otherOrgId }),
    (error) => error.statusCode === 404,
  );

  const [stored] = await db`SELECT pass_id FROM "Appointments" WHERE id = ${appointmentId}`;
  assert.equal(stored.pass_id, "VM-1001");
});

test("only an approved, active appointment can receive a visit pass ID", async () => {
  const pendingId = "d6100000-0000-4000-8000-000000000013";
  const rejectedId = "d6100000-0000-4000-8000-000000000014";
  const checkedOutId = "d6100000-0000-4000-8000-000000000015";
  await db`INSERT INTO "Appointments" (id, organization_id, is_approve, is_rejected)
    VALUES (${pendingId}, ${orgId}, false, false), (${rejectedId}, ${orgId}, false, true), (${checkedOutId}, ${orgId}, true, false)`;
  await db`UPDATE "Appointments" SET check_out = NOW() WHERE id = ${checkedOutId}`;

  await assert.rejects(
    setPassIdService(pendingId, { pass_id: "VM-PENDING" }, orgAdmin),
    (error) => error.statusCode === 409 && /approve/i.test(error.message),
  );
  await assert.rejects(
    setPassIdService(rejectedId, { pass_id: "VM-REJECTED" }, orgAdmin),
    (error) => error.statusCode === 409 && /rejected/i.test(error.message),
  );
  await assert.rejects(
    setPassIdService(checkedOutId, { pass_id: "VM-CHECKED-OUT" }, orgAdmin),
    (error) => error.statusCode === 409 && /checked-out/i.test(error.message),
  );
  const [unchanged] = await db`
    SELECT COUNT(*)::int AS count FROM "Appointments"
    WHERE (id = ${pendingId} OR id = ${rejectedId} OR id = ${checkedOutId})
      AND pass_id IS NOT NULL
  `;
  assert.equal(unchanged.count, 0);
});

test("receptionist approval generates a visit pass ID and rejection does not", async () => {
  const approvedId = "d6100000-0000-4000-8000-000000000016";
  const rejectedId = "d6100000-0000-4000-8000-000000000017";
  for (const id of [approvedId, rejectedId]) {
    await db`INSERT INTO "Appointments" (id, organization_id, employee_id, visitor_id)
      VALUES (${id}, ${orgId}, 'd6100000-0000-4000-8000-000000000021', 'd6100000-0000-4000-8000-000000000022')`;
  }

  const approved = await chekIsApproveService(true, approvedId, orgAdmin, "127.0.0.1");
  assert.match(approved.amp.pass_id, /^VIS-[0-9A-F]{16}$/);
  const rejected = await chekIsApproveService(false, rejectedId, orgAdmin, "127.0.0.1");
  assert.equal(rejected.amp.pass_id, null);
  assert.equal(rejected.amp.is_rejected, true);
});

test("concurrent assignments keep the first committed visit pass ID", async () => {
  const id = "d6100000-0000-4000-8000-000000000011";
  await db`INSERT INTO "Appointments" (id, organization_id, is_approve) VALUES (${id}, ${orgId}, true)`;

  const results = await Promise.allSettled([
    setPassIdService(id, { pass_id: "VM-RACE-A" }, orgAdmin),
    setPassIdService(id, { pass_id: "VM-RACE-B" }, orgAdmin),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected" && result.reason.statusCode === 409).length, 1);
  const [stored] = await db`SELECT pass_id FROM "Appointments" WHERE id = ${id}`;
  assert.ok(["VM-RACE-A", "VM-RACE-B"].includes(stored.pass_id));
});

test("checkout requires an approved appointment with an assigned visit pass ID", async () => {
  const id = "d6100000-0000-4000-8000-000000000012";
  await db`INSERT INTO "Appointments" (id, organization_id, is_approve) VALUES (${id}, ${orgId}, true)`;
  await assert.rejects(
    checkOutService(id, orgAdmin, "127.0.0.1"),
    (error) => error.statusCode === 409 && /pass ID/i.test(error.message),
  );
});
