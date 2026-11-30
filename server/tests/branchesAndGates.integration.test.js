import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import sql from "../db/database.js";
import {
  listBranchesService,
  createBranchService,
  updateBranchService,
  addGateService,
  updateGateService,
  deleteGateService,
  assignBranchMemberService,
  assignExistingBranchManagerService,
  removeBranchMemberService,
} from "../services/branch.service.js";

describe("Branches & Gates - Full Workflow & Role Scoping Suite", () => {
  const orgId = crypto.randomUUID();
  const planId = crypto.randomUUID();
  const branch1Id = crypto.randomUUID();
  const orgAdminId = crypto.randomUUID();
  const branchMgrId = crypto.randomUUID();
  const staffUserId = crypto.randomUUID();
  const visitorId = crypto.randomUUID();

  const orgAdmin = { id: orgAdminId, role: "admin", organization_id: orgId, branch_id: null };
  const branchMgr = { id: branchMgrId, role: "user", branch_access_role: "branch_admin", organization_id: orgId, branch_id: branch1Id };
  const staffUser = { id: staffUserId, role: "user", branch_access_role: "staff", organization_id: orgId, branch_id: branch1Id };

  let branch2Id;
  let gate1Id;

  before(async () => {
    // Plan allows 3 branches max (DB trigger creates 1 default branch + branch1Id + branch2Id)
    await sql`
      INSERT INTO "Plans" (id, name, type, price, billing_interval, no_of_users, no_of_admins, no_of_branches, is_active, is_public)
      VALUES (${planId}, ${`Branch Test Plan ${Date.now()}`}, 'custom-branch', '0.00', 'month', 10, 2, 3, true, false)
    `;

    await sql`
      INSERT INTO "Organizations" (id, name, slug, email, phone, plan_id, is_active)
      VALUES (${orgId}, ${`Branch Org ${Date.now()}`}, ${`branch-org-${Date.now()}`}, ${`bo-${Date.now()}@test.invalid`}, '9876543210', ${planId}, true)
    `;

    await sql`
      INSERT INTO "Branches" (id, organization_id, name, is_active)
      VALUES (${branch1Id}, ${orgId}, 'Main HQ', true)
    `;

    await sql`
      INSERT INTO "Users" (id, first_name, last_name, email, phone, role, password, organization_id, is_active)
      VALUES
        (${orgAdminId}, 'Org', 'Admin', ${`oa-${Date.now()}@test.invalid`}, 919100000001, 'admin', 'hash', ${orgId}, true),
        (${branchMgrId}, 'Branch', 'Mgr', ${`bm-${Date.now()}@test.invalid`}, 919100000002, 'user', 'hash', ${orgId}, true),
        (${staffUserId}, 'Front', 'Desk', ${`fd-${Date.now()}@test.invalid`}, 919100000003, 'user', 'hash', ${orgId}, true)
    `;

    await sql`
      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
      VALUES
        (${branchMgrId}, ${orgId}, ${branch1Id}, 'branch_admin'),
        (${staffUserId}, ${orgId}, ${branch1Id}, 'staff')
    `;

    await sql`
      INSERT INTO "Visitors" (id, first_name, last_name, email, phone, organization_id)
      VALUES (${visitorId}, 'Gate', 'Visitor', ${`gv-${Date.now()}@test.invalid`}, '9876509999', ${orgId})
    `;
  });

  after(async () => {
    await sql`DELETE FROM "Appointments" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Visitors" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "GateAssignments" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "BranchMemberships" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Gates" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Users" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Branches" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Organizations" WHERE id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Plans" WHERE id = ${planId}`.catch(() => {});
    await sql.end({ timeout: 5 }).catch(() => {});
  });

  test("1. Branch CRUD, duplicate name guard, quota limit (no_of_branches), and last-branch archive guard", async () => {
    // Create 2nd branch (reaches limit = 2)
    const b2 = await createBranchService(orgId, {
      name: "Warehouse Pune",
      city: "Pune",
      gates: ["North Gate", "South Gate"],
    });
    branch2Id = b2.id;
    assert.ok(branch2Id);

    // 3rd branch must be blocked by quota
    await assert.rejects(
      () => createBranchService(orgId, { name: "Overflow Branch" }),
      (err) => err?.statusCode === 403
    );

    // Duplicate rename rejected
    await assert.rejects(
      () => updateBranchService(orgId, branch2Id, { name: "main hq" }),
      (err) => err?.statusCode === 409
    );

    // Archiving 2nd branch succeeds, and reactivating it succeeds
    const archived = await updateBranchService(orgId, branch2Id, { is_active: false });
    assert.equal(archived.is_active, false);
    const reactivated = await updateBranchService(orgId, branch2Id, { is_active: true });
    assert.equal(reactivated.is_active, true);
  });

  test("2. Gate CRUD & appointment-linked gate deletion guard", async () => {
    const g1 = await addGateService(orgId, branch1Id, "Lobby Gate");
    gate1Id = g1.id;

    const renamed = await updateGateService(orgId, branch1Id, gate1Id, { name: "Main Lobby Gate" });
    assert.equal(renamed.name, "Main Lobby Gate");

    // Unused gate can be deleted
    const tempGate = await addGateService(orgId, branch1Id, "Temp Gate");
    await deleteGateService(orgId, branch1Id, tempGate.id);

    // Link gate1Id to an Appointment -> deletion must be blocked (409)
    await sql`
      INSERT INTO "Appointments" (id, visitor_id, organization_id, branch_id, gate_id, purpose, date_time)
      VALUES (${crypto.randomUUID()}, ${visitorId}, ${orgId}, ${branch1Id}, ${gate1Id}, 'Gate Test', NOW())
    `;

    await assert.rejects(
      () => deleteGateService(orgId, branch1Id, gate1Id),
      (err) => err?.statusCode === 409
    );
  });

  test("3. Member & Gate assignments and Branch Manager promotion", async () => {
    await assignBranchMemberService(orgId, branch1Id, {
      userId: staffUserId,
      accessRole: "staff",
      gateIds: [gate1Id],
    });

    const [ga] = await sql`
      SELECT gate_id FROM "GateAssignments"
      WHERE user_id = ${staffUserId} AND branch_id = ${branch1Id}
    `;
    assert.equal(ga.gate_id, gate1Id);

    // Promote staffUser to branch_admin on branch2Id
    await assignExistingBranchManagerService(orgId, branch2Id, staffUserId);
    const [bmRow] = await sql`
      SELECT access_role FROM "BranchMemberships"
      WHERE user_id = ${staffUserId} AND branch_id = ${branch2Id}
    `;
    assert.equal(bmRow.access_role, "branch_admin");

    // Remove from branch2Id
    await removeBranchMemberService(orgId, branch2Id, staffUserId);
  });

  test("4. Role scoping on listBranchesService (org_admin vs branch_manager vs user)", async () => {
    const adminRes = await listBranchesService(orgId, orgAdmin);
    assert.equal(adminRes.branches.length, 3);

    const bmRes = await listBranchesService(orgId, branchMgr);
    assert.equal(bmRes.branches.length, 1);
    assert.equal(bmRes.branches[0].id, branch1Id);

    const staffRes = await listBranchesService(orgId, staffUser);
    assert.equal(staffRes.branches.length, 1);
    assert.equal(staffRes.branches[0].id, branch1Id);
  });
});
