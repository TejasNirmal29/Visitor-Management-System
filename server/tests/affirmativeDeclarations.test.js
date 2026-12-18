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
        `postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER || "postgres")}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD || "postgres")}@${process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost"}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME || "vms"}`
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
let uploadRoot;

let checkInService;
let checkInPrescheduledAppointmentService;

const orgId = "90000000-0000-4000-8000-000000000001";
const planId = "90000000-0000-4000-8000-000000000002";
const branchId = "90000000-0000-4000-8000-000000000003";
const userId = "90000000-0000-4000-8000-000000000004";
const employeeId = "90000000-0000-4000-8000-000000000005";

const setConfig = async (config) => {
  await db`
    UPDATE "Organizations"
    SET checkin_form_config = ${JSON.stringify(config)}::jsonb,
        updated_at = now()
    WHERE id = ${orgId}
  `;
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

describe("Affirmative 'I Don\\'t Have Any' Declarations for Mandatory Check-In Rules", () => {
  before(async () => {
    const connection = localConnection();
    testDatabase = `vms_decl_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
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

    uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-decl-test-"));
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
        name text NOT NULL DEFAULT 'Enterprise',
        price_monthly numeric(10,2) NOT NULL DEFAULT 99,
        price_annual numeric(10,2) NOT NULL DEFAULT 990,
        is_active boolean NOT NULL DEFAULT true,
        features jsonb NOT NULL DEFAULT '{"pre_schedule_check_in": true}'::jsonb,
        storage_gb numeric NOT NULL DEFAULT 5,
        no_of_visitors integer DEFAULT 1000,
        type text DEFAULT 'basic',
        interval text DEFAULT 'monthly'
      );

      CREATE TABLE "Organizations" (
        id uuid PRIMARY KEY,
        name varchar(255) NOT NULL,
        slug varchar(255) NOT NULL,
        email varchar(255) NOT NULL,
        plan_id uuid REFERENCES "Plans"(id),
        is_active boolean NOT NULL DEFAULT true,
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

      CREATE UNIQUE INDEX "Visitors_org_email_unique" ON "Visitors" (organization_id, email) WHERE email IS NOT NULL;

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
        created_at timestamptz DEFAULT now(),
        UNIQUE (id, organization_id)
      );

      CREATE TABLE "VisitorBlacklist" (
        organization_id uuid NOT NULL, visitor_id uuid NOT NULL,
        reason text NOT NULL, created_by uuid NOT NULL, revoked_at timestamptz,
        PRIMARY KEY (organization_id, visitor_id)
      );
      ALTER TABLE "Appointments" ADD COLUMN entry_decision text NOT NULL DEFAULT 'pending';
      ALTER TABLE "Appointments" ADD COLUMN entry_decided_by uuid;
      ALTER TABLE "Appointments" ADD COLUMN entry_decided_at timestamptz;
      ALTER TABLE "Appointments" ADD COLUMN blacklisted_at_check_in boolean NOT NULL DEFAULT false;

      CREATE TABLE "VisitorCheckInIdempotency" (
        organization_id uuid NOT NULL,
        idempotency_key uuid NOT NULL,
        request_fingerprint text NOT NULL,
        appointment_id uuid,
        expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
        created_at timestamptz DEFAULT now(),
        PRIMARY KEY (organization_id, idempotency_key)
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
      INSERT INTO "Plans" (id, name, price_monthly, price_annual, features, storage_gb)
      VALUES (${planId}, 'Enterprise Plan', 99, 990, '{"pre_schedule_check_in": true}'::jsonb, 5)
    `;

    await db`
      INSERT INTO "Organizations" (id, name, slug, email, plan_id, checkin_form_config)
      VALUES (${orgId}, 'Affirm Corp', 'affirm-corp', 'admin@affirm.invalid', ${planId}, '{}'::jsonb)
    `;

    await db`
      INSERT INTO "Branches" (id, name, organization_id)
      VALUES (${branchId}, 'Main Branch', ${orgId})
    `;

    await db`
      INSERT INTO "Users" (id, organization_id, first_name, last_name, email, phone, role)
      VALUES
        (${userId}, ${orgId}, 'Admin', 'User', 'admin@affirm.invalid', '9876543200', 'admin'),
        (${employeeId}, ${orgId}, 'Host', 'Person', 'host@affirm.invalid', '9876543201', 'employee')
    `;

    await db`
      INSERT INTO "Employee" (id, user_id, organization_id, branch_id)
      VALUES (${employeeId}, ${employeeId}, ${orgId}, ${branchId})
    `;

    await db`
      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
      VALUES
        (${userId}, ${orgId}, ${branchId}, 'admin'),
        (${employeeId}, ${orgId}, ${branchId}, 'employee')
    `;

    const visitorServiceModule = await import("../services/visitorService.js");
    checkInService = visitorServiceModule.checkInService;

    const receptionistCheckInModule = await import("../services/receptionistCheckIn.service.js");
    checkInPrescheduledAppointmentService = receptionistCheckInModule.checkInPrescheduledAppointmentService;
  });

  after(async () => {
    if (db) await db.end();
    if (admin) {
      await admin.unsafe(`DROP DATABASE IF EXISTS ${testDatabase} WITH (FORCE)`);
      await admin.end();
    }
    if (uploadRoot) {
      await fs.rm(uploadRoot, { recursive: true, force: true }).catch(() => {});
    }
  });

  describe("Mandatory Laptop Rule (require_laptop)", () => {
    before(async () => {
      await setConfig({ require_laptop: true, require_visitor_photo: false, require_email: false, require_phone: false });
    });

    test("1. Visitor declares carrying a laptop with serial number -> succeeds with is_laptop = true", async () => {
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
          is_laptop: true,
          serial_no: "WY-SN-12345",
        },
        null,
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(result);
      const appt = result.appointment[0];
      assert.equal(appt.is_laptop, true);
      assert.equal(appt.serial_no, "WY-SN-12345");
    });

    test("2. Visitor affirmatively declares no laptop (has_no_laptop: true) -> succeeds with is_laptop = false, serial_no = null", async () => {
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
          has_no_laptop: true,
        },
        null,
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(result);
      const appt = result.appointment[0];
      assert.equal(appt.is_laptop, false);
      assert.equal(appt.laptop_serial_no, null);
    });

    test("3. Neither laptop details nor has_no_laptop provided -> rejected with 400 Bad Request", async () => {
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
              is_laptop: false,
              has_no_laptop: false,
            },
            null,
            "127.0.0.1",
            orgPlan,
            db
          );
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /laptop serial number or confirm you are not carrying one/i);
          return true;
        }
      );
    });

    test("4. Laptop flagged true but empty serial_no -> rejected with 400 Bad Request", async () => {
      const orgPlan = await getOrgPlan();
      await assert.rejects(
        async () => {
          await checkInService(
            {
              first_name: "Barry",
              last_name: "Allen",
              email: "barry@ccpd.invalid",
              phone: "9876543213",
              company: "CCPD",
              purpose: "Forensics",
              employee_id: employeeId,
              branch_id: branchId,
              is_laptop: true,
              serial_no: "   ",
            },
            null,
            "127.0.0.1",
            orgPlan,
            db
          );
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /laptop serial number is required/i);
          return true;
        }
      );
    });
  });

  describe("Mandatory Vehicle Rule (require_vehicle)", () => {
    before(async () => {
      await setConfig({ require_vehicle: true, require_laptop: false, require_visitor_photo: false, require_email: false, require_phone: false });
    });

    test("5. Visitor brings vehicle with registration number -> succeeds with is_vehicle = true", async () => {
      const orgPlan = await getOrgPlan();
      const result = await checkInService(
        {
          first_name: "Arthur",
          last_name: "Curry",
          email: "arthur@atlantis.invalid",
          phone: "9876543214",
          company: "Ocean Corp",
          purpose: "Delivery",
          employee_id: employeeId,
          branch_id: branchId,
          is_vehicle: true,
          vehicle_no: "KA01AB1234",
        },
        null,
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(result);
      const appt = result.appointment[0];
      assert.equal(appt.is_vehicle, true);
      assert.equal(appt.vehicle_no, "KA01AB1234");
    });

    test("6. Visitor affirmatively declares no vehicle (has_no_vehicle: true) -> succeeds with is_vehicle = false, vehicle_no = null", async () => {
      const orgPlan = await getOrgPlan();
      const result = await checkInService(
        {
          first_name: "Victor",
          last_name: "Stone",
          email: "victor@star.invalid",
          phone: "9876543215",
          company: "STAR Labs",
          purpose: "Consulting",
          employee_id: employeeId,
          branch_id: branchId,
          has_no_vehicle: true,
        },
        null,
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(result);
      const appt = result.appointment[0];
      assert.equal(appt.is_vehicle, false);
      assert.equal(appt.vehicle_no, null);
    });

    test("7. Neither vehicle details nor has_no_vehicle provided -> rejected with 400 Bad Request", async () => {
      const orgPlan = await getOrgPlan();
      await assert.rejects(
        async () => {
          await checkInService(
            {
              first_name: "Hal",
              last_name: "Jordan",
              email: "hal@ferris.invalid",
              phone: "9876543216",
              company: "Ferris Aircraft",
              purpose: "Flight Test",
              employee_id: employeeId,
              branch_id: branchId,
              is_vehicle: false,
              has_no_vehicle: false,
            },
            null,
            "127.0.0.1",
            orgPlan,
            db
          );
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /vehicle registration number or confirm you brought no vehicle/i);
          return true;
        }
      );
    });

    test("8. Vehicle flagged true but empty vehicle_no -> rejected with 400 Bad Request", async () => {
      const orgPlan = await getOrgPlan();
      await assert.rejects(
        async () => {
          await checkInService(
            {
              first_name: "Oliver",
              last_name: "Queen",
              email: "oliver@queen.invalid",
              phone: "9876543217",
              company: "Queen Consolidated",
              purpose: "Audit",
              employee_id: employeeId,
              branch_id: branchId,
              is_vehicle: true,
              vehicle_no: "   ",
            },
            null,
            "127.0.0.1",
            orgPlan,
            db
          );
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /vehicle number is required/i);
          return true;
        }
      );
    });
  });

  describe("Mandatory Company Rule (require_company)", () => {
    before(async () => {
      await setConfig({ require_company: true, require_laptop: false, require_vehicle: false, require_visitor_photo: false, require_email: false, require_phone: false });
    });

    test("9. Visitor declares individual capacity (is_individual: true) -> normalized to 'Individual / Personal'", async () => {
      const orgPlan = await getOrgPlan();
      const result = await checkInService(
        {
          first_name: "Peter",
          last_name: "Parker",
          email: "peter@dailybugle.invalid",
          phone: "9876543218",
          company: "",
          is_individual: true,
          purpose: "Personal Visit",
          employee_id: employeeId,
          branch_id: branchId,
        },
        null,
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(result);
      const appt = result.appointment[0];
      assert.equal(appt.visitor_company, "Individual / Personal");
    });

    test("10. Company missing and is_individual false -> rejected with 400 Bad Request", async () => {
      const orgPlan = await getOrgPlan();
      await assert.rejects(
        async () => {
          await checkInService(
            {
              first_name: "Miles",
              last_name: "Morales",
              email: "miles@visions.invalid",
              phone: "9876543219",
              company: "",
              is_individual: false,
              purpose: "Mentorship",
              employee_id: employeeId,
              branch_id: branchId,
            },
            null,
            "127.0.0.1",
            orgPlan,
            db
          );
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /company name is required/i);
          return true;
        }
      );
    });
  });

  describe("Prescheduled Check-In with Affirmative Declarations", () => {
    let appointmentId;

    before(async () => {
      await setConfig({ require_laptop: true, require_vehicle: true, require_email: false, require_phone: false });

      const [visitor] = await db`
        INSERT INTO "Visitors" (organization_id, first_name, last_name, email, phone, company)
        VALUES (${orgId}, 'Tony', 'Stark', 'tony@stark.invalid', '9876543220', 'Stark Industries')
        RETURNING id
      `;

      const [appt] = await db`
        INSERT INTO "Appointments" (
          organization_id, branch_id, visitor_id, employee_id, purpose,
          status, is_preschedule, date_time
        )
        VALUES (
          ${orgId}, ${branchId}, ${visitor.id}, ${employeeId}, 'Tech Review',
          'approved', true, now()
        )
        RETURNING id
      `;
      appointmentId = appt.id;
    });

    test("11. Prescheduled arrival check-in with affirmative zero-asset declarations succeeds cleanly", async () => {
      const receptionistUser = {
        id: userId,
        organization_id: orgId,
        email: "reception@affirm.invalid",
        role: "admin",
      };

      const result = await db.begin(async (tx) => {
        return checkInPrescheduledAppointmentService(tx, {
          appointmentId,
          organizationId: orgId,
          photoUrl: null,
          equipment: {
            is_laptop: false,
            serial_no: null,
            make: "",
            model: "",
            is_vehicle: false,
            vehicle_no: null,
          },
          disclaimerAccepted: true,
          complianceDocuments: [],
          fileSizeBytes: 0,
          idempotencyKey: crypto.randomUUID(),
          requestFingerprint: "fingerprint_presched_01",
          user: receptionistUser,
        });
      });

      assert.ok(result);
      assert.ok(result.check_in);
      assert.equal(result.is_laptop, false);
      assert.equal(result.is_vehicle, false);
    });
  });
});
