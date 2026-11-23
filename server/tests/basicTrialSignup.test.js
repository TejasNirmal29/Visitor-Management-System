import test from "node:test";
import assert from "node:assert/strict";
import sql from "../db/database.js";
import { startOrganizationTrial } from "../services/saasSignup.service.js";
import { loginUserService } from "../services/auth.service.js";

test("startOrganizationTrial defaults to 30-day Basic plan and tracks is_first_login", async (t) => {
  const timestamp = Date.now();
  const testOrgSlug = `test-trial-basic-${timestamp}`;
  const testAdminEmail = `trial.admin.${timestamp}@test-basic.org`;
  const testPassword = "BasicTrialPassword123!";

  let createdOrgId = null;
  let createdUserId = null;

  t.after(async () => {
    if (createdOrgId) {
      await sql`DELETE FROM "RecoveryOtps" WHERE user_id = ${createdUserId}`.catch(() => {});
      await sql`DELETE FROM "PendingOrganizationSignups" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "Gates" WHERE branch_id IN (SELECT id FROM "Branches" WHERE organization_id = ${createdOrgId})`.catch(() => {});
      await sql`DELETE FROM "BranchMemberships" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "Branches" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "Users" WHERE organization_id = ${createdOrgId}`.catch(() => {});
      await sql`DELETE FROM "Organizations" WHERE id = ${createdOrgId}`.catch(() => {});
    }
    await sql.end({ timeout: 5 }).catch(() => {});
  });

  // 1. Call startOrganizationTrial without planId or tier
  const result = await startOrganizationTrial({
    name: `Test Basic Trial Org ${timestamp}`,
    slug: testOrgSlug,
    email: `org.${timestamp}@test-basic.org`,
    phone: "9876543210",
    country: "India",
    admin_first_name: "Basic",
    admin_last_name: "Admin",
    admin_email: testAdminEmail,
    admin_phone: "9876543210",
    admin_password: testPassword,
  });

  createdOrgId = result.organization_id;

  assert.equal(result.plan_name, "Basic");
  assert.equal(result.admin_email, testAdminEmail);
  assert.ok(result.trial_ends_on);

  // Verify Organization record in DB
  const [orgRecord] = await sql`
    SELECT o.id, o.name, o.plan_id, o.subscription_ends_on, p.name AS plan_name, p.type AS plan_type
    FROM "Organizations" o
    JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${createdOrgId}
  `;
  assert.ok(orgRecord);
  assert.equal(orgRecord.plan_type.toLowerCase(), "basic");

  // Verify created user
  const [userRecord] = await sql`
    SELECT id, email, role, last_login
    FROM "Users"
    WHERE email = ${testAdminEmail}
  `;
  assert.ok(userRecord);
  createdUserId = userRecord.id;
  assert.equal(userRecord.role, "admin");
  assert.equal(userRecord.last_login, null);

  // 2. First login
  const firstLoginResult = await loginUserService(testAdminEmail, testPassword, "127.0.0.1");
  assert.equal(firstLoginResult.is_first_login, true);

  // 3. Second login
  const secondLoginResult = await loginUserService(testAdminEmail, testPassword, "127.0.0.1");
  assert.equal(secondLoginResult.is_first_login, false);
});
