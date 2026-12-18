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
let preScheduleService;
let uploadRoot;

const orgId = "80000000-0000-4000-8000-000000000001";
const planId = "80000000-0000-4000-8000-000000000002";
const branchId = "80000000-0000-4000-8000-000000000003";
const userId = "80000000-0000-4000-8000-000000000004";
const employeeId = "80000000-0000-4000-8000-000000000005";

const adminUser = {
  id: userId,
  organization_id: orgId,
  role: "admin",
  email: "admin@test.invalid",
};

const createMockPhoto = async () => {
  const filePath = path.join(uploadRoot, `photo_${crypto.randomBytes(4).toString("hex")}.jpg`);
  const content = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  await fs.writeFile(filePath, content);
  return {
    path: filePath,
    filename: path.basename(filePath),
    mimetype: "image/jpeg",
    size: content.length,
    originalname: "photo.jpg",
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

describe("Customizable Visitor Categories & Role Classification System", () => {
  before(async () => {
    const connection = localConnection();
    testDatabase = `vms_categories_test_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    admin = postgres({
      host: connection.host,
      port: connection.port,
      username: connection.username,
      password: connection.password,
      database: connection.baseDatabase,
    });

    await admin.unsafe(`CREATE DATABASE ${testDatabase}`);

    if (process.env.POSTGRES_URL) {
      delete process.env.POSTGRES_URL;
    }
    process.env.NODE_ENV = "test";
    process.env.POSTGRES_HOST = connection.host;
    process.env.POSTGRES_PORT = String(connection.port);
    process.env.POSTGRES_DB = testDatabase;
    process.env.POSTGRES_USER = connection.username;
    process.env.POSTGRES_PASSWORD = connection.password;

    uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-categories-test-"));
    process.env.UPLOAD_BASE_DIR = uploadRoot;

    db = postgres({
      host: connection.host,
      port: connection.port,
      username: connection.username,
      password: connection.password,
      database: testDatabase,
    });

    await db.unsafe(`
      CREATE TABLE "Plans" (
        id uuid PRIMARY KEY,
        name varchar(50) NOT NULL,
        price_monthly numeric(10,2) NOT NULL,
        price_annual numeric(10,2) NOT NULL,
        is_active boolean DEFAULT true,
        features jsonb NOT NULL,
        storage_limit_bytes bigint DEFAULT 10737418240,
        storage_gb numeric NOT NULL DEFAULT 5,
        no_of_visitors integer DEFAULT 1000,
        type varchar(50) DEFAULT 'basic',
        interval varchar(20) DEFAULT 'monthly'
      );

      CREATE TABLE "Organizations" (
        id uuid PRIMARY KEY,
        name varchar(255) NOT NULL,
        slug varchar(255) NOT NULL,
        email varchar(255) NOT NULL,
        plan_id uuid REFERENCES "Plans"(id),
        is_active boolean DEFAULT true,
        storage_used double precision NOT NULL DEFAULT 0,
        storage_used_bytes bigint DEFAULT 0,
        checkin_form_config jsonb DEFAULT '{}'::jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE "OrganizationSubscriptions" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        status text,
        current_start timestamptz,
        current_end timestamptz,
        start_at timestamptz,
        created_at timestamptz DEFAULT now()
      );

      CREATE TABLE "Branches" (
        id uuid PRIMARY KEY,
        name varchar(255) NOT NULL,
        organization_id uuid REFERENCES "Organizations"(id),
        is_active boolean DEFAULT true,
        created_at timestamptz DEFAULT now()
      );

      CREATE TABLE "Gates" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid REFERENCES "Organizations"(id),
        branch_id uuid REFERENCES "Branches"(id),
        name text,
        is_active boolean DEFAULT true
      );

      CREATE TABLE "BranchMemberships" (
        user_id uuid NOT NULL,
        organization_id uuid NOT NULL,
        branch_id uuid NOT NULL,
        access_role text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE "Users" (
        id uuid PRIMARY KEY,
        organization_id uuid REFERENCES "Organizations"(id),
        first_name varchar(100),
        last_name varchar(100),
        email varchar(255) NOT NULL,
        phone varchar(50),
        role varchar(50) NOT NULL,
        is_active boolean DEFAULT true,
        google_calendar_connected boolean DEFAULT false
      );

      CREATE TABLE "Employee" (
        id uuid PRIMARY KEY,
        user_id uuid REFERENCES "Users"(id),
        organization_id uuid REFERENCES "Organizations"(id),
        branch_id uuid REFERENCES "Branches"(id),
        department uuid,
        position text,
        company text,
        is_active boolean DEFAULT true
      );

      CREATE TABLE "Visitors" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid REFERENCES "Organizations"(id),
        user_id uuid,
        first_name varchar(100),
        last_name varchar(100),
        email varchar(255),
        phone varchar(50),
        company varchar(255),
        position text,
        photo text,
        is_laptop boolean,
        laptop_make text,
        laptop_model text,
        laptop_serial_no text,
        is_vehicle boolean,
        vehicle_no text,
        is_flagged boolean DEFAULT false,
        id_document_type varchar(50),
        id_document_name varchar(100),
        id_document_number varchar(100),
        id_document_url text,
        compliance_documents jsonb DEFAULT '[]'::jsonb,
        visitor_category varchar(100) DEFAULT 'guest',
        created_at timestamptz DEFAULT now()
      );

      CREATE TABLE "Appointments" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid REFERENCES "Organizations"(id),
        branch_id uuid REFERENCES "Branches"(id),
        visitor_id uuid REFERENCES "Visitors"(id),
        employee_id uuid REFERENCES "Employee"(id),
        gate_id uuid,
        schedule_by uuid,
        purpose varchar(255),
        pass_id text,
        status varchar(50) DEFAULT 'checked_in',
        is_laptop boolean DEFAULT false,
        laptop_make text,
        laptop_model text,
        laptop_serial_no text,
        serial_no varchar(255),
        make text,
        model text,
        visitor_img text,
        visitor_company text,
        visitor_position text,
        is_vehicle boolean DEFAULT false,
        vehicle_no varchar(50),
        other_department text,
        other_person_name text,
        other_person_phone text,
        other_person_email text,
        other_host jsonb,
        is_preschedule boolean DEFAULT false,
        is_approve boolean DEFAULT true,
        is_rejected boolean DEFAULT false,
        date_time timestamptz,
        check_in timestamptz,
        check_out timestamptz,
        checkin_time timestamptz DEFAULT now(),
        checkin_by jsonb,
        ip_address varchar(50),
        id_document_type varchar(50),
        id_document_name varchar(100),
        id_document_number varchar(100),
        id_document_url text,
        compliance_documents jsonb DEFAULT '[]'::jsonb,
        disclaimer_accepted boolean NOT NULL DEFAULT false,
        platform_terms_accepted boolean NOT NULL DEFAULT false,
        platform_terms_accepted_at timestamptz,
        platform_terms_version text,
        visitor_category varchar(100) DEFAULT 'guest',
        created_at timestamptz DEFAULT now()
      );
    `);

    await db`CREATE TABLE "VisitorBlacklist" (organization_id uuid NOT NULL, visitor_id uuid NOT NULL, reason text, revoked_at timestamptz, PRIMARY KEY (organization_id, visitor_id))`;
    await db`ALTER TABLE "Appointments" ADD COLUMN entry_decision text NOT NULL DEFAULT 'pending', ADD COLUMN entry_decided_by uuid, ADD COLUMN entry_decided_at timestamptz, ADD COLUMN blacklisted_at_check_in boolean NOT NULL DEFAULT false`;

    await db`
      INSERT INTO "Plans" (id, name, price_monthly, price_annual, is_active, features)
      VALUES (${planId}, 'Enterprise', 100, 1000, true, '{"pre_schedule_check_in": true}'::jsonb)
    `;

    await db`
      INSERT INTO "Organizations" (id, name, slug, email, plan_id, checkin_form_config)
      VALUES (${orgId}, 'Acme Corp', 'acme', 'acme@test.invalid', ${planId}, '{}'::jsonb)
    `;

    await db`
      INSERT INTO "Branches" (id, name, organization_id)
      VALUES (${branchId}, 'HQ', ${orgId})
    `;

    await db`
      INSERT INTO "Users" (id, organization_id, first_name, last_name, email, phone, role)
      VALUES (${userId}, ${orgId}, 'Jane', 'Host', 'jane@test.invalid', '+919999999999', 'admin')
    `;

    await db`
      INSERT INTO "Employee" (id, user_id, organization_id, branch_id)
      VALUES (${employeeId}, ${userId}, ${orgId}, ${branchId})
    `;

    await db`
      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
      VALUES (${userId}, ${orgId}, ${branchId}, 'branch_admin')
    `;

    ({ checkInService } = await import("../services/visitorService.js"));
    ({ updateCheckInConfigService } = await import("../services/org_superAdmin.service.js"));
    ({ preScheduleService } = await import("../services/employeeServices.js"));
  });

  after(async () => {
    if (db) await db.end();
    if (admin && testDatabase) {
      await admin.unsafe(`DROP DATABASE IF EXISTS ${testDatabase} WITH (FORCE)`);
      await admin.end();
    }
    if (uploadRoot) {
      await fs.rm(uploadRoot, { recursive: true, force: true }).catch(() => {});
    }
  });

  test("1. updateCheckInConfigService sanitizes and persists visitor category rules", async () => {
    const payload = {
      require_visitor_category: true,
      enabled_default_categories: ["guest", "contractor", "INVALID_CAT", "vendor"],
      custom_visitor_categories: ["Safety Auditor", " VIP ", "Safety Auditor", "A".repeat(60), ""],
      default_visitor_category: "contractor",
    };

    const updated = await updateCheckInConfigService(payload, adminUser);
    assert.equal(updated.checkin_form_config.require_visitor_category, true);
    assert.deepEqual(updated.checkin_form_config.enabled_default_categories, ["guest", "contractor", "vendor"]);
    assert.deepEqual(updated.checkin_form_config.custom_visitor_categories, ["Safety Auditor", "VIP"]);
    assert.equal(updated.checkin_form_config.default_visitor_category, "contractor");
  });

  test("2. checkInService rejects check-in when category is required but missing", async () => {
    await setConfig({
      require_visitor_category: true,
      enabled_default_categories: ["guest", "contractor", "vendor"],
      custom_visitor_categories: ["Safety Auditor"],
      default_visitor_category: "guest",
    });

    const photo = await createMockPhoto();
    const orgPlan = await getOrgPlan();

    await assert.rejects(
      checkInService(
        {
          first_name: "John",
          last_name: "Doe",
          email: "john1@test.invalid",
          phone: "9876543210",
          company: "Acme Partners",
          employee_id: employeeId,
          purpose: "Client Meeting",
          branch_id: branchId,
          visitor_category: "", // missing
        },
        photo,
        "127.0.0.1",
        orgPlan,
        db
      ),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /Visitor category is required/i);
        return true;
      }
    );
  });

  test("3. checkInService rejects category not in allowed set when mandatory", async () => {
    await setConfig({
      require_visitor_category: true,
      enabled_default_categories: ["guest", "contractor", "vendor"],
      custom_visitor_categories: ["Safety Auditor"],
      default_visitor_category: "guest",
    });

    const photo = await createMockPhoto();
    const orgPlan = await getOrgPlan();

    await assert.rejects(
      checkInService(
        {
          first_name: "John",
          last_name: "Doe",
          email: "john2@test.invalid",
          phone: "9876543210",
          company: "Acme Partners",
          employee_id: employeeId,
          purpose: "Client Meeting",
          branch_id: branchId,
          visitor_category: "unauthorized_role",
        },
        photo,
        "127.0.0.1",
        orgPlan,
        db
      ),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /Invalid visitor category/i);
        return true;
      }
    );
  });

  test("4. checkInService accepts valid custom category and persists to Visitors & Appointments", async () => {
    await setConfig({
      require_visitor_category: true,
      enabled_default_categories: ["guest", "contractor", "vendor"],
      custom_visitor_categories: ["Safety Auditor"],
      default_visitor_category: "guest",
    });

    const photo = await createMockPhoto();
    const orgPlan = await getOrgPlan();

    const result = await checkInService(
      {
        first_name: "Alice",
        last_name: "Smith",
        email: "alice@test.invalid",
        phone: "9876543210",
        company: "Safety Org",
        employee_id: employeeId,
        purpose: "Client Meeting",
        branch_id: branchId,
        visitor_category: "Safety Auditor",
      },
      photo,
      "127.0.0.1",
      orgPlan,
      db
    );

    assert.ok(result);
    const appointment = result.appointment[0];
    assert.ok(appointment.id);
    assert.equal(appointment.visitor_category, "safety auditor");

    const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${appointment.visitor_id}`;
    assert.equal(visitor.visitor_category, "safety auditor");
  });

  test("5. checkInService defaults to 'guest' when optional and none provided", async () => {
    await setConfig({
      require_visitor_category: false,
      default_visitor_category: "guest",
    });

    const photo = await createMockPhoto();
    const orgPlan = await getOrgPlan();

    const result = await checkInService(
      {
        first_name: "Bob",
        last_name: "Brown",
        email: "bob@test.invalid",
        phone: "9876543210",
        company: "General Inc",
        employee_id: employeeId,
        purpose: "Client Meeting",
        branch_id: branchId,
      },
      photo,
      "127.0.0.1",
      orgPlan,
      db
    );

    assert.ok(result);
    const appointment = result.appointment[0];
    assert.equal(appointment.visitor_category, "guest");
    const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${appointment.visitor_id}`;
    assert.equal(visitor.visitor_category, "guest");
  });

  test("6. preScheduleService persists visitor_category across batch visitors", async () => {
    const orgPlan = await getOrgPlan();

    const result = await preScheduleService(
      {
        visitors: [
          {
            first_name: "Vendor1",
            last_name: "Tech",
            email: "vendor1@test.invalid",
            phone: "+919876543211",
            company: "Tech Corp",
            position: "Lead",
            visitor_category: "technician",
          },
          {
            first_name: "Auditor1",
            last_name: "Compliance",
            email: "auditor1@test.invalid",
            phone: "+919876543212",
            company: "Audit Corp",
            position: "Senior",
            visitor_category: "auditor",
          },
        ],
        date_time: new Date(Date.now() + 86400000).toISOString(),
        employee_email: "jane@test.invalid",
        login_user: adminUser,
        branch_id: branchId,
        is_preapproved: true,
      },
      "127.0.0.1",
      orgPlan
    );

    assert.equal(result.amp.length, 2);
    assert.equal(result.amp[0].visitor_category, "technician");
    assert.equal(result.amp[1].visitor_category, "auditor");
    assert.equal(result.vs[0].visitor_category, "technician");
    assert.equal(result.vs[1].visitor_category, "auditor");
  });

  test("7. Returning visitor check-in retains or updates category on file", async () => {
    await setConfig({
      require_visitor_category: false,
    });

    const photo = await createMockPhoto();
    const orgPlan = await getOrgPlan();

    // Check in as returning visitor with update_visitor_profile = "true"
    const result = await checkInService(
      {
        first_name: "Alice",
        last_name: "Smith",
        email: "alice@test.invalid",
        phone: "9876543210",
        company: "Safety Org Advanced",
        employee_id: employeeId,
        purpose: "Client Meeting",
        branch_id: branchId,
        visitor_category: "contractor",
        update_visitor_profile: "true",
      },
      photo,
      "127.0.0.1",
      orgPlan,
      db
    );

    assert.ok(result);
    const appointment = result.appointment[0];
    assert.equal(appointment.visitor_category, "contractor");
    const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${appointment.visitor_id}`;
    assert.equal(visitor.visitor_category, "contractor");
  });
});
