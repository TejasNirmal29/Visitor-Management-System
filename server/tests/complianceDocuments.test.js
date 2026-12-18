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
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER || "postgres")}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD || "postgres")}@${process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost"}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME || "vms"}`);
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

const orgId = "60000000-0000-4000-8000-000000000001";
const planId = "60000000-0000-4000-8000-000000000002";
const branchId = "60000000-0000-4000-8000-000000000003";
const userId = "60000000-0000-4000-8000-000000000004";
const employeeId = "60000000-0000-4000-8000-000000000005";

const adminUser = {
  id: userId,
  organization_id: orgId,
  role: "admin",
  email: "admin@test.invalid",
};

const createMockFile = async (name = "file", ext = "jpg", mime = "image/jpeg") => {
  const filePath = path.join(uploadRoot, `${name}_${crypto.randomBytes(4).toString("hex")}.${ext}`);
  const content = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  await fs.writeFile(filePath, content);
  return {
    path: filePath,
    filename: path.basename(filePath),
    mimetype: mime,
    size: content.length,
    originalname: `${name}.${ext}`,
  };
};

const setConfig = async (config) => {
  await db`UPDATE "Organizations" SET checkin_form_config = ${JSON.stringify(config)}::jsonb WHERE id = ${orgId}`;
};

const getOrgPlan = async () => {
  const [org] = await db`SELECT * FROM "Organizations" WHERE id = ${orgId}`;
  return {
    ...org,
    organization_id: orgId,
    checkin_form_config: typeof org.checkin_form_config === "string"
      ? JSON.parse(org.checkin_form_config)
      : (org.checkin_form_config || {}),
  };
};

describe("Compliance & Entry Documents System", () => {
  before(async () => {
    const connection = localConnection();
    testDatabase = `vms_compliance_test_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    admin = postgres({
      host: connection.host,
      port: connection.port,
      username: connection.username,
      password: connection.password,
      database: connection.baseDatabase,
    });

    await admin.unsafe(`CREATE DATABASE ${testDatabase}`);

    process.env.NODE_ENV = "test";
    process.env.POSTGRES_HOST = connection.host;
    process.env.POSTGRES_PORT = String(connection.port);
    process.env.POSTGRES_DB = testDatabase;
    process.env.POSTGRES_USER = connection.username;
    process.env.POSTGRES_PASSWORD = connection.password;

    uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-compliance-test-"));
    process.env.UPLOAD_BASE_DIR = uploadRoot;

    db = (await import("../db/database.js")).default;
    ({ checkInService } = await import("../services/visitorService.js"));
    ({ updateCheckInConfigService } = await import("../services/org_superAdmin.service.js"));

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
      updated_at timestamptz NOT NULL DEFAULT now()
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

    await db`CREATE UNIQUE INDEX "Visitors_organization_email_key" ON "Visitors" (organization_id, email) WHERE email IS NOT NULL`;

    await db`CREATE TABLE "Appointments" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      visitor_id uuid NOT NULL REFERENCES "Visitors"(id),
      employee_id uuid NOT NULL REFERENCES "Employee"(id),
      created_at timestamptz NOT NULL DEFAULT now(), check_in timestamptz,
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
    await db`CREATE TABLE "Audits" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid,
      actor_id uuid, actor_type text, action text, ip text,
      status text, notes text, details jsonb, created_at timestamptz DEFAULT now()
    )`;

    // Seed baseline rows
    await db`INSERT INTO "Plans" (id, storage_gb, no_of_visitors) VALUES (${planId}, 5, 1000)`;
    await db`INSERT INTO "Organizations" (id, plan_id, slug, name, updated_at) VALUES (${orgId}, ${planId}, 'test-corp', 'Test Corp', now())`;
    await db`INSERT INTO "Users" (id, organization_id, email, role) VALUES (${userId}, ${orgId}, 'host@test.invalid', 'admin')`;
    await db`INSERT INTO "Employee" (id, user_id, organization_id) VALUES (${employeeId}, ${userId}, ${orgId})`;
    await db`INSERT INTO "Branches" (id, organization_id, name) VALUES (${branchId}, ${orgId}, 'HQ')`;
  });

  after(async () => {
    try {
      if (db) await db.end();
      if (admin) {
        await admin.unsafe(`
          SELECT pg_terminate_backend(pid) FROM pg_stat_activity
          WHERE datname = '${testDatabase}' AND pid <> pg_backend_pid();
        `);
        await admin.unsafe(`DROP DATABASE IF EXISTS ${testDatabase}`);
        await admin.end();
      }
      if (uploadRoot) await fs.rm(uploadRoot, { recursive: true, force: true });
    } catch (e) {
      console.error("Cleanup error:", e);
    }
  });

  test("1. updateCheckInConfigService validates and saves compliance documents configuration", async () => {
    const org = await updateCheckInConfigService(
      {
        require_compliance_documents: true,
        compliance_documents: [
          { id: "work_permit", name: "Work Permit", description: "Safe work at heights or hot works", is_mandatory: true },
          { id: "insurance", name: "Insurance Certificate", description: "Liability coverage policy", is_mandatory: false },
        ],
      },
      adminUser
    );

    const config = org.checkin_form_config;
    assert.equal(config.require_compliance_documents, true);
    assert.equal(config.compliance_documents.length, 2);
    assert.equal(config.compliance_documents[0].id, "work_permit");
    assert.equal(config.compliance_documents[0].is_mandatory, true);
    assert.equal(config.compliance_documents[1].id, "insurance");
    assert.equal(config.compliance_documents[1].is_mandatory, false);
  });

  test("2. Rejects check-in with 400 when a mandatory compliance document is missing", async () => {
    const photo = await createMockFile("photo", "jpg", "image/jpeg");
    await setConfig({
      require_visitor_photo: true,
      require_compliance_documents: true,
      compliance_documents: [
        { id: "work_permit", name: "Work Permit", description: "Required permit", is_mandatory: true },
        { id: "insurance", name: "Insurance Certificate", description: "Optional insurance", is_mandatory: false },
      ],
    });

    const orgPlan = await getOrgPlan();

    await assert.rejects(
      async () => {
        await checkInService(
          {
            first_name: "Bruce",
            last_name: "Wayne",
            email: "bruce@wayne.invalid",
            phone: "9876543210",
            company: "Wayne Enterprises",
            purpose: "Meeting",
            employee_id: employeeId,
            branch_id: branchId,
            compliance_files: [], // Empty!
          },
          photo,
          "127.0.0.1",
          orgPlan,
          db
        );
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /Please upload the required document: Work Permit/i);
        return true;
      }
    );
  });

  test("3. Succeeds check-in when mandatory compliance document is uploaded", async () => {
    const photo = await createMockFile("photo", "jpg", "image/jpeg");
    const permitFile = await createMockFile("permit", "pdf", "application/pdf");
    permitFile.fieldname = "compliance_file_work_permit";

    const orgPlan = await getOrgPlan();

    const result = await checkInService(
      {
        first_name: "Clark",
        last_name: "Kent",
        email: "clark@dailyplanet.invalid",
        phone: "9876543211",
        company: "Daily Planet",
        purpose: "Interview",
        employee_id: employeeId,
        branch_id: branchId,
        compliance_files: [permitFile],
      },
      photo,
      "127.0.0.1",
      orgPlan,
      db
    );

    assert.ok(result);
    const visitorId = result.visitor[0].id;
    const appointmentId = result.appointment[0].id;
    assert.ok(visitorId);
    assert.ok(appointmentId);

    // Verify Appointments compliance_documents audit JSONB
    const [appointment] = await db`
      SELECT compliance_documents FROM "Appointments" WHERE id = ${appointmentId}
    `;
    const appointmentDocs = typeof appointment.compliance_documents === "string"
      ? JSON.parse(appointment.compliance_documents)
      : appointment.compliance_documents;
    assert.ok(Array.isArray(appointmentDocs));
    assert.equal(appointmentDocs.length, 1);
    assert.equal(appointmentDocs[0].id, "work_permit");
    assert.equal(appointmentDocs[0].name, "Work Permit");
    assert.ok(appointmentDocs[0].file_url);

    // Verify Visitors compliance_documents JSONB
    const [visitor] = await db`
      SELECT compliance_documents FROM "Visitors" WHERE id = ${visitorId}
    `;
    const visitorDocs = typeof visitor.compliance_documents === "string"
      ? JSON.parse(visitor.compliance_documents)
      : visitor.compliance_documents;
    assert.ok(Array.isArray(visitorDocs));
    assert.equal(visitorDocs.length, 1);
    assert.equal(visitorDocs[0].id, "work_permit");
  });

  test("4. Allows returning visitor to retain existing compliance document on file", async () => {
    const photo = await createMockFile("photo", "jpg", "image/jpeg");
    // Clark visits again without re-uploading file, passing existing_compliance_documents
    const [existing] = await db`SELECT compliance_documents FROM "Visitors" WHERE email = 'clark@dailyplanet.invalid'`;
    assert.ok(existing.compliance_documents);

    const orgPlan = await getOrgPlan();

    const result = await checkInService(
      {
        first_name: "Clark",
        last_name: "Kent",
        email: "clark@dailyplanet.invalid",
        phone: "9876543211",
        company: "Daily Planet",
        purpose: "Follow-up",
        employee_id: employeeId,
        branch_id: branchId,
        compliance_files: [],
        existing_compliance_documents: JSON.stringify(existing.compliance_documents),
      },
      photo,
      "127.0.0.1",
      orgPlan,
      db
    );

    assert.ok(result);
    const returningAppointmentId = result.appointment[0].id;
    const [appointment] = await db`
      SELECT compliance_documents FROM "Appointments" WHERE id = ${returningAppointmentId}
    `;
    const returningDocs = typeof appointment.compliance_documents === "string"
      ? JSON.parse(appointment.compliance_documents)
      : appointment.compliance_documents;
    assert.equal(returningDocs.length, 1);
    assert.equal(returningDocs[0].id, "work_permit");
  });

  test("5. Succeeds check-in without documents when require_compliance_documents is false", async () => {
    const photo = await createMockFile("photo", "jpg", "image/jpeg");
    await setConfig({
      require_visitor_photo: true,
      require_compliance_documents: false,
      compliance_documents: [
        { id: "work_permit", name: "Work Permit", description: "Not enforced", is_mandatory: true },
      ],
    });

    const orgPlan = await getOrgPlan();

    const result = await checkInService(
      {
        first_name: "Diana",
        last_name: "Prince",
        email: "diana@themyscira.invalid",
        phone: "9876543212",
        company: "Themyscira Embassy",
        purpose: "Diplomatic Visit",
        employee_id: employeeId,
        branch_id: branchId,
        compliance_files: [],
      },
      photo,
      "127.0.0.1",
      orgPlan,
      db
    );

    assert.ok(result);
    assert.ok(result.appointment[0].id);
  });
});
