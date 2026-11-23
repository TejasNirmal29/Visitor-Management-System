import test from "node:test";
import assert from "node:assert/strict";
import sql from "../db/database.js";
import { addOrganizationService, updateOrganizationService, getOrganizationsService } from "../services/superAdmin.service.js";
import { getMeService } from "../services/auth.service.js";

test("Plan assignment & override: zero rupee default & admin override", async (t) => {
  const timestamp = Date.now();
  let createdOrgId = null;
  let testZeroPlanId = null;
  let testPaidPlanId = null;

  t.after(async () => {
    if (createdOrgId) {
      await sql`DELETE FROM "RecoveryOtps" WHERE user_id IN (SELECT id FROM "Users" WHERE organization_id = ${createdOrgId})`.catch(() => {});
      await sql`DELETE FROM "PendingOrganizationSignups" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "OrganizationSubscriptions" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "Gates" WHERE branch_id IN (SELECT id FROM "Branches" WHERE organization_id = ${createdOrgId})`.catch(() => {});
      await sql`DELETE FROM "BranchMemberships" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "Branches" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "Users" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "Organizations" WHERE id = ${createdOrgId}`.catch(() => {});
    }
    if (testZeroPlanId) {
      await sql`DELETE FROM "Plans" WHERE id = ${testZeroPlanId}`.catch(() => {});
    }
    if (testPaidPlanId) {
      await sql`DELETE FROM "Plans" WHERE id = ${testPaidPlanId}`.catch(() => {});
    }
    await sql.end({ timeout: 5 }).catch(() => {});
  });

  // Create temporary ₹0 plan
  const [zeroPlan] = await sql`
    INSERT INTO "Plans" (
      name, type, price, billing_interval, trial_days, is_public, is_active, features
    ) VALUES (
      'Zero Custom Test', 'custom-zero', '0.00', 'month', 0, false, true, '{"walk_in_check_in": true}'::jsonb
    ) RETURNING id
  `;
  testZeroPlanId = zeroPlan.id;

  // Create temporary paid plan
  const [paidPlan] = await sql`
    INSERT INTO "Plans" (
      name, type, price, billing_interval, trial_days, is_public, is_active, features
    ) VALUES (
      'Paid Override Test', 'custom-paid', '1999.00', 'month', 0, false, true, '{"walk_in_check_in": true, "audit_logs": true}'::jsonb
    ) RETURNING id
  `;
  testPaidPlanId = paidPlan.id;

  // Test 1: addOrganizationService with ₹0 plan and NO subscriptionEndsOn defaults to 1 year ahead
  const created = await addOrganizationService({
    name: `Test Zero Org ${timestamp}`,
    slug: `test-zero-${timestamp}`,
    phone: "9876543210",
    email: `zero.${timestamp}@test.org`,
    planId: testZeroPlanId,
    admin_first_name: "Zero",
    admin_last_name: "Admin",
    admin_email: `zero.admin.${timestamp}@test.org`,
    admin_phone: "9876543210",
    admin_password: "ValidPassword123!",
  });
  createdOrgId = created.organization.id;

  const [orgRecord] = await sql`
    SELECT subscription_ends_on, (subscription_ends_on >= CURRENT_DATE + 300) AS is_one_year_ahead
    FROM "Organizations" WHERE id = ${createdOrgId}
  `;
  assert.ok(orgRecord);
  assert.equal(orgRecord.is_one_year_ahead, true);

  // Verify custom ₹0 plan status is 'active' and NOT 'trial'
  const orgDetails = await getOrganizationsService(createdOrgId);
  assert.equal(orgDetails.subscription_status, 'active');

  const [adminDetails] = await getMeService(created.org_admin.id);
  assert.equal(adminDetails.is_trial, false);
  assert.equal(adminDetails.trial_days_remaining, null);

  // Test 2: Standard plan update without forceOverride fails with 409 because current period is active
  await assert.rejects(
    async () => {
      await updateOrganizationService({ planId: testPaidPlanId }, createdOrgId);
    },
    (err) => err?.statusCode === 409,
  );

  // Test 3: Plan update with force_plan_override: true succeeds and switches plan
  const updated = await updateOrganizationService(
    { planId: testPaidPlanId, force_plan_override: true },
    createdOrgId,
  );
  assert.equal(updated.plan_id, testPaidPlanId);
});
