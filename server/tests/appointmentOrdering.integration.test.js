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
let getAppointmentsService;
const organizationId = "43000000-0000-4000-8000-000000000001";
const appointmentIds = [1, 2, 3, 4].map((n) => `43000000-0000-4000-8000-${String(n).padStart(12, "0")}`);

before(async () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`);
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname) || /prod|production/i.test(parsed.pathname)) {
    throw new Error("Appointment ordering integration tests refuse non-local/non-development PostgreSQL");
  }
  const connection = {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
  };
  testDbName = `visitmi_appointments_order_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  adminDb = postgres({ ...connection, database: decodeURIComponent(parsed.pathname.slice(1)), max: 1 });
  await adminDb.unsafe(`CREATE DATABASE "${testDbName}"`);
  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDbName;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;
  db = (await import("../db/database.js")).default;
  ({ getAppointmentsService } = await import("../services/appointmentService.js"));

  await db`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY, created_at timestamptz DEFAULT now(), check_in timestamptz, check_out timestamptz,
    date_time timestamptz NOT NULL, is_preschedule boolean DEFAULT false, is_approve boolean DEFAULT false,
    is_rejected boolean DEFAULT false, pass_id text, visitor_img text, employee_id uuid, visitor_id uuid,
    organization_id uuid NOT NULL, branch_id uuid, gate_id uuid, is_laptop boolean DEFAULT false, make text, model text, serial_no text,
    is_vehicle boolean DEFAULT false, vehicle_no text, visitor_company text, visitor_position text, other_person_name text,
    other_department text, other_person_phone text, other_person_email text,
    id_document_type varchar(50) DEFAULT NULL, id_document_name varchar(100) DEFAULT NULL, id_document_number varchar(100) DEFAULT NULL,
    id_document_url text DEFAULT NULL,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    disclaimer_accepted boolean DEFAULT false,
    visitor_category varchar(100) DEFAULT 'guest'
  )`;
  await db`CREATE TABLE "Employee" (id uuid PRIMARY KEY, position text, department uuid, user_id uuid, organization_id uuid)`;
  await db`CREATE TABLE "Users" (id uuid PRIMARY KEY, first_name text, last_name text, email text, phone text, organization_id uuid)`;
  await db`CREATE TABLE "Visitors" (
    id uuid PRIMARY KEY, organization_id uuid, position text, company text, is_laptop boolean,
    laptop_make text, laptop_model text, laptop_serial_no text, is_vehicle boolean, vehicle_no text,
    first_name text, last_name text, email text, phone text, user_id uuid, photo text,
    id_document_type varchar(50) DEFAULT NULL, id_document_name varchar(100) DEFAULT NULL, id_document_number varchar(100) DEFAULT NULL,
    id_document_url text DEFAULT NULL,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    disclaimer_accepted boolean DEFAULT false,
    visitor_category varchar(100) DEFAULT 'guest'
  )`;
  await db`CREATE TABLE "Organizations" (id uuid PRIMARY KEY, name text)`;
  await db`CREATE TABLE "Branches" (id uuid PRIMARY KEY, organization_id uuid, name text, is_active boolean DEFAULT true)`;
  await db`CREATE TABLE "Gates" (id uuid PRIMARY KEY, organization_id uuid, branch_id uuid, name text, is_active boolean DEFAULT true)`;
  await db`CREATE TABLE "VisitorBlacklist" (organization_id uuid NOT NULL, visitor_id uuid NOT NULL, reason text, revoked_at timestamptz, PRIMARY KEY (organization_id, visitor_id))`;
  await db`ALTER TABLE "Appointments" ADD COLUMN entry_decision text NOT NULL DEFAULT 'pending', ADD COLUMN entry_decided_by uuid, ADD COLUMN entry_decided_at timestamptz, ADD COLUMN blacklisted_at_check_in boolean NOT NULL DEFAULT false`;
  await db`INSERT INTO "Organizations"(id, name) VALUES (${organizationId}, 'Synthetic Organization')`;
  await db`INSERT INTO "Users" VALUES ('43000000-0000-4000-8000-000000000011','Host','One','host@example.invalid','9876543210',${organizationId})`;
  await db`INSERT INTO "Employee" VALUES ('43000000-0000-4000-8000-000000000021','Host',NULL,'43000000-0000-4000-8000-000000000011',${organizationId})`;
  await db`INSERT INTO "Branches" (id, organization_id, name) VALUES ('43000000-0000-4000-8000-000000000051', ${organizationId}, 'Main Branch')`;
  const tiedTimestamp = new Date(Date.now() - 24 * 60 * 60 * 1000);
  for (let n = 1; n <= 4; n++) {
    const visitorId = `43000000-0000-4000-8000-${String(n + 20).padStart(12, "0")}`;
    const visitorUserId = `43000000-0000-4000-8000-${String(n + 30).padStart(12, "0")}`;
    await db`INSERT INTO "Users" VALUES (${visitorUserId},'Visitor',${String(n)},${`v${n}@example.invalid`},'9876543211',${organizationId})`;
    await db`INSERT INTO "Visitors" (id,organization_id,first_name,last_name,email,phone,user_id) VALUES (${visitorId},${organizationId},'Visitor',${String(n)},${`v${n}@example.invalid`},'9876543211',${visitorUserId})`;
    await db`UPDATE "Visitors" SET is_laptop = true, laptop_make = 'Prior visit laptop', is_vehicle = true, vehicle_no = 'PRIOR-PLATE' WHERE id = ${visitorId}`;
    const timestamp = n <= 2 ? tiedTimestamp : new Date(Date.now() - n * 24 * 60 * 60 * 1000);
    await db`INSERT INTO "Appointments" (id,date_time,employee_id,visitor_id,organization_id,branch_id)
      VALUES (${appointmentIds[n - 1]}, ${timestamp}, '43000000-0000-4000-8000-000000000021', ${visitorId}, ${organizationId}, '43000000-0000-4000-8000-000000000051')`;
  }
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (adminDb && testDbName) {
    await adminDb.unsafe(`DROP DATABASE IF EXISTS "${testDbName}" WITH (FORCE)`);
    await adminDb.end({ timeout: 1 });
  }
});

test("past appointments sort newest first consistently across server pages", async () => {
  const user = { id: "43000000-0000-4000-8000-000000000011", role: "admin", organization_id: organizationId };
  const storedOrder = await db`SELECT id FROM "Appointments" ORDER BY date_time DESC, id DESC`;
  assert.deepEqual(storedOrder.map((row) => row.id), appointmentIds.slice(0, 2).reverse().concat(appointmentIds.slice(2)));
  const page1 = await getAppointmentsService({ type: "past", page: 1, limit: 2 }, user);
  const page2 = await getAppointmentsService({ type: "past", page: 2, limit: 2 }, user);
  assert.deepEqual(page1.data.map((row) => row.appointment_id), appointmentIds.slice(0, 2).reverse());
  assert.deepEqual(page2.data.map((row) => row.appointment_id), appointmentIds.slice(2));
  assert.equal(page1.pagination.total, 4);
  assert.ok(page1.data.every((row) => row.is_laptop === true && row.is_vehicle === true && row.laptop_make === "Prior visit laptop" && row.vehicle_no === "PRIOR-PLATE"));
});
