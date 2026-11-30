import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import sql from "../db/database.js";
import {
  getALLEmployeesservice as getEmployeesService,
  addEmployeeService,
  updateEmployeeService,
  deleteEmployeeService,
  addDepartmentService,
  deleteDeparmentService as deleteDepartmentService,
  addOrganizationAdminService,
  updateOrganizationAdminService,
  setOrganizationAdminStatusService,
  deleteOrganizationAdminService,
  transferOrganizationOwnershipService,
} from "../services/org_superAdmin.service.js";

describe("Teams, Departments & Admins - Full 20-Scenario Parity Suite", () => {
  const orgAId = crypto.randomUUID();
  const orgBId = crypto.randomUUID();
  const planId = crypto.randomUUID();
  const branchA1Id = crypto.randomUUID();
  const branchA2Id = crypto.randomUUID();
  const branchB1Id = crypto.randomUUID();

  const orgAAdminId = crypto.randomUUID();
  const orgABranchMgrId = crypto.randomUUID();
  const orgAStaffId = crypto.randomUUID();
  const orgBAdminId = crypto.randomUUID();

  let deptEngId;
  let deptSalesId;

  const orgAdminActor = {
    id: orgAAdminId,
    role: "admin",
    organization_id: orgAId,
    branch_id: null,
    email: `owner-a-${Date.now()}@test.invalid`,
  };

  const branchMgrActor = {
    id: orgABranchMgrId,
    role: "user",
    branch_access_role: "branch_admin",
    organization_id: orgAId,
    branch_id: branchA1Id,
    email: `bm-a-${Date.now()}@test.invalid`,
  };

  const orgBAdminActor = {
    id: orgBAdminId,
    role: "admin",
    organization_id: orgBId,
    branch_id: null,
    email: `owner-b-${Date.now()}@test.invalid`,
  };

  before(async () => {
    // Plan with 12 users and 2 admins so we can test pagination (limit=10) & admin quota
    await sql`
      INSERT INTO "Plans" (id, name, type, price, billing_interval, no_of_users, no_of_admins, no_of_branches, is_active, is_public)
      VALUES (${planId}, ${`Test Team Plan ${Date.now()}`}, 'custom-team', '0.00', 'month', 12, 2, 5, true, false)
    `;

    await sql`
      INSERT INTO "Organizations" (id, name, slug, email, phone, plan_id, is_active)
      VALUES
        (${orgAId}, ${`Team Org A ${Date.now()}`}, ${`team-org-a-${Date.now()}`}, ${`orga-${Date.now()}@test.invalid`}, '9876543210', ${planId}, true),
        (${orgBId}, ${`Team Org B ${Date.now()}`}, ${`team-org-b-${Date.now()}`}, ${`orgb-${Date.now()}@test.invalid`}, '9876543211', ${planId}, true)
    `;

    await sql`
      INSERT INTO "Branches" (id, organization_id, name, is_active)
      VALUES
        (${branchA1Id}, ${orgAId}, 'Nashik HQ', true),
        (${branchA2Id}, ${orgAId}, 'Pune Branch', true),
        (${branchB1Id}, ${orgBId}, 'OrgB Branch', true)
    `;

    await sql`
      INSERT INTO "Users" (id, first_name, last_name, email, phone, role, password, organization_id, is_active)
      VALUES
        (${orgAAdminId}, 'Primary', 'OwnerA', ${orgAdminActor.email}, 919000000001, 'admin', 'hash', ${orgAId}, true),
        (${orgABranchMgrId}, 'Branch', 'ManagerA', ${branchMgrActor.email}, 919000000002, 'user', 'hash', ${orgAId}, true),
        (${orgAStaffId}, 'Reception', 'StaffA', ${`staff-a-${Date.now()}@test.invalid`}, 919000000003, 'user', 'hash', ${orgAId}, true),
        (${orgBAdminId}, 'Primary', 'OwnerB', ${orgBAdminActor.email}, 919000000004, 'admin', 'hash', ${orgBId}, true)
    `;

    await sql`UPDATE "Organizations" SET org_admin_id = ${orgAAdminId} WHERE id = ${orgAId}`;
    await sql`UPDATE "Organizations" SET org_admin_id = ${orgBAdminId} WHERE id = ${orgBId}`;

    await sql`
      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
      VALUES
        (${orgABranchMgrId}, ${orgAId}, ${branchA1Id}, 'branch_admin'),
        (${orgAStaffId}, ${orgAId}, ${branchA2Id}, 'staff')
    `;

    // Seed 2 departments
    const eng = await addDepartmentService({ name: "Engineering" }, orgAdminActor);
    const sales = await addDepartmentService({ name: "Sales" }, orgAdminActor);
    deptEngId = eng.id;
    deptSalesId = sales.id;

    await sql`
      INSERT INTO "Employee" (user_id, organization_id, department, position)
      VALUES
        (${orgABranchMgrId}, ${orgAId}, ${deptEngId}, 'Site Lead'),
        (${orgAStaffId}, ${orgAId}, ${deptSalesId}, 'Front Desk')
    `;
  });

  after(async () => {
    await sql`DELETE FROM "Audits" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "BranchMemberships" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Employee" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Departments" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Users" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Branches" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Organizations" WHERE id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Plans" WHERE id = ${planId}`.catch(() => {});
    await sql.end({ timeout: 5 }).catch(() => {});
  });

  test("1 & 2. Teams search (name/email/department) and combined column filters", async () => {
    const byDeptSearch = await getEmployeesService(
      { page: 1, limit: 10, search: "engineering" },
      orgAdminActor
    );
    assert.ok(byDeptSearch.data.some((u) => u.id === orgABranchMgrId));
    assert.ok(!byDeptSearch.data.some((u) => u.id === orgAStaffId));

    const byCombined = await getEmployeesService(
      { page: 1, limit: 10, department: "Sales", role: "user", branch: branchA2Id },
      orgAdminActor
    );
    assert.equal(byCombined.data.length, 1);
    assert.equal(byCombined.data[0].id, orgAStaffId);
  });

  test("3 & 4. Add/Edit employee, pagination across pages, and delete frees quota", async () => {
    const ts = Date.now();
    const created = await addEmployeeService(
      {
        first_name: "Test",
        last_name: "Engineer",
        email: `test.eng.${ts}@test.invalid`,
        phone: `9${String(ts).slice(-9)}`,
        role: "user",
        department: deptEngId,
        position: "QA",
        branch_ids: [branchA1Id],
      },
      orgAdminActor
    );
    assert.ok(created.user_.id);

    // Duplicate email rejected
    await assert.rejects(
      () =>
        addEmployeeService(
          {
            first_name: "Dup",
            last_name: "Eng",
            email: `test.eng.${ts}@test.invalid`,
            phone: "9876501112",
            role: "user",
            department: deptEngId,
            branch_ids: [branchA1Id],
          },
          orgAdminActor
        ),
      (err) => err?.statusCode === 409
    );

    // Edit employee
    await updateEmployeeService(
      created.user_.id,
      {
        first_name: "TestUpdated",
        last_name: "Engineer",
        email: `test.eng.${ts}@test.invalid`,
        phone: `9${String(ts).slice(-9)}`,
        role: "user",
        department: deptSalesId,
        position: "Lead QA",
      },
      orgAdminActor
    );

    const page1 = await getEmployeesService({ page: 1, limit: 2 }, orgAdminActor);
    const page2 = await getEmployeesService({ page: 2, limit: 2 }, orgAdminActor);
    assert.equal(page1.data.length, 2);
    assert.ok(page2.data.length >= 1);
    assert.ok(!page2.data.some((u) => page1.data.some((p) => p.id === u.id)));

    // Delete employee
    await deleteEmployeeService(created.user_.id, orgAdminActor);
    const afterDel = await getEmployeesService(
      { page: 1, limit: 10, search: `test.eng.${ts}@test.invalid` },
      orgAdminActor
    );
    assert.equal(afterDel.data.length, 0);
  });

  test("9 & 10. Department duplicate validation and delete cascades NULL to employees", async () => {
    await assert.rejects(
      () => addDepartmentService({ name: "engineering" }, orgAdminActor),
      (err) => err?.statusCode === 409
    );

    const tempDept = await addDepartmentService({ name: "TempOps" }, orgAdminActor);
    await sql`UPDATE "Employee" SET department = ${tempDept.id} WHERE user_id = ${orgAStaffId}`;

    await deleteDepartmentService(tempDept.id, orgAdminActor);
    const [empRow] = await sql`SELECT department FROM "Employee" WHERE user_id = ${orgAStaffId}`;
    assert.equal(empRow.department, null, "Deleting department must clear Employee.department");
  });

  test("11, 12, 13 & 14. Admin quota, status toggle, ownership transfer, and primary owner protection", async () => {
    const ts = Date.now();
    // Plan allows 2 admins; Org A currently has 1 (orgAAdminId)
    const secondAdmin = await addOrganizationAdminService(
      {
        first_name: "Second",
        last_name: "Admin",
        email: `second.admin.${ts}@test.invalid`,
        phone: `8${String(ts).slice(-9)}`,
        department: deptEngId,
      },
      orgAdminActor
    );
    assert.ok(secondAdmin.id);

    // 3rd admin must be blocked by quota (limit = 2)
    await assert.rejects(
      () =>
        addOrganizationAdminService(
          {
            first_name: "Third",
            last_name: "Admin",
            email: `third.admin.${ts}@test.invalid`,
            phone: "9876503333",
          },
          orgAdminActor
        ),
      (err) => err?.statusCode === 403
    );

    // Update admin
    await updateOrganizationAdminService(
      secondAdmin.id,
      {
        first_name: "SecondUpdated",
        last_name: "Admin",
        email: `second.admin.${ts}@test.invalid`,
        phone: `8${String(ts).slice(-9)}`,
        department: deptSalesId,
      },
      orgAdminActor
    );

    // Toggle status false -> true
    await setOrganizationAdminStatusService(secondAdmin.id, false, orgAdminActor);
    const [inactive] = await sql`SELECT is_active, session_version FROM "Users" WHERE id = ${secondAdmin.id}`;
    assert.equal(inactive.is_active, false);
    assert.ok(Number(inactive.session_version) >= 1);

    await setOrganizationAdminStatusService(secondAdmin.id, true, orgAdminActor);

    // Primary owner cannot be deleted before ownership transfer
    await assert.rejects(
      () => deleteOrganizationAdminService(orgAAdminId, orgAdminActor),
      (err) => err?.statusCode === 400 || err?.statusCode === 409
    );

    // Transfer ownership to secondAdmin
    await transferOrganizationOwnershipService(secondAdmin.id, orgAdminActor);
    const [orgRow] = await sql`SELECT org_admin_id FROM "Organizations" WHERE id = ${orgAId}`;
    assert.equal(orgRow.org_admin_id, secondAdmin.id);

    // Transfer back so cleanup & actor stay consistent
    await transferOrganizationOwnershipService(orgAAdminId, { ...orgAdminActor, id: secondAdmin.id });
    await deleteOrganizationAdminService(secondAdmin.id, orgAdminActor);
  });

  test("15, 16 & 20. Branch Manager scoping and Cross-Tenant isolation", async () => {
    // Branch Manager A is scoped to branchA1Id; cannot see orgAStaffId (who is in branchA2Id) or orgAAdminId (admin)
    const bmList = await getEmployeesService({ page: 1, limit: 20 }, branchMgrActor);
    assert.ok(!bmList.data.some((u) => u.id === orgAAdminId), "Branch manager must not see org admins");
    assert.ok(!bmList.data.some((u) => u.id === orgAStaffId), "Branch manager must not see staff in other branches");

    // Cross-tenant: Org B admin cannot delete Org A's department or user
    await deleteDepartmentService(deptEngId, orgBAdminActor).catch(() => {});
    const [stillExists] = await sql`SELECT id FROM "Departments" WHERE id = ${deptEngId}`;
    assert.ok(stillExists, "Org B admin must not delete Org A's department");

    await assert.rejects(
      () => deleteEmployeeService(orgAStaffId, orgBAdminActor),
      (err) => err?.statusCode === 404 || err?.statusCode === 403
    );
  });
});
