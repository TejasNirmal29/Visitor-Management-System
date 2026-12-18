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

let getAppointmentsService;
let getAppointmentByIdService;
let analyticsHederDataService;
let analyticsGraphnService;
let downloadAppointmentsService;

const orgId = "a1000000-0000-4000-8000-000000000001";
const planId = "a1000000-0000-4000-8000-000000000002";
const branchId = "a1000000-0000-4000-8000-000000000003";
const adminUserId = "a1000000-0000-4000-8000-000000000004";
const hostUserId = "a1000000-0000-4000-8000-000000000005";
const employeeId = "a1000000-0000-4000-8000-000000000006";
const departmentId = "a1000000-0000-4000-8000-000000000007";
const visitorAId = "a1000000-0000-4000-8000-000000000010";
const visitorBId = "a1000000-0000-4000-8000-000000000020";
const visitorCId = "a1000000-0000-4000-8000-000000000030";

const apptContractId = "a1000000-0000-4000-8000-000000000100";
const apptVendorId = "a1000000-0000-4000-8000-000000000200";
const apptGuestId = "a1000000-0000-4000-8000-000000000300";

const adminUser = {
  id: adminUserId,
  organization_id: orgId,
  role: "admin",
  branch_id: null,
};

describe("End-to-End Downstream Parity Verification", () => {
  before(async () => {
    const connection = localConnection();
    testDatabase = `vms_downstream_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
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
    delete process.env.POSTGRES_URL;
    delete process.env.DB_NAME;

    uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-downstream-test-"));
    process.env.UPLOAD_BASE_DIR = uploadRoot;

    db = (await import("../db/database.js")).default;

    await db.unsafe(`
      CREATE TABLE "Plans" (
        id uuid PRIMARY KEY,
        name text NOT NULL DEFAULT 'Enterprise',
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
        checkin_form_config jsonb DEFAULT '{}'::jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE "OrganizationSubscriptions" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        status text,
        created_at timestamptz DEFAULT now()
      );

      CREATE TABLE "Branches" (
        id uuid PRIMARY KEY,
        name varchar(255) NOT NULL,
        organization_id uuid REFERENCES "Organizations"(id),
        is_active boolean DEFAULT true
      );

      CREATE TABLE "Gates" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        branch_id uuid REFERENCES "Branches"(id),
        organization_id uuid REFERENCES "Organizations"(id),
        name text NOT NULL,
        is_active boolean DEFAULT true
      );

      CREATE TABLE "BranchMemberships" (
        user_id uuid NOT NULL,
        organization_id uuid NOT NULL,
        branch_id uuid NOT NULL,
        access_role varchar(50) DEFAULT 'member'
      );

      CREATE TABLE "Users" (
        id uuid PRIMARY KEY,
        organization_id uuid REFERENCES "Organizations"(id),
        first_name varchar(100),
        last_name varchar(100),
        email varchar(255),
        phone varchar(50),
        role varchar(50),
        is_active boolean DEFAULT true
      );

      CREATE TABLE "Departments" (
        id uuid PRIMARY KEY,
        organization_id uuid REFERENCES "Organizations"(id),
        name varchar(100) NOT NULL
      );

      CREATE TABLE "Employee" (
        id uuid PRIMARY KEY,
        user_id uuid REFERENCES "Users"(id),
        organization_id uuid REFERENCES "Organizations"(id),
        department uuid REFERENCES "Departments"(id),
        position varchar(100)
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
        position varchar(100),
        photo text,
        is_laptop boolean DEFAULT false,
        laptop_make text,
        laptop_model text,
        laptop_serial_no text,
        is_vehicle boolean DEFAULT false,
        vehicle_no text,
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
        is_laptop boolean DEFAULT false,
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
        is_preschedule boolean DEFAULT false,
        is_approve boolean DEFAULT true,
        is_rejected boolean DEFAULT false,
        date_time timestamptz NOT NULL DEFAULT now(),
        check_in timestamptz,
        check_out timestamptz,
        id_document_type varchar(50),
        id_document_name varchar(100),
        id_document_number varchar(100),
        id_document_url text,
        compliance_documents jsonb DEFAULT '[]'::jsonb,
        disclaimer_accepted boolean NOT NULL DEFAULT false,
        visitor_category varchar(100) DEFAULT 'guest',
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (id, organization_id)
      );
    `);

    await db`CREATE TABLE "VisitorBlacklist" (organization_id uuid NOT NULL, visitor_id uuid NOT NULL, reason text, revoked_at timestamptz, PRIMARY KEY (organization_id, visitor_id))`;
    await db`ALTER TABLE "Appointments" ADD COLUMN entry_decision text NOT NULL DEFAULT 'pending', ADD COLUMN entry_decided_by uuid, ADD COLUMN entry_decided_at timestamptz, ADD COLUMN blacklisted_at_check_in boolean NOT NULL DEFAULT false`;

    // Seed master reference records
    await db`INSERT INTO "Plans" (id, name) VALUES (${planId}, 'Enterprise')`;
    await db`INSERT INTO "Organizations" (id, name, slug, email, plan_id) VALUES (${orgId}, 'Acme Corp', 'acme-corp', 'admin@acme.example', ${planId})`;
    await db`INSERT INTO "Branches" (id, name, organization_id) VALUES (${branchId}, 'HQ Campus', ${orgId})`;
    await db`INSERT INTO "Departments" (id, organization_id, name) VALUES (${departmentId}, ${orgId}, 'Engineering')`;
    await db`INSERT INTO "Users" (id, organization_id, first_name, last_name, email, role) VALUES (${adminUserId}, ${orgId}, 'Admin', 'User', 'admin@acme.example', 'admin')`;
    await db`INSERT INTO "Users" (id, organization_id, first_name, last_name, email, role) VALUES (${hostUserId}, ${orgId}, 'Sarah', 'Host', 'sarah@acme.example', 'employee')`;
    await db`INSERT INTO "Employee" (id, user_id, organization_id, department, position) VALUES (${employeeId}, ${hostUserId}, ${orgId}, ${departmentId}, 'Lead Architect')`;
    await db`INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id) VALUES (${adminUserId}, ${orgId}, ${branchId})`;

    // Seed test visitors
    await db`INSERT INTO "Visitors" (id, organization_id, first_name, last_name, email, phone, company, position, visitor_category)
      VALUES (${visitorAId}, ${orgId}, 'Rajesh', 'Kumar', 'rajesh@contractor.example', '+919876543210', 'BuildCo Ltd', 'Field Engineer', 'contractor')`;
    await db`INSERT INTO "Visitors" (id, organization_id, first_name, last_name, email, phone, company, position, visitor_category)
      VALUES (${visitorBId}, ${orgId}, 'Anita', 'Sharma', 'anita@vendor.example', '+919876543211', 'CleanSys', 'Sales Rep', 'vendor')`;
    await db`INSERT INTO "Visitors" (id, organization_id, first_name, last_name, email, phone, company, position, visitor_category)
      VALUES (${visitorCId}, ${orgId}, 'David', 'Smith', 'david@guest.example', '+919876543212', 'Self', 'Candidate', 'guest')`;

    // Seed Appointment 1: Contractor with 2 compliance docs, safety disclaimer accepted, affirmative zero-asset waivers, and PAN ID proof
    const complianceDocsA = [
      { id: "doc-1", name: "Safety Induction Permit", file_url: "/uploads/safety.pdf", uploaded_at: new Date().toISOString() },
      { id: "doc-2", name: "Certificate of Insurance", file_url: "/uploads/insurance.pdf", uploaded_at: new Date().toISOString() }
    ];
    await db`
      INSERT INTO "Appointments" (
        id, organization_id, branch_id, visitor_id, employee_id,
        is_laptop, serial_no, make, model,
        is_vehicle, vehicle_no,
        id_document_type, id_document_name, id_document_number, id_document_url,
        compliance_documents, disclaimer_accepted, visitor_category,
        check_in, date_time, is_approve, pass_id
      ) VALUES (
        ${apptContractId}, ${orgId}, ${branchId}, ${visitorAId}, ${employeeId},
        false, null, null, null,
        false, null,
        'pan', 'PAN Card', 'ABCDE1234F', '/uploads/pan.png',
        ${db.json(complianceDocsA)}, true, 'contractor',
        now(), now(), true, 'PASS-1001'
      )
    `;

    // Seed Appointment 2: Vendor with vehicle, carrying laptop, legacy string scalar compliance_documents '"[]"'
    await db`
      INSERT INTO "Appointments" (
        id, organization_id, branch_id, visitor_id, employee_id,
        is_laptop, serial_no, make, model,
        is_vehicle, vehicle_no,
        id_document_type, id_document_name, id_document_number,
        compliance_documents, disclaimer_accepted, visitor_category,
        check_in, date_time, is_approve, pass_id
      ) VALUES (
        ${apptVendorId}, ${orgId}, ${branchId}, ${visitorBId}, ${employeeId},
        true, 'SN-DELL-9988', 'Dell', 'Latitude',
        true, 'MH12AB1234',
        'aadhaar', 'Aadhaar', '1234-5678-9012',
        '"[]"'::jsonb, false, 'vendor',
        now(), now(), true, 'PASS-1002'
      )
    `;

    // Seed Appointment 3: Guest without ID proof or compliance docs
    await db`
      INSERT INTO "Appointments" (
        id, organization_id, branch_id, visitor_id, employee_id,
        is_laptop, is_vehicle,
        compliance_documents, disclaimer_accepted, visitor_category,
        check_in, date_time, is_approve, pass_id
      ) VALUES (
        ${apptGuestId}, ${orgId}, ${branchId}, ${visitorCId}, ${employeeId},
        false, false,
        '[]'::jsonb, false, 'guest',
        now(), now(), true, 'PASS-1003'
      )
    `;

    // Dynamically import services using the newly provisioned test environment
    ({ getAppointmentsService, getAppointmentByIdService } = await import("../services/appointmentService.js"));
    ({ analyticsHederDataService, analyticsGraphnService } = await import("../services/analytics.service.js"));
    ({ downloadAppointmentsService } = await import("../services/dashboard.service.js"));
  });

  after(async () => {
    if (db) await db.end({ timeout: 1 });
    if (admin) {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
      await admin.end({ timeout: 1 });
    }
    if (uploadRoot) await fs.rm(uploadRoot, { recursive: true, force: true }).catch(() => {});
  });

  // ───────────────────────────────────────────────────────────────────────────
  // A. Appointment API Contract & SQL Projection Verification
  // ───────────────────────────────────────────────────────────────────────────
  describe("A. Appointment API Contract & Projection Verification", () => {
    test("1. getAppointmentsService returns all 5 check-in data elements cleanly", async () => {
      const result = await getAppointmentsService({ page: 1, limit: 10 }, adminUser);
      assert.ok(result?.data, "Result should contain data array");
      assert.equal(result.data.length, 3, "Should return 3 seeded appointments");

      const contractorAppt = result.data.find((a) => a.appointment_id === apptContractId);
      assert.ok(contractorAppt, "Contractor appointment must exist in output");

      // Verify Visitor Category
      assert.equal(contractorAppt.visitor_category, "contractor");

      // Verify Compliance Documents
      assert.ok(Array.isArray(contractorAppt.compliance_documents), "compliance_documents must be a deserialized array");
      assert.equal(contractorAppt.compliance_documents.length, 2, "Should have 2 compliance documents");
      assert.equal(contractorAppt.compliance_documents[0].name, "Safety Induction Permit");

      // Verify Safety Disclaimer
      assert.equal(contractorAppt.disclaimer_accepted, true);
      assert.ok(contractorAppt.disclaimer_accepted_at, "disclaimer_accepted_at timestamp must be present");

      // Verify Affirmative Waivers
      assert.equal(contractorAppt.has_no_laptop, true, "has_no_laptop must be computed as true for zero-laptop visit");
      assert.equal(contractorAppt.is_laptop, false);
      assert.equal(contractorAppt.has_no_vehicle, true, "has_no_vehicle must be computed as true for no-vehicle visit");
      assert.equal(contractorAppt.is_vehicle, false);

      // Verify ID Proof
      assert.equal(contractorAppt.id_document_type, "pan");
      assert.equal(contractorAppt.id_document_number, "ABCDE1234F");
      assert.equal(contractorAppt.id_document_url, "/uploads/pan.png");
    });

    test("2. getAppointmentByIdService returns complete projection for slide-over sheet and full details page", async () => {
      const appt = await getAppointmentByIdService(apptContractId, adminUser);
      assert.ok(appt, "Appointment must be found by ID");

      // Verify identity and category
      assert.equal(appt.visitor_category, "contractor");
      assert.equal(appt.id_document_type, "pan");
      assert.equal(appt.id_document_name, "PAN Card");
      assert.equal(appt.id_document_number, "ABCDE1234F");

      // Verify affirmative waivers
      assert.equal(appt.has_no_laptop, true);
      assert.equal(appt.has_no_vehicle, true);

      // Verify compliance and safety declarations
      assert.equal(appt.disclaimer_accepted, true);
      assert.ok(appt.disclaimer_accepted_at);
      assert.equal(appt.compliance_documents.length, 2);
    });

    test("3. Distinguishes visitors who brought assets vs visitors who waived assets", async () => {
      const vendorAppt = await getAppointmentByIdService(apptVendorId, adminUser);
      assert.ok(vendorAppt);

      // Vendor brought laptop and vehicle
      assert.equal(vendorAppt.is_laptop, true);
      assert.equal(vendorAppt.serial_no, "SN-DELL-9988");
      assert.equal(vendorAppt.has_no_laptop, false, "has_no_laptop must be false when serial number is present");

      assert.equal(vendorAppt.is_vehicle, true);
      assert.equal(vendorAppt.vehicle_no, "MH12AB1234");
      assert.equal(vendorAppt.has_no_vehicle, false, "has_no_vehicle must be false when vehicle plate is present");
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // B. Analytics Aggregation Service Verification
  // ───────────────────────────────────────────────────────────────────────────
  describe("B. Analytics Aggregation Service Verification", () => {
    test("1. analyticsHederDataService correctly aggregates security and compliance metrics", async () => {
      const header = await analyticsHederDataService(adminUser);
      assert.ok(header, "Header metrics object must be returned");

      // Total appointments
      assert.equal(header.total_appointments, 3);
      assert.ok(Number.isInteger(header.total_appointments), "total_appointments must be native integer");

      // ID Verified (Appointments 1 and 2 have valid ID proof, Appointment 3 does not)
      assert.equal(header.total_id_verified, 2);
      assert.ok(Number.isInteger(header.total_id_verified), "total_id_verified must be native integer");

      // Safety Declared (Only Appointment 1 has disclaimer_accepted = true)
      assert.equal(header.total_safety_acknowledged, 1);
      assert.ok(Number.isInteger(header.total_safety_acknowledged), "total_safety_acknowledged must be native integer");

      // Compliance docs filed (Appointment 1 has 2 docs; Appointment 2 has legacy scalar '\"[]\"'; Appointment 3 has '[]')
      // Must sum to 2 without crashing on the scalar string!
      assert.equal(header.total_compliance_docs_filed, 2);
      assert.ok(Number.isInteger(header.total_compliance_docs_filed), "total_compliance_docs_filed must be native integer");
    });

    test("2. analyticsGraphnService computes category_distribution accurately", async () => {
      const graph = await analyticsGraphnService({ last_15_days: "true" }, adminUser);
      assert.ok(graph?.category_distribution, "category_distribution must exist");
      assert.ok(Array.isArray(graph.category_distribution), "category_distribution must be an array");

      // Categories: contractor (1), vendor (1), guest (1)
      assert.equal(graph.category_distribution.length, 3);
      const categories = graph.category_distribution.map((c) => c.category);
      assert.ok(categories.includes("contractor"));
      assert.ok(categories.includes("vendor"));
      assert.ok(categories.includes("guest"));

      for (const item of graph.category_distribution) {
        assert.ok(Number.isInteger(item.count), "Category count must be native integer");
        assert.equal(item.count, 1);
      }
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // C. Audit Export Data Structure Verification
  // ───────────────────────────────────────────────────────────────────────────
  describe("C. Audit Export Data Structure Verification", () => {
    test("1. downloadAppointmentsService formats CSV and XLSX rows with all check-in rule columns", async () => {
      const fromDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split("T")[0];
      const toDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split("T")[0];

      const exportResult = await downloadAppointmentsService(
        { from_date: fromDate, to_date: toDate, format: "csv" },
        adminUser
      );

      assert.ok(exportResult?.fileBuffer, "Export fileBuffer must be returned");
      const csvContent = exportResult.fileBuffer.toString("utf8");

      // Verify Header Row contains all new audit columns
      assert.ok(csvContent.includes("VisitorCategory"), "Header must include VisitorCategory");
      assert.ok(csvContent.includes("GovernmentIDType"), "Header must include GovernmentIDType");
      assert.ok(csvContent.includes("IDNumber"), "Header must include IDNumber");
      assert.ok(csvContent.includes("SafetyDisclaimer"), "Header must include SafetyDisclaimer");
      assert.ok(csvContent.includes("ComplianceDocuments"), "Header must include ComplianceDocuments");

      // Verify Contractor Row values
      assert.ok(csvContent.includes("CONTRACTOR"), "Row must contain uppercase category CONTRACTOR");
      assert.ok(csvContent.includes("PAN Card"), "Row must contain Government ID type PAN Card");
      assert.ok(csvContent.includes("ABCDE1234F"), "Row must contain ID Number ABCDE1234F");
      assert.ok(csvContent.includes("Accepted"), "Row must contain SafetyDisclaimer Accepted");
      assert.ok(/2\s*document\(s\)/i.test(csvContent), "Row must contain ComplianceDocuments 2 Document(s)");
    });
  });
});
