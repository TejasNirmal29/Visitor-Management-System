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
let formatDocTypeName;
let uploadRoot;

const orgId = "70000000-0000-4000-8000-000000000001";
const planId = "70000000-0000-4000-8000-000000000002";
const branchId = "70000000-0000-4000-8000-000000000003";
const userId = "70000000-0000-4000-8000-000000000004";
const employeeId = "70000000-0000-4000-8000-000000000005";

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

describe("Customizable Government ID Types & Regional ID Catalog", () => {
  before(async () => {
    const connection = localConnection();
    testDatabase = `vms_custom_id_test_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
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

    uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-custom-id-test-"));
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
        is_active boolean DEFAULT true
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

      CREATE TABLE "VisitorBlacklist" (organization_id uuid NOT NULL, visitor_id uuid NOT NULL, reason text, revoked_at timestamptz, PRIMARY KEY (organization_id, visitor_id));
      ALTER TABLE "Appointments" ADD COLUMN entry_decision text NOT NULL DEFAULT 'pending', ADD COLUMN entry_decided_by uuid, ADD COLUMN entry_decided_at timestamptz, ADD COLUMN blacklisted_at_check_in boolean NOT NULL DEFAULT false;
      CREATE TABLE "FileAssets" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid REFERENCES "Organizations"(id),
        file_path text NOT NULL,
        file_size_bytes bigint NOT NULL,
        is_active boolean DEFAULT true,
        created_at timestamptz DEFAULT now()
      );

      CREATE TABLE "Audits" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid,
        actor_id uuid,
        actor_type text,
        action text,
        ip text,
        status text,
        notes text,
        details jsonb,
        created_at timestamptz DEFAULT now()
      );
    `);

    await db`
      INSERT INTO "Plans" (id, name, price_monthly, price_annual, features)
      VALUES (${planId}, 'Pro Plan', 99, 990, '{"pre_schedule_check_in": true}'::jsonb)
    `;

    await db`
      INSERT INTO "Organizations" (id, name, slug, email, plan_id, checkin_form_config)
      VALUES (${orgId}, 'Wayne Corp', 'wayne-corp', 'admin@wayne.invalid', ${planId}, '{}'::jsonb)
    `;

    await db`
      INSERT INTO "Branches" (id, name, organization_id)
      VALUES (${branchId}, 'Main Office', ${orgId})
    `;

    await db`
      INSERT INTO "Users" (id, organization_id, first_name, last_name, email, role)
      VALUES
        (${userId}, ${orgId}, 'Lucius', 'Fox', 'admin@wayne.invalid', 'admin'),
        (${employeeId}, ${orgId}, 'Bruce', 'Wayne', 'bruce@wayne.invalid', 'employee')
    `;

    await db`
      INSERT INTO "Employee" (id, user_id, organization_id, branch_id)
      VALUES (${employeeId}, ${employeeId}, ${orgId}, ${branchId})
    `;

    await db`
      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
      VALUES (${employeeId}, ${orgId}, ${branchId}, 'employee')
    `;

    ({ checkInService, formatDocTypeName } = await import("../services/visitorService.js"));
    ({ updateCheckInConfigService } = await import("../services/org_superAdmin.service.js"));
  });

  after(async () => {
    if (db) await db.end();
    if (admin) {
      await admin.unsafe(`DROP DATABASE IF EXISTS ${testDatabase} WITH (FORCE)`);
      await admin.end();
    }
    if (uploadRoot) {
      await fs.rm(uploadRoot, { recursive: true, force: true });
    }
  });

  test("1. formatDocTypeName returns custom name for custom document types", () => {
    assert.equal(formatDocTypeName("other", "Green Card"), "Green Card");
    assert.equal(formatDocTypeName("other", "State ID"), "State ID");
    assert.equal(formatDocTypeName("other", "Emirates ID"), "Emirates ID");
    assert.equal(formatDocTypeName("passport"), "Passport");
    assert.equal(formatDocTypeName("aadhaar"), "Aadhaar Card");
  });

  test("2. updateCheckInConfigService sanitizes and stores custom_id_types and enabled_default_id_types", async () => {
    const updated = await updateCheckInConfigService(
      {
        require_id_document: true,
        custom_id_types: [
          "  Green Card  ",
          "State ID",
          "Green Card", // duplicate
          "", // empty
        ],
        enabled_default_id_types: ["passport", "driving_license", "invalid_type"],
      },
      adminUser
    );

    const config = updated.checkin_form_config;
    assert.equal(config.require_id_document, true);
    assert.deepEqual(config.custom_id_types, ["Green Card", "State ID"]);
    assert.deepEqual(config.enabled_default_id_types, ["passport", "driving_license"]);
  });

  test("3. checkInService succeeds with custom document type payload (id_document_type: other, name: Green Card)", async () => {
    const photo = await createMockFile("photo", "jpg", "image/jpeg");
    await setConfig({
      require_visitor_photo: false,
      require_id_document: true,
      custom_id_types: ["Green Card", "State ID"],
      enabled_default_id_types: ["passport", "driving_license"],
    });

    const orgPlan = await getOrgPlan();

    const result = await checkInService(
      {
        first_name: "Bruce",
        last_name: "Wayne",
        email: "bruce@wayne.invalid",
        phone: "9876543210",
        company: "Wayne Enterprises",
        purpose: "Board Meeting",
        employee_id: employeeId,
        branch_id: branchId,
        id_document_type: "other",
        id_document_name: "Green Card",
        id_document_number: "US12345678",
      },
      photo,
      "127.0.0.1",
      orgPlan,
      db
    );

    assert.ok(result);
    const appt = result.appointment[0];
    assert.equal(appt.id_document_type, "other");
    assert.equal(appt.id_document_name, "Green Card");
    assert.equal(appt.id_document_number, "US12345678");

    const [row] = await db`SELECT * FROM "Appointments" WHERE id = ${appt.id}`;
    assert.equal(row.id_document_type, "other");
    assert.equal(row.id_document_name, "Green Card");
    assert.equal(row.id_document_number, "US12345678");
  });

  test("4. checkInService accepts custom document type sent directly in id_document_type", async () => {
    const photo = await createMockFile("photo", "jpg", "image/jpeg");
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
        id_document_type: "State ID",
        id_document_number: "METROPOLIS-999",
      },
      photo,
      "127.0.0.1",
      orgPlan,
      db
    );

    assert.ok(result);
    const appt = result.appointment[0];
    assert.equal(appt.id_document_type, "other");
    assert.equal(appt.id_document_name, "State ID");
    assert.equal(appt.id_document_number, "METROPOLIS-999");
  });

  test("5. checkInService rejects with 400 when required custom document number is missing", async () => {
    const photo = await createMockFile("photo", "jpg", "image/jpeg");
    const orgPlan = await getOrgPlan();

    await assert.rejects(
      async () => {
        await checkInService(
          {
            first_name: "Diana",
            last_name: "Prince",
            email: "diana@themyscira.invalid",
            phone: "9876543212",
            company: "Antiquities",
            purpose: "Exhibition",
            employee_id: employeeId,
            branch_id: branchId,
            id_document_type: "other",
            id_document_name: "Green Card",
            // id_document_number missing!
          },
          photo,
          "127.0.0.1",
          orgPlan,
          db
        );
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        return true;
      }
    );
  });
});
