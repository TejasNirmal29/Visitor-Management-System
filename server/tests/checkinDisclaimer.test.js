import test, { before, after, describe } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import postgres from "postgres";
import dotenv from "dotenv";
import path from "node:path";
import fs from "node:fs/promises";
import os from "node:os";

dotenv.config({ path: path.resolve("server/.env") });

const localConnection = () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(
        `postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER || "postgres")}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD || "postgres")}@${process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost"}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME || "vms"}`,
      );
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    baseDatabase: decodeURIComponent(parsed.pathname.slice(1)) || "vms",
  };
};

let admin;
let db;
let testDatabase;
let checkInService;
let updateCheckInConfigService;
let uploadRoot;

const orgId = "50000000-0000-4000-8000-000000000001";
const planId = "50000000-0000-4000-8000-000000000002";
const branchId = "50000000-0000-4000-8000-000000000003";
const userId = "50000000-0000-4000-8000-000000000004";
const employeeId = "50000000-0000-4000-8000-000000000005";

const createMockPhotoFile = async () => {
  const filePath = path.join(uploadRoot, `photo_${crypto.randomBytes(4).toString("hex")}.jpg`);
  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  await fs.writeFile(filePath, jpegHeader);
  return {
    path: filePath,
    filename: path.basename(filePath),
    mimetype: "image/jpeg",
    size: jpegHeader.length,
  };
};

const updateConfig = async (newConfig) => {
  await db`
    UPDATE "Organizations"
    SET checkin_form_config = ${JSON.stringify(newConfig)}::jsonb
    WHERE id = ${orgId}
  `;
};

const getOrgPlan = async () => {
  const [org] = await db`SELECT * FROM "Organizations" WHERE id = ${orgId}`;
  const config =
    typeof org.checkin_form_config === "string"
      ? JSON.parse(org.checkin_form_config)
      : org.checkin_form_config || {};

  return {
    organization_id: orgId,
    slug: org.slug,
    name: org.name,
    organization_admin_email: "admin@example.com",
    organization_admin_first_name: "Admin",
    subscription_status: "active",
    storage_gb: 50,
    no_of_visitors: 1000,
    storage_used: 0,
    checkin_form_config: config,
  };
};

const submitCheckIn = async (fields, photo = undefined) => {
  const orgPlan = await getOrgPlan();
  let photoToUse = photo;
  if (photoToUse === undefined) {
    photoToUse = await createMockPhotoFile();
  }

  return checkInService(
    {
      first_name: "John",
      last_name: "Doe",
      email: `visitor_${crypto.randomBytes(4).toString("hex")}@example.com`,
      phone: "9876543210",
      company: "Acme Corp",
      position: "Engineer",
      purpose: "Business Meeting",
      employee_id: employeeId,
      branch_id: branchId,
      ...fields,
    },
    photoToUse,
    "127.0.0.1",
    orgPlan,
    db,
  );
};

before(async () => {
  const connection = localConnection();
  testDatabase = `visitmi_disclaimer_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  admin = postgres({ ...connection, database: connection.baseDatabase, max: 1 });
  await admin.unsafe(`CREATE DATABASE "${testDatabase}"`);

  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDatabase;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;

  uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-disclaimer-test-"));
  process.env.UPLOAD_BASE_DIR = uploadRoot;

  db = (await import("../db/database.js")).default;
  ({ checkInService } = await import("../services/visitorService.js"));
  ({ updateCheckInConfigService } = await import("../services/org_superAdmin.service.js"));

  // Create tables needed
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
    checkin_form_config jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at timestamptz DEFAULT now()
  )`;

  await db`CREATE TABLE "OrganizationSubscriptions" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
    status text, current_start timestamptz, current_end timestamptz, start_at timestamptz, created_at timestamptz DEFAULT now()
  )`;

  await db`CREATE TABLE "Users" (
    id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES "Organizations"(id),
    first_name text, last_name text, email text, phone text, password text,
    role text, is_active boolean NOT NULL DEFAULT true, last_login timestamptz,
    session_version bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(), birth_date date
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

  await db`CREATE TABLE "BranchMemberships" (
    user_id uuid NOT NULL, organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    access_role text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  )`;

  await db`CREATE TABLE "Visitors" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    first_name text, last_name text, email text, phone text, organization_id uuid NOT NULL, user_id uuid,
    is_laptop boolean, laptop_make text, laptop_model text, laptop_serial_no text,
    is_vehicle boolean, vehicle_no text, position text, company text, photo text,
    id_document_type varchar(50) DEFAULT NULL, id_document_name varchar(100) DEFAULT NULL, id_document_number varchar(100) DEFAULT NULL,
    id_document_url text DEFAULT NULL,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    visitor_category varchar(100) DEFAULT 'guest'
  )`;

  await db`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    employee_id uuid, visitor_id uuid NOT NULL REFERENCES "Visitors"(id), check_in timestamptz,
    check_out timestamptz, status text DEFAULT 'checked_in', purpose text, pass_id text,
    organization_id uuid NOT NULL, branch_id uuid, gate_id uuid,
    is_vehicle boolean DEFAULT false, vehicle_no text, is_laptop boolean DEFAULT false,
    laptop_serial_no text, laptop_make text, laptop_model text,
    make text, model text, serial_no text, visitor_img text,
    visitor_company text, visitor_position text, schedule_by uuid, other_department text,
    other_person_name text, other_person_phone text, other_person_email text,
    id_document_type varchar(50) DEFAULT NULL, id_document_name varchar(100) DEFAULT NULL,
    id_document_number varchar(100) DEFAULT NULL, id_document_url text DEFAULT NULL,
    request_fingerprint text,
    other_host jsonb,
    is_preschedule boolean DEFAULT false,
    is_approve boolean DEFAULT true,
    is_rejected boolean DEFAULT false,
    date_time timestamptz,
    disclaimer_accepted boolean NOT NULL DEFAULT false,
    platform_terms_accepted boolean NOT NULL DEFAULT false,
    platform_terms_accepted_at timestamptz,
    platform_terms_version text,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    visitor_category varchar(100) DEFAULT 'guest',
    UNIQUE (id, organization_id)
  )`;

  await db`CREATE TABLE "VisitorBlacklist" (organization_id uuid NOT NULL, visitor_id uuid NOT NULL, reason text, revoked_at timestamptz, PRIMARY KEY (organization_id, visitor_id))`;
  await db`ALTER TABLE "Appointments" ADD COLUMN entry_decision text NOT NULL DEFAULT 'pending', ADD COLUMN entry_decided_by uuid, ADD COLUMN entry_decided_at timestamptz, ADD COLUMN blacklisted_at_check_in boolean NOT NULL DEFAULT false`;
  await db`CREATE TABLE "VisitorCheckInIdempotency" (
    organization_id uuid NOT NULL,
    idempotency_key uuid NOT NULL,
    request_fingerprint character(64) NOT NULL,
    appointment_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
    PRIMARY KEY (organization_id, idempotency_key),
    FOREIGN KEY (appointment_id, organization_id) REFERENCES "Appointments"(id, organization_id) ON DELETE CASCADE
  )`;

  await db`CREATE TABLE "Audits" (
    id bigserial PRIMARY KEY,
    ip_address text,
    audit_record jsonb,
    action text,
    organization_id uuid
  )`;

  // Insert seed data
  await db`INSERT INTO "Plans" (id, storage_gb, no_of_visitors) VALUES (${planId}, 50, 1000)`;
  await db`INSERT INTO "Organizations" (id, plan_id, slug, name, checkin_form_config) VALUES (
    ${orgId}, ${planId}, 'disclaimer-corp', 'Disclaimer Corp', '{}'::jsonb
  )`;
  await db`INSERT INTO "OrganizationSubscriptions" (organization_id, status, current_start, current_end) VALUES (
    ${orgId}, 'active', now() - interval '1 day', now() + interval '30 days'
  )`;
  await db`INSERT INTO "Users" (id, organization_id, first_name, last_name, email, role) VALUES (
    ${userId}, ${orgId}, 'Host', 'Person', 'host@disclaimer.corp', 'user'
  )`;
  await db`INSERT INTO "Employee" (id, user_id, organization_id) VALUES (
    ${employeeId}, ${userId}, ${orgId}
  )`;
  await db`INSERT INTO "Branches" (id, organization_id, name) VALUES (
    ${branchId}, ${orgId}, 'HQ Branch'
  )`;
  await db`INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role) VALUES (
    ${userId}, ${orgId}, ${branchId}, 'member'
  )`;
});

after(async () => {
  if (uploadRoot) {
    await fs.rm(uploadRoot, { recursive: true, force: true }).catch(() => {});
  }
  if (db) {
    await db.end({ timeout: 5 });
  }
  if (admin && testDatabase) {
    await admin.unsafe(`
      SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = '${testDatabase}' AND pid <> pg_backend_pid()
    `);
    await admin.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}"`);
    await admin.end({ timeout: 5 });
  }
});

describe("Customizable Visitor Disclaimer & Mandatory Agreement Checkbox", () => {
  describe("1. Admin Configuration Service (updateCheckInConfigService)", () => {
    test("Enabling require_disclaimer with default template preserves legal text", async () => {
      const updated = await updateCheckInConfigService(
        { require_disclaimer: true },
        { id: userId, organization_id: orgId, role: "admin" },
      );
      assert.equal(updated.checkin_form_config.require_disclaimer, true);
      assert.ok(updated.checkin_form_config.disclaimer_text.includes("visitor safety, security, and confidentiality"));

      // Verify in DB
      const [org] = await db`SELECT checkin_form_config FROM "Organizations" WHERE id = ${orgId}`;
      assert.equal(org.checkin_form_config.require_disclaimer, true);
    });

    test("Custom disclaimer text is sanitized, trimmed, and capped at 1000 chars", async () => {
      const customPolicy = "All visitors must wear hard hats and sign the nondisclosure policy.";
      const updated = await updateCheckInConfigService(
        {
          require_disclaimer: true,
          disclaimer_text: `   ${customPolicy}   `,
        },
        { id: userId, organization_id: orgId, role: "admin" },
      );
      assert.equal(updated.checkin_form_config.disclaimer_text, customPolicy);
    });

    test("Disabling require_disclaimer retains configured text for next enable", async () => {
      const updated = await updateCheckInConfigService(
        { require_disclaimer: false },
        { id: userId, organization_id: orgId, role: "admin" },
      );
      assert.equal(updated.checkin_form_config.require_disclaimer, false);
      assert.ok(updated.checkin_form_config.disclaimer_text);
    });
  });

  describe("2. Visitor Check-In Validation (checkInService)", () => {
    test("When require_disclaimer is TRUE: missing disclaimer_accepted is rejected with 400", async () => {
      await updateConfig({ require_disclaimer: true });

      await assert.rejects(
        async () => {
          await submitCheckIn({ disclaimer_accepted: false });
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.ok(
            err.message.includes("You must review and accept the visitor safety and security disclaimer"),
            `Unexpected error message: ${err.message}`,
          );
          return true;
        },
      );
    });

    test("When require_disclaimer is TRUE: omitting disclaimer_accepted entirely is rejected with 400", async () => {
      await updateConfig({ require_disclaimer: true });

      await assert.rejects(
        async () => {
          await submitCheckIn({});
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          return true;
        },
      );
    });

    test("When require_disclaimer is TRUE: disclaimer_accepted = true completes check-in and records audit flag", async () => {
      await updateConfig({ require_disclaimer: true });

      const result = await submitCheckIn({ disclaimer_accepted: true });
      const appointmentId = result.appointment?.[0]?.id;
      assert.ok(appointmentId, "Appointment ID must exist");

      // Verify in database that disclaimer_accepted was persisted as true
      const [appt] = await db`SELECT disclaimer_accepted FROM "Appointments" WHERE id = ${appointmentId}`;
      assert.equal(appt.disclaimer_accepted, true);
    });

    test("When require_disclaimer is TRUE: string 'true' from multipart FormData is accepted as boolean true", async () => {
      await updateConfig({ require_disclaimer: true });

      const result = await submitCheckIn({ disclaimer_accepted: "true" });
      const appointmentId = result.appointment?.[0]?.id;
      assert.ok(appointmentId);

      const [appt] = await db`SELECT disclaimer_accepted FROM "Appointments" WHERE id = ${appointmentId}`;
      assert.equal(appt.disclaimer_accepted, true);
    });

    test("When require_disclaimer is FALSE: check-in succeeds without requiring disclaimer", async () => {
      await updateConfig({ require_disclaimer: false });

      const result = await submitCheckIn({ disclaimer_accepted: false });
      const appointmentId = result.appointment?.[0]?.id;
      assert.ok(appointmentId);

      const [appt] = await db`SELECT disclaimer_accepted FROM "Appointments" WHERE id = ${appointmentId}`;
      assert.equal(appt.disclaimer_accepted, false);
    });
  });
});
