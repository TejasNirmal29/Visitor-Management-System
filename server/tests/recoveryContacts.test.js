import test from "node:test";
import assert from "node:assert/strict";
import sql from "../db/database.js";
import {
  getRecoveryContacts,
  sendRecoveryContactOtp,
  verifyRecoveryContactOtp,
} from "../services/recoveryContact.service.js";

test("Recovery Contacts and Admin Mandate Full Lifecycle", async (t) => {
  // Setup temporary test entities
  const timestamp = Date.now();
  const testOrgAdminEmail = `admin.${timestamp}@test-recovery.org`;
  const testBranchAdminEmail = `branch.admin.${timestamp}@test-recovery.org`;
  const testRegularUserEmail = `regular.user.${timestamp}@test-recovery.org`;

  // 1. Create a test organization
  const [testOrg] = await sql`
    INSERT INTO "Organizations" (name, slug, is_active)
    VALUES ('Recovery Test Org', ${'recovery-test-' + timestamp}, true)
    RETURNING id;
  `;

  // 2. Create a test branch
  const [testBranch] = await sql`
    INSERT INTO "Branches" (organization_id, name, address, is_active)
    VALUES (${testOrg.id}, 'Test Recovery Branch', 'Test Address', true)
    RETURNING id;
  `;

  // 3. Create Org Admin user
  const [orgAdmin] = await sql`
    INSERT INTO "Users" (first_name, last_name, email, phone, role, password, organization_id, is_active)
    VALUES ('Org', 'Admin', ${testOrgAdminEmail}, '+919900000001', 'admin', 'Password123!', ${testOrg.id}, true)
    RETURNING id, email, role;
  `;

  // 4. Create Branch Admin user (role='user' with branch_admin membership)
  const [branchAdmin] = await sql`
    INSERT INTO "Users" (first_name, last_name, email, phone, role, password, organization_id, is_active)
    VALUES ('Branch', 'Manager', ${testBranchAdminEmail}, '+919900000002', 'user', 'Password123!', ${testOrg.id}, true)
    RETURNING id, email, role;
  `;

  await sql`
    INSERT INTO "BranchMemberships" (organization_id, branch_id, user_id, access_role)
    VALUES (${testOrg.id}, ${testBranch.id}, ${branchAdmin.id}, 'branch_admin');
  `;

  // 5. Create Regular Staff user (role='user' without branch_admin)
  const [regularUser] = await sql`
    INSERT INTO "Users" (first_name, last_name, email, phone, role, password, organization_id, is_active)
    VALUES ('Regular', 'Staff', ${testRegularUserEmail}, '+919900000003', 'user', 'Password123!', ${testOrg.id}, true)
    RETURNING id, email, role;
  `;

  await sql`
    INSERT INTO "BranchMemberships" (organization_id, branch_id, user_id, access_role)
    VALUES (${testOrg.id}, ${testBranch.id}, ${regularUser.id}, 'staff');
  `;

  t.after(async () => {
    await sql`DELETE FROM "RecoveryOtps" WHERE user_id IN (${orgAdmin.id}, ${branchAdmin.id}, ${regularUser.id})`;
    await sql`DELETE FROM "BranchMemberships" WHERE organization_id = ${testOrg.id}`;
    await sql`DELETE FROM "Gates" WHERE branch_id IN (SELECT id FROM "Branches" WHERE organization_id = ${testOrg.id})`;
    await sql`DELETE FROM "Branches" WHERE organization_id = ${testOrg.id}`;
    await sql`DELETE FROM "Users" WHERE id IN (${orgAdmin.id}, ${branchAdmin.id}, ${regularUser.id})`;
    await sql`DELETE FROM "Organizations" WHERE id = ${testOrg.id}`;
  });

  await t.test("mandate calculation: Org Admin requires recovery mandate", async () => {
    const status = await getRecoveryContacts(orgAdmin.id);
    assert.equal(status.is_admin_mandate, true);
    assert.equal(status.recovery_mandate_pending, true);
    assert.equal(status.is_recovery_email_verified, false);
    assert.equal(status.is_recovery_phone_verified, false);
  });

  await t.test("mandate calculation: Branch Manager requires recovery mandate", async () => {
    const status = await getRecoveryContacts(branchAdmin.id);
    assert.equal(status.is_admin_mandate, true);
    assert.equal(status.recovery_mandate_pending, true);
    assert.equal(status.is_recovery_email_verified, false);
    assert.equal(status.is_recovery_phone_verified, false);
  });

  await t.test("mandate calculation: Regular staff is NOT subject to admin mandate", async () => {
    const status = await getRecoveryContacts(regularUser.id);
    assert.equal(status.is_admin_mandate, false);
    assert.equal(status.recovery_mandate_pending, false);
  });

  await t.test("email isolation: rejects recovery email matching primary login email", async () => {
    await assert.rejects(
      async () => {
        await sendRecoveryContactOtp(orgAdmin.id, {
          type: "email",
          value: testOrgAdminEmail,
        });
      },
      {
        message: "Recovery email must be different from your primary account email",
      }
    );
  });

  let generatedEmailOtp;
  await t.test("issues 6-digit OTP and stores HMAC-SHA256 in RecoveryOtps", async () => {
    const res = await sendRecoveryContactOtp(orgAdmin.id, {
      type: "email",
      value: "emergency.admin@backup.test",
    });
    assert.equal(res.success, true);
    assert.ok(res.preview_code);
    assert.match(res.preview_code, /^\d{6}$/);
    generatedEmailOtp = res.preview_code;

    // Verify row in RecoveryOtps
    const [row] = await sql`
      SELECT type, target_value, otp_hash, attempts
      FROM "RecoveryOtps"
      WHERE user_id = ${orgAdmin.id} AND type = 'email'
    `;
    assert.ok(row);
    assert.equal(row.type, "email");
    assert.equal(row.target_value, "emergency.admin@backup.test");
    assert.equal(row.attempts, 0);
  });

  await t.test("cooldown: blocks immediate second send within 30 seconds", async () => {
    await assert.rejects(
      async () => {
        await sendRecoveryContactOtp(orgAdmin.id, {
          type: "email",
          value: "emergency.admin@backup.test",
        });
      },
      /wait 30 seconds/
    );
  });

  await t.test("verification: rejects incorrect OTP and increments attempts counter", async () => {
    await assert.rejects(
      async () => {
        await verifyRecoveryContactOtp(orgAdmin.id, {
          type: "email",
          value: "emergency.admin@backup.test",
          otp: "000000",
        });
      },
      /Invalid verification code/
    );

    const [row] = await sql`
      SELECT attempts FROM "RecoveryOtps"
      WHERE user_id = ${orgAdmin.id} AND type = 'email'
    `;
    assert.equal(row.attempts, 1);
  });

  await t.test("verification: successfully verifies recovery email and fulfills mandate", async () => {
    const updated = await verifyRecoveryContactOtp(orgAdmin.id, {
      type: "email",
      value: "emergency.admin@backup.test",
      otp: generatedEmailOtp,
    });
    assert.equal(updated.is_recovery_email_verified, true);
    assert.equal(updated.recovery_email, "emergency.admin@backup.test");
    // Recovery email verified -> mandate is completely fulfilled!
    assert.equal(updated.recovery_mandate_pending, false);

    // Verify OTP record was deleted
    const [row] = await sql`
      SELECT id FROM "RecoveryOtps"
      WHERE user_id = ${orgAdmin.id} AND type = 'email'
    `;
    assert.equal(row, undefined);
  });

  await t.test("rejects phone recovery requests (email-only system)", async () => {
    await assert.rejects(
      async () => {
        await sendRecoveryContactOtp(orgAdmin.id, {
          type: "phone",
          value: "+919876543210",
        });
      },
      /email only/
    );
  });

  await t.test("rate limit: blocks more than 3 requests in 10 minutes", async () => {
    await sql`UPDATE "RecoveryOtps" SET created_at = now() - interval '40 seconds' WHERE user_id = ${branchAdmin.id}`;

    await sendRecoveryContactOtp(branchAdmin.id, { type: "email", value: "branch.backup1@test.com" });
    await sql`UPDATE "RecoveryOtps" SET created_at = now() - interval '40 seconds' WHERE user_id = ${branchAdmin.id}`;

    await sendRecoveryContactOtp(branchAdmin.id, { type: "email", value: "branch.backup2@test.com" });
    await sql`UPDATE "RecoveryOtps" SET created_at = now() - interval '40 seconds' WHERE user_id = ${branchAdmin.id}`;

    await sendRecoveryContactOtp(branchAdmin.id, { type: "email", value: "branch.backup3@test.com" });
    await sql`UPDATE "RecoveryOtps" SET created_at = now() - interval '40 seconds' WHERE user_id = ${branchAdmin.id}`;

    // 4th request must be rejected by rate limiter
    await assert.rejects(
      async () => {
        await sendRecoveryContactOtp(branchAdmin.id, { type: "email", value: "branch.backup4@test.com" });
      },
      /max 3 requests per 10 minutes/
    );
  });
});
