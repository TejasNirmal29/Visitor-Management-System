import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import postgres from "postgres";
import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(".env") });
dotenv.config({ path: path.resolve("server/.env") });

const localConnection = () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`);
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname)) {
    throw new Error("Team integration tests refuse non-local PostgreSQL");
  }
  const baseDatabase = decodeURIComponent(parsed.pathname.slice(1));
  if (!baseDatabase || /prod|production/i.test(baseDatabase)) {
    throw new Error("Team integration tests require a local development PostgreSQL database");
  }
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    baseDatabase,
  };
};

const organizationA = "42000000-0000-4000-8000-000000000001";
const organizationB = "42000000-0000-4000-8000-000000000002";
const actorA = { id: "42000000-0000-4000-8000-000000000011", organization_id: organizationA, email: "admin-a@example.invalid", role: "admin" };
const actorB = { id: "42000000-0000-4000-8000-000000000012", organization_id: organizationB, email: "admin-b@example.invalid", role: "admin" };
let adminDb;
let db;
let testDatabase;
let addOrganizationAdminService;
let updateOrganizationAdminService;
let deleteOrganizationAdminService;
let setOrganizationAdminStatusService;
let addEmployeeService;
let updateMyOrganizationService;
let updateUserService;
let updateSuperAdminService;
let updatePlatformOrganizationService;
let transferOrganizationOwnershipService;

before(async () => {
  const connection = localConnection();
  testDatabase = `visitmi_team_test_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  adminDb = postgres({ ...connection, database: connection.baseDatabase, max: 1 });
  await adminDb.unsafe(`CREATE DATABASE "${testDatabase}"`);

  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDatabase;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;
  // The services may attempt a welcome email after a successful account
  // creation. Point SMTP at a closed local port and remove credentials.
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = "1";
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.EMAIL_USER;
  delete process.env.EMAIL_PASS;
  db = (await import("../db/database.js")).default;
  ({ addOrganizationAdminService, updateOrganizationAdminService, deleteOrganizationAdminService, setOrganizationAdminStatusService, addEmployeeService, updateMyOrganizationService, updateUserService, transferOrganizationOwnershipService } = await import("../services/org_superAdmin.service.js"));
  ({
    updateSuperAdminService,
    updateOrganizationService: updatePlatformOrganizationService,
  } = await import("../services/superAdmin.service.js"));

  await db`CREATE TABLE "SchemaMigrations" (id text PRIMARY KEY, applied_at timestamptz DEFAULT now())`;
  await db`CREATE TABLE "Plans" (
    id uuid PRIMARY KEY, no_of_users integer, no_of_admins integer, is_active boolean NOT NULL DEFAULT true
  )`;
  await db`CREATE TABLE "Organizations" (
    id uuid PRIMARY KEY, plan_id uuid NOT NULL REFERENCES "Plans"(id), is_active boolean NOT NULL DEFAULT true,
    org_admin_id uuid, name text, email text, phone text, address text, city text, state text,
    country text, pincode text, gstin text, slug text, updated_at timestamptz DEFAULT now()
  )`;
  await db`ALTER TABLE "Organizations" ADD COLUMN subscription_ends_on date`;
  await db`CREATE TABLE "Users" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    first_name text, last_name text, email text UNIQUE, phone bigint, role text, password text,
    birth_date date, last_login timestamptz, organization_id uuid REFERENCES "Organizations"(id), is_active boolean NOT NULL DEFAULT true,
    session_version bigint NOT NULL DEFAULT 0
  )`;
  await db`CREATE UNIQUE INDEX "Users_org_staff_phone_key" ON "Users"(organization_id, phone)
    WHERE organization_id IS NOT NULL AND phone IS NOT NULL AND role IN ('admin','employee','user','receptionist')`;
  await db`CREATE TABLE "Employee" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    company text, department uuid, position text, user_id uuid NOT NULL REFERENCES "Users"(id), organization_id uuid NOT NULL
  )`;
  await db`CREATE TABLE "EmployeeVehicles" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_id uuid, employee_name text NOT NULL,
    employee_email text NOT NULL, organization_id uuid NOT NULL, vehicle_type text NOT NULL DEFAULT 'car',
    vehicle_number text NOT NULL, make text, model text, color text, notes text,
    is_active boolean NOT NULL DEFAULT true, created_by uuid, created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "Branches" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
    name text NOT NULL, is_active boolean NOT NULL DEFAULT true
  )`;
  await db`CREATE TABLE "BranchMemberships" (
    user_id uuid NOT NULL, organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    access_role text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, branch_id)
  )`;
  await db`CREATE TABLE "Gates" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    name text NOT NULL, is_active boolean NOT NULL DEFAULT true
  )`;
  await db`CREATE UNIQUE INDEX employee_vehicles_org_number_active_key
    ON "EmployeeVehicles"(organization_id, lower(btrim(vehicle_number))) WHERE is_active`;
  await db`CREATE TABLE "Audits" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ip_address text, audit_record jsonb, action text,
    organization_id uuid, created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid,
    schedule_by uuid, approved_by uuid, checkout_by uuid, employee_id uuid
  )`;
  await db`CREATE TABLE "Notifications" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid
  )`;
  await db`CREATE TABLE "Visitors" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid
  )`;
  await db`CREATE TABLE "Receptionist" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid
  )`;
  const planId = "42000000-0000-4000-8000-000000000021";
  await db`INSERT INTO "Plans"(id,no_of_users,no_of_admins) VALUES (${planId},20,5)`;
  await db`INSERT INTO "Organizations"(id,plan_id,name) VALUES
    (${organizationA},${planId},'Synthetic A'),(${organizationB},${planId},'Synthetic B')`;
  await db`INSERT INTO "Users"(id,organization_id,role,email,first_name,last_name,phone) VALUES
    (${actorA.id},${organizationA},'admin',${actorA.email},'Admin','Alpha',9876543210),
    (${actorB.id},${organizationB},'admin',${actorB.email},'Admin','Beta',9876543211)`;
  await db`INSERT INTO "Users"(id,organization_id,role,email,first_name,last_name,phone) VALUES
    ('42000000-0000-4000-8000-000000000013',NULL,'super_admin','platform-a@example.invalid','Platform','Admin',9876543218),
    ('42000000-0000-4000-8000-000000000014',NULL,'super_admin','platform-b@example.invalid','Platform','Second',9876543219)`;
  await db`UPDATE "Organizations" SET org_admin_id = ${actorA.id} WHERE id = ${organizationA}`;
  await db`UPDATE "Organizations" SET org_admin_id = ${actorB.id} WHERE id = ${organizationB}`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (adminDb && testDatabase) {
    await adminDb.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
    await adminDb.end({ timeout: 1 });
  }
});

test("organization admin create/edit/deactivate are tenant scoped and enforce duplicate email and phone", async () => {
  const created = await addOrganizationAdminService({
    first_name: "Asha", last_name: "Rao", email: "asha@example.invalid", phone: "9876543212",
  }, actorA, "127.0.0.1");
  assert.equal(created.role, "admin");
  assert.equal(created.organization_id, organizationA);

  await assert.rejects(
    addOrganizationAdminService({ first_name: "Asha", last_name: "Rao", email: "asha@example.invalid", phone: "9876543213" }, actorA, "127.0.0.1"),
    { statusCode: 409 },
  );
  await assert.rejects(
    addOrganizationAdminService({ first_name: "Amal", last_name: "Rao", email: "amal@example.invalid", phone: "9876543212" }, actorA, "127.0.0.1"),
    { statusCode: 409 },
  );
  await assert.rejects(
    updateOrganizationAdminService(created.id, { first_name: "Other", last_name: "Tenant", email: "other@example.invalid", phone: "9876543214" }, actorB),
    { statusCode: 404 },
  );
  await assert.rejects(
    updateOrganizationAdminService(created.id, { first_name: "Asha", last_name: "Rao", email: actorB.email, phone: "9876543214" }, actorA),
    { statusCode: 409 },
  );
  const updated = await updateOrganizationAdminService(created.id, {
    first_name: "Asha-Jane", last_name: "Rao", email: "asha.updated@example.invalid", phone: "9876543215",
  }, actorA);
  assert.equal(updated.first_name, "Asha-Jane");
  await assert.rejects(deleteOrganizationAdminService(actorA.id, actorA), { statusCode: 400 });
  await assert.rejects(deleteOrganizationAdminService(created.id, actorB), { statusCode: 404 });
  const deleted = await deleteOrganizationAdminService(created.id, actorA);
  assert.equal(deleted.id, created.id);
  const [deletedUser] = await db`SELECT id FROM "Users" WHERE id = ${created.id}`;
  assert.equal(deletedUser, undefined);
});

test("organization settings update persists only within the authorized admin tenant", async () => {
  await assert.rejects(
    updateMyOrganizationService({ name: "Blocked Tenant", email: "blocked@example.invalid" }, { ...actorA, role: "user" }),
    { statusCode: 403 },
  );
  const updated = await updateMyOrganizationService({
    name: "Synthetic A Updated", email: "contact-a@example.invalid", phone: "+91 98765 43210",
    address: "Main Road", city: "Pune", state: "Maharashtra", country: "India", pincode: "411001", gstin: "",
  }, actorA);
  assert.equal(updated.id, organizationA);
  assert.equal(updated.name, "Synthetic A Updated");
  const [tenantB] = await db`SELECT name FROM "Organizations" WHERE id = ${organizationB}`;
  assert.equal(tenantB.name, "Synthetic B");
});

test("super admin organization edits persist through the organization update service", async () => {
  const updated = await updatePlatformOrganizationService({
    name: "Synthetic A Platform Edit",
    email: "platform-edit-a@example.invalid",
    phone: "+91 98765 43210",
    gstin: "",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    pincode: "411001",
  }, organizationA);
  assert.equal(updated.id, organizationA);
  assert.equal(updated.name, "Synthetic A Platform Edit");
  const [stored] = await db`SELECT name, email, phone FROM "Organizations" WHERE id = ${organizationA}`;
  assert.equal(stored.name, "Synthetic A Platform Edit");
  assert.equal(stored.email, "platform-edit-a@example.invalid");
  assert.equal(stored.phone, "+91 98765 43210");
});

test("platform admin lookup and status changes target super_admin rows and revoke sessions", async () => {
  const platformAdminId = "42000000-0000-4000-8000-000000000013";
  const platformActor = { id: "42000000-0000-4000-8000-000000000014", role: "super_admin", organization_id: null };
  await assert.rejects(
    updateSuperAdminService({ first_name: "Wrong" }, actorA.id, platformActor),
    { statusCode: 404 },
  );
  const updated = await updateSuperAdminService({ first_name: "Platform Updated", phone: "9876543217" }, platformAdminId, platformActor);
  assert.equal(updated.first_name, "Platform Updated");
  assert.equal(updated.role, "super_admin");

  const before = await db`SELECT session_version FROM "Users" WHERE id = ${platformAdminId}`;
  const deactivated = await updateSuperAdminService({ is_active: false }, platformAdminId, platformActor);
  const afterDeactivate = await db`SELECT session_version FROM "Users" WHERE id = ${platformAdminId}`;
  assert.equal(deactivated.is_active, false);
  assert.equal(Number(afterDeactivate[0].session_version), Number(before[0].session_version) + 1);

  const reactivated = await updateSuperAdminService({ is_active: true }, platformAdminId, platformActor);
  assert.equal(reactivated.is_active, true);
});

test("employee create validates names and vehicle registration before saving tenant records", async () => {
  await assert.rejects(
    addEmployeeService({ first_name: "1234", last_name: "Rao", email: "bad-name@example.invalid", phone: "9876543216", vehicles: [] }, actorA, "127.0.0.1"),
    { statusCode: 400 },
  );
  await assert.rejects(
    addEmployeeService({ first_name: "Valid", last_name: "Name", email: "bad-plate@example.invalid", phone: "9876543216", vehicles: [{ vehicle_number: "NOT A PLATE" }] }, actorA, "127.0.0.1"),
    { statusCode: 400 },
  );
  const created = await addEmployeeService({
    first_name: "Valid", last_name: "Name", email: "vehicle-owner@example.invalid", phone: "9876543216",
    vehicles: [{ vehicle_number: "KA 01 AB 1234", vehicle_type: "car" }],
  }, actorA, "127.0.0.1");
  assert.equal(created.user_.role, "employee");
  const [vehicle] = await db`SELECT vehicle_number FROM "EmployeeVehicles" WHERE employee_id = ${created.emp.id}`;
  assert.equal(vehicle.vehicle_number, "KA01AB1234");
});

test("admin deactivation preserves a replacement and serializes concurrent removals", async () => {
  const operator = { id: "42000000-0000-4000-8000-000000000099", organization_id: organizationB, role: "admin" };
  await assert.rejects(setOrganizationAdminStatusService(actorB.id, false, operator), {
    statusCode: 409,
    message: /last active organization admin/i,
  });
  await assert.rejects(updateUserService(actorB.id, {
    first_name: "Admin", last_name: "Beta", email: actorB.email,
    phone: "9876543211", role: "user",
  }, operator), { statusCode: 409, message: /last active organization admin/i });
  const [stillActive] = await db`SELECT is_active FROM "Users" WHERE id = ${actorB.id}`;
  assert.equal(stillActive.is_active, true);

  const replacementId = "42000000-0000-4000-8000-000000000091";
  await db`INSERT INTO "Users"(id,organization_id,role,email,first_name,last_name,phone)
    VALUES (${replacementId},${organizationB},'admin','replacement@example.invalid','Replacement','Admin',9876543221)`;
  const removed = await setOrganizationAdminStatusService(actorB.id, false, operator);
  assert.equal(removed.is_active, false);
  const [owner] = await db`SELECT org_admin_id FROM "Organizations" WHERE id = ${organizationB}`;
  assert.equal(owner.org_admin_id, replacementId);
  await assert.rejects(setOrganizationAdminStatusService(replacementId, false, operator), {
    statusCode: 409,
    message: /last active organization admin/i,
  });

  const competingAdminId = "42000000-0000-4000-8000-000000000092";
  await db`INSERT INTO "Users"(id,organization_id,role,email,first_name,last_name,phone)
    VALUES (${competingAdminId},${organizationB},'admin','competing@example.invalid','Competing','Admin',9876543222)`;
  const results = await Promise.allSettled([
    setOrganizationAdminStatusService(replacementId, false, operator),
    setOrganizationAdminStatusService(competingAdminId, false, operator),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected" && result.reason.statusCode === 409).length, 1);
  const [activeCount] = await db`SELECT COUNT(*)::int AS count FROM "Users"
    WHERE organization_id = ${organizationB} AND role = 'admin' AND is_active = true`;
  assert.equal(activeCount.count, 1);
});

test("deleteOrganizationAdminService enforces owner protection, active limits, and preserves appointments", async () => {
  const operator = { id: actorA.id, organization_id: organizationA, role: "admin" };

  // 1. Cannot delete self
  await assert.rejects(
    deleteOrganizationAdminService(actorA.id, operator),
    { statusCode: 400, message: /cannot delete your own/i }
  );

  // 2. Cannot delete Main Admin (Owner)
  const anotherAdmin = { id: "42000000-0000-4000-8000-000000000080", organization_id: organizationA, role: "admin" };
  await db`INSERT INTO "Users"(id, organization_id, role, email, first_name, last_name, phone)
    VALUES (${anotherAdmin.id}, ${organizationA}, 'admin', 'another@example.invalid', 'Another', 'Admin', 9876543280)`;
  await assert.rejects(
    deleteOrganizationAdminService(actorA.id, anotherAdmin),
    { statusCode: 400, message: /Main Admin.*cannot be deleted/i }
  );

  // 3. Rejects deleting last active admin
  // If we try to delete anotherAdmin when actorA is inactive (leaving anotherAdmin as only active admin):
  await db`UPDATE "Users" SET is_active = false WHERE id = ${actorA.id}`;
  await assert.rejects(
    deleteOrganizationAdminService(anotherAdmin.id, { id: "42000000-0000-4000-8000-000000000099", organization_id: organizationA, role: "admin" }),
    { statusCode: 409, message: /last active administrator cannot be removed/i }
  );
  await db`UPDATE "Users" SET is_active = true WHERE id = ${actorA.id}`;

  // 4. Create appointment, notification, and employee linked to anotherAdmin to verify clean deletion & retention:
  const [empRow] = await db`INSERT INTO "Employee"(user_id, organization_id)
    VALUES (${anotherAdmin.id}, ${organizationA}) RETURNING id`;
  const [appt] = await db`INSERT INTO "Appointments"(organization_id, schedule_by, approved_by, checkout_by, employee_id)
    VALUES (${organizationA}, ${anotherAdmin.id}, ${anotherAdmin.id}, ${anotherAdmin.id}, ${empRow.id}) RETURNING id`;
  await db`INSERT INTO "Notifications"(user_id) VALUES (${anotherAdmin.id})`;
  await db`INSERT INTO "Visitors"(user_id) VALUES (${anotherAdmin.id})`;
  await db`INSERT INTO "Receptionist"(user_id) VALUES (${anotherAdmin.id})`;

  // Execute deletion
  const deletedRes = await deleteOrganizationAdminService(anotherAdmin.id, operator);
  assert.equal(deletedRes.id, anotherAdmin.id);

  // Assert user is deleted
  const [u] = await db`SELECT id FROM "Users" WHERE id = ${anotherAdmin.id}`;
  assert.equal(u, undefined);

  // Assert employee, notifications, receptionist are deleted
  const [e] = await db`SELECT id FROM "Employee" WHERE id = ${empRow.id}`;
  assert.equal(e, undefined);
  const [n] = await db`SELECT id FROM "Notifications" WHERE user_id = ${anotherAdmin.id}`;
  assert.equal(n, undefined);
  const [r] = await db`SELECT id FROM "Receptionist" WHERE user_id = ${anotherAdmin.id}`;
  assert.equal(r, undefined);

  // Assert visitors user_id was set to null
  const [v] = await db`SELECT user_id FROM "Visitors" WHERE user_id = ${anotherAdmin.id}`;
  assert.equal(v, undefined);

  // Assert appointments record is retained and all FKs set to NULL
  const [savedAppt] = await db`SELECT * FROM "Appointments" WHERE id = ${appt.id}`;
  assert.ok(savedAppt);
  assert.equal(savedAppt.schedule_by, null);
  assert.equal(savedAppt.approved_by, null);
  assert.equal(savedAppt.checkout_by, null);
  assert.equal(savedAppt.employee_id, null);
});

test("organization ownership transfer assigns new main admin with tenant and active guardrails", async () => {
  const currentOwner = actorA;
  const secondaryAdminId = "42000000-0000-4000-8000-000000000071";
  const inactiveAdminId = "42000000-0000-4000-8000-000000000072";

  // Create active secondary admin in organizationA
  await db`INSERT INTO "Users"(id, organization_id, role, email, first_name, last_name, phone, is_active)
    VALUES (${secondaryAdminId}, ${organizationA}, 'admin', 'secondary@example.invalid', 'Secondary', 'Admin', '9876543271', true)`;

  // Create inactive admin in organizationA
  await db`INSERT INTO "Users"(id, organization_id, role, email, first_name, last_name, phone, is_active)
    VALUES (${inactiveAdminId}, ${organizationA}, 'admin', 'inactive@example.invalid', 'Inactive', 'Admin', '9876543272', false)`;

  // 1. Inactive admin cannot become Main Admin
  await assert.rejects(
    transferOrganizationOwnershipService(inactiveAdminId, currentOwner, "127.0.0.1"),
    { statusCode: 400, message: /inactive administrators cannot become the main admin/i }
  );

  // 2. Admin from another tenant cannot become Main Admin
  await assert.rejects(
    transferOrganizationOwnershipService(actorB.id, currentOwner, "127.0.0.1"),
    { statusCode: 404, message: /not found in this organization/i }
  );

  // 3. Existing Main Admin cannot be transferred to themselves
  await assert.rejects(
    transferOrganizationOwnershipService(currentOwner.id, currentOwner, "127.0.0.1"),
    { statusCode: 400, message: /already the main admin/i }
  );

  // 4. Successful ownership transfer to active secondary admin
  const result = await transferOrganizationOwnershipService(secondaryAdminId, currentOwner, "127.0.0.1");
  assert.equal(result.success, true);
  assert.equal(result.new_org_admin_id, secondaryAdminId);

  // Verify in database that Organizations.org_admin_id is now secondaryAdminId
  const [updatedOrg] = await db`SELECT org_admin_id FROM "Organizations" WHERE id = ${organizationA}`;
  assert.equal(updatedOrg.org_admin_id, secondaryAdminId);
});
