import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import database from "../db/database.js";
import { addEmployeeValidator, updateEmployeeValidator } from "../validations/superAdminValidations.js";
import { validationResult } from "express-validator";

const runValidation = async (validators, req) => {
  for (const validator of validators) {
    await validator.run(req);
  }
  return validationResult(req);
};

test("validation accepts multi-branch assignments and branch_ids", async () => {
  const dummyBranch1 = "11111111-1111-4111-8111-111111111111";
  const dummyBranch2 = "22222222-2222-4222-8222-222222222222";
  const dummyGate = "33333333-3333-4333-8333-333333333333";
  const dummyDept = "55555555-5555-4555-8555-555555555555";

  const addReq = {
    body: {
      first_name: "Ramesh",
      last_name: "Sharma",
      email: "ramesh@example.com",
      phone: "9876543210",
      role: "user",
      department: dummyDept,
      branch_ids: [dummyBranch1, dummyBranch2],
      branch_assignments: [
        { branch_id: dummyBranch1, access_role: "staff", gate_ids: [dummyGate] },
        { branch_id: dummyBranch2, access_role: "staff", gate_ids: [] },
      ],
    },
    params: {},
  };

  const addResult = await runValidation(addEmployeeValidator, addReq);
  assert.equal(addResult.isEmpty(), true, `Validation failed: ${JSON.stringify(addResult.array())}`);

  const updateReq = {
    body: {
      first_name: "Ramesh",
      last_name: "Sharma",
      email: "ramesh@example.com",
      phone: "9876543210",
      role: "user",
      department: dummyDept,
      branch_ids: [dummyBranch1, dummyBranch2],
      branch_assignments: [
        { branch_id: dummyBranch1, access_role: "staff", gate_ids: [] },
        { branch_id: dummyBranch2, access_role: "staff", gate_ids: [dummyGate] },
      ],
    },
    params: { id: "44444444-4444-4444-8444-444444444444" },
  };

  const updateResult = await runValidation(updateEmployeeValidator, updateReq);
  assert.equal(updateResult.isEmpty(), true, `Update validation failed: ${JSON.stringify(updateResult.array())}`);
});

test("database schema verifies migration 049 constraints", async () => {
  const indexes = await database`
    SELECT indexname FROM pg_indexes
    WHERE tablename = 'BranchMemberships'
  `;
  const indexNames = indexes.map((row) => row.indexname);

  // Single-branch constraint must be dropped
  assert.equal(
    indexNames.includes("branch_memberships_one_branch_per_user_idx"),
    false,
    "branch_memberships_one_branch_per_user_idx should be dropped by migration 049"
  );

  // Single-branch-manager constraint must be preserved
  assert.equal(
    indexNames.includes("branch_memberships_one_branch_admin_per_user_idx"),
    true,
    "branch_memberships_one_branch_admin_per_user_idx should be retained"
  );
});

test("multi-branch membership and host search across branches", async () => {
  try {
    await database.begin(async (tx) => {
      const orgId = crypto.randomUUID();
      const branchId1 = crypto.randomUUID();
      const branchId2 = crypto.randomUUID();
      const userId = crypto.randomUUID();
      const adminId = crypto.randomUUID();

      // 1. Setup organization, branches, and users
      await tx`
        INSERT INTO "Organizations" (id, name, created_at)
        VALUES (${orgId}, 'Test MultiBranch Org', now())
      `;

      await tx`
        INSERT INTO "Branches" (id, organization_id, name, is_active, created_at)
        VALUES
          (${branchId1}, ${orgId}, 'Pune Branch', true, now()),
          (${branchId2}, ${orgId}, 'Nashik Branch', true, now())
      `;

      await tx`
        INSERT INTO "Users" (id, organization_id, first_name, last_name, email, phone, role, is_active, password, created_at)
        VALUES
          (${adminId}, ${orgId}, 'Admin', 'User', ${`admin-${Date.now()}@example.com`}, '9876540001', 'admin', true, 'dummy_hash', now()),
          (${userId}, ${orgId}, 'Jitendra', 'Ugale', ${`jitendra-${Date.now()}@example.com`}, '9876540002', 'user', true, 'dummy_hash', now())
      `;

      await tx`
        INSERT INTO "Employee" (user_id, company, position, department, created_at)
        VALUES (${userId}, 'Test MultiBranch Org', 'HR Manager', null, now())
      `;

      // 2. Insert memberships for BOTH branches simultaneously
      await tx`
        INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role, created_at)
        VALUES
          (${userId}, ${orgId}, ${branchId1}, 'staff', now()),
          (${userId}, ${orgId}, ${branchId2}, 'staff', now())
      `;

      const memberships = await tx`
        SELECT branch_id, access_role FROM "BranchMemberships"
        WHERE user_id = ${userId}
        ORDER BY branch_id
      `;
      assert.equal(memberships.length, 2, "User should have memberships in both branches");

      // Verify aggregated branch_names in host search query
      const [hostSearchResult] = await tx`
        SELECT
          u.id,
          u.first_name,
          u.last_name,
          u.email,
          u.phone,
          COALESCE(
            ARRAY_AGG(b.name ORDER BY b.name) FILTER (WHERE b.name IS NOT NULL),
            '{}'::text[]
          ) AS branch_names
        FROM "Users" u
        LEFT JOIN "BranchMemberships" bm ON bm.user_id = u.id AND bm.organization_id = u.organization_id
        LEFT JOIN "Branches" b ON b.id = bm.branch_id AND b.is_active IS TRUE
        WHERE u.organization_id = ${orgId}
          AND u.id = ${userId}
        GROUP BY u.id, u.first_name, u.last_name, u.email, u.phone
      `;
      assert.ok(hostSearchResult, "Host search should return the employee");
      assert.deepEqual(hostSearchResult.branch_names, ["Nashik Branch", "Pune Branch"]);

      // Verify public kiosk host lookup for branch 1
      const publicHostsBranch1 = await tx`
        SELECT
          u.id,
          u.first_name,
          u.last_name,
          COALESCE(
            ARRAY_AGG(DISTINCT b_all.name ORDER BY b_all.name) FILTER (WHERE b_all.name IS NOT NULL),
            '{}'::text[]
          ) AS branch_names
        FROM "Users" u
        JOIN "BranchMemberships" bm ON bm.user_id = u.id AND bm.branch_id = ${branchId1}
        LEFT JOIN "BranchMemberships" bm_all ON bm_all.user_id = u.id
        LEFT JOIN "Branches" b_all ON b_all.id = bm_all.branch_id AND b_all.is_active IS TRUE
        WHERE u.organization_id = ${orgId}
          AND u.is_active IS TRUE
        GROUP BY u.id, u.first_name, u.last_name
      `;
      assert.equal(publicHostsBranch1.length, 1, "Public host search for Branch 1 should find the employee");
      assert.deepEqual(publicHostsBranch1[0].branch_names, ["Nashik Branch", "Pune Branch"]);

      // Verify public kiosk host lookup for branch 2
      const publicHostsBranch2 = await tx`
        SELECT
          u.id,
          u.first_name,
          u.last_name,
          COALESCE(
            ARRAY_AGG(DISTINCT b_all.name ORDER BY b_all.name) FILTER (WHERE b_all.name IS NOT NULL),
            '{}'::text[]
          ) AS branch_names
        FROM "Users" u
        JOIN "BranchMemberships" bm ON bm.user_id = u.id AND bm.branch_id = ${branchId2}
        LEFT JOIN "BranchMemberships" bm_all ON bm_all.user_id = u.id
        LEFT JOIN "Branches" b_all ON b_all.id = bm_all.branch_id AND b_all.is_active IS TRUE
        WHERE u.organization_id = ${orgId}
          AND u.is_active IS TRUE
        GROUP BY u.id, u.first_name, u.last_name
      `;
      assert.equal(publicHostsBranch2.length, 1, "Public host search for Branch 2 should also find the employee");
      assert.deepEqual(publicHostsBranch2[0].branch_names, ["Nashik Branch", "Pune Branch"]);

      // 3. Test that branch manager uniqueness is still enforced
      await tx`
        UPDATE "BranchMemberships"
        SET access_role = 'branch_admin'
        WHERE user_id = ${userId} AND branch_id = ${branchId1}
      `;

      let managerConflictError = null;
      try {
        await tx`
          UPDATE "BranchMemberships"
          SET access_role = 'branch_admin'
          WHERE user_id = ${userId} AND branch_id = ${branchId2}
        `;
      } catch (err) {
        managerConflictError = err;
      }
      assert.ok(managerConflictError, "Assigning a user as branch_admin to a 2nd branch must fail");
      assert.equal(managerConflictError.code, "23505", "Should violate unique constraint on branch_admin");

      // Rollback the transaction deliberately
      throw new Error("ROLLBACK_FOR_TEST_CLEANUP");
    });
  } catch (err) {
    if (err.message !== "ROLLBACK_FOR_TEST_CLEANUP") throw err;
  }
});
