import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import sql from "../db/database.js";
import { analyticsHederDataService, analyticsGraphnService } from "../services/analytics.service.js";
import { getAppointmentsService } from "../services/appointmentService.js";

describe("Global Branch Scoping - Analytics & Appointments Integration Suite", () => {
  const orgId = crypto.randomUUID();
  const branchAId = crypto.randomUUID();
  const branchBId = crypto.randomUUID();
  const adminUserId = crypto.randomUUID();
  const receptionistAId = crypto.randomUUID();
  const visitorAId = crypto.randomUUID();
  const visitorBId = crypto.randomUUID();

  const adminUser = {
    id: adminUserId,
    role: "admin",
    organization_id: orgId,
    branch_id: null,
  };

  const receptionistA = {
    id: receptionistAId,
    role: "user",
    organization_id: orgId,
    branch_id: branchAId,
  };

  before(async () => {
    const [plan] = await sql`SELECT id FROM "Plans" WHERE is_active = true LIMIT 1`;
    assert.ok(plan?.id, "At least one active plan must exist");

    await sql`
      INSERT INTO "Organizations" (id, name, slug, email, phone, plan_id, is_active)
      VALUES (${orgId}, ${`Branch Scope Org ${Date.now()}`}, ${`branch-scope-${Date.now()}`}, ${`bs-${Date.now()}@example.com`}, '9876543210', ${plan.id}, true)
    `;

    await sql`
      INSERT INTO "Branches" (id, organization_id, name, is_active)
      VALUES
        (${branchAId}, ${orgId}, 'Nashik Warehouse', true),
        (${branchBId}, ${orgId}, 'Pune Office', true)
    `;

    await sql`
      INSERT INTO "Users" (id, first_name, last_name, email, password, role, organization_id, is_active)
      VALUES
        (${adminUserId}, 'Org', 'Admin', ${`admin-${Date.now()}@example.com`}, 'hash', 'admin', ${orgId}, true),
        (${receptionistAId}, 'Rec', 'Nashik', ${`rec-${Date.now()}@example.com`}, 'hash', 'user', ${orgId}, true)
    `;

    await sql`
      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
      VALUES (${receptionistAId}, ${orgId}, ${branchAId}, 'staff')
    `;

    await sql`
      INSERT INTO "Visitors" (id, first_name, last_name, email, phone, organization_id)
      VALUES
        (${visitorAId}, 'Visitor', 'Nashik', ${`va-${Date.now()}@example.com`}, '9876500001', ${orgId}),
        (${visitorBId}, 'Visitor', 'Pune', ${`vb-${Date.now()}@example.com`}, '9876500002', ${orgId})
    `;

    // 2 appointments in Branch A (Nashik Warehouse), 1 appointment in Branch B (Pune Office)
    await sql`
      INSERT INTO "Appointments" (
        id, visitor_id, organization_id, branch_id, purpose, date_time,
        is_preschedule, is_approve, is_rejected, visitor_category
      ) VALUES
        (${crypto.randomUUID()}, ${visitorAId}, ${orgId}, ${branchAId}, 'Delivery A1', NOW(), false, true, false, 'vendor'),
        (${crypto.randomUUID()}, ${visitorAId}, ${orgId}, ${branchAId}, 'Meeting A2', NOW(), false, true, false, 'guest'),
        (${crypto.randomUUID()}, ${visitorBId}, ${orgId}, ${branchBId}, 'Audit B1', NOW(), false, true, false, 'auditor')
    `;
  });

  after(async () => {
    await sql`DELETE FROM "Appointments" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Visitors" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "BranchMemberships" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Users" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Branches" WHERE organization_id = ${orgId}`.catch(() => {});
    await sql`DELETE FROM "Organizations" WHERE id = ${orgId}`.catch(() => {});
    await sql.end({ timeout: 5 }).catch(() => {});
  });

  test("1. Org Admin Analytics Header returns aggregate when branch_id is omitted and scopes strictly when branch_id is passed", async () => {
    const all = await analyticsHederDataService(adminUser, null);
    assert.equal(all.total_appointments, 3);

    const onlyA = await analyticsHederDataService(adminUser, branchAId);
    assert.equal(onlyA.total_appointments, 2);

    const onlyB = await analyticsHederDataService(adminUser, branchBId);
    assert.equal(onlyB.total_appointments, 1);
  });

  test("2. Org Admin Analytics Graph & Category Distribution scope cleanly to selected branch", async () => {
    const allGraph = await analyticsGraphnService({ last_15_days: true }, adminUser);
    const totalAll = allGraph.category_distribution.reduce((s, r) => s + r.count, 0);
    assert.equal(totalAll, 3);

    const graphA = await analyticsGraphnService({ last_15_days: true, branch_id: branchAId }, adminUser);
    const totalA = graphA.category_distribution.reduce((s, r) => s + r.count, 0);
    assert.equal(totalA, 2);
    assert.ok(graphA.category_distribution.some((c) => c.category === "vendor" && c.count === 1));
    assert.ok(!graphA.category_distribution.some((c) => c.category === "auditor"));

    const graphB = await analyticsGraphnService({ last_15_days: true, branch_id: branchBId }, adminUser);
    assert.equal(graphB.category_distribution.length, 1);
    assert.equal(graphB.category_distribution[0].category, "auditor");
  });

  test("3. Org Admin Appointments list filters by branch_id when provided", async () => {
    const allAppts = await getAppointmentsService({ type: "walkin", page: 1, limit: 10 }, adminUser);
    assert.equal(allAppts.data.length, 3);

    const apptsA = await getAppointmentsService({ type: "walkin", page: 1, limit: 10, branch_id: branchAId }, adminUser);
    assert.equal(apptsA.data.length, 2);
    assert.ok(apptsA.data.every((a) => a.branch_id === branchAId));

    const apptsB = await getAppointmentsService({ type: "walkin", page: 1, limit: 10, branch_id: branchBId }, adminUser);
    assert.equal(apptsB.data.length, 1);
    assert.equal(apptsB.data[0].branch_id, branchBId);
  });

  test("4. Receptionist remains strictly locked to assigned branch even if another branch_id is passed", async () => {
    // Receptionist A belongs only to Branch A; passing Branch B must NOT expose Branch B data
    const recAppts = await getAppointmentsService({ type: "walkin", page: 1, limit: 10, branch_id: branchBId }, receptionistA);
    assert.equal(recAppts.data.length, 2);
    assert.ok(recAppts.data.every((a) => a.branch_id === branchAId));

    const recHeader = await analyticsHederDataService(receptionistA, branchBId);
    assert.equal(recHeader.total_appointments, 2);
  });
});
