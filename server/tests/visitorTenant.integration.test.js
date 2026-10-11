import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import postgres from "postgres";
import dotenv from "dotenv";
import path from "node:path";
import bcrypt from "bcryptjs";

dotenv.config({ path: path.resolve(".env") });

const localConnection = () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`);
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname)) {
    throw new Error("Visitor tenant integration tests refuse non-local PostgreSQL");
  }
  const baseDatabase = decodeURIComponent(parsed.pathname.slice(1));
  if (!baseDatabase || /prod|production/i.test(baseDatabase)) {
    throw new Error("Visitor tenant tests require a local development database");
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
let db;
let checkInService;
let checkOutService;
let canAccessVisitorPhotoService;
let loginUserService;
let getEmpbySearchService;
let issueAppointmentApprovalToken;
let consumeAppointmentApproval;
let testDatabase;
const organizationA = "30000000-0000-4000-8000-000000000001";
const organizationB = "30000000-0000-4000-8000-000000000002";
const employeeA = "30000000-0000-4000-8000-000000000011";
const employeeB = "30000000-0000-4000-8000-000000000012";
const userA = "30000000-0000-4000-8000-000000000021";
const userB = "30000000-0000-4000-8000-000000000022";

before(async () => {
  const connection = localConnection();
  testDatabase = `visitmi_visitor_test_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  admin = postgres({ ...connection, database: connection.baseDatabase, max: 1 });
  await admin.unsafe(`CREATE DATABASE "${testDatabase}"`);
  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDatabase;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;
  db = (await import("../db/database.js")).default;
  ({ checkInService } = await import("../services/visitorService.js"));
  ({ checkOutService } = await import("../services/receptionist.service.js"));
  ({ canAccessVisitorPhotoService } = await import("../services/visitorService.js"));
  ({ loginUserService } = await import("../services/auth.service.js"));
  ({ getEmpbySearchService } = await import("../services/org_superAdmin.service.js"));
  ({ issueAppointmentApprovalToken, consumeAppointmentApproval } = await import("../services/appointmentApproval.service.js"));

  await db`CREATE TABLE "Plans" (
    id uuid PRIMARY KEY, storage_gb integer NOT NULL, no_of_visitors integer NOT NULL,
    is_active boolean NOT NULL DEFAULT true, features jsonb
  )`;
  await db`CREATE TABLE "Organizations" (
    id uuid PRIMARY KEY, plan_id uuid NOT NULL REFERENCES "Plans"(id),
    is_active boolean NOT NULL DEFAULT true, storage_used double precision NOT NULL DEFAULT 0,
    slug text
  )`;
  await db`CREATE TABLE "Users" (
    id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES "Organizations"(id),
    first_name text, last_name text, email text, phone text, password text,
    role text, is_active boolean NOT NULL DEFAULT true, last_login timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(), birth_date date,
    google_calendar_connected boolean NOT NULL DEFAULT false,
    is_2fa_enabled boolean NOT NULL DEFAULT false,
    is_otp_authentication_email boolean NOT NULL DEFAULT false
  )`;
  await db`CREATE TABLE "Employee" (
    id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES "Users"(id),
    organization_id uuid, department uuid, position text, company text
  )`;
  await db`CREATE TABLE "Departments" (id uuid PRIMARY KEY, organization_id uuid, name text)`;
  await db`CREATE TABLE "Visitors" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    first_name text, last_name text, email text, phone text, organization_id uuid NOT NULL, user_id uuid,
    is_laptop boolean, laptop_make text, laptop_model text, laptop_serial_no text,
    is_vehicle boolean, vehicle_no text, position text, company text, photo text
  )`;
  await db`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    employee_id uuid, visitor_id uuid NOT NULL REFERENCES "Visitors"(id), check_in timestamptz,
    check_out timestamptz, date_time timestamptz, is_laptop boolean, make text, model text,
    serial_no text, is_vehicle boolean, vehicle_no text, visitor_company text,
    visitor_position text, visitor_img text, purpose text, schedule_by uuid,
    organization_id uuid NOT NULL, other_person_name text, other_department text,
    other_person_phone text, other_person_email text,
    is_approve boolean NOT NULL DEFAULT false,
    is_rejected boolean NOT NULL DEFAULT false,
    UNIQUE (id, organization_id)
  )`;
  await db`CREATE TABLE "AppointmentApprovalTokens" (
    token_hash character(64) PRIMARY KEY, appointment_id uuid NOT NULL,
    organization_id uuid NOT NULL, decision boolean NOT NULL,
    expires_at timestamptz NOT NULL, used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (appointment_id, organization_id)
      REFERENCES "Appointments" (id, organization_id) ON DELETE CASCADE
  )`;
  await db`CREATE TABLE "Audits" (
    id bigserial PRIMARY KEY, ip_address text, audit_record jsonb,
    action text, organization_id uuid
  )`;

  const [planId] = await db`INSERT INTO "Plans" (id, storage_gb, no_of_visitors, features)
    VALUES ('30000000-0000-4000-8000-000000000031', 10, 100, '{}') RETURNING id`;
  await db`INSERT INTO "Organizations" (id, plan_id) VALUES
    (${organizationA}, ${planId.id}), (${organizationB}, ${planId.id})`;
  await db`UPDATE "Organizations" SET slug = CASE WHEN id = ${organizationA} THEN 'tenant-a' ELSE 'tenant-b' END`;
  await db`INSERT INTO "Users" (id, organization_id, first_name, last_name, email, phone, role) VALUES
    (${userA}, ${organizationA}, 'Asha', 'Host', 'asha@tenant-a.example', '1111111111', 'employee'),
    (${userB}, ${organizationB}, 'Bala', 'Host', 'bala@tenant-b.example', '2222222222', 'employee')`;
  await db`INSERT INTO "Employee" (id, user_id, organization_id) VALUES
    (${employeeA}, ${userA}, ${organizationA}), (${employeeB}, ${userB}, ${organizationB})`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (admin && testDatabase) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
    await admin.end({ timeout: 1 });
  }
});

const submitCheckIn = (organizationId, employeeId) => checkInService({
  first_name: "Taylor",
  last_name: "Visitor",
  email: "shared.visitor@example.com",
  phone: "9876543210",
  company: "Example Co",
  position: "Guest",
  employee_id: employeeId,
  purpose: "Business meeting",
}, null, "127.0.0.1", {
  organization_id: organizationId,
  organization_admin_email: "admin@example.com",
  organization_admin_first_name: "Admin",
  slug: organizationId === organizationA ? "tenant-a" : "tenant-b",
}, null, async () => ({ success: true }));

test("repeat visits reuse the visitor only inside the same organization", async () => {
  const first = await submitCheckIn(organizationA, employeeA);
  const repeat = await submitCheckIn(organizationA, employeeA);
  const parallelRepeats = await Promise.all([
    submitCheckIn(organizationA, employeeA),
    submitCheckIn(organizationA, employeeA),
  ]);
  const otherTenant = await submitCheckIn(organizationB, employeeB);
  assert.equal(first.visitor[0].id, repeat.visitor[0].id);
  assert.ok(parallelRepeats.every((visit) => visit.visitor[0].id === first.visitor[0].id));
  assert.notEqual(first.visitor[0].id, otherTenant.visitor[0].id);

  const counts = await db`
    SELECT organization_id, count(*)::int AS visitor_count
    FROM "Visitors"
    GROUP BY organization_id ORDER BY organization_id
  `;
  assert.deepEqual(counts.map((row) => row.visitor_count), [1, 1]);
  const appointments = await db`
    SELECT organization_id, count(*)::int AS visit_count
    FROM "Appointments"
    GROUP BY organization_id ORDER BY organization_id
  `;
  assert.deepEqual(appointments.map((row) => row.visit_count), [4, 1]);
  assert.ok(appointments.every((row) => [organizationA, organizationB].includes(row.organization_id)));
});

test("login accepts the account password and records failed attempts without returning stored secrets", async () => {
  const password = "LocalOnly-Test-Passphrase-42";
  const hash = await bcrypt.hash(password, 4);
  await db`UPDATE "Users" SET password = ${hash}, role = 'admin' WHERE id = ${userA}`;
  const user = await loginUserService("ASHA@TENANT-A.EXAMPLE", password, "127.0.0.1");
  assert.equal(user.id, userA);
  assert.equal(user.email, "asha@tenant-a.example");
  assert.equal("password" in user, false);
  await assert.rejects(loginUserService("asha@tenant-a.example", "incorrect-password", "127.0.0.1"), /Invalid credentials/);
  const [failedLoginAudit] = await db`SELECT count(*)::int AS count FROM "Audits" WHERE action = 'signin_failed'`;
  assert.equal(failedLoginAudit.count, 1);
});

test("check-out is scoped to the appointment organization and succeeds for its own tenant", async () => {
  const [appointment] = await db`SELECT id FROM "Appointments"
    WHERE organization_id = ${organizationA} ORDER BY created_at LIMIT 1`;
  const hostB = { id: userB, role: "admin", organization_id: organizationB, email: "bala@tenant-b.example" };
  const hostA = { id: userA, role: "admin", organization_id: organizationA, email: "asha@tenant-a.example" };
  await assert.rejects(checkOutService(appointment.id, hostB, "127.0.0.1"), /Appointment has already been approved\/rejected/);
  assert.equal(await db`SELECT check_out FROM "Appointments" WHERE id = ${appointment.id}`.then(([row]) => row.check_out), null);
  const checkedOut = await checkOutService(appointment.id, hostA, "127.0.0.1");
  assert.ok(checkedOut.check_out);
  assert.equal(checkedOut.organization_id, organizationA);
});

test("visitor photos are visible only to the organization that owns their record", async () => {
  const photoUrl = "/uploads/visitor_photos/test-photo.jpg";
  await db`UPDATE "Visitors" SET photo = ${photoUrl} WHERE organization_id = ${organizationA}`;
  assert.equal(await canAccessVisitorPhotoService(photoUrl, organizationA), true);
  assert.equal(await canAccessVisitorPhotoService(photoUrl, organizationB), false);
  assert.equal(await canAccessVisitorPhotoService("/uploads/visitor_photos/missing.jpg", organizationA), false);
});

test("employee lookup is tenant-scoped and does not disclose phone numbers", async () => {
  const users = await getEmpbySearchService("Host", { organization_id: organizationA });
  assert.equal(users.length, 1);
  assert.equal(users[0].email, "asha@tenant-a.example");
  assert.equal("phone" in users[0], false);
  assert.equal(users.some((user) => user.email === "bala@tenant-b.example"), false);
});

test("approval capabilities are decision-bound, one-time and atomic under concurrent submission", async () => {
  const created = await submitCheckIn(organizationA, employeeA);
  const appointmentId = created.appointment[0].id;
  const token = await issueAppointmentApprovalToken(appointmentId, organizationA, true);

  await assert.rejects(
    consumeAppointmentApproval({ appointmentId, token, decision: false }),
    /invalid, expired, or already used/,
  );
  await assert.rejects(
    consumeAppointmentApproval({ appointmentId: "30000000-0000-4000-8000-000000000099", token, decision: true }),
    /invalid, expired, or already used/,
  );

  const results = await Promise.allSettled([
    consumeAppointmentApproval({ appointmentId, token, decision: true }),
    consumeAppointmentApproval({ appointmentId, token, decision: true }),
  ]);
  assert.equal(
    results.filter((result) => result.status === "fulfilled").length,
    1,
    JSON.stringify(results.map((result) => result.status === "rejected" ? result.reason?.message : "fulfilled")),
  );
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  const [appointment] = await db`SELECT is_approve, is_rejected FROM "Appointments" WHERE id = ${appointmentId}`;
  assert.equal(appointment.is_approve, true);
  assert.equal(appointment.is_rejected, false);

  await assert.rejects(
    consumeAppointmentApproval({ appointmentId, token, decision: true }),
    /invalid, expired, or already used/,
  );

  const expiredToken = await issueAppointmentApprovalToken(appointmentId, organizationA, false);
  const expiredHash = crypto.createHash("sha256").update(expiredToken).digest("hex");
  await db`UPDATE "AppointmentApprovalTokens" SET expires_at = now() - interval '1 second'
    WHERE token_hash = ${expiredHash}`;
  await assert.rejects(
    consumeAppointmentApproval({ appointmentId, token: expiredToken, decision: false }),
    /invalid, expired, or already used/,
  );
});
