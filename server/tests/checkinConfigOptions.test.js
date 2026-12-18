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
let checkInPrescheduledAppointmentService;
let uploadRoot;

const orgId = "40000000-0000-4000-8000-000000000001";
const planId = "40000000-0000-4000-8000-000000000002";
const branchId = "40000000-0000-4000-8000-000000000003";
const userId = "40000000-0000-4000-8000-000000000004";
const employeeId = "40000000-0000-4000-8000-000000000005";
const receptionistUserId = "40000000-0000-4000-8000-000000000006";

const receptionistUser = {
  id: receptionistUserId,
  organization_id: orgId,
  role: "user",
  branch_id: branchId,
  branch_access_role: "receptionist",
  first_name: "Front",
  last_name: "Desk",
  email: "receptionist@org.invalid",
};

// Create a synthetic valid JPEG photo file for testing
const createMockPhotoFile = async () => {
  const filePath = path.join(uploadRoot, `photo_${crypto.randomBytes(4).toString("hex")}.jpg`);
  // Minimal valid JPEG header (FF D8 FF)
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
  const config = typeof org.checkin_form_config === "string"
    ? JSON.parse(org.checkin_form_config)
    : (org.checkin_form_config || {});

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

const submitCheckIn = async (fields, photo = undefined, documentFile = null) => {
  const orgPlan = await getOrgPlan();
  let photoToUse = photo;
  if (photoToUse === undefined) {
    photoToUse = orgPlan.checkin_form_config?.require_visitor_photo === false ? null : await createMockPhotoFile();
  }

  return checkInService(
    {
      company: "",
      position: "",
      purpose: "Meeting",
      employee_id: employeeId,
      branch_id: branchId,
      ...fields,
    },
    photoToUse,
    "127.0.0.1",
    orgPlan,
    db
  );
};

before(async () => {
  const connection = localConnection();
  testDatabase = `visitmi_chk_opts_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  admin = postgres({ ...connection, database: connection.baseDatabase, max: 1 });
  await admin.unsafe(`CREATE DATABASE "${testDatabase}"`);

  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDatabase;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;

  uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-opts-test-"));
  process.env.UPLOAD_BASE_DIR = uploadRoot;

  db = (await import("../db/database.js")).default;
  ({ checkInService } = await import("../services/visitorService.js"));
  ({ checkInPrescheduledAppointmentService } = await import("../services/receptionistCheckIn.service.js"));

  // Create tables needed for visitor check-in flows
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
    checkin_form_config jsonb NOT NULL DEFAULT '{}'::jsonb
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

  // Partial unique index for email, matching production schema
  await db`CREATE UNIQUE INDEX "Visitors_organization_email_key" ON "Visitors" (organization_id, email) WHERE email IS NOT NULL`;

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
    FOREIGN KEY (appointment_id, organization_id) REFERENCES "Appointments" (id, organization_id) ON DELETE CASCADE
  )`;

  await db`CREATE TABLE "Audits" (
    id bigserial PRIMARY KEY, ip_address text, audit_record jsonb,
    action text, organization_id uuid
  )`;

  // Insert base fixture rows
  await db`INSERT INTO "Plans" (id, storage_gb, no_of_visitors) VALUES (${planId}, 50, 1000)`;
  await db`INSERT INTO "Organizations" (id, plan_id, slug, name, subscription_ends_on, checkin_form_config)
    VALUES (${orgId}, ${planId}, 'test-org', 'Test Organization', '2030-01-01', '{}'::jsonb)`;
  await db`INSERT INTO "Users" (id, organization_id, first_name, last_name, email, role)
    VALUES (${userId}, ${orgId}, 'Host', 'User', 'host@org.invalid', 'user')`;
  await db`INSERT INTO "Users" (id, organization_id, first_name, last_name, email, role)
    VALUES (${receptionistUserId}, ${orgId}, 'Front', 'Desk', 'receptionist@org.invalid', 'user')`;
  await db`INSERT INTO "Employee" (id, user_id, organization_id)
    VALUES (${employeeId}, ${userId}, ${orgId})`;
  await db`INSERT INTO "Branches" (id, organization_id, name)
    VALUES (${branchId}, ${orgId}, 'Main Branch')`;
  await db`INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
    VALUES (${userId}, ${orgId}, ${branchId}, 'staff')`;
  await db`INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
    VALUES (${receptionistUserId}, ${orgId}, ${branchId}, 'receptionist')`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (admin) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
    await admin.end({ timeout: 1 });
  }
  if (uploadRoot) await fs.rm(uploadRoot, { recursive: true, force: true });
});

describe("Check-In Configuration Options Matrix", () => {

  describe("1. Visitor Email Address (require_email)", () => {
    test("Mandatory: missing email is rejected with 400", async () => {
      await updateConfig({ require_email: true, require_phone: true, require_visitor_photo: false, require_company: false });

      await assert.rejects(
        submitCheckIn({
          first_name: "Amit",
          last_name: "Kumar",
          phone: "+91 9876543210",
          email: "",
        }),
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /Visitor email address is required by organization policy/i);
          return true;
        }
      );
    });

    test("Optional: missing email succeeds and stores email as null", async () => {
      await updateConfig({ require_email: false, require_phone: true, require_visitor_photo: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Amit",
        last_name: "Kumar",
        phone: "+91 9876543210",
        email: "",
      });

      assert.ok(result);
      assert.ok(result.appointment?.[0]?.id);

      // Verify database row has null email
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.email, null);
      assert.ok(visitor.phone.includes("9876543210"));
    });

    test("Optional: providing valid email still records the email", async () => {
      await updateConfig({ require_email: false, require_phone: true, require_visitor_photo: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Pooja",
        last_name: "Sharma",
        phone: "+91 9876543211",
        email: "pooja@example.com",
      });

      assert.ok(result);
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.email, "pooja@example.com");
    });
  });

  describe("2. Visitor Phone Number (require_phone)", () => {
    test("Mandatory: missing phone is rejected with 400", async () => {
      await updateConfig({ require_phone: true, require_email: true, require_visitor_photo: false, require_company: false });

      await assert.rejects(
        submitCheckIn({
          first_name: "Rohan",
          last_name: "Verma",
          phone: "",
          email: "rohan@example.com",
        }),
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /Enter a valid phone number/i);
          return true;
        }
      );
    });

    test("Optional: missing phone succeeds and stores phone as null", async () => {
      await updateConfig({ require_phone: false, require_email: true, require_visitor_photo: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Rohan",
        last_name: "Verma",
        phone: "",
        email: "rohan@example.com",
      });

      assert.ok(result);
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.phone, null);
      assert.equal(visitor.email, "rohan@example.com");
    });
  });

  describe("3. Company / Organization Name (require_company)", () => {
    test("Mandatory: missing company is rejected with 400", async () => {
      await updateConfig({ require_company: true, require_email: false, require_phone: false, require_visitor_photo: false });

      await assert.rejects(
        submitCheckIn({
          first_name: "Sneha",
          last_name: "Patil",
          phone: "",
          email: "",
          company: "",
        }),
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /Company name is required by organization policy/i);
          return true;
        }
      );
    });

    test("Optional: missing company succeeds", async () => {
      await updateConfig({ require_company: false, require_email: false, require_phone: false, require_visitor_photo: false });

      const result = await submitCheckIn({
        first_name: "Sneha",
        last_name: "Patil",
        phone: "",
        email: "",
        company: "",
      });

      assert.ok(result);
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.company || "", "");
    });
  });

  describe("4. Live Visitor Photo Capture (require_visitor_photo)", () => {
    test("Mandatory: missing photo is rejected with 400", async () => {
      await updateConfig({ require_visitor_photo: true, require_email: false, require_phone: false, require_company: false });

      await assert.rejects(
        submitCheckIn({
          first_name: "Kiran",
          last_name: "Deshmukh",
          phone: "",
          email: "",
        }, null), // Explicitly no photo
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /valid visitor photo/i);
          return true;
        }
      );
    });

    test("Optional: missing photo succeeds and saves with photo null", async () => {
      await updateConfig({ require_visitor_photo: false, require_email: false, require_phone: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Kiran",
        last_name: "Deshmukh",
        phone: "",
        email: "",
      }, null);

      assert.ok(result);
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.photo, null);
    });
  });

  describe("5. Government ID Number & Details (require_id_document)", () => {
    test("Mandatory: missing ID details rejected with 400", async () => {
      await updateConfig({ require_id_document: true, require_email: false, require_phone: false, require_visitor_photo: false, require_company: false });

      await assert.rejects(
        submitCheckIn({
          first_name: "Anil",
          last_name: "Kapoor",
        }),
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /Government ID document type, name, and number are required by organization policy/i);
          return true;
        }
      );
    });

    test("Mandatory: providing ID details succeeds", async () => {
      await updateConfig({ require_id_document: true, require_id_document_upload: false, require_email: false, require_phone: false, require_visitor_photo: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Anil",
        last_name: "Kapoor",
        id_document_type: "pan",
        id_document_number: "ABCDE1234F",
      });

      assert.ok(result);
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.id_document_type, "pan");
      assert.equal(visitor.id_document_number, "ABCDE1234F");
    });
  });

  describe("6. Government ID Document Upload (require_id_document_upload)", () => {
    test("Mandatory: missing document file upload is rejected with 400", async () => {
      await updateConfig({ require_id_document: true, require_id_document_upload: true, require_email: false, require_phone: false, require_visitor_photo: false, require_company: false });

      await assert.rejects(
        submitCheckIn({
          first_name: "Meera",
          last_name: "Nair",
          id_document_type: "aadhaar",
          id_document_number: "123456789012",
        }, undefined, null),
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /Government ID document photo or file upload is required by organization policy/i);
          return true;
        }
      );
    });

    test("Optional: missing document file succeeds when upload is not required", async () => {
      await updateConfig({ require_id_document: true, require_id_document_upload: false, require_email: false, require_phone: false, require_visitor_photo: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Meera",
        last_name: "Nair",
        id_document_type: "aadhaar",
        id_document_number: "123456789012",
      }, undefined, null);

      assert.ok(result);
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.id_document_type, "aadhaar");
    });
  });

  describe("7. Laptops & Electronic Assets (require_laptop)", () => {
    test("Visitor carrying laptop declares laptop details successfully", async () => {
      await updateConfig({ require_laptop: true, require_email: false, require_phone: false, require_visitor_photo: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Vikram",
        last_name: "Seth",
        is_laptop: true,
        make: "Apple",
        model: "MacBook Pro",
        serial_no: "C02XYZ1234",
      });

      assert.ok(result);
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.is_laptop, true);
      assert.equal(visitor.laptop_serial_no, "C02XYZ1234");
    });

    test("Visitor without laptop checks in cleanly", async () => {
      await updateConfig({ require_laptop: false, require_email: false, require_phone: false, require_visitor_photo: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Vikram",
        last_name: "Seth",
        is_laptop: false,
      });

      assert.ok(result);
    });
  });

  describe("8. Vehicle Registration Number (require_vehicle)", () => {
    test("Vehicle declared without license plate rejected with 400", async () => {
      await updateConfig({ require_vehicle: true, require_email: false, require_phone: false, require_visitor_photo: false, require_company: false });

      await assert.rejects(
        submitCheckIn({
          first_name: "Deepak",
          last_name: "Joshi",
          is_vehicle: true,
          vehicle_no: "",
        }),
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.match(err.message, /Vehicle number is required/i);
          return true;
        }
      );
    });

    test("Vehicle declared with valid plate succeeds", async () => {
      await updateConfig({ require_vehicle: true, require_email: false, require_phone: false, require_visitor_photo: false, require_company: false });

      const result = await submitCheckIn({
        first_name: "Deepak",
        last_name: "Joshi",
        is_vehicle: true,
        vehicle_no: "MH12AB1234",
      });

      assert.ok(result);
      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.vehicle_no, "MH12AB1234");
    });
  });

  describe("9. Returning Visitor Check-In with Null Email", () => {
    test("First check-in with null email creates visitor; second check-in reuses profile safely", async () => {
      await updateConfig({ require_email: false, require_phone: true, require_visitor_photo: false, require_company: false });

      // First check-in
      const firstResult = await submitCheckIn({
        first_name: "Rajesh",
        last_name: "Khanna",
        phone: "+91 9988776655",
        email: "",
      });

      assert.ok(firstResult.visitor?.[0]?.id);

      // Second check-in referencing existing visitor profile
      const secondResult = await submitCheckIn({
        first_name: "Rajesh",
        last_name: "Khanna",
        phone: "+91 9988776655",
        email: "",
        visitor_profile_id: firstResult.visitor[0].id,
      });

      assert.equal(secondResult.visitor[0].id, firstResult.visitor[0].id, "Reuses identical visitor record");

      // Verify only 1 visitor record was created in the database
      const matchingVisitors = await db`
        SELECT * FROM "Visitors" WHERE organization_id = ${orgId} AND phone LIKE '%9988776655%'
      `;
      assert.equal(matchingVisitors.length, 1);
    });
  });

  describe("10. Prescheduled Appointment Quick Check-In", () => {
    let prescheduledAppointmentId;

    before(async () => {
      // Create a visitor and pre-scheduled appointment
      const [v] = await db`
        INSERT INTO "Visitors" (organization_id, first_name, last_name, email, phone)
        VALUES (${orgId}, 'Guest', 'Invited', 'guest@invited.invalid', '9123456780')
        RETURNING id
      `;
      const [apt] = await db`
        INSERT INTO "Appointments" (
          organization_id, branch_id, employee_id, visitor_id, status, purpose,
          is_preschedule, is_approve, date_time
        )
        VALUES (
          ${orgId}, ${branchId}, ${employeeId}, ${v.id}, 'scheduled', 'Official Visit',
          true, true, now()
        )
        RETURNING id
      `;
      prescheduledAppointmentId = apt.id;
    });

    test("When require_email is false, receptionist check-in completes directly without OTP", async () => {
      await updateConfig({ require_email: false, require_visitor_photo: false });

      const checkInResult = await db.begin((tx) =>
        checkInPrescheduledAppointmentService(tx, {
          appointmentId: prescheduledAppointmentId,
          organizationId: orgId,
          photoUrl: null,
          equipment: { is_laptop: false, is_vehicle: false },
          idDocument: null,
          fileSizeBytes: 0,
          fileSizeMb: 0,
          idempotencyKey: crypto.randomUUID(),
          requestFingerprint: crypto.randomBytes(32).toString("hex"),
          user: receptionistUser,
        })
      );

      assert.ok(checkInResult);
      assert.ok(checkInResult.check_in, "Appointment has recorded check_in timestamp");

      const [updatedApt] = await db`
        SELECT check_in FROM "Appointments" WHERE id = ${prescheduledAppointmentId}
      `;
      assert.ok(updatedApt.check_in);
    });
  });

  describe("11. Full Freedom: All Optional Fields Omitted Simultaneously", () => {
    test("Visitor checks in with only Name + Host + Purpose when all toggles are optional", async () => {
      await updateConfig({
        require_email: false,
        require_phone: false,
        require_company: false,
        require_visitor_photo: false,
        require_id_document: false,
        require_id_document_upload: false,
        require_laptop: false,
        require_vehicle: false,
      });

      const result = await submitCheckIn({
        first_name: "WalkIn",
        last_name: "Anonymous",
        phone: "",
        email: "",
        company: "",
        is_laptop: false,
        is_vehicle: false,
      }, null);

      assert.ok(result);
      assert.ok(result.appointment?.[0]?.id);
      assert.ok(result.visitor?.[0]?.id);

      const [visitor] = await db`SELECT * FROM "Visitors" WHERE id = ${result.visitor[0].id}`;
      assert.equal(visitor.first_name, "WalkIn");
      assert.equal(visitor.last_name, "Anonymous");
      assert.equal(visitor.email, null);
      assert.equal(visitor.phone, null);
      assert.equal(visitor.company || "", "");
      assert.equal(visitor.photo, null);
    });
  });

});
