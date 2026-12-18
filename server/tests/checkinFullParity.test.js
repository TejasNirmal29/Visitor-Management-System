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
let updateCheckInConfigService;
let formatDocTypeName;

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

const parseJson = (val) => {
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return [];
    }
  }
  return val || [];
};

describe("Full-Spectrum Check-In Rule Parity across All Check-In Forms", () => {
  before(async () => {
    const connection = localConnection();
    testDatabase = `vms_parity_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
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

    uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-parity-test-"));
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

      CREATE TABLE "VisitorBlacklist" (organization_id uuid NOT NULL, visitor_id uuid NOT NULL, reason text, revoked_at timestamptz, PRIMARY KEY (organization_id, visitor_id));
      ALTER TABLE "Appointments" ADD COLUMN entry_decision text NOT NULL DEFAULT 'pending', ADD COLUMN entry_decided_by uuid, ADD COLUMN entry_decided_at timestamptz, ADD COLUMN blacklisted_at_check_in boolean NOT NULL DEFAULT false;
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
      VALUES (${orgId}, 'Nexus Corp', 'nexus-corp', 'admin@nexus.invalid', ${planId}, '{}'::jsonb)
    `;

    await db`
      INSERT INTO "Branches" (id, name, organization_id)
      VALUES (${branchId}, 'Headquarters', ${orgId})
    `;

    await db`
      INSERT INTO "Users" (id, organization_id, first_name, last_name, email, phone, role)
      VALUES
        (${userId}, ${orgId}, 'Admin', 'User', 'admin@nexus.invalid', '9876543200', 'admin'),
        (${employeeId}, ${orgId}, 'Host', 'Person', 'host@nexus.invalid', '9876543201', 'employee')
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

    ({ checkInService, formatDocTypeName } = await import("../services/visitorService.js"));
    ({ checkInPrescheduledAppointmentService } = await import("../services/receptionistCheckIn.service.js"));
    ({ updateCheckInConfigService } = await import("../services/org_superAdmin.service.js"));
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

  describe("1. Walk-In & Public Check-In Full Parity", () => {
    test("1.1 Full Strict Mode: when all 14 rules are mandatory and active, valid payload succeeds", async () => {
      const photo = await createMockFile("photo", "jpg", "image/jpeg");
      const idDocFile = await createMockFile("passport", "pdf", "application/pdf");
      const permitFile = await createMockFile("work_permit", "pdf", "application/pdf");
      permitFile.fieldname = "compliance_file_work_permit";

      await setConfig({
        require_visitor_photo: true,
        require_phone: true,
        require_email: true,
        require_company: true,
        require_id_document: true,
        require_id_document_upload: true,
        require_laptop: true,
        require_vehicle: true,
        require_disclaimer: true,
        disclaimer_text: "Custom Site Safety & Confidentiality Policy",
        require_compliance_documents: true,
        compliance_documents: [
          { id: "work_permit", name: "Work Permit", is_mandatory: true },
          { id: "insurance", name: "Insurance Certificate", is_mandatory: false },
        ],
        enabled_default_id_types: ["passport", "driving_license"],
        custom_id_types: ["Green Card"],
      });

      const orgPlan = await getOrgPlan();

      const result = await checkInService(
        {
          first_name: "Tony",
          last_name: "Stark",
          email: "tony@stark.invalid",
          phone: "9876543210",
          company: "Stark Industries",
          purpose: "Defense Briefing",
          employee_id: employeeId,
          branch_id: branchId,
          id_document_type: "passport",
          id_document_number: "PASS-12345",
          id_document_url: "/uploads/visitor_documents/passport_123.pdf",
          is_laptop: true,
          serial_no: "STARK-LAPTOP-01",
          make: "Dell",
          model: "XPS",
          is_vehicle: true,
          vehicle_no: "NY-IRON-01",
          disclaimer_accepted: true,
          compliance_files: [permitFile],
        },
        photo,
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(result);
      const appt = result.appointment[0];
      assert.ok(appt.id);
      assert.equal(appt.disclaimer_accepted, true);
      assert.equal(appt.is_laptop, true);
      assert.equal(appt.serial_no, "STARK-LAPTOP-01");
      assert.equal(appt.is_vehicle, true);
      assert.equal(appt.vehicle_no, "NY-IRON-01");
      assert.equal(appt.id_document_type, "passport");
      assert.equal(appt.id_document_number, "PASS-12345");
      assert.ok(appt.id_document_url);

      // Verify compliance documents audit
      const [row] = await db`SELECT compliance_documents FROM "Appointments" WHERE id = ${appt.id}`;
      const docs = parseJson(row.compliance_documents);
      assert.equal(docs.length, 1);
      assert.equal(docs[0].document_id, "work_permit");
    });

    test("1.2 Strict Rejections: omitting each mandatory rule returns 400 Bad Request", async () => {
      const photo = await createMockFile("photo", "jpg", "image/jpeg");
      const permitFile = await createMockFile("work_permit", "pdf", "application/pdf");
      permitFile.fieldname = "compliance_file_work_permit";
      const orgPlan = await getOrgPlan();

      const validPayload = {
        first_name: "Bruce",
        last_name: "Banner",
        email: "bruce@avengers.invalid",
        phone: "9876543211",
        company: "Avengers",
        purpose: "Research",
        employee_id: employeeId,
        branch_id: branchId,
        id_document_type: "passport",
        id_document_number: "PASS-999",
        id_document_url: "/uploads/visitor_documents/pass.pdf",
        is_laptop: true,
        serial_no: "LAP-01",
        is_vehicle: true,
        vehicle_no: "VEH-01",
        disclaimer_accepted: true,
        compliance_files: [permitFile],
      };

      // Missing Photo
      await assert.rejects(
        () => checkInService(validPayload, null, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /photo/i.test(err.message)
      );

      // Missing Phone
      await assert.rejects(
        () => checkInService({ ...validPayload, phone: "" }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /phone/i.test(err.message)
      );

      // Missing Email
      await assert.rejects(
        () => checkInService({ ...validPayload, email: "" }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /email/i.test(err.message)
      );

      // Missing Company
      await assert.rejects(
        () => checkInService({ ...validPayload, company: "" }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /company/i.test(err.message)
      );

      // Missing ID Details
      await assert.rejects(
        () => checkInService({ ...validPayload, id_document_number: "" }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /ID document/i.test(err.message)
      );

      // Missing ID Upload
      await assert.rejects(
        () => checkInService({ ...validPayload, id_document_url: null }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /upload is required/i.test(err.message)
      );

      // Missing Laptop Serial
      await assert.rejects(
        () => checkInService({ ...validPayload, serial_no: "" }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /laptop/i.test(err.message)
      );

      // Missing Vehicle Plate
      await assert.rejects(
        () => checkInService({ ...validPayload, vehicle_no: "" }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /vehicle/i.test(err.message)
      );

      // Missing Disclaimer
      await assert.rejects(
        () => checkInService({ ...validPayload, disclaimer_accepted: false }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /disclaimer/i.test(err.message)
      );

      // Missing Mandatory Compliance Document
      await assert.rejects(
        () => checkInService({ ...validPayload, compliance_files: [] }, photo, "127.0.0.1", orgPlan, db),
        (err) => err.statusCode === 400 && /Work Permit/i.test(err.message)
      );
    });

    test("1.3 Full Freedom: when all rules are optional/disabled, minimal check-in succeeds with 200", async () => {
      await setConfig({
        require_visitor_photo: false,
        require_phone: false,
        require_email: false,
        require_company: false,
        require_id_document: false,
        require_id_document_upload: false,
        require_laptop: false,
        require_vehicle: false,
        require_disclaimer: false,
        require_compliance_documents: false,
      });

      const orgPlan = await getOrgPlan();

      const result = await checkInService(
        {
          first_name: "Natasha",
          last_name: "Romanoff",
          purpose: "Consultation",
          employee_id: employeeId,
          branch_id: branchId,
        },
        null, // No photo!
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(result);
      const appt = result.appointment[0];
      const visitor = result.visitor[0];
      assert.ok(appt.id);
      assert.equal(visitor.email, null);
      assert.equal(visitor.phone, null);
      assert.equal(visitor.photo, null);
      assert.equal(appt.disclaimer_accepted, false);
      assert.deepEqual(parseJson(appt.compliance_documents), []);
    });
  });

  describe("2. Returning Visitor Check-In Parity", () => {
    test("2.1 Reuses existing profile, retains existing compliance document, and respects disclaimer mandate", async () => {
      await setConfig({
        require_visitor_photo: false,
        require_phone: true,
        require_email: true,
        require_company: false,
        require_disclaimer: true,
        require_compliance_documents: true,
        compliance_documents: [
          { id: "safety_pass", name: "Safety Induction Pass", is_mandatory: true },
        ],
      });

      const orgPlan = await getOrgPlan();

      // First Visit: uploads safety pass
      const safetyFile = await createMockFile("safety", "pdf", "application/pdf");
      safetyFile.fieldname = "compliance_file_safety_pass";

      const firstVisit = await checkInService(
        {
          first_name: "Steve",
          last_name: "Rogers",
          email: "steve@rogers.invalid",
          phone: "9876543220",
          purpose: "Archival Review",
          employee_id: employeeId,
          branch_id: branchId,
          disclaimer_accepted: true,
          compliance_files: [safetyFile],
        },
        null,
        "127.0.0.1",
        orgPlan,
        db
      );

      const visitorId = firstVisit.visitor[0].id;
      assert.ok(visitorId);

      // Returning Visit: submits with retained compliance document without re-uploading file
      const firstDocs = parseJson(firstVisit.appointment[0].compliance_documents);
      const retainedDoc = [{
        id: "safety_pass",
        document_id: "safety_pass",
        name: "Safety Induction Pass",
        file_url: firstDocs[0].file_url,
      }];

      const secondVisit = await checkInService(
        {
          first_name: "Steve",
          last_name: "Rogers",
          email: "steve@rogers.invalid",
          phone: "9876543220",
          purpose: "Follow-up Meeting",
          employee_id: employeeId,
          branch_id: branchId,
          visitor_profile_id: visitorId,
          disclaimer_accepted: true,
          existing_compliance_documents: JSON.stringify(retainedDoc),
          compliance_files: [],
        },
        null,
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(secondVisit);
      assert.ok(secondVisit.visitorexist);
      assert.equal(secondVisit.appointment[0].disclaimer_accepted, true);
      const secondDocs = parseJson(secondVisit.appointment[0].compliance_documents);
      assert.equal(secondDocs.length, 1);
      assert.equal(secondDocs[0].document_id, "safety_pass");
    });
  });

  describe("3. Prescheduled Appointment Check-In Parity", () => {
    test("3.1 Prescheduled check-in validates laptop, vehicle, disclaimer, and compliance documents", async () => {
      const prescheduleApptId = crypto.randomUUID();
      const visitorId = crypto.randomUUID();

      await db`
        INSERT INTO "Visitors" (id, organization_id, first_name, last_name, email, phone)
        VALUES (${visitorId}, ${orgId}, 'Peter', 'Parker', 'peter@parker.invalid', '9876543230')
      `;

      await db`
        INSERT INTO "Appointments" (
          id, organization_id, branch_id, visitor_id, employee_id, purpose,
          is_preschedule, is_approve, status, created_at
        ) VALUES (
          ${prescheduleApptId}, ${orgId}, ${branchId}, ${visitorId}, ${employeeId}, 'Lab Tour',
          true, true, 'pending', now()
        )
      `;

      // Require laptop, vehicle, disclaimer, and compliance document
      await setConfig({
        require_visitor_photo: false,
        require_laptop: true,
        require_vehicle: true,
        require_disclaimer: true,
        require_compliance_documents: true,
        compliance_documents: [
          { id: "nda", name: "Signed NDA", is_mandatory: true },
        ],
      });

      const complianceDocs = [{
        id: "nda",
        document_id: "nda",
        name: "Signed NDA",
        file_url: "/uploads/visitor_documents/nda_123.pdf",
        uploaded_at: new Date().toISOString(),
      }];

      const checkedInAppt = await db.begin(async (tx) => {
        return checkInPrescheduledAppointmentService(tx, {
          appointmentId: prescheduleApptId,
          organizationId: orgId,
          photoUrl: null,
          equipment: {
            is_laptop: true,
            serial_no: "SPIDER-TECH-99",
            is_vehicle: true,
            vehicle_no: "QUEENS-007",
          },
          disclaimerAccepted: true,
          complianceDocuments: complianceDocs,
          fileSizeBytes: 2048,
          idempotencyKey: crypto.randomUUID(),
          requestFingerprint: "fingerprint_peter_01",
          user: adminUser,
        });
      });

      assert.ok(checkedInAppt);
      assert.equal(checkedInAppt.id, prescheduleApptId);
      assert.equal(checkedInAppt.disclaimer_accepted, true);
      assert.equal(checkedInAppt.is_laptop, true);
      assert.equal(checkedInAppt.serial_no, "SPIDER-TECH-99");
      assert.equal(checkedInAppt.is_vehicle, true);
      assert.equal(checkedInAppt.vehicle_no, "QUEENS-007");
      const apptDocs = parseJson(checkedInAppt.compliance_documents);
      assert.equal(apptDocs.length, 1);
      assert.equal(apptDocs[0].document_id, "nda");

      // Verify Visitors table also received compliance documents update
      const [vRow] = await db`SELECT compliance_documents FROM "Visitors" WHERE id = ${visitorId}`;
      const vDocs = parseJson(vRow.compliance_documents);
      assert.equal(vDocs.length, 1);
      assert.equal(vDocs[0].document_id, "nda");
    });
  });

  describe("4. Custom Regional ID Catalog & Form Parity", () => {
    test("4.1 Custom ID Types (e.g. Green Card, Emirates ID) format and persist seamlessly across all flows", async () => {
      assert.equal(formatDocTypeName("other", "Green Card"), "Green Card");
      assert.equal(formatDocTypeName("other", "Emirates ID"), "Emirates ID");
      assert.equal(formatDocTypeName("passport"), "Passport");

      await setConfig({
        require_visitor_photo: false,
        require_id_document: true,
        custom_id_types: ["Green Card", "Emirates ID"],
        enabled_default_id_types: ["passport"],
      });

      const orgPlan = await getOrgPlan();

      // Submit check-in with custom document type directly
      const result = await checkInService(
        {
          first_name: "Carol",
          last_name: "Danvers",
          email: "carol@marvel.invalid",
          phone: "9876543240",
          company: "Marvel",
          purpose: "Interstellar Debrief",
          employee_id: employeeId,
          branch_id: branchId,
          id_document_type: "Green Card",
          id_document_number: "GC-987654321",
        },
        null,
        "127.0.0.1",
        orgPlan,
        db
      );

      assert.ok(result);
      const appt = result.appointment[0];
      assert.equal(appt.id_document_type, "other");
      assert.equal(appt.id_document_name, "Green Card");
      assert.equal(appt.id_document_number, "GC-987654321");
    });
  });
});
