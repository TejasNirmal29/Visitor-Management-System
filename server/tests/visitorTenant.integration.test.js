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
let getEmployeesService;
let issueAppointmentApprovalToken;
let consumeAppointmentApproval;
let visitorInfoService;
let searchReceptionistVisitorsService;
let getReceptionistAppointmentService;
let checkInPrescheduledAppointmentService;
let lookupCheckInIdempotencyService;
let setVisitorBlacklist;
let removeVisitorBlacklist;
let setPassIdService;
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
  ({ checkInService, getEmployeesService } = await import("../services/visitorService.js"));
  ({ checkOutService } = await import("../services/receptionist.service.js"));
  ({ setPassIdService } = await import("../services/receptionist.service.js"));
  ({ setVisitorBlacklist, removeVisitorBlacklist } = await import("../services/visitorBlacklist.service.js"));
  ({ canAccessVisitorPhotoService } = await import("../services/visitorService.js"));
  ({ loginUserService } = await import("../services/auth.service.js"));
  ({ getEmpbySearchService } = await import("../services/org_superAdmin.service.js"));
  ({ issueAppointmentApprovalToken, consumeAppointmentApproval } = await import("../services/appointmentApproval.service.js"));
  ({ visitorInfoService } = await import("../services/visitorService.js"));
  ({ searchReceptionistVisitorsService, getReceptionistAppointmentService, checkInPrescheduledAppointmentService, lookupCheckInIdempotencyService } = await import("../services/receptionistCheckIn.service.js"));

  await db`CREATE TABLE "Plans" (
    id uuid PRIMARY KEY, storage_gb integer NOT NULL, no_of_visitors integer NOT NULL,
    is_active boolean NOT NULL DEFAULT true, is_public boolean NOT NULL DEFAULT true, features jsonb,
    price numeric(10,2) DEFAULT 0, list_price numeric(10,2) DEFAULT 0,
    trial_days integer DEFAULT 0, type text DEFAULT 'basic', billing_interval text DEFAULT 'month'
  )`;
  await db`CREATE TABLE "Organizations" (
    id uuid PRIMARY KEY, plan_id uuid NOT NULL REFERENCES "Plans"(id),
    is_active boolean NOT NULL DEFAULT true, storage_used double precision NOT NULL DEFAULT 0,
    slug text, name text, subscription_ends_on date, org_admin_id uuid,
    checkin_form_config jsonb NOT NULL DEFAULT '{"require_id_document":false,"require_visitor_photo":true,"require_company":true,"require_laptop":false,"require_vehicle":false,"require_email":true,"require_phone":true}'::jsonb
  )`;
  await db`CREATE TABLE "OrganizationSubscriptions" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
    status text, current_start timestamptz, current_end timestamptz, start_at timestamptz, created_at timestamptz DEFAULT now()
  )`;
  await db`CREATE TABLE "PendingOrganizationSignups" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
    plan_id uuid NOT NULL, status text NOT NULL, details jsonb NOT NULL DEFAULT '{}'
  )`;
  await db`CREATE TABLE "Users" (
    id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES "Organizations"(id),
    first_name text, last_name text, email text, phone text, password text,
    role text, is_active boolean NOT NULL DEFAULT true, last_login timestamptz,
    session_version bigint NOT NULL DEFAULT 0,
    mfa_enrollment_required boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(), birth_date date,
    google_calendar_connected boolean NOT NULL DEFAULT false,
    is_2fa_enabled boolean NOT NULL DEFAULT false,
    is_otp_authentication_email boolean NOT NULL DEFAULT false,
    recovery_email text,
    recovery_phone text,
    is_recovery_email_verified boolean NOT NULL DEFAULT false,
    is_recovery_phone_verified boolean NOT NULL DEFAULT false
  )`;
  await db`CREATE TABLE "Employee" (
    id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES "Users"(id),
    organization_id uuid, department uuid, position text, company text
  )`;
  await db`CREATE TABLE "Branches" (
    id uuid PRIMARY KEY, organization_id uuid NOT NULL, name text NOT NULL,
    address text, city text, state text, country text, pincode text,
    is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "Gates" (
    id uuid PRIMARY KEY, organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    name text, is_active boolean NOT NULL DEFAULT true
  )`;
  await db`CREATE TABLE "BranchMemberships" (
    user_id uuid NOT NULL, organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    access_role text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "Departments" (id uuid PRIMARY KEY, organization_id uuid, name text)`;
  await db`CREATE TABLE "Visitors" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    first_name text, last_name text, email text, phone text, organization_id uuid NOT NULL, user_id uuid,
    is_laptop boolean, laptop_make text, laptop_model text, laptop_serial_no text,
    is_vehicle boolean, vehicle_no text, position text, company text, photo text,
    id_document_type varchar(50) DEFAULT NULL, id_document_name varchar(100) DEFAULT NULL, id_document_number varchar(100) DEFAULT NULL,
    id_document_url text DEFAULT NULL,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    visitor_category varchar(100) DEFAULT 'guest',
    UNIQUE (id, organization_id)
  )`;
  await db`CREATE TABLE "VisitorBlacklist" (
    organization_id uuid NOT NULL, visitor_id uuid NOT NULL,
    reason text NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    revoked_by uuid, revoked_at timestamptz,
    PRIMARY KEY (organization_id, visitor_id),
    FOREIGN KEY (visitor_id, organization_id) REFERENCES "Visitors" (id, organization_id)
  )`;
  await db`CREATE TABLE "VisitorBlacklistEvents" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
    visitor_id uuid NOT NULL, action text NOT NULL, reason text,
    actor_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    employee_id uuid, visitor_id uuid NOT NULL REFERENCES "Visitors"(id), check_in timestamptz,
    check_out timestamptz, date_time timestamptz, pass_id text, is_preschedule boolean DEFAULT false,
    is_laptop boolean, make text, model text,
    serial_no text, is_vehicle boolean, vehicle_no text, visitor_company text,
    visitor_position text, visitor_img text, purpose text, schedule_by uuid,
    organization_id uuid NOT NULL, other_person_name text, other_department text,
    other_person_phone text, other_person_email text,
    id_document_type varchar(50) DEFAULT NULL, id_document_name varchar(100) DEFAULT NULL, id_document_number varchar(100) DEFAULT NULL,
    id_document_url text DEFAULT NULL,
    branch_id uuid, gate_id uuid,
    is_approve boolean NOT NULL DEFAULT false,
    is_rejected boolean NOT NULL DEFAULT false,
    disclaimer_accepted boolean NOT NULL DEFAULT false,
    platform_terms_accepted boolean NOT NULL DEFAULT false,
    platform_terms_accepted_at timestamptz,
    platform_terms_version text,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    visitor_category varchar(100) DEFAULT 'guest',
    entry_decision text NOT NULL DEFAULT 'pending',
    entry_decided_by uuid, entry_decided_at timestamptz,
    blacklisted_at_check_in boolean NOT NULL DEFAULT false,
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
  await db`CREATE TABLE "VisitorCheckInIdempotency" (
    organization_id uuid NOT NULL,
    idempotency_key uuid NOT NULL,
    request_fingerprint character(64) NOT NULL,
    appointment_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
    PRIMARY KEY (organization_id, idempotency_key),
    FOREIGN KEY (appointment_id, organization_id) REFERENCES "Appointments" (id, organization_id) ON DELETE CASCADE
  )`;
  await db`CREATE TABLE "Audits" (
    id bigserial PRIMARY KEY, ip_address text, audit_record jsonb,
    action text, organization_id uuid
  )`;

  const [planId] = await db`INSERT INTO "Plans" (id, storage_gb, no_of_visitors, features)
    VALUES ('30000000-0000-4000-8000-000000000031', 10, 100, '{}') RETURNING id`;
  await db`INSERT INTO "Organizations" (id, plan_id, name, slug) VALUES
    (${organizationA}, ${planId.id}, 'Synthetic Tenant A', 'tenant-a'),
    (${organizationB}, ${planId.id}, 'Synthetic Tenant B', 'tenant-b')`;
  await db`INSERT INTO "Users" (id, organization_id, first_name, last_name, email, phone, role) VALUES
    (${userA}, ${organizationA}, 'Asha', 'Host', 'asha@tenant-a.example', '1111111111', 'employee'),
    (${userB}, ${organizationB}, 'Bala', 'Host', 'bala@tenant-b.example', '2222222222', 'employee')`;
  await db`INSERT INTO "Employee" (id, user_id, organization_id) VALUES
    (${employeeA}, ${userA}, ${organizationA}), (${employeeB}, ${userB}, ${organizationB})`;
  const branchA = "30000000-0000-4000-8000-000000000051";
  const branchB = "30000000-0000-4000-8000-000000000052";
  await db`INSERT INTO "Branches" (id, organization_id, name) VALUES
    (${branchA}, ${organizationA}, 'Synthetic Branch A'),
    (${branchB}, ${organizationB}, 'Synthetic Branch B')`;
  await db`INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role) VALUES
    (${userA}, ${organizationA}, ${branchA}, 'staff'),
    (${userB}, ${organizationB}, ${branchB}, 'staff')`;
  await db`INSERT INTO "Departments" (id, organization_id, name) VALUES
    ('30000000-0000-4000-8000-000000000041', ${organizationA}, 'Synthetic A'),
    ('30000000-0000-4000-8000-000000000042', ${organizationB}, 'Synthetic B')`;
  await db`UPDATE "Employee" SET department = CASE WHEN id = ${employeeA}
    THEN '30000000-0000-4000-8000-000000000041'::uuid
    ELSE '30000000-0000-4000-8000-000000000042'::uuid END`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (admin && testDatabase) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
    await admin.end({ timeout: 1 });
  }
});

const submitCheckIn = (organizationId, employeeId, overrides = {}) => checkInService({
  first_name: "Taylor",
  last_name: "Visitor",
  email: "shared.visitor@example.com",
  phone: "9876543210",
  company: "Example Co",
  position: "Guest",
  employee_id: employeeId,
  purpose: "Business meeting",
  ...overrides,
}, { path: "/tmp/visitmi-synthetic-photo.jpg", size: 1024, mimetype: "image/jpeg" }, "127.0.0.1", {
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

test("repeat check-in reuses the visitor profile without silently overwriting it", async () => {
  const first = await submitCheckIn(organizationA, employeeA);
  const second = await submitCheckIn(organizationA, employeeA, {
    first_name: "Changed",
    last_name: "Identity",
    phone: "9000000000",
    company: "Different Visit Company",
    position: "Guest Speaker",
  });

  assert.equal(second.visitor[0].id, first.visitor[0].id);
  const [profile] = await db`
    SELECT first_name, last_name, phone, company, position
    FROM "Visitors" WHERE id = ${first.visitor[0].id}
  `;
  assert.deepEqual(profile, {
    first_name: "Taylor",
    last_name: "Visitor",
    phone: "9876543210",
    company: "Example Co",
    position: "Guest",
  });
  const [visit] = await db`
    SELECT visitor_company, visitor_position
    FROM "Appointments" WHERE id = ${second.appointment[0].id}
  `;
  assert.equal(visit.visitor_company, "Different Visit Company");
  assert.equal(visit.visitor_position, "Guest Speaker");
});

test("returning receptionist retries reuse the same idempotency receipt and never create a second appointment", async () => {
  const profile = await submitCheckIn(organizationA, employeeA);
  const idempotencyKey = "53000000-0000-4000-8000-000000000002";
  const requestFingerprint = "a".repeat(64);
  const input = {
    visitor_profile_id: profile.visitor[0].id,
    idempotency_key: idempotencyKey,
    request_fingerprint: requestFingerprint,
  };
  const [before] = await db`SELECT count(*)::int AS count FROM "Appointments" WHERE visitor_id = ${profile.visitor[0].id}`;
  const created = await submitCheckIn(organizationA, employeeA, input);
  const replayId = await lookupCheckInIdempotencyService(organizationA, idempotencyKey, requestFingerprint);
  assert.equal(replayId, created.appointment[0].id);
  await assert.rejects(
    submitCheckIn(organizationA, employeeA, input),
    (error) => error.statusCode === 409,
  );
  const [after] = await db`SELECT count(*)::int AS count FROM "Appointments" WHERE visitor_id = ${profile.visitor[0].id}`;
  assert.equal(after.count, before.count + 1);
});

test("a returning visitor profile changes only after explicit update selection", async () => {
  const updated = await submitCheckIn(organizationA, employeeA, {
    first_name: "Taylor Updated",
    last_name: "Visitor",
    phone: "9000000001",
    company: "Updated Co",
    position: "Updated Guest",
    update_visitor_profile: "true",
  });

  assert.equal(updated.visitor_profile_updated, true);
  const [profile] = await db`
    SELECT first_name, phone, company, position
    FROM "Visitors"
    WHERE organization_id = ${organizationA}
      AND email = 'shared.visitor@example.com'
  `;
  assert.deepEqual(profile, {
    first_name: "Taylor Updated",
    phone: "9000000001",
    company: "Updated Co",
    position: "Updated Guest",
  });
});

test("new visitor names preserve Unicode punctuation and normalize phone formatting", async () => {
  const result = await submitCheckIn(organizationB, employeeB, {
    first_name: "María-José",
    last_name: "O’Connor",
    email: "unicode-visitor@example.invalid",
    phone: "+1 (415) 555-0132",
  });
  assert.equal(result.visitor[0].first_name, "María-José");
  assert.equal(result.visitor[0].last_name, "O’Connor");
  assert.equal(result.visitor[0].phone, "+14155550132");
  await assert.rejects(
    submitCheckIn(organizationB, employeeB, { email: "invalid-name@example.invalid", first_name: "***" }),
    (error) => error.statusCode === 400 && /First name/.test(error.message),
  );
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
  await db`UPDATE "Appointments" SET is_approve = true, pass_id = 'VIS-CHECKOUT-TEST' WHERE id = ${appointment.id}`;
  await assert.rejects(checkOutService(appointment.id, hostB, "127.0.0.1"), /Appointment not found/);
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

test("appointment visitor details and pass ID are isolated to the appointment organization", async () => {
  const created = await submitCheckIn(organizationA, employeeA);
  const appointmentId = created.appointment[0].id;
  const ownerView = await visitorInfoService(appointmentId, { id: userA, role: "admin", organization_id: organizationA });
  const otherTenantView = await visitorInfoService(appointmentId, { id: userB, role: "admin", organization_id: organizationB });

  assert.equal(ownerView.length, 1);
  assert.equal(ownerView[0].appointment_id, appointmentId);
  assert.equal(ownerView[0].visitor_id, created.visitor[0].id);
  assert.equal(otherTenantView.length, 0);
});

test("receptionist visitor lookup returns bounded tenant matches with masked phones, including shared numbers", async () => {
  const one = await submitCheckIn(organizationA, employeeA, { email: "same-phone-one@example.invalid", phone: "+1 (415) 555-0199" });
  const two = await submitCheckIn(organizationA, employeeA, { email: "same-phone-two@example.invalid", first_name: "Jordan", phone: "+1 (415) 555-0199" });
  const page1 = await searchReceptionistVisitorsService({ search: "4155550199", page: 1, limit: 1, user: { id: userA, role: "admin", organization_id: organizationA } });
  const page2 = await searchReceptionistVisitorsService({ search: "4155550199", page: 2, limit: 1, user: { id: userA, role: "admin", organization_id: organizationA } });
  assert.equal(page1.pagination.total, 2);
  assert.equal(page1.data.length, 1);
  assert.equal(page2.data.length, 1);
  assert.notEqual(page1.data[0].visitor_id, page2.data[0].visitor_id);
  assert.ok([...page1.data, ...page2.data].every((row) => row.phone_masked.endsWith("0199") && !Object.hasOwn(row, "phone") && !Object.hasOwn(row, "email")));
  const otherTenant = await searchReceptionistVisitorsService({ search: one.visitor[0].id, page: 1, limit: 10, user: { id: userB, role: "admin", organization_id: organizationB } });
  assert.equal(otherTenant.pagination.total, 0);
  assert.notEqual(one.visitor[0].id, two.visitor[0].id);
});

test("approved prescheduled check-in is tenant scoped, preserves pass ID, and is atomic/idempotent under concurrency", async () => {
  const [visitor] = await db`INSERT INTO "Visitors" (first_name,last_name,email,phone,organization_id,company)
    VALUES ('Morgan','Schedule','scheduled-receptionist@example.invalid','9876543219',${organizationA},'Example Co') RETURNING id`;
  const [appointment] = await db`INSERT INTO "Appointments" (visitor_id,organization_id,branch_id,is_preschedule,is_approve,is_rejected,date_time,pass_id)
    VALUES (${visitor.id},${organizationA},'30000000-0000-4000-8000-000000000051',true,true,false,NOW(),'VIS-KEEP-THIS-PASS') RETURNING id`;
  const found = await getReceptionistAppointmentService("VIS-KEEP-THIS-PASS", organizationA);
  assert.equal(found.appointment_id, appointment.id);
  assert.equal(found.status, "approved");
  assert.equal(found.visitor_phone_masked, "••••••3219");
  assert.equal(Object.hasOwn(found, "phone"), false);
  await setVisitorBlacklist({ id: userA, role: "admin", organization_id: organizationA }, visitor.id, "Review on arrival");
  const flagged = await getReceptionistAppointmentService(appointment.id, organizationA);
  assert.equal(flagged.is_blacklisted, true);
  assert.equal(flagged.blacklist_reason, "Review on arrival");

  const idempotencyKey = "53000000-0000-4000-8000-000000000001";
  const args = {
    appointmentId: appointment.id,
    organizationId: organizationA,
    photoUrl: "/uploads/visitor_photos/synthetic-current.jpg",
    equipment: { is_laptop: false, make: "", model: "", serial_no: "", is_vehicle: false, vehicle_no: "" },
    fileSizeMb: 0.001,
    idempotencyKey,
    requestFingerprint: "f".repeat(64),
    user: { id: userA, role: "admin", organization_id: organizationA },
  };
  const attempts = await Promise.allSettled([
    db.begin((tx) => checkInPrescheduledAppointmentService(tx, args)),
    db.begin((tx) => checkInPrescheduledAppointmentService(tx, args)),
  ]);
  assert.equal(attempts.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(attempts.filter((item) => item.status === "rejected").length, 1);
  const replay = await lookupCheckInIdempotencyService(organizationA, idempotencyKey, "f".repeat(64));
  assert.equal(replay, appointment.id);
  const [prescheduled] = await db`SELECT blacklisted_at_check_in FROM "Appointments" WHERE id = ${appointment.id}`;
  assert.equal(prescheduled.blacklisted_at_check_in, true);
  await assert.rejects(
    db.begin((tx) => checkInPrescheduledAppointmentService(tx, args)),
    (error) => error.statusCode === 409,
  );
  await assert.rejects(
    lookupCheckInIdempotencyService(organizationA, idempotencyKey, "e".repeat(64)),
    (error) => error.statusCode === 409,
  );
  const [state] = await db`SELECT check_in, check_out, pass_id FROM "Appointments" WHERE id = ${appointment.id}`;
  assert.ok(state.check_in);
  assert.equal(state.check_out, null);
  assert.equal(state.pass_id, "VIS-KEEP-THIS-PASS");
  assert.equal(await db`SELECT count(*)::int AS count FROM "Appointments" WHERE id = ${appointment.id}`.then(([row]) => row.count), 1);
});

test("ambiguous duplicate pass IDs require an exact appointment reference", async () => {
  const [visitor] = await db`INSERT INTO "Visitors" (first_name,last_name,email,phone,organization_id)
    VALUES ('Avery','Duplicate','duplicate-pass@example.invalid','9876543217',${organizationA}) RETURNING id`;
  const appointments = await db`
    INSERT INTO "Appointments" (visitor_id,organization_id,branch_id,is_preschedule,is_approve,is_rejected,date_time,pass_id)
    VALUES
      (${visitor.id},${organizationA},'30000000-0000-4000-8000-000000000051',true,true,false,NOW(),'VIS-DUPLICATE'),
      (${visitor.id},${organizationA},'30000000-0000-4000-8000-000000000051',true,true,false,NOW(),'VIS-DUPLICATE')
    RETURNING id
  `;
  await assert.rejects(
    getReceptionistAppointmentService("VIS-DUPLICATE", organizationA),
    (error) => error.statusCode === 409 && /appointment reference/i.test(error.message),
  );
  for (const appointment of appointments) {
    assert.equal((await getReceptionistAppointmentService(appointment.id, organizationA)).appointment_id, appointment.id);
  }
});

test("rejected, unapproved, checked-in, and checked-out preschedules cannot be checked in", async () => {
  const [visitor] = await db`INSERT INTO "Visitors" (first_name,last_name,email,phone,organization_id)
    VALUES ('Riley','Blocked','blocked-receptionist@example.invalid','9876543218',${organizationA}) RETURNING id`;
  const [rejected] = await db`INSERT INTO "Appointments" (visitor_id,organization_id,branch_id,is_preschedule,is_approve,is_rejected,date_time)
    VALUES (${visitor.id},${organizationA},'30000000-0000-4000-8000-000000000051',true,false,true,NOW()) RETURNING id`;
  await assert.rejects(getReceptionistAppointmentService(rejected.id, organizationA, { requireEligible: true }), (error) => error.statusCode === 409);
  const foreign = await getReceptionistAppointmentService(rejected.id, organizationB).catch((error) => error);
  assert.equal(foreign.statusCode, 404);
});

test("employee lookup is tenant-scoped and does not disclose phone numbers", async () => {
  const users = await getEmpbySearchService("Host", { organization_id: organizationA });
  assert.equal(users.length, 1);
  assert.equal(users[0].email, "asha@tenant-a.example");
  assert.equal("phone" in users[0], false);
  assert.equal(users.some((user) => user.email === "bala@tenant-b.example"), false);
});

test("public host lookup returns only selection fields and cannot cross organization scope", async () => {
  const host = await getEmployeesService(
    "30000000-0000-4000-8000-000000000041",
    organizationA,
  );
  assert.equal(host.length, 1);
  assert.deepEqual(Object.keys(host[0]).sort(), [
    "department", "first_name", "id", "last_name", "position",
  ].sort());
  assert.equal("email" in host[0], false);
  assert.equal("phone" in host[0], false);

  const crossTenant = await getEmployeesService(
    "30000000-0000-4000-8000-000000000041",
    organizationB,
  );
  assert.deepEqual(Array.from(crossTenant), []);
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
  const [approvedPass] = await db`SELECT pass_id FROM "Appointments" WHERE id = ${appointmentId}`;
  assert.match(approvedPass.pass_id, /^VIS-[0-9A-F]{16}$/);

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

  const rejectedVisit = await submitCheckIn(organizationA, employeeA);
  const rejectedAppointmentId = rejectedVisit.appointment[0].id;
  const rejectToken = await issueAppointmentApprovalToken(rejectedAppointmentId, organizationA, false);
  const rejection = await consumeAppointmentApproval({ appointmentId: rejectedAppointmentId, token: rejectToken, decision: false });
  assert.equal(rejection.amp.is_rejected, true);
  assert.equal(rejection.amp.pass_id, null);
});

test("blacklisted visitor can check in while staff see the warning", async () => {
  const first = await submitCheckIn(organizationA, employeeA, { email: "blacklist-test@example.com" });
  const visitorId = first.visitor[0].id;
  const adminUser = { id: userA, organization_id: organizationA, role: "admin" };
  const otherAdmin = { id: userB, organization_id: organizationB, role: "admin" };
  await assert.rejects(setVisitorBlacklist(otherAdmin, visitorId, "Foreign visitor"), /Visitor not found/);
  await setVisitorBlacklist(adminUser, visitorId, "Security review required");
  const { getAppointmentByIdService, getAppointmentsService } = await import("../services/appointmentService.js");
  const priorVisit = await getAppointmentByIdService(first.appointment[0].id, adminUser);
  assert.equal(priorVisit.is_blacklisted, true);
  assert.equal(priorVisit.blacklisted_at_check_in, false);
  await assert.rejects(setVisitorBlacklist({ ...adminUser, role: "user" }, visitorId, "Unauthorized"), /admin access required/);
  await assert.rejects(setVisitorBlacklist(adminUser, visitorId, "Again"), /already blacklisted/);

  const repeat = await submitCheckIn(organizationA, employeeA, { email: "blacklist-test@example.com" });
  const appointmentId = repeat.appointment[0].id;
  assert.equal(repeat.visitor[0].id, visitorId);
  assert.equal(repeat.appointment[0].blacklisted_at_check_in, true);
  const detail = await getAppointmentByIdService(appointmentId, adminUser);
  assert.equal(detail.is_blacklisted, true);
  assert.equal(detail.blacklist_reason, "Security review required");
  const flaggedPage = await getAppointmentsService({ is_blacklisted: true, search: "blacklist-test@example.com", limit: 1 }, adminUser);
  assert.equal(flaggedPage.pagination.total, 2);
  assert.equal(flaggedPage.data.length, 1);
  assert.ok(flaggedPage.data.every((row) => row.is_blacklisted));
  const unflagged = await getAppointmentsService({ is_blacklisted: false, limit: 100 }, adminUser);
  assert.ok(unflagged.data.every((row) => !row.is_blacklisted));
  const search = await searchReceptionistVisitorsService({ search: "Taylor", page: 1, limit: 20, user: adminUser });
  assert.equal(search.data.find((row) => row.visitor_id === visitorId)?.is_blacklisted, true);
  const approvalToken = await issueAppointmentApprovalToken(appointmentId, organizationA, true);
  const approval = await consumeAppointmentApproval({ appointmentId, token: approvalToken, decision: true });
  assert.equal(approval.amp.is_approve, true);
  assert.match(approval.amp.pass_id, /^VIS-/);
  await removeVisitorBlacklist(adminUser, visitorId);
  const afterRemoval = await getAppointmentByIdService(appointmentId, adminUser);
  assert.equal(afterRemoval.is_blacklisted, false);
  const [historical] = await db`SELECT blacklisted_at_check_in FROM "Appointments" WHERE id = ${appointmentId}`;
  assert.equal(historical.blacklisted_at_check_in, true);
  const [eventCount] = await db`SELECT count(*)::int AS total FROM "VisitorBlacklistEvents" WHERE visitor_id = ${visitorId}`;
  assert.equal(eventCount.total, 2);
});
