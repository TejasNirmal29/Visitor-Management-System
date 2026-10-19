import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";

export const listBranchesService = async (organizationId, user) => {
  if (!organizationId) throw new ApiError(403, "Organization access required");
  const branches = await sql`
    SELECT b.id, b.organization_id, b.name, b.address, b.city, b.state, b.country,
           b.pincode, b.is_active, b.created_at, b.updated_at
    FROM "Branches" b
    WHERE b.organization_id = ${organizationId}
      AND (
        ${user.role === "admin"}
        OR (
          (${user.branch_id ?? null}::uuid IS NULL OR b.id = ${user.branch_id ?? null}::uuid)
          AND EXISTS (
            SELECT 1 FROM "BranchMemberships" bm
            WHERE bm.user_id = ${user.id} AND bm.branch_id = b.id
          )
        )
      )
    ORDER BY lower(b.name), b.id
  `;
  if (!branches.length) return { branches: [] };
  const branchIds = branches.map((branch) => branch.id);
  const [gates, members] = await Promise.all([
    sql`
      SELECT id, organization_id, branch_id, name, is_active, created_at
      FROM "Gates"
      WHERE organization_id = ${organizationId} AND branch_id = ANY(${branchIds}::uuid[])
      ORDER BY lower(name), id
    `,
    sql`
      SELECT bm.user_id, bm.branch_id, bm.access_role,
             u.first_name, u.last_name, u.email, u.role AS account_role,
             COALESCE(array_agg(ga.gate_id) FILTER (WHERE ga.gate_id IS NOT NULL), '{}') AS gate_ids
      FROM "BranchMemberships" bm
      JOIN "Users" u ON u.id = bm.user_id AND u.organization_id = bm.organization_id
      LEFT JOIN "GateAssignments" ga ON ga.user_id = bm.user_id AND ga.branch_id = bm.branch_id
      WHERE bm.organization_id = ${organizationId} AND bm.branch_id = ANY(${branchIds}::uuid[])
      GROUP BY bm.user_id, bm.branch_id, bm.access_role, u.first_name, u.last_name, u.email, u.role
      ORDER BY lower(u.last_name), lower(u.first_name)
    `,
  ]);
  const memberByBranch = new Map(branches.map((branch) => [branch.id, []]));
  for (const member of members) memberByBranch.get(member.branch_id)?.push(member);
  const gatesByBranch = new Map(branches.map((branch) => [branch.id, []]));
  for (const gate of gates) gatesByBranch.get(gate.branch_id)?.push(gate);
  return {
    branches: branches.map((branch) => ({
      ...branch,
      gates: gatesByBranch.get(branch.id) ?? [],
      members: memberByBranch.get(branch.id) ?? [],
    })),
  };
};

export const createBranchService = async (organizationId, input) => sql.begin(async (tx) => {
  const [quota] = await tx`
    SELECT p.no_of_branches,
           (SELECT count(*)::int FROM "Branches" b WHERE b.organization_id = o.id AND b.is_active IS TRUE) AS used
    FROM "Organizations" o JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${organizationId} AND o.is_active IS TRUE AND p.is_active IS TRUE
    FOR UPDATE OF o
  `;
  if (!quota) throw new ApiError(403, "Organization plan is unavailable");
  if (quota.no_of_branches != null && quota.used >= quota.no_of_branches) {
    throw new ApiError(403, "Active branch limit reached. Upgrade your plan to add another branch.");
  }
  const [branch] = await tx`
    INSERT INTO "Branches" (organization_id, name, address, city, state, country, pincode)
    VALUES (
      ${organizationId}, ${input.name.trim()}, ${input.address?.trim() || null},
      ${input.city?.trim() || null}, ${input.state?.trim() || null},
      ${input.country?.trim() || null}, ${input.pincode?.trim() || null}
    )
    RETURNING *
  `;
  for (const gateName of input.gates ?? []) {
    await tx`
      INSERT INTO "Gates" (organization_id, branch_id, name)
      VALUES (${organizationId}, ${branch.id}, ${gateName.trim()})
    `;
  }
  return branch;
});

export const updateBranchService = async (organizationId, branchId, input) => sql.begin(async (tx) => {
  const [branch] = await tx`
    SELECT id, is_active FROM "Branches"
    WHERE id = ${branchId} AND organization_id = ${organizationId}
    FOR UPDATE
  `;
  if (!branch) throw new ApiError(404, "Branch not found");
  if (input.is_active === false && branch.is_active) {
    const [activeCount] = await tx`
      SELECT count(*)::int AS count FROM "Branches"
      WHERE organization_id = ${organizationId} AND is_active IS TRUE
    `;
    if (activeCount.count <= 1) throw new ApiError(409, "An organization must keep at least one active branch.");
  }
  const [updated] = await tx`
    UPDATE "Branches"
    SET name = COALESCE(${input.name?.trim() || null}, name),
        address = COALESCE(${input.address === undefined ? null : input.address.trim() || null}, address),
        city = COALESCE(${input.city === undefined ? null : input.city.trim() || null}, city),
        state = COALESCE(${input.state === undefined ? null : input.state.trim() || null}, state),
        country = COALESCE(${input.country === undefined ? null : input.country.trim() || null}, country),
        pincode = COALESCE(${input.pincode === undefined ? null : input.pincode.trim() || null}, pincode),
        is_active = COALESCE(${input.is_active ?? null}, is_active),
        updated_at = now()
    WHERE id = ${branchId} AND organization_id = ${organizationId}
    RETURNING *
  `;
  if (input.is_active === false) {
    await tx`UPDATE "Gates" SET is_active = false, updated_at = now() WHERE branch_id = ${branchId} AND organization_id = ${organizationId}`;
  }
  return updated;
});

export const addGateService = async (organizationId, branchId, name) => {
  const [gate] = await sql`
    INSERT INTO "Gates" (organization_id, branch_id, name)
    SELECT ${organizationId}, b.id, ${name.trim()}
    FROM "Branches" b
    WHERE b.id = ${branchId} AND b.organization_id = ${organizationId} AND b.is_active IS TRUE
    RETURNING *
  `;
  if (!gate) throw new ApiError(404, "Active branch not found");
  return gate;
};

export const updateGateService = async (organizationId, branchId, gateId, input) => {
  const [gate] = await sql`
    UPDATE "Gates" g
    SET name = COALESCE(${input.name?.trim() || null}, g.name),
        is_active = COALESCE(${input.is_active ?? null}, g.is_active),
        updated_at = now()
    FROM "Branches" b
    WHERE g.id = ${gateId} AND g.branch_id = ${branchId}
      AND g.organization_id = ${organizationId}
      AND b.id = g.branch_id AND b.organization_id = g.organization_id
    RETURNING g.*
  `;
  if (!gate) throw new ApiError(404, "Gate not found");
  return gate;
};

export const assignBranchMemberService = async (organizationId, branchId, { userId, accessRole, gateIds = [] }) => sql.begin(async (tx) => {
  if (accessRole === "branch_admin") throw new ApiError(400, "Create a new branch manager account instead of assigning an existing account");
  const [branch] = await tx`SELECT id FROM "Branches" WHERE id = ${branchId} AND organization_id = ${organizationId} AND is_active IS TRUE`;
  if (!branch) throw new ApiError(404, "Active branch not found");
  const [memberUser] = await tx`
    SELECT id, role FROM "Users"
    WHERE id = ${userId} AND organization_id = ${organizationId} AND is_active IS TRUE
      AND role IN ('user', 'receptionist', 'employee')
  `;
  if (!memberUser) throw new ApiError(404, "Active organization staff account not found");
  if (gateIds.length && memberUser.role !== "user") throw new ApiError(400, "Only login-enabled user accounts can have a usual gate assigned.");
  if (gateIds.length) {
    const validGates = await tx`
      SELECT id FROM "Gates"
      WHERE organization_id = ${organizationId} AND branch_id = ${branchId}
        AND is_active IS TRUE AND id = ANY(${gateIds}::uuid[])
    `;
    if (validGates.length !== new Set(gateIds).size) throw new ApiError(400, "One or more selected gates are not active in this branch.");
  }
  await tx`
    INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
    VALUES (${userId}, ${organizationId}, ${branchId}, 'staff')
    ON CONFLICT (user_id, branch_id) DO UPDATE SET updated_at = now()
  `;
  await tx`DELETE FROM "GateAssignments" WHERE user_id = ${userId} AND branch_id = ${branchId}`;
  for (const gateId of gateIds) {
    await tx`
      INSERT INTO "GateAssignments" (user_id, organization_id, branch_id, gate_id)
      VALUES (${userId}, ${organizationId}, ${branchId}, ${gateId})
    `;
  }
  return { user_id: userId, branch_id: branchId, access_role: "staff", gate_ids: gateIds };
});

export const assignExistingBranchManagerService = async (organizationId, branchId, userId) => sql.begin(async (tx) => {
  const [organization] = await tx`
    SELECT o.id, p.no_of_admins,
           (SELECT count(*)::int FROM "Users" u
            WHERE u.organization_id = o.id AND u.is_active IS TRUE
              AND (u.role = 'admin' OR EXISTS (
                SELECT 1 FROM "BranchMemberships" bm
                WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
              ))) AS used_admin_accounts
    FROM "Organizations" o JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${organizationId} AND o.is_active IS TRUE AND p.is_active IS TRUE
    FOR UPDATE OF o
  `;
  if (!organization) throw new ApiError(403, "Organization plan is unavailable");
  const [branch] = await tx`
    SELECT id, name FROM "Branches"
    WHERE id = ${branchId} AND organization_id = ${organizationId} AND is_active IS TRUE
  `;
  if (!branch) throw new ApiError(404, "Active branch not found");
  const [candidate] = await tx`
    SELECT u.id, u.first_name, u.last_name, u.email, bm.access_role
    FROM "Users" u
    JOIN "BranchMemberships" bm ON bm.user_id = u.id AND bm.organization_id = u.organization_id
    WHERE u.id = ${userId} AND u.organization_id = ${organizationId}
      AND u.is_active IS TRUE AND u.role = 'user' AND bm.branch_id = ${branchId}
  `;
  if (!candidate) throw new ApiError(404, "Select an active user already assigned to this branch");
  const [otherManagerBranch] = await tx`
    SELECT b.name FROM "BranchMemberships" bm
    JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
    WHERE bm.user_id = ${userId} AND bm.access_role = 'branch_admin' AND bm.branch_id <> ${branchId}
    LIMIT 1
  `;
  if (otherManagerBranch) throw new ApiError(409, `This user already manages ${otherManagerBranch.name}.`);
  if (candidate.access_role !== "branch_admin" && organization.no_of_admins != null && organization.used_admin_accounts >= organization.no_of_admins) {
    throw new ApiError(403, "Admin account limit reached. Upgrade your plan to assign another branch manager.");
  }
  await tx`
    UPDATE "BranchMemberships"
    SET access_role = 'staff', updated_at = now()
    WHERE organization_id = ${organizationId} AND branch_id = ${branchId}
      AND access_role = 'branch_admin' AND user_id <> ${userId}
  `;
  await tx`
    INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
    VALUES (${userId}, ${organizationId}, ${branchId}, 'branch_admin')
    ON CONFLICT (user_id, branch_id) DO UPDATE SET access_role = 'branch_admin', updated_at = now()
  `;
  return { ...candidate, branch_id: branchId, branch_name: branch.name, access_role: "branch_admin" };
});

export const removeBranchMemberService = async (organizationId, branchId, userId) => {
  const deleted = await sql`
    DELETE FROM "BranchMemberships" bm
    USING "Users" u
    WHERE bm.user_id = ${userId} AND bm.branch_id = ${branchId}
      AND bm.organization_id = ${organizationId}
      AND u.id = bm.user_id AND u.organization_id = ${organizationId}
    RETURNING bm.user_id
  `;
  if (!deleted.length) throw new ApiError(404, "Branch membership not found");
};
