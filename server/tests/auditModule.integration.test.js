/**
 * Audit Module — Full 8-Scenario (Scenarios 25–32) & RBAC Integration Suite
 *
 * Covers:
 *   Scenario 25 — Audit trail retrieval & pagination (page, limit, total_pages, order)
 *   Scenario 26 — Action & date filtering (case-insensitivity, exact date, combined)
 *   Scenario 27 — Authentication & session lifecycle auditing (signin, mfa, password)
 *   Scenario 28 — Visitor & check-in workflow auditing (checkin, approval, preschedule)
 *   Scenario 29 — Team & ownership lifecycle auditing (ownership transfer, admin status)
 *   Scenario 30 — Vehicle & asset lifecycle auditing (vehicle/asset add, return, delete)
 *   Scenario 31 — Organization settings & check-in policy auditing
 *   Scenario 32 — Audit exports (CSV, XLSX, PDF) & RBAC security (Staff / Branch Manager / Plan gating)
 */

process.env.NODE_ENV = "test";

import test, { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import sql from "../db/database.js";
import {
  getAllAudits,
  exportAllAudits,
  updateMyOrganization,
  updateMyOrganizationCheckInConfig,
  setOrganizationAdminStatus,
} from "../contollers/org_superAdmin.controller.js";
import {
  addEmployeeVehicle,
  archiveEmployeeVehicle,
} from "../contollers/vehicleController.js";
import {
  addEmployeeAsset,
  updateEmployeeAsset,
  returnEmployeeAsset,
  deleteEmployeeAsset,
} from "../contollers/assetController.js";
import {
  getAllAuditService,
  getAuditExportService,
  summarizeAuditDetails,
  getAuditActorLabel,
  transferOrganizationOwnershipService,
} from "../services/org_superAdmin.service.js";
import { auditService } from "../services/audit.service.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import requirePlanFeature from "../middlewares/requirePlanFeature.js";

// ── Shared controller call harness ────────────────────────────────────────────
async function callController(controllerFn, { user, params = {}, query = {}, body = {}, ip = "127.0.0.1" }) {
  let responseStatus = 200;
  let responseData = null;
  let nextError = null;
  const headers = {};

  const req = { user, params, query, body, ip };

  const res = {
    status(code) { responseStatus = code; return this; },
    json(payload) { responseData = payload; return this; },
    setHeader(k, v) { headers[k.toLowerCase()] = v; return this; },
    send(payload) { responseData = payload; return this; },
    end(payload) { responseData = payload; return this; },
    get statusCode() { return responseStatus; },
    get body() { return responseData; },
    get headers() { return headers; },
  };

  await new Promise((resolve) => {
    let resolved = false;
    const finish = () => { if (!resolved) { resolved = true; resolve(); } };

    const next = (err) => { if (err) nextError = err; finish(); };

    const origJson = res.json.bind(res);
    res.json = (payload) => { origJson(payload); finish(); return res; };

    const origSend = res.send.bind(res);
    res.send = (payload) => { origSend(payload); finish(); return res; };

    const origEnd = res.end.bind(res);
    res.end = (payload) => { origEnd(payload); finish(); return res; };

    try {
      const result = controllerFn(req, res, next);
      if (result && typeof result.then === "function") {
        result.then(finish).catch((err) => { nextError = err; finish(); });
      }
    } catch (err) {
      nextError = err;
      finish();
    }
  });

  if (nextError) throw nextError;
  return { status: responseStatus, body: responseData, headers };
}

// ── Shared middleware call harness ────────────────────────────────────────────
async function callMiddleware(middlewareFn, { user, params = {}, query = {}, body = {}, ip = "127.0.0.1" }) {
  let nextCalled = false;
  let nextError = null;
  let responseStatus = 200;
  let responseBody = null;
  const req = { user, params, query, body, ip };

  await new Promise((resolve) => {
    let resolved = false;
    const finish = () => { if (!resolved) { resolved = true; resolve(); } };

    const res = {
      status(code) { responseStatus = code; return this; },
      json(payload) { responseBody = payload; finish(); return this; },
      send(payload) { responseBody = payload; finish(); return this; },
    };

    try {
      middlewareFn(req, res, (err) => {
        nextCalled = true;
        if (err) nextError = err;
        finish();
      });
    } catch (err) {
      nextError = err;
      finish();
    }
  });

  if (nextError) throw nextError;
  if (responseStatus >= 400) {
    const error = new Error(responseBody?.message || "Middleware rejected request");
    error.status = responseStatus;
    error.statusCode = responseStatus;
    throw error;
  }
  return nextCalled;
}

describe("Audit Module — Forensic, Architectural & RBAC Test Suite", () => {
  const planAuditId   = crypto.randomUUID();
  const planNoAuditId = crypto.randomUUID();
  const orgId         = crypto.randomUUID();
  const orgNoAuditId  = crypto.randomUUID();
  const orgAdminId    = crypto.randomUUID();
  const orgAdmin2Id   = crypto.randomUUID();
  const branchMgrId   = crypto.randomUUID();
  const staffId       = crypto.randomUUID();
  const branchId      = crypto.randomUUID();
  const employeeUserId = crypto.randomUUID();

  const ts = Date.now();
  let employeeRecId;

  const orgAdminActor = {
    id: orgAdminId,
    email: `orgadmin.audit.${ts}@test.invalid`,
    role: "admin",
    organization_id: orgId,
  };

  const orgAdmin2Actor = {
    id: orgAdmin2Id,
    email: `orgadmin2.audit.${ts}@test.invalid`,
    role: "admin",
    organization_id: orgId,
  };

  const branchMgrActor = {
    id: branchMgrId,
    email: `bm.audit.${ts}@test.invalid`,
    role: "user",
    branch_access_role: "branch_admin",
    organization_id: orgId,
    branch_id: branchId,
  };

  const staffActor = {
    id: staffId,
    email: `staff.audit.${ts}@test.invalid`,
    role: "user",
    branch_access_role: "staff",
    organization_id: orgId,
    branch_id: branchId,
  };

  const noAuditOrgAdminActor = {
    id: crypto.randomUUID(),
    email: `noaudit.admin.${ts}@test.invalid`,
    role: "admin",
    organization_id: orgNoAuditId,
  };

  before(async () => {
    try {
      // 1. Plans
    await sql`
      INSERT INTO "Plans" (id, name, type, price, billing_interval, no_of_users, no_of_admins, is_active, is_public, features)
      VALUES
        (${planAuditId}, ${`Audit Pro Plan ${ts}`}, 'enterprise', '0.00', 'month', 50, 5, true, false,
         '{"audit_logs": true, "smart_reports": true}'::jsonb),
        (${planNoAuditId}, ${`Audit Basic Plan ${ts}`}, 'basic', '0.00', 'month', 10, 1, true, false,
         '{"audit_logs": false}'::jsonb)
    `;

    // 2. Organizations (insert with org_admin_id = null first to satisfy foreign key)
    await sql`
      INSERT INTO "Organizations" (id, name, slug, email, phone, plan_id, is_active)
      VALUES
        (${orgId}, ${`Audit Org ${ts}`}, ${`audit-org-${ts}`}, ${`audit-${ts}@test.invalid`}, '9876540111', ${planAuditId}, true),
        (${orgNoAuditId}, ${`No Audit Org ${ts}`}, ${`no-audit-org-${ts}`}, ${`noaudit-${ts}@test.invalid`}, '9876540222', ${planNoAuditId}, true)
    `;

    // 3. Branches
    await sql`
      INSERT INTO "Branches" (id, organization_id, name, is_active)
      VALUES (${branchId}, ${orgId}, 'Audit Test Branch', true)
    `;

    // 4. Users
    await sql`
      INSERT INTO "Users" (id, organization_id, email, first_name, last_name, role, is_active, password)
      VALUES
        (${orgAdminId}, ${orgId}, ${orgAdminActor.email}, 'Main', 'Admin', 'admin', true, 'hash'),
        (${orgAdmin2Id}, ${orgId}, ${orgAdmin2Actor.email}, 'Secondary', 'Admin', 'admin', true, 'hash'),
        (${branchMgrId}, ${orgId}, ${branchMgrActor.email}, 'Branch', 'Manager', 'user', true, 'hash'),
        (${staffId}, ${orgId}, ${staffActor.email}, 'Guard', 'Staff', 'user', true, 'hash'),
        (${employeeUserId}, ${orgId}, ${`emp.audit.${ts}@test.invalid`}, 'John', 'Developer', 'user', true, 'hash'),
        (${noAuditOrgAdminActor.id}, ${orgNoAuditId}, ${noAuditOrgAdminActor.email}, 'NoAudit', 'Admin', 'admin', true, 'hash')
    `;

    // 4b. Set org_admin_id on Organizations
    await sql`UPDATE "Organizations" SET org_admin_id = ${orgAdminId} WHERE id = ${orgId}`;
    await sql`UPDATE "Organizations" SET org_admin_id = ${noAuditOrgAdminActor.id} WHERE id = ${orgNoAuditId}`;

    // 5. Branch memberships
    await sql`
      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
      VALUES
        (${branchMgrId}, ${orgId}, ${branchId}, 'branch_admin'),
        (${staffId}, ${orgId}, ${branchId}, 'staff'),
        (${employeeUserId}, ${orgId}, ${branchId}, 'staff')
    `;

    // 6. Employee table record
    const [emp] = await sql`
      INSERT INTO "Employee" (user_id, organization_id, position)
      VALUES (${employeeUserId}, ${orgId}, 'Software Engineer')
      RETURNING id
    `;
    employeeRecId = emp.id;
    } catch (err) {
      console.error("BEFORE HOOK ERROR:", err);
      throw err;
    }
  });

  after(async () => {
    try {
      await sql`UPDATE "Organizations" SET org_admin_id = NULL WHERE id IN (${orgId}, ${orgNoAuditId})`;
      await sql`DELETE FROM "EmployeeAssets" WHERE organization_id = ${orgId}`;
      await sql`DELETE FROM "EmployeeVehicles" WHERE organization_id = ${orgId}`;
      await sql`DELETE FROM "BranchMemberships" WHERE organization_id IN (${orgId}, ${orgNoAuditId})`;
      await sql`DELETE FROM "Employee" WHERE organization_id IN (${orgId}, ${orgNoAuditId})`;
      await sql`DELETE FROM "Branches" WHERE organization_id IN (${orgId}, ${orgNoAuditId})`;
    } catch (err) {
      console.warn("Cleanup warning:", err.message);
    } finally {
      await sql.end({ timeout: 5 }).catch(() => {});
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Scenario 25 — Audit Trail Retrieval & Pagination
  // ═══════════════════════════════════════════════════════════════════════════
  describe("Scenario 25 — Audit Trail Retrieval & Pagination", () => {
    it("should retrieve paginated audit logs with correct structure and limit", async () => {
      // Seed 12 distinct audit rows
      for (let i = 1; i <= 12; i++) {
        await auditService({
          ip: `192.168.1.${i}`,
          action: "signin",
          audit_record: {
            name: `User ${i}`,
            email: `user${i}@test.invalid`,
            message: `Sign in event ${i}`,
          },
        }, orgId);
      }

      // Query page 1 with limit 5
      const resPage1 = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { page: 1, limit: 5 },
      });

      assert.equal(resPage1.status, 200);
      assert.ok(resPage1.body.data);
      const { data, pagination } = resPage1.body.data;
      assert.equal(data.length, 5);
      assert.equal(pagination.page, 1);
      assert.equal(pagination.limit, 5);
      assert.ok(pagination.total >= 12);
      assert.ok(pagination.total_pages >= 3);
      assert.equal(pagination.has_next_page, true);
      assert.equal(pagination.has_prev_page, false);

      // Query page 2 with limit 5
      const resPage2 = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { page: 2, limit: 5 },
      });

      assert.equal(resPage2.status, 200);
      const page2Data = resPage2.body.data;
      assert.equal(page2Data.data.length, 5);
      assert.equal(page2Data.pagination.page, 2);
      assert.equal(page2Data.pagination.has_prev_page, true);

      // Verify records are distinct across pages
      const page1Ids = new Set(data.map((r) => r.id));
      for (const row of page2Data.data) {
        assert.equal(page1Ids.has(row.id), false, "Page 2 should not overlap with Page 1");
      }
    });

    it("should return audits ordered in descending order of created_at", async () => {
      const res = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { page: 1, limit: 10 },
      });

      const rows = res.body.data.data;
      for (let i = 0; i < rows.length - 1; i++) {
        const cur = new Date(rows[i].created_at).getTime();
        const next = new Date(rows[i + 1].created_at).getTime();
        assert.ok(cur >= next, "Records should be in descending order of created_at");
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Scenario 26 — Action & Date Filtering
  // ═══════════════════════════════════════════════════════════════════════════
  describe("Scenario 26 — Action & Date Filtering", () => {
    it("should filter audit logs by action with case-insensitivity", async () => {
      await auditService({
        ip: "10.0.0.1",
        action: "employee_vehicle_added",
        audit_record: { message: "Vehicle MH12AB1234 added" },
      }, orgId);

      // Query lowercase
      const resLower = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "employee_vehicle_added" },
      });
      assert.equal(resLower.status, 200);
      const rowsLower = resLower.body.data.data;
      assert.ok(rowsLower.length >= 1);
      for (const row of rowsLower) {
        assert.equal(row.action, "employee_vehicle_added");
      }

      // Query uppercase
      const resUpper = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "EMPLOYEE_VEHICLE_ADDED" },
      });
      assert.equal(resUpper.status, 200);
      const rowsUpper = resUpper.body.data.data;
      assert.equal(rowsUpper.length, rowsLower.length);
    });

    it("should filter audit logs by exact date and combined action + date", async () => {
      const today = new Date().toISOString().slice(0, 10);

      const resDate = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { date: today },
      });
      assert.equal(resDate.status, 200);
      assert.ok(resDate.body.data.data.length >= 1);

      const resCombined = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { date: today, action: "employee_vehicle_added" },
      });
      assert.equal(resCombined.status, 200);
      for (const row of resCombined.body.data.data) {
        assert.equal(row.action, "employee_vehicle_added");
        const rowDate = new Date(row.created_at).toISOString().slice(0, 10);
        assert.equal(rowDate, today);
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Scenario 27 — Authentication & Session Lifecycle Auditing
  // ═══════════════════════════════════════════════════════════════════════════
  describe("Scenario 27 — Authentication & Session Lifecycle Auditing", () => {
    it("should log and parse signin, logout, change_password, mfa, and session events", async () => {
      const authActions = [
        "signin",
        "signin_failed",
        "logout",
        "change_password",
        "mfa_enabled",
        "mfa_disabled",
        "sessions_revoked",
      ];

      for (const act of authActions) {
        await auditService({
          ip: "127.0.0.1",
          action: act,
          audit_record: {
            name: "John Doe",
            email: "john@test.invalid",
            reason: act.includes("failed") ? "Invalid credentials" : undefined,
            message: `User completed ${act}`,
          },
        }, orgId);
      }

      const res = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { limit: 20 },
      });

      const actionsLogged = new Set(res.body.data.data.map((r) => r.action));
      for (const act of authActions) {
        assert.ok(actionsLogged.has(act), `Expected action ${act} to be present in audit logs`);
      }

      // Verify getAuditActorLabel resolves signed-in accounts without updated_by
      const signinRecord = { name: "Alice Wonderland", email: "alice@test.invalid" };
      const actorLabel = getAuditActorLabel(signinRecord, "signin");
      assert.equal(actorLabel, "Alice Wonderland · alice@test.invalid");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Scenario 28 — Visitor & Check-in Workflow Auditing
  // ═══════════════════════════════════════════════════════════════════════════
  describe("Scenario 28 — Visitor & Check-in Workflow Auditing", () => {
    it("should record visitor workflow actions and summarize them with visitor and host details", async () => {
      const visitorRecord = {
        visitor: { first_name: "Rahul", last_name: "Verma", company: "Vendor Corp" },
        employee: { first_name: "Priya", last_name: "Sharma" },
        purpose: "Audit Assessment",
        message: "Visitor checked in at Reception",
      };

      await auditService({
        ip: "10.0.0.5",
        action: "checkin",
        audit_record: visitorRecord,
      }, orgId);

      const summary = summarizeAuditDetails("checkin", visitorRecord);
      assert.ok(summary.includes("Visitor checked in at Reception"));
      assert.ok(summary.includes("Visitor: Rahul Verma"));
      assert.ok(summary.includes("Company: Vendor Corp"));
      assert.ok(summary.includes("Host: Priya Sharma"));
      assert.ok(summary.includes("Purpose: Audit Assessment"));
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Scenario 29 — Team & Ownership Lifecycle Auditing
  // ═══════════════════════════════════════════════════════════════════════════
  describe("Scenario 29 — Team & Ownership Lifecycle Auditing", () => {
    it("should record organization_admin_ownership_transferred into Audits without DB enum errors", async () => {
      // Execute ownership transfer service
      const transferRes = await transferOrganizationOwnershipService(orgAdmin2Id, orgAdminActor, "127.0.0.1");
      assert.equal(transferRes.success, true);
      assert.equal(transferRes.new_org_admin_id, orgAdmin2Id);

      // Verify audit record was inserted
      const res = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "organization_admin_ownership_transferred" },
      });

      assert.equal(res.status, 200);
      assert.ok(res.body.data.data.length >= 1);
      const auditEntry = res.body.data.data[0];
      assert.equal(auditEntry.action, "organization_admin_ownership_transferred");
      assert.equal(auditEntry.audit_record.new_org_admin_id, orgAdmin2Id);

      // Check summary
      const summary = summarizeAuditDetails("organization_admin_ownership_transferred", auditEntry.audit_record);
      assert.ok(summary.includes("New Owner: Secondary Admin"));
    });

    it("should record set_organization_admin_status into Audits without DB enum errors", async () => {
      // Deactivate secondary admin
      const statusRes = await callController(setOrganizationAdminStatus, {
        user: orgAdminActor,
        params: { id: orgAdmin2Id },
        body: { is_active: false },
      });
      assert.equal(statusRes.status, 200);

      const res = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "set_organization_admin_status" },
      });

      assert.equal(res.status, 200);
      assert.ok(res.body.data.data.length >= 1);
      const auditEntry = res.body.data.data[0];
      assert.equal(auditEntry.action, "set_organization_admin_status");
      assert.equal(auditEntry.audit_record.status, "inactive");

      // Reactivate secondary admin for subsequent tests
      await callController(setOrganizationAdminStatus, {
        user: orgAdminActor,
        params: { id: orgAdmin2Id },
        body: { is_active: true },
      });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Scenario 30 — Vehicle & Asset Lifecycle Auditing
  // ═══════════════════════════════════════════════════════════════════════════
  describe("Scenario 30 — Vehicle & Asset Lifecycle Auditing", () => {
    it("should audit vehicle addition and archiving", async () => {
      // Add employee vehicle
      const addRes = await callController(addEmployeeVehicle, {
        user: orgAdminActor,
        params: { userId: employeeUserId },
        body: {
          vehicle_number: "KA05MK9999",
          vehicle_type: "car",
          make: "Tata",
          model: "Nexon",
        },
      });
      assert.equal(addRes.status, 201);
      const vehicleId = addRes.body.data.id;

      // Verify audit
      const auditAdd = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "employee_vehicle_added" },
      });
      assert.ok(auditAdd.body.data.data.some((r) => r.audit_record?.vehicle?.vehicle_number === "KA05MK9999"));

      // Archive employee vehicle
      const archiveRes = await callController(archiveEmployeeVehicle, {
        user: orgAdminActor,
        params: { vehicleId },
      });
      assert.equal(archiveRes.status, 200);

      // Verify archive audit
      const auditArchive = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "employee_vehicle_archived" },
      });
      assert.ok(auditArchive.body.data.data.some((r) => r.audit_record?.vehicle_id === vehicleId));
    });

    it("should audit employee asset addition, update, return, and deletion", async () => {
      // 1. Add asset
      const addRes = await callController(addEmployeeAsset, {
        user: orgAdminActor,
        params: { userId: employeeUserId },
        body: {
          asset_type: "Laptop",
          serial_no: "SR-AUDIT-001",
          make: "Apple",
          model: "MacBook Pro",
        },
      });
      assert.equal(addRes.status, 201);
      const assetId = addRes.body.data.id;

      const auditAdd = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "employee_asset_added" },
      });
      assert.ok(auditAdd.body.data.data.some((r) => r.audit_record?.asset?.serial_no === "SR-AUDIT-001"));

      // 2. Update asset
      const updateRes = await callController(updateEmployeeAsset, {
        user: orgAdminActor,
        params: { assetId },
        body: {
          asset_type: "Laptop",
          serial_no: "SR-AUDIT-001",
          make: "Apple",
          model: "MacBook Pro M3 Max",
        },
      });
      assert.equal(updateRes.status, 200);

      const auditUpdate = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "employee_asset_updated" },
      });
      assert.ok(auditUpdate.body.data.data.some((r) => r.audit_record?.asset?.model === "MacBook Pro M3 Max"));

      // 3. Return asset
      const returnRes = await callController(returnEmployeeAsset, {
        user: orgAdminActor,
        params: { assetId },
        body: {
          status: "returned",
          return_notes: "Handed over to IT department",
        },
      });
      assert.equal(returnRes.status, 200);

      const auditReturn = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "employee_asset_returned" },
      });
      assert.ok(auditReturn.body.data.data.some((r) => r.audit_record?.return_notes === "Handed over to IT department"));

      // 4. Delete asset
      const deleteRes = await callController(deleteEmployeeAsset, {
        user: orgAdminActor,
        params: { assetId },
      });
      assert.equal(deleteRes.status, 200);

      const auditDelete = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "employee_asset_deleted" },
      });
      assert.ok(auditDelete.body.data.data.some((r) => r.audit_record?.asset_id === assetId));
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Scenario 31 — Organization & Check-in Policy Auditing
  // ═══════════════════════════════════════════════════════════════════════════
  describe("Scenario 31 — Organization & Check-in Policy Auditing", () => {
    it("should audit organization profile changes and check-in configuration updates", async () => {
      // 1. Update organization
      const updateOrgRes = await callController(updateMyOrganization, {
        user: orgAdminActor,
        body: {
          name: "Updated Audit Corporation",
          email: "audit.updated@test.invalid",
          phone: "9876540111",
          city: "Bengaluru",
          state: "Karnataka",
          country: "India",
          pincode: "560001",
        },
      });
      assert.equal(updateOrgRes.status, 200);

      const auditOrg = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "organization_updated" },
      });
      assert.ok(auditOrg.body.data.data.some((r) => r.audit_record?.organization?.name === "Updated Audit Corporation"));

      // 2. Update check-in rules
      const updateRulesRes = await callController(updateMyOrganizationCheckInConfig, {
        user: orgAdminActor,
        body: {
          require_id_document: true,
          require_visitor_photo: true,
          require_laptop: true,
          require_disclaimer: true,
        },
      });
      assert.equal(updateRulesRes.status, 200);

      const auditRules = await callController(getAllAudits, {
        user: orgAdminActor,
        query: { action: "checkin_rules_updated" },
      });
      assert.ok(auditRules.body.data.data.some((r) => r.audit_record?.checkin_form_config?.require_laptop === true));
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Scenario 32 — Audit Exports & RBAC Security Enforcement
  // ═══════════════════════════════════════════════════════════════════════════
  describe("Scenario 32 — Audit Exports & RBAC Security Enforcement", () => {
    it("should block non-admin users (staff and branch managers) via authorize('admin') with 403", async () => {
      const adminMiddleware = authorize("admin");

      // Staff call
      await assert.rejects(
        () => callMiddleware(adminMiddleware, { user: staffActor }),
        (err) => {
          assert.equal(err.statusCode || err.status, 403);
          return true;
        },
        "Staff user must be rejected with 403 Forbidden"
      );

      // Branch manager call
      await assert.rejects(
        () => callMiddleware(adminMiddleware, { user: branchMgrActor }),
        (err) => {
          assert.equal(err.statusCode || err.status, 403);
          return true;
        },
        "Branch manager user must be rejected with 403 Forbidden"
      );

      // Org admin call
      const allowed = await callMiddleware(adminMiddleware, { user: orgAdminActor });
      assert.equal(allowed, true, "Org admin must pass authorize('admin')");
    });

    it("should block organizations without audit_logs feature via requirePlanFeature with 403", async () => {
      const planMiddleware = requirePlanFeature("audit_logs");

      // Org on plan without audit_logs
      await assert.rejects(
        () => callMiddleware(planMiddleware, { user: noAuditOrgAdminActor }),
        (err) => {
          assert.equal(err.statusCode || err.status, 403);
          assert.ok(err.message.includes("not included in the organization plan"));
          return true;
        },
        "Organization without audit_logs plan feature must be rejected with 403"
      );

      // Org on Pro plan with audit_logs
      const allowed = await callMiddleware(planMiddleware, { user: orgAdminActor });
      assert.equal(allowed, true, "Organization with audit_logs plan feature must pass");
    });

    it("should export audit trails in CSV, XLSX, and PDF formats", async () => {
      const today = new Date().toISOString().slice(0, 10);

      // 1. Export CSV
      const csvRes = await callController(exportAllAudits, {
        user: orgAdminActor,
        query: { from_date: today, to_date: today, format: "csv" },
      });
      assert.equal(csvRes.status, 200);
      assert.equal(csvRes.headers["content-type"], "text/csv; charset=utf-8");
      assert.ok(csvRes.headers["content-disposition"].includes(".csv"));
      assert.ok(csvRes.body.toString("utf8").includes("Date & time"));
      assert.ok(csvRes.body.toString("utf8").includes("Action"));

      // 2. Export XLSX
      const xlsxRes = await callController(exportAllAudits, {
        user: orgAdminActor,
        query: { from_date: today, to_date: today, format: "xlsx" },
      });
      assert.equal(xlsxRes.status, 200);
      assert.equal(xlsxRes.headers["content-type"], "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      assert.ok(xlsxRes.headers["content-disposition"].includes(".xlsx"));
      assert.ok(Buffer.isBuffer(xlsxRes.body));
      assert.ok(xlsxRes.body.length > 500);

      // 3. Export PDF
      const pdfRes = await callController(exportAllAudits, {
        user: orgAdminActor,
        query: { from_date: today, to_date: today, format: "pdf" },
      });
      assert.equal(pdfRes.status, 200);
      assert.equal(pdfRes.headers["content-type"], "application/pdf");
      assert.ok(pdfRes.headers["content-disposition"].includes(".pdf"));
      assert.ok(Buffer.isBuffer(pdfRes.body));
      assert.ok(pdfRes.body.slice(0, 4).toString("utf8").startsWith("%PDF"));
    });

    it("should reject invalid export formats with 400 Bad Request", async () => {
      const today = new Date().toISOString().slice(0, 10);
      await assert.rejects(
        () => callController(exportAllAudits, {
          user: orgAdminActor,
          query: { from_date: today, to_date: today, format: "exe" },
        }),
        (err) => {
          assert.equal(err.statusCode || err.status, 400);
          assert.ok(err.message.includes("Choose CSV, XLSX, or PDF format"));
          return true;
        }
      );
    });
  });
});
