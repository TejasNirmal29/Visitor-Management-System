import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import sql from "../db/database.js";
import {
  getEmployeeVehicles,
  getVisitorVehicles,
  addEmployeeVehicle,
  archiveEmployeeVehicle,
  exportEmployeeVehicles,
  exportVisitorVehicles,
} from "../contollers/vehicleController.js";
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

describe("Vehicles Module - Full 8-Scenario & RBAC Integration Suite", () => {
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
  const visitorA2Id = crypto.randomUUID();
  const apptA1Id = crypto.randomUUID();
  const apptA2Id = crypto.randomUUID();

  let deptEngId;
  let vehicleA1Id;
  let vehicleA2Id;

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
    // 1. Create active plan & organization
    await sql`
      INSERT INTO "Plans" (id, name, type, price, billing_interval, no_of_users, no_of_admins, no_of_branches, is_active, is_public)
      VALUES (${planId}, ${`Vehicle Plan ${Date.now()}`}, 'custom-vehicle', '0.00', 'month', 20, 2, 5, true, false)
    `;

    await sql`
      INSERT INTO "Organizations" (id, name, slug, email, phone, plan_id, is_active)
      VALUES (${orgId}, ${`Vehicle Org ${Date.now()}`}, ${`veh-org-${Date.now()}`}, ${`veh-${Date.now()}@test.invalid`}, '9876543210', ${planId}, true)
    `;

    // 2. Branches
    await sql`
      INSERT INTO "Branches" (id, organization_id, name, is_active)
      VALUES
        (${branchA1Id}, ${orgId}, 'Mumbai Hub', true),
        (${branchA2Id}, ${orgId}, 'Delhi Hub', true)
    `;

    // 3. Department
    const [dept] = await sql`
      INSERT INTO "Departments" (organization_id, name)
      VALUES (${orgId}, 'Fleet Engineering')
      RETURNING id
    `;
    deptEngId = dept.id;

    // 4. Users
    const ts = Date.now();
    await sql`
      INSERT INTO "Users" (id, organization_id, email, first_name, last_name, role, is_active, password)
      VALUES
        (${orgAdminId}, ${orgId}, ${`admin.${ts}@test.invalid`}, 'Fleet', 'Admin', 'admin', true, 'hash'),
        (${branchMgrA1Id}, ${orgId}, ${`bm.${ts}@test.invalid`}, 'Mumbai', 'Manager', 'user', true, 'hash'),
        (${receptionistA1Id}, ${orgId}, ${`rec.${ts}@test.invalid`}, 'Mumbai', 'Reception', 'user', true, 'hash'),
        (${empA1Id}, ${orgId}, ${`emp1.${ts}@test.invalid`}, 'Raj', 'Sharma', 'employee', true, 'hash'),
        (${empA2Id}, ${orgId}, ${`emp2.${ts}@test.invalid`}, 'Amit', 'Verma', 'employee', true, 'hash')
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
        (${crypto.randomUUID()}, ${empA1Id}, ${orgId}, ${deptEngId}, 'Senior Engineer'),
        (${crypto.randomUUID()}, ${empA2Id}, ${orgId}, ${deptEngId}, 'Support Specialist')
    `;

    // 7. Visitors & Appointments with vehicles
    await sql`
      INSERT INTO "Visitors" (id, organization_id, first_name, last_name, email, phone)
      VALUES
        (${visitorA1Id}, ${orgId}, 'Vijay', 'Patil', ${`visitor1.${ts}@test.invalid`}, '9822000001'),
        (${visitorA2Id}, ${orgId}, 'Sunil', 'Kumar', ${`visitor2.${ts}@test.invalid`}, '9822000002')
    `;

    await sql`
      INSERT INTO "Appointments" (
        id, organization_id, branch_id, visitor_id, vehicle_no, is_vehicle,
        purpose, date_time, is_preschedule, is_approve, check_in
      )
      VALUES
        (${apptA1Id}, ${orgId}, ${branchA1Id}, ${visitorA1Id}, 'MH12AA1111', true, 'Meeting A1', now(), false, true, now()),
        (${apptA2Id}, ${orgId}, ${branchA2Id}, ${visitorA2Id}, 'DL01BB2222', true, 'Meeting A2', now(), false, true, now())
    `;
  });

  after(async () => {
    await sql`DELETE FROM "EmployeeVehicles" WHERE organization_id = ${orgId}`.catch(() => {});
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

  test("Scenario 5: Add Employee Vehicle - Org Admin & Branch Manager with standard and temporary formats", async () => {
    // 5a. Org Admin adds a standard registration plate
    const resAdmin = await callController(addEmployeeVehicle, {
      user: orgAdminActor,
      params: { userId: empA1Id },
      body: {
        vehicle_number: "MH 12 AB 1234",
        vehicle_type: "car",
        make: "Hyundai",
        model: "Creta",
        color: "White",
        notes: "Executive vehicle",
      },
    });

    assert.equal(resAdmin.statusCode, 201);
    assert.equal(resAdmin.body.data.vehicle_number, "MH12AB1234");
    assert.equal(resAdmin.body.data.vehicle_type, "car");
    vehicleA1Id = resAdmin.body.data.id;
    assert.ok(vehicleA1Id);

    // 5b. Branch Manager A1 adds a temporary plate format (DL-01-TEMP-1234) for an employee in their branch
    const resBm = await callController(addEmployeeVehicle, {
      user: branchMgrA1Actor,
      params: { userId: empA1Id },
      body: {
        vehicle_number: "DL-01-TEMP-1234",
        vehicle_type: "motorcycle",
        make: "Honda",
        model: "Activa",
        color: "Black",
      },
    });

    assert.equal(resBm.statusCode, 201);
    assert.equal(resBm.body.data.vehicle_number, "DL01TEMP1234");
    assert.equal(resBm.body.data.vehicle_type, "motorcycle");
    vehicleA2Id = resBm.body.data.id;
    assert.ok(vehicleA2Id);
  });

  test("Scenario 6: Duplicate Plate Rejection in same organization", async () => {
    await assert.rejects(
      async () =>
        callController(addEmployeeVehicle, {
          user: orgAdminActor,
          params: { userId: empA2Id },
          body: {
            vehicle_number: "MH-12-AB-1234", // Same normalized plate as vehicleA1Id
            vehicle_type: "car",
          },
        }),
      (err) => {
        assert.equal(err.statusCode, 409);
        assert.match(err.message, /already active in your organization/i);
        return true;
      }
    );
  });

  test("Scenario 1: Employee Vehicles List - Org Admin gets paginated fleet records", async () => {
    const res = await callController(getEmployeeVehicles, {
      user: orgAdminActor,
      query: { page: "1", limit: "50" },
    });

    assert.equal(res.statusCode, 200);
    const data = res.body.data;
    assert.ok(Array.isArray(data.data));
    assert.ok(data.data.length >= 2);
    assert.equal(data.pagination.page, 1);
    assert.equal(data.pagination.limit, 50);

    const plate1 = data.data.find((v) => v.vehicle_number === "MH12AB1234");
    assert.ok(plate1);
    assert.equal(plate1.employee_name, "Raj Sharma");
    assert.equal(plate1.department_name, "Fleet Engineering");
  });

  test("Scenario 2: Employee Vehicles Search - Match by plate number or person name", async () => {
    // Search by partial plate
    const resPlate = await callController(getEmployeeVehicles, {
      user: orgAdminActor,
      query: { search: "TEMP" },
    });
    assert.equal(resPlate.statusCode, 200);
    assert.equal(resPlate.body.data.data.length, 1);
    assert.equal(resPlate.body.data.data[0].vehicle_number, "DL01TEMP1234");

    // Search by employee name
    const resName = await callController(getEmployeeVehicles, {
      user: orgAdminActor,
      query: { search: "Sharma" },
    });
    assert.equal(resName.statusCode, 200);
    assert.ok(resName.body.data.data.length >= 2);
  });

  test("Scenario 3: Branch Scoped Vehicles - Branch Manager sees only branch fleet records", async () => {
    // Branch Manager A1
    const resBm = await callController(getEmployeeVehicles, {
      user: branchMgrA1Actor,
      query: {},
    });
    assert.equal(resBm.statusCode, 200);
    assert.ok(resBm.body.data.data.length >= 2);

    // Now add a vehicle for empA2 (Branch A2) as org admin
    const resAddA2 = await callController(addEmployeeVehicle, {
      user: orgAdminActor,
      params: { userId: empA2Id },
      body: {
        vehicle_number: "DL 02 CD 5678",
        vehicle_type: "car",
      },
    });
    assert.equal(resAddA2.statusCode, 201);
    const vehicleDelhiId = resAddA2.body.data.id;

    // Branch Manager A1 should NOT see the Delhi vehicle
    const resBmCheck = await callController(getEmployeeVehicles, {
      user: branchMgrA1Actor,
      query: {},
    });
    const hasDelhi = resBmCheck.body.data.data.some((v) => v.id === vehicleDelhiId);
    assert.equal(hasDelhi, false, "Branch Manager A1 must not see vehicles from Branch A2");
  });

  test("Scenario 4: Global Header Branch Filter - Org Admin switches branch filter", async () => {
    // Org Admin filtering by branchA1Id (Mumbai Hub)
    const resA1 = await callController(getEmployeeVehicles, {
      user: orgAdminActor,
      query: { branch_id: branchA1Id },
    });
    assert.equal(resA1.statusCode, 200);
    assert.ok(resA1.body.data.data.every((v) => v.employee_name === "Raj Sharma"));

    // Org Admin filtering by branchA2Id (Delhi Hub)
    const resA2 = await callController(getEmployeeVehicles, {
      user: orgAdminActor,
      query: { branch_id: branchA2Id },
    });
    assert.equal(resA2.statusCode, 200);
    assert.ok(resA2.body.data.data.every((v) => v.employee_name === "Amit Verma"));

    // Org Admin with no branch filter sees all
    const resAll = await callController(getEmployeeVehicles, {
      user: orgAdminActor,
      query: {},
    });
    assert.equal(resAll.statusCode, 200);
    assert.ok(resAll.body.data.data.length >= 3);
  });

  test("Scenario 7: Archive Employee Vehicle - Sets is_active=false and frees registration", async () => {
    // 7a. Branch Manager A1 archives vehicleA2Id (in their branch)
    const resArchiveBm = await callController(archiveEmployeeVehicle, {
      user: branchMgrA1Actor,
      params: { vehicleId: vehicleA2Id },
    });
    assert.equal(resArchiveBm.statusCode, 200);
    assert.equal(resArchiveBm.body.data.id, vehicleA2Id);

    // Verify it is no longer listed in active fleet
    const resCheck = await callController(getEmployeeVehicles, {
      user: branchMgrA1Actor,
      query: { search: "DL01TEMP1234" },
    });
    assert.equal(resCheck.body.data.data.length, 0);

    // 7b. Re-adding the archived vehicle plate should now SUCCEED
    const resReAdd = await callController(addEmployeeVehicle, {
      user: branchMgrA1Actor,
      params: { userId: empA1Id },
      body: {
        vehicle_number: "DL-01-TEMP-1234",
        vehicle_type: "motorcycle",
      },
    });
    assert.equal(resReAdd.statusCode, 201);
  });

  test("Scenario 8: Visitor Vehicles History, Scoping & File Exports", async () => {
    // 8a. Org Admin sees all visitor vehicles
    const resAll = await callController(getVisitorVehicles, {
      user: orgAdminActor,
      query: {},
    });
    assert.equal(resAll.statusCode, 200);
    assert.equal(resAll.body.data.data.length, 2);

    // 8b. Branch Manager A1 sees only visitor vehicles at Branch A1
    const resBmA1 = await callController(getVisitorVehicles, {
      user: branchMgrA1Actor,
      query: {},
    });
    assert.equal(resBmA1.statusCode, 200);
    assert.equal(resBmA1.body.data.data.length, 1);
    assert.equal(resBmA1.body.data.data[0].vehicle_number, "MH12AA1111");

    // 8c. Export Employee Vehicles as XLSX & CSV
    const resExpXlsx = await callController(exportEmployeeVehicles, {
      user: orgAdminActor,
      query: { format: "xlsx" },
    });
    assert.equal(resExpXlsx.statusCode, 200);
    assert.ok(resExpXlsx.buffer);
    assert.match(resExpXlsx.headers["content-type"], /openxmlformats-officedocument\.spreadsheetml\.sheet/);

    const resExpCsv = await callController(exportEmployeeVehicles, {
      user: branchMgrA1Actor,
      query: { format: "csv" },
    });
    assert.equal(resExpCsv.statusCode, 200);
    assert.ok(resExpCsv.buffer);
    assert.match(resExpCsv.headers["content-type"], /text\/csv/);

    // 8d. Export Visitor Vehicles as XLSX & CSV
    const resVisXlsx = await callController(exportVisitorVehicles, {
      user: orgAdminActor,
      query: { format: "xlsx" },
    });
    assert.equal(resVisXlsx.statusCode, 200);
    assert.ok(resVisXlsx.buffer);

    const resVisCsv = await callController(exportVisitorVehicles, {
      user: branchMgrA1Actor,
      query: { format: "csv" },
    });
    assert.equal(resVisCsv.statusCode, 200);
    assert.ok(resVisCsv.buffer);
  });

  test("Security & RBAC Enforcement - Receptionist lockout & Branch boundary enforcement", async () => {
    // 1. Receptionist (staff) is rejected by branchManagerOrOrganizationAdmin middleware
    await assert.rejects(
      async () =>
        callController(branchManagerOrOrganizationAdmin, {
          user: receptionistA1Actor,
          params: { userId: empA1Id },
          body: { vehicle_number: "MH12XY9999", vehicle_type: "car" },
        }),
      (err) => {
        assert.equal(err.statusCode, 403);
        assert.match(err.message, /Branch manager or organization admin access is required/i);
        return true;
      }
    );

    // 2. Branch Manager A1 attempting to add vehicle for empA2 (Delhi branch) is rejected with 404
    await assert.rejects(
      async () =>
        callController(addEmployeeVehicle, {
          user: branchMgrA1Actor,
          params: { userId: empA2Id },
          body: { vehicle_number: "MH12XY9999", vehicle_type: "car" },
        }),
      (err) => {
        assert.equal(err.statusCode, 404);
        assert.match(err.message, /not found in this organization or branch/i);
        return true;
      }
    );

    // 3. Branch Manager A1 attempting to archive vehicle of Delhi branch employee is rejected with 404
    const [delhiVehicle] = await sql`
      SELECT id FROM "EmployeeVehicles"
      WHERE organization_id = ${orgId} AND vehicle_number = 'DL02CD5678'
    `;
    assert.ok(delhiVehicle?.id);

    await assert.rejects(
      async () =>
        callController(archiveEmployeeVehicle, {
          user: branchMgrA1Actor,
          params: { vehicleId: delhiVehicle.id },
        }),
      (err) => {
        assert.equal(err.statusCode, 404);
        assert.match(err.message, /Vehicle not found/i);
        return true;
      }
    );
  });
});
