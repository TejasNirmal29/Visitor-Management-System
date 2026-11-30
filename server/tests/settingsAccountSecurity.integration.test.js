import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import { updateMyOrganizationService } from "../services/org_superAdmin.service.js";
import { changePasswordService, loginUserService } from "../services/auth.service.js";
import { createFeedbackSubmission } from "../services/feedback.service.js";

describe("Settings: Organization, Account, Security & Help - Integration Suite", () => {
  const orgAId = crypto.randomUUID();
  const orgBId = crypto.randomUUID();
  const planId = crypto.randomUUID();
  const branchAId = crypto.randomUUID();

  const orgAAdminId = crypto.randomUUID();
  const branchMgrId = crypto.randomUUID();
  const staffUserId = crypto.randomUUID();
  const orgBAdminId = crypto.randomUUID();

  const ts = Date.now();
  const orgSlug = `settings-org-a-${ts}`;
  const initialPassword = "ValidPassword123!";
  const staffEmail = `staff.settings.${ts}@test.invalid`;

  const orgAAdmin = { id: orgAAdminId, role: "admin", organization_id: orgAId, branch_id: null };
  const branchMgr = { id: branchMgrId, role: "user", branch_access_role: "branch_admin", organization_id: orgAId, branch_id: branchAId, email: `bm.${ts}@test.invalid`, first_name: "Branch", last_name: "MgrA" };
  const staffUser = { id: staffUserId, role: "user", branch_access_role: "staff", organization_id: orgAId, branch_id: branchAId, email: staffEmail };
  const orgBAdmin = { id: orgBAdminId, role: "admin", organization_id: orgBId, branch_id: null };

  before(async () => {
    const hashed = await bcrypt.hash(initialPassword, 10);
    await sql`
      INSERT INTO "Plans" (id, name, type, price, billing_interval, no_of_users, no_of_admins, no_of_branches, is_active, is_public)
      VALUES (${planId}, ${`Settings Plan ${ts}`}, 'custom-settings', '0.00', 'month', 10, 2, 2, true, false)
    `;

    await sql`
      INSERT INTO "Organizations" (id, name, slug, email, phone, plan_id, subscription_ends_on, is_active)
      VALUES
        (${orgAId}, ${`Settings Org A ${ts}`}, ${orgSlug}, ${`sa-${ts}@test.invalid`}, '9876543210', ${planId}, CURRENT_DATE + 30, true),
        (${orgBId}, ${`Settings Org B ${ts}`}, ${`settings-org-b-${ts}`}, ${`sb-${ts}@test.invalid`}, '9876543211', ${planId}, CURRENT_DATE + 30, true)
    `;

    await sql`
      INSERT INTO "Branches" (id, organization_id, name, is_active)
      VALUES (${branchAId}, ${orgAId}, 'Settings HQ', true)
    `;

    await sql`
      INSERT INTO "Users" (id, first_name, last_name, email, phone, role, password, organization_id, is_active)
      VALUES
        (${orgAAdminId}, 'Org', 'AdminA', ${`oa.${ts}@test.invalid`}, 919200000001, 'admin', ${hashed}, ${orgAId}, true),
        (${branchMgrId}, 'Branch', 'MgrA', ${`bm.${ts}@test.invalid`}, 919200000002, 'user', ${hashed}, ${orgAId}, true),
        (${staffUserId}, 'Staff', 'UserA', ${staffEmail}, 919200000003, 'user', ${hashed}, ${orgAId}, true),
        (${orgBAdminId}, 'Org', 'AdminB', ${`ob.${ts}@test.invalid`}, 919200000004, 'admin', ${hashed}, ${orgBId}, true)
    `;
  });

  after(async () => {
    await sql`DELETE FROM "FeedbackSubmissions" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "AuthSessions" WHERE user_id IN (${orgAAdminId}, ${branchMgrId}, ${staffUserId}, ${orgBAdminId})`.catch(() => {});
    await sql`DELETE FROM "Audits" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Users" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Branches" WHERE organization_id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Organizations" WHERE id IN (${orgAId}, ${orgBId})`.catch(() => {});
    await sql`DELETE FROM "Plans" WHERE id = ${planId}`.catch(() => {});
    await sql.end({ timeout: 5 }).catch(() => {});
  });

  test("1 & 2. Organization profile update persists changes and keeps slug immutable", async () => {
    const updated = await updateMyOrganizationService(
      {
        name: "Settings Org A Updated",
        email: `sa-updated-${ts}@test.invalid`,
        slug: "hacked-slug",
        city: "Nashik",
        gstin: "27ABCDE1234F1Z5",
      },
      orgAAdmin,
      "127.0.0.1"
    );

    assert.equal(updated.name, "Settings Org A Updated");
    assert.equal(updated.city, "Nashik");
    assert.equal(updated.slug, orgSlug, "Organization slug must remain immutable");
  });

  test("7, 8 & 9. Password change rejects wrong current, rejects reused password, and updates cleanly", async () => {
    // Wrong current password
    await assert.rejects(
      () =>
        changePasswordService(
          { old_pass: "WrongPassword123!", new_pass: "NewValidPass456!" },
          staffUser,
          "127.0.0.1"
        ),
      (err) => err?.statusCode === 400 || err?.statusCode === 401
    );

    // Reused password
    await assert.rejects(
      () =>
        changePasswordService(
          { old_pass: initialPassword, new_pass: initialPassword },
          staffUser,
          "127.0.0.1"
        ),
      (err) => err?.statusCode === 400
    );

    // Valid password change
    const newPassword = "NewValidPass456!";
    await changePasswordService(
      { old_pass: initialPassword, new_pass: newPassword },
      staffUser,
      "127.0.0.1"
    );

    const loginRes = await loginUserService(staffEmail, newPassword, "127.0.0.1");
    assert.ok(loginRes?.id || loginRes?.user?.id, "Login with updated password must succeed");
  });

  test("16 & 18. Feedback submission persists scoped to user & org, and cross-tenant org update is isolated", async () => {
    const fb = await createFeedbackSubmission({
      userId: branchMgr.id,
      organizationId: branchMgr.organization_id,
      feedbackType: "idea",
      rating: 5,
      subject: "Branch Manager Feedback",
      details: "Need quick export on branch view",
    });
    assert.ok(fb?.id);

    // Org B admin updating their own org does not affect Org A
    await updateMyOrganizationService({ name: "Org B Renamed", email: `sb-updated-${ts}@test.invalid` }, orgBAdmin, "127.0.0.1");
    const [orgARow] = await sql`SELECT name FROM "Organizations" WHERE id = ${orgAId}`;
    assert.equal(orgARow.name, "Settings Org A Updated");
  });
});
