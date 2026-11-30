import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import sql from "../db/database.js";
import {
  getEmployeeAssets,
  getVisitorAssets,
  addEmployeeAsset,
  updateEmployeeAsset,
  returnEmployeeAsset,
  deleteEmployeeAsset,
  exportEmployeeAssets,
  exportVisitorAssets,
} from "../contollers/assetController.js";
import { branchManagerOrOrganizationAdmin } from "../middlewares/organizationStaffManagement.js";

async function callController(controllerFn, { user, params = {}, query = {}, body = {} }) {
  let responseStatus = 200;
  let responseData = null;
  let responseHeaders = {};
  let sentBuffer = null;
  let nextError = null;

  const req = {
    user,
    params,
    query,
    body,
    ip: "127.0.0.1",
  };

  const res = {
    status(code) {
      responseStatus = code;
      return this;
    },
    json(payload) {
      responseData = payload;
      return this;
    },
    setHeader(name, value) {
      responseHeaders[name.toLowerCase()] = value;
      return this;
    },
    send(content) {
      sentBuffer = content;
      return this;
    },
    get statusCode() {
      return responseStatus;
    },
    get body() {
      return responseData;
    },
    get buffer() {
      return sentBuffer;
    },
    get headers() {
      return responseHeaders;
    },
  };

  await new Promise((resolve) => {
    let resolved = false;
    const finish = () => {
      if (!resolved) {
        resolved = true;
        resolve();
      }
    };

    const next = (err) => {
      if (err) nextError = err;
      finish();
    };

    const origJson = res.json.bind(res);
    res.json = (payload) => {
      origJson(payload);
      finish();
      return res;
    };

    const origSend = res.send.bind(res);
    res.send = (payload) => {
      origSend(payload);
      finish();
      return res;
    };

    try {
      const result = controllerFn(req, res, next);
      if (result && typeof result.then === "function") {
        result.then(finish, (err) => {
          nextError = err;
          finish();
        });
      }
    } catch (err) {
      nextError = err;
      finish();
    }
  });

  if (nextError) {
    throw nextError;
  }

  return { req, res, statusCode: responseStatus, body: responseData, buffer: sentBuffer, headers: responseHeaders };
}

describe("Assets Module - Full 8-Scenario (Scenarios 9-16) & RBAC Integration Suite", () => {
  const orgId = crypto.randomUUID();
  const planId = crypto.randomUUID();
  const branchA1Id = crypto.randomUUID();
  const branchA2Id = crypto.randomUUID();

  const orgAdminId = crypto.randomUUID();
  const branchMgrA1Id = crypto.randomUUID();
  const receptionistA1Id = crypto.randomUUID();
  const empA1Id = crypto.randomUUID();
  const empA2Id = crypto.randomUUID();
  const visitorA1Id = crypto.randomUUID();
  const apptA1Id = crypto.randomUUID();

  let deptTechId;
  let assetDellId;
  let assetMacId;

  const orgAdminActor = {
    id: orgAdminId,
    role: "admin",
    organization_id: orgId,
    branch_id: null,
  };

  const branchMgrA1Actor = {
    id: branchMgrA1Id,
    role: "user",
    branch_access_role: "branch_admin",
    organization_id: orgId,
    branch_id: branchA1Id,
  };

  const receptionistA1Actor = {
    id: receptionistA1Id,
    role: "user",
    branch_access_role: "staff",
    organization_id: orgId,
    branch_id: branchA1Id,
  };

  before(async () => {
    // 1. Create plan & organization
    await sql`
      INSERT INTO "Plans" (id, name, type, price, billing_interval, no_of_users, no_of_admins, no_of_branches, is_active, is_public)
      VALUES (${planId}, ${`Asset Plan ${Date.now()}`}, 'custom-asset', '0.00', 'month', 20, 2, 5, true, false)
    `;

    await sql`
      INSERT INTO "Organizations" (id, name, slug, email, phone, plan_id, is_active)
      VALUES (${orgId}, ${`Asset Org ${Date.now()}`}, ${`asset-org-${Date.now()}`}, ${`asset-${Date.now()}@test.invalid`}, '9876543210', ${planId}, true)
    `;

    // 2. Branches
    await sql`
      INSERT INTO "Branches" (id, organization_id, name, is_active)
      VALUES
        (${branchA1Id}, ${orgId}, 'Pune IT Park', true),
        (${branchA2Id}, ${orgId}, 'Bangalore Facility', true)
    `;

    // 3. Department
    const [dept] = await sql`
      INSERT INTO "Departments" (organization_id, name)
      VALUES (${orgId}, 'Hardware & Infrastructure')
      RETURNING id
    `;
    deptTechId = dept.id;

    // 4. Users
    const ts = Date.now();
    await sql`
      INSERT INTO "Users" (id, organization_id, email, first_name, last_name, role, is_active, password)
      VALUES
        (${orgAdminId}, ${orgId}, ${`admin.${ts}@test.invalid`}, 'Asset', 'SuperAdmin', 'admin', true, 'hash'),
        (${branchMgrA1Id}, ${orgId}, ${`bm.${ts}@test.invalid`}, 'Pune', 'BranchManager', 'user', true, 'hash'),
        (${receptionistA1Id}, ${orgId}, ${`rec.${ts}@test.invalid`}, 'Pune', 'Receptionist', 'user', true, 'hash'),
        (${empA1Id}, ${orgId}, ${`emp1.${ts}@test.invalid`}, 'Suresh', 'Raina', 'employee', true, 'hash'),
        (${empA2Id}, ${orgId}, ${`emp2.${ts}@test.invalid`}, 'Rohit', 'Sharma', 'employee', true, 'hash')
    `;

    // 5. Branch Memberships
    await sql`
      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
      VALUES
        (${branchMgrA1Id}, ${orgId}, ${branchA1Id}, 'branch_admin'),
        (${receptionistA1Id}, ${orgId}, ${branchA1Id}, 'staff'),
        (${empA1Id}, ${orgId}, ${branchA1Id}, 'staff'),
        (${empA2Id}, ${orgId}, ${branchA2Id}, 'staff')
    `;

    // 6. Employees table entries
    await sql`
      INSERT INTO "Employee" (id, user_id, organization_id, department, position)
      VALUES
        (${crypto.randomUUID()}, ${empA1Id}, ${orgId}, ${deptTechId}, 'Senior Developer'),
        (${crypto.randomUUID()}, ${empA2Id}, ${orgId}, ${deptTechId}, 'QA Lead')
    `;

    // 7. Visitor with declared laptop and ID document
    await sql`
      INSERT INTO "Visitors" (id, organization_id, first_name, last_name, email, phone, is_laptop, laptop_serial_no, id_document_type, id_document_number)
      VALUES
        (${visitorA1Id}, ${orgId}, 'Manish', 'Pandey', ${`visitor.${ts}@test.invalid`}, '9822112233', true, 'VIS-LT-7788', 'aadhaar', '9988-1122-3344')
    `;

    await sql`
      INSERT INTO "Appointments" (
        id, organization_id, branch_id, visitor_id,
        is_laptop, serial_no, make, model,
        id_document_type, id_document_number,
        purpose, date_time, is_preschedule, is_approve, check_in
      )
      VALUES
        (${apptA1Id}, ${orgId}, ${branchA1Id}, ${visitorA1Id}, true, 'VIS-LT-7788', 'Lenovo', 'ThinkPad T14', 'aadhaar', '9988-1122-3344', 'Vendor Review', now(), false, true, now())
    `;
  });

  after(async () => {
    await sql`DELETE FROM "EmployeeAssets" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Appointments" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Visitors" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Employee" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "BranchMemberships" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Departments" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Users" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Branches" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Organizations" WHERE id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Plans" WHERE id = ${planId}`.catch(() => {});
  });

  test("Scenario 11: Add Employee Asset - Org Admin & Branch Manager add assets", async () => {
    // 11a. Org Admin adds a Dell laptop to empA1
    const resAdmin = await callController(addEmployeeAsset, {
      user: orgAdminActor,
      params: { userId: empA1Id },
      body: {
        asset_type: "laptop",
        serial_no: "LT-9901",
        make: "Dell",
        model: "XPS 15",
        color: "Silver",
        notes: "Brand new company machine",
      },
    });

    assert.equal(resAdmin.statusCode, 201);
    assert.equal(resAdmin.body.data.serial_no, "LT-9901");
    assert.equal(resAdmin.body.data.status, "assigned");
    assetDellId = resAdmin.body.data.id;
    assert.ok(assetDellId);

    // 11b. Branch Manager A1 adds a MacBook to empA1 (in their branch)
    const resBm = await callController(addEmployeeAsset, {
      user: branchMgrA1Actor,
      params: { userId: empA1Id },
      body: {
        asset_type: "laptop",
        serial_no: "MAC-M3-4422",
        make: "Apple",
        model: "MacBook Pro M3",
        color: "Space Gray",
      },
    });

    assert.equal(resBm.statusCode, 201);
    assert.equal(resBm.body.data.serial_no, "MAC-M3-4422");
    assert.equal(resBm.body.data.status, "assigned");
    assetMacId = resBm.body.data.id;
    assert.ok(assetMacId);
  });

  test("Scenario 12: Duplicate Serial Number (Active) - Rejects with 409 Conflict", async () => {
    // Trying to assign active serial_no LT-9901 to empA2
    await assert.rejects(
      async () =>
        callController(addEmployeeAsset, {
          user: orgAdminActor,
          params: { userId: empA2Id },
          body: {
            asset_type: "laptop",
            serial_no: "LT-9901",
            make: "Dell",
          },
        }),
      (err) => {
        assert.equal(err.statusCode, 409);
        assert.match(err.message, /already registered and actively assigned/i);
        return true;
      }
    );
  });

  test("Scenario 13: Update Employee Asset - Modify specifications and reassignment", async () => {
    // 13a. Update Dell XPS color and notes
    const resUpdate = await callController(updateEmployeeAsset, {
      user: branchMgrA1Actor,
      params: { assetId: assetDellId },
      body: {
        asset_type: "laptop",
        serial_no: "LT-9901",
        make: "Dell",
        model: "XPS 15 OLED",
        color: "Platinum Silver",
        notes: "Upgraded RAM to 64GB",
      },
    });

    assert.equal(resUpdate.statusCode, 200);
    assert.equal(resUpdate.body.data.model, "XPS 15 OLED");
    assert.equal(resUpdate.body.data.notes, "Upgraded RAM to 64GB");

    // 13b. Trying to update serial_no to another active asset's serial (MAC-M3-4422) fails with 409
    await assert.rejects(
      async () =>
        callController(updateEmployeeAsset, {
          user: branchMgrA1Actor,
          params: { assetId: assetDellId },
          body: {
            asset_type: "laptop",
            serial_no: "MAC-M3-4422",
          },
        }),
      (err) => {
        assert.equal(err.statusCode, 409);
        assert.match(err.message, /already registered and actively assigned/i);
        return true;
      }
    );
  });

  test("Scenario 14: Return & Reassign Lifecycle - Mark returned, verify reuse, and reassign", async () => {
    // 14a. Mark assetDellId as returned with condition notes
    const resReturn = await callController(returnEmployeeAsset, {
      user: branchMgrA1Actor,
      params: { assetId: assetDellId },
      body: {
        status: "returned",
        return_notes: "Returned upon project wrapup, screen perfect condition",
      },
    });

    assert.equal(resReturn.statusCode, 200);
    assert.equal(resReturn.body.data.status, "returned");
    assert.ok(resReturn.body.data.returned_at);
    assert.equal(resReturn.body.data.return_notes, "Returned upon project wrapup, screen perfect condition");

    // 14b. Now that LT-9901 is returned, creating a new asset or reassigning with LT-9901 is NOT blocked by active conflict
    // Re-assigning the returned asset back to assigned status
    const resReassign = await callController(returnEmployeeAsset, {
      user: branchMgrA1Actor,
      params: { assetId: assetDellId },
      body: {
        status: "assigned",
      },
    });
    assert.equal(resReassign.statusCode, 200);
    assert.equal(resReassign.body.data.status, "assigned");
    assert.equal(resReassign.body.data.returned_at, null);

    // Return it once more so we can test the status filter in Scenario 9
    await callController(returnEmployeeAsset, {
      user: branchMgrA1Actor,
      params: { assetId: assetDellId },
      body: {
        status: "returned",
        return_notes: "In storage pool",
      },
    });
  });

  test("Scenario 9: Employee Assets List & Status Filter - Filter by assigned vs returned", async () => {
    // 9a. List all active assets
    const resAll = await callController(getEmployeeAssets, {
      user: orgAdminActor,
      query: { page: "1", limit: "50" },
    });
    assert.equal(resAll.statusCode, 200);
    assert.ok(resAll.body.data.data.length >= 2);

    // 9b. Filter by status=assigned (only assetMacId)
    const resAssigned = await callController(getEmployeeAssets, {
      user: orgAdminActor,
      query: { status: "assigned" },
    });
    assert.equal(resAssigned.statusCode, 200);
    assert.ok(resAssigned.body.data.data.every((a) => a.status === "assigned"));
    assert.ok(resAssigned.body.data.data.some((a) => a.id === assetMacId));
    assert.ok(!resAssigned.body.data.data.some((a) => a.id === assetDellId));

    // 9c. Filter by status=returned (only assetDellId)
    const resReturned = await callController(getEmployeeAssets, {
      user: orgAdminActor,
      query: { status: "returned" },
    });
    assert.equal(resReturned.statusCode, 200);
    assert.ok(resReturned.body.data.data.every((a) => a.status === "returned"));
    assert.ok(resReturned.body.data.data.some((a) => a.id === assetDellId));
  });

  test("Scenario 10: Assets Search - Match by serial number, make, model, or employee name", async () => {
    // Search by model keyword "XPS"
    const resSearchModel = await callController(getEmployeeAssets, {
      user: orgAdminActor,
      query: { search: "XPS" },
    });
    assert.equal(resSearchModel.statusCode, 200);
    assert.equal(resSearchModel.body.data.data.length, 1);
    assert.equal(resSearchModel.body.data.data[0].serial_no, "LT-9901");

    // Search by employee name "Raina"
    const resSearchEmp = await callController(getEmployeeAssets, {
      user: orgAdminActor,
      query: { search: "Raina" },
    });
    assert.equal(resSearchEmp.statusCode, 200);
    assert.ok(resSearchEmp.body.data.data.length >= 2);
  });

  test("Scenario 16: Visitor Assets List & Documents - Laptop and ID proof aggregation", async () => {
    // 16a. Org Admin lists visitor assets
    const resAll = await callController(getVisitorAssets, {
      user: orgAdminActor,
      query: {},
    });
    assert.equal(resAll.statusCode, 200);
    assert.ok(resAll.body.data.data.length >= 1);

    const visitorItem = resAll.body.data.data.find((v) => v.email.includes("visitor."));
    assert.ok(visitorItem);
    assert.equal(visitorItem.first_name, "Manish");
    assert.equal(visitorItem.last_name, "Pandey");

    // Check aggregated laptops
    assert.ok(Array.isArray(visitorItem.laptops));
    assert.ok(visitorItem.laptops.some((l) => l.serial_no === "VIS-LT-7788"));

    // Check aggregated documents
    assert.ok(Array.isArray(visitorItem.documents));
    assert.ok(visitorItem.documents.some((d) => d.id_document_type === "aadhaar" && d.id_document_number === "9988-1122-3344"));

    // 16b. Export visitor assets as XLSX & CSV
    const resExpVis = await callController(exportVisitorAssets, {
      user: orgAdminActor,
      query: { format: "xlsx" },
    });
    assert.equal(resExpVis.statusCode, 200);
    assert.ok(resExpVis.buffer);

    // 16c. Export employee assets as XLSX & CSV
    const resExpEmp = await callController(exportEmployeeAssets, {
      user: branchMgrA1Actor,
      query: { format: "csv" },
    });
    assert.equal(resExpEmp.statusCode, 200);
    assert.ok(resExpEmp.buffer);
  });

  test("Scenario 15: Delete Employee Asset - Option A Permission Enforcement", async () => {
    // 15a. Branch Manager attempting to delete receives 403 Forbidden
    await assert.rejects(
      async () =>
        callController(deleteEmployeeAsset, {
          user: branchMgrA1Actor,
          params: { assetId: assetMacId },
        }),
      (err) => {
        assert.equal(err.statusCode, 403);
        assert.match(err.message, /Only organization administrators can delete asset records/i);
        return true;
      }
    );

    // 15b. Receptionist attempting to delete receives 403 Forbidden
    await assert.rejects(
      async () =>
        callController(deleteEmployeeAsset, {
          user: receptionistA1Actor,
          params: { assetId: assetMacId },
        }),
      (err) => {
        assert.equal(err.statusCode, 403);
        assert.match(err.message, /Only organization administrators can delete asset records/i);
        return true;
      }
    );

    // 15c. Org Admin deleting assetMacId succeeds (200 OK)
    const resDelete = await callController(deleteEmployeeAsset, {
      user: orgAdminActor,
      params: { assetId: assetMacId },
    });
    assert.equal(resDelete.statusCode, 200);
    assert.equal(resDelete.body.data.id, assetMacId);

    // Verify assetMacId is permanently removed
    const [checkDeleted] = await sql`
      SELECT id FROM "EmployeeAssets" WHERE id = ${assetMacId}
    `;
    assert.equal(checkDeleted, undefined);
  });

  test("Security & RBAC Enforcement - Staff lockout & Branch boundary enforcement", async () => {
    // 1. Receptionist (staff) blocked by branchManagerOrOrganizationAdmin middleware
    await assert.rejects(
      async () =>
        callController(branchManagerOrOrganizationAdmin, {
          user: receptionistA1Actor,
          params: { userId: empA1Id },
          body: { serial_no: "SEC-9900", asset_type: "laptop" },
        }),
      (err) => {
        assert.equal(err.statusCode, 403);
        assert.match(err.message, /Branch manager or organization admin access is required/i);
        return true;
      }
    );

    // 2. Branch Manager A1 attempting to add asset for empA2 (Bangalore branch) is rejected with 404
    await assert.rejects(
      async () =>
        callController(addEmployeeAsset, {
          user: branchMgrA1Actor,
          params: { userId: empA2Id },
          body: {
            asset_type: "laptop",
            serial_no: "BLR-LT-001",
            make: "HP",
          },
        }),
      (err) => {
        assert.equal(err.statusCode, 404);
        assert.match(err.message, /not found in this organization or branch/i);
        return true;
      }
    );
  });
});
