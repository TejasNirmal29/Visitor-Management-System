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
  const [existingBranch] = await tx`
    SELECT id FROM "Branches"
    WHERE organization_id = ${organizationId} AND lower(btrim(name)) = lower(${input.name.trim()})
  `;
  if (existingBranch) throw new ApiError(409, "A branch with this name already exists in this organization.");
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
  if (input.name?.trim()) {
    await tx`SELECT id FROM "Organizations" WHERE id = ${organizationId} FOR UPDATE`;
  }
  const [branch] = await tx`
    SELECT id, is_active FROM "Branches"
    WHERE id = ${branchId} AND organization_id = ${organizationId}
    FOR UPDATE
  `;
  if (!branch) throw new ApiError(404, "Branch not found");
  if (input.name?.trim()) {
    const [existingBranch] = await tx`
      SELECT id FROM "Branches"
      WHERE organization_id = ${organizationId} AND id <> ${branchId}
        AND lower(btrim(name)) = lower(${input.name.trim()})
    `;
    if (existingBranch) throw new ApiError(409, "A branch with this name already exists in this organization.");
  }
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
        address = CASE WHEN ${input.address !== undefined} THEN ${input.address?.trim() || null} ELSE address END,
        city = CASE WHEN ${input.city !== undefined} THEN ${input.city?.trim() || null} ELSE city END,
        state = CASE WHEN ${input.state !== undefined} THEN ${input.state?.trim() || null} ELSE state END,
        country = CASE WHEN ${input.country !== undefined} THEN ${input.country?.trim() || null} ELSE country END,
        pincode = CASE WHEN ${input.pincode !== undefined} THEN ${input.pincode?.trim() || null} ELSE pincode END,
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

export const addGateService = async (organizationId, branchId, name) => sql.begin(async (tx) => {
  const [branch] = await tx`
    SELECT id FROM "Branches"
    WHERE id = ${branchId} AND organization_id = ${organizationId} AND is_active IS TRUE
    FOR UPDATE
  `;
  if (!branch) throw new ApiError(404, "Active branch not found");
  const normalizedName = name.trim();
  const [existingGate] = await tx`
    SELECT id FROM "Gates"
    WHERE branch_id = ${branchId} AND organization_id = ${organizationId}
      AND lower(btrim(name)) = lower(${normalizedName})
  `;
  if (existingGate) throw new ApiError(409, "A gate with this name already exists in this branch.");
  const [gate] = await tx`
    INSERT INTO "Gates" (organization_id, branch_id, name)
    VALUES (${organizationId}, ${branchId}, ${normalizedName})
    RETURNING *
  `;
  return gate;
});

export const updateGateService = async (organizationId, branchId, gateId, input) => {
  if (input.name?.trim()) {
    const [existingGate] = await sql`
      SELECT id FROM "Gates"
      WHERE organization_id = ${organizationId} AND branch_id = ${branchId} AND id <> ${gateId}
        AND lower(btrim(name)) = lower(${input.name.trim()})
    `;
    if (existingGate) throw new ApiError(409, "A gate with this name already exists in this branch.");
  }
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

export const deleteGateService = async (organizationId, branchId, gateId) => sql.begin(async (tx) => {
  const [gate] = await tx`
    SELECT id, name, branch_id
    FROM "Gates"
    WHERE id = ${gateId} AND branch_id = ${branchId} AND organization_id = ${organizationId}
    FOR UPDATE
  `;
  if (!gate) throw new ApiError(404, "Gate not found");

  const [appointmentUse] = await tx`
    SELECT 1 FROM "Appointments"
    WHERE organization_id = ${organizationId} AND branch_id = ${branchId} AND gate_id = ${gateId}
    LIMIT 1
  `;
  if (appointmentUse) {
    throw new ApiError(409, "This gate is linked to appointment history and cannot be deleted. Archive it to keep those records intact.");
  }

  await tx`DELETE FROM "GateAssignments" WHERE organization_id = ${organizationId} AND branch_id = ${branchId} AND gate_id = ${gateId}`;
  await tx`DELETE FROM "Gates" WHERE id = ${gateId} AND branch_id = ${branchId} AND organization_id = ${organizationId}`;
  return gate;
});

export const assignBranchMemberService = async (organizationId, branchId, { userId, accessRole, gateIds = [] }) => sql.begin(async (tx) => {
  await tx`SELECT id FROM "Organizations" WHERE id = ${organizationId} FOR UPDATE`;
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
  const [existingMembership] = await tx`
    SELECT bm.branch_id, bm.access_role, b.name AS branch_name
    FROM "BranchMemberships" bm
    JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
    WHERE bm.organization_id = ${organizationId} AND bm.user_id = ${userId}
      AND bm.branch_id <> ${branchId}
    FOR UPDATE OF bm
  `;
  if (existingMembership?.access_role === "branch_admin") {
    throw new ApiError(409, `Remove this person as branch manager for ${existingMembership.branch_name} before assigning them to another branch.`);
  }
  if (existingMembership) {
    await tx`
      DELETE FROM "BranchMemberships"
      WHERE organization_id = ${organizationId} AND user_id = ${userId}
        AND branch_id <> ${branchId}
    `;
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
  return {
    user_id: userId,
    branch_id: branchId,
    access_role: "staff",
    gate_ids: gateIds,
    moved_from_branch_id: existingMembership?.branch_id ?? null,
    moved_from_branch_name: existingMembership?.branch_name ?? null,
  };
});

export const listBranchManagerCandidatesService = async (organizationId, branchId) => {
  const [branch] = await sql`
    SELECT id FROM "Branches"
    WHERE id = ${branchId} AND organization_id = ${organizationId} AND is_active IS TRUE
  `;
  if (!branch) throw new ApiError(404, "Active branch not found");
  const candidates = await sql`
    SELECT u.id, u.first_name, u.last_name, u.email, u.role, current_branch.name AS current_branch_name
    FROM "Users" u
    LEFT JOIN "BranchMemberships" current_membership
      ON current_membership.user_id = u.id AND current_membership.organization_id = u.organization_id
    LEFT JOIN "Branches" current_branch
      ON current_branch.id = current_membership.branch_id AND current_branch.organization_id = current_membership.organization_id
    WHERE u.organization_id = ${organizationId}
      AND u.is_active IS TRUE AND u.role IN ('user', 'employee', 'receptionist')
      AND NOT EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
          AND bm.branch_id <> ${branchId}
      )
    ORDER BY lower(u.last_name), lower(u.first_name), lower(u.email)
  `;
  return { candidates };
};

export const assignExistingBranchManagerService = async (organizationId, branchId, userId) => sql.begin(async (tx) => {
  await tx`SELECT id FROM "Organizations" WHERE id = ${organizationId} FOR UPDATE`;
  const [branch] = await tx`
    SELECT id, name FROM "Branches"
    WHERE id = ${branchId} AND organization_id = ${organizationId} AND is_active IS TRUE
    FOR UPDATE
  `;
  if (!branch) throw new ApiError(404, "Active branch not found");
  const [candidate] = await tx`
    SELECT id, first_name, last_name, email, role FROM "Users"
    WHERE id = ${userId} AND organization_id = ${organizationId}
      AND is_active IS TRUE AND role IN ('user', 'employee', 'receptionist')
    FOR UPDATE
  `;
  if (!candidate) throw new ApiError(404, "Select an active user account in this organization");
  const [otherManagerBranch] = await tx`
    SELECT b.name FROM "BranchMemberships" bm
    JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
    WHERE bm.user_id = ${userId} AND bm.access_role = 'branch_admin'
      AND bm.branch_id <> ${branchId}
    LIMIT 1
  `;
  if (otherManagerBranch) throw new ApiError(409, `This user already manages ${otherManagerBranch.name}.`);
  const [previousMembership] = await tx`
    SELECT bm.branch_id, bm.access_role, b.name AS branch_name
    FROM "BranchMemberships" bm
    JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
    WHERE bm.organization_id = ${organizationId} AND bm.user_id = ${userId}
      AND bm.branch_id <> ${branchId}
    FOR UPDATE OF bm
  `;
  const [currentManager] = await tx`
    SELECT bm.user_id, u.first_name, u.last_name, u.email
    FROM "BranchMemberships" bm
    JOIN "Users" u ON u.id = bm.user_id AND u.organization_id = bm.organization_id
    WHERE bm.organization_id = ${organizationId} AND bm.branch_id = ${branchId}
      AND bm.access_role = 'branch_admin'
    LIMIT 1
    FOR UPDATE OF bm
  `;
  const [quota] = await tx`
    SELECT p.no_of_admins, p.no_of_users,
      (SELECT count(*)::int FROM "Users" u
       WHERE u.organization_id = o.id AND u.is_active IS TRUE
         AND (u.role = 'admin' OR EXISTS (
           SELECT 1 FROM "BranchMemberships" bm
           WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
         ))) AS used_admin_accounts,
      (SELECT count(*)::int FROM "Users" u
        WHERE u.organization_id = o.id AND u.is_active IS TRUE
          AND u.role IN ('user', 'employee', 'receptionist')
          AND NOT EXISTS (
            SELECT 1 FROM "BranchMemberships" bm
            WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
          )) AS used_user_accounts
    FROM "Organizations" o JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${organizationId} AND o.is_active IS TRUE AND p.is_active IS TRUE
  `;
  if (!quota) throw new ApiError(403, "Organization plan is unavailable");
  const alreadyManagerHere = currentManager?.user_id === userId;
  if (!alreadyManagerHere && !currentManager && quota.no_of_admins != null && quota.used_admin_accounts >= quota.no_of_admins) {
    throw new ApiError(403, "Admin account limit reached. Upgrade your plan to assign another branch manager.");
  }
  if (currentManager && !alreadyManagerHere && quota.no_of_users != null &&
      quota.used_user_accounts >= quota.no_of_users) {
    const [managerHasOtherBranchAdminAccess] = await tx`
      SELECT 1 FROM "BranchMemberships"
      WHERE user_id = ${currentManager.user_id} AND access_role = 'branch_admin'
        AND branch_id <> ${branchId}
      LIMIT 1
    `;
    if (!managerHasOtherBranchAdminAccess) {
      throw new ApiError(403, "The current branch manager would use a user account after replacement, but the user limit is full. Increase the plan user limit or remove another user account first.");
    }
  }
  if (currentManager && !alreadyManagerHere) {
    await tx`
      UPDATE "BranchMemberships" SET access_role = 'staff', updated_at = now()
      WHERE organization_id = ${organizationId} AND branch_id = ${branchId}
        AND user_id = ${currentManager.user_id}
    `;
    await tx`DELETE FROM "GateAssignments" WHERE user_id = ${currentManager.user_id} AND branch_id = ${branchId}`;
  }
  if (previousMembership) {
    await tx`
      DELETE FROM "BranchMemberships"
      WHERE organization_id = ${organizationId} AND user_id = ${userId}
        AND branch_id <> ${branchId}
    `;
  }
  await tx`UPDATE "Users" SET role = 'user' WHERE id = ${userId} AND organization_id = ${organizationId}`;
  await tx`
    INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
    VALUES (${userId}, ${organizationId}, ${branchId}, 'branch_admin')
    ON CONFLICT (user_id, branch_id) DO UPDATE
      SET access_role = 'branch_admin', updated_at = now()
  `;
  await tx`DELETE FROM "GateAssignments" WHERE user_id = ${userId} AND branch_id = ${branchId}`;
  return {
    user_id: userId,
    branch_id: branchId,
    branch_name: branch.name,
    access_role: 'branch_admin',
    first_name: candidate.first_name,
    last_name: candidate.last_name,
    email: candidate.email,
    previous_role: candidate.role,
    moved_from_branch_id: previousMembership?.branch_id ?? null,
    moved_from_branch_name: previousMembership?.branch_name ?? null,
    previous_manager: currentManager && !alreadyManagerHere ? {
      user_id: currentManager.user_id,
      first_name: currentManager.first_name,
      last_name: currentManager.last_name,
      email: currentManager.email,
    } : null,
  };
});

export const removeBranchMemberService = async (organizationId, branchId, userId) => sql.begin(async (tx) => {
  await tx`SELECT id FROM "Organizations" WHERE id = ${organizationId} FOR UPDATE`;
  const [membership] = await tx`
    SELECT bm.user_id, bm.access_role
    FROM "BranchMemberships" bm
    JOIN "Users" u ON u.id = bm.user_id AND u.organization_id = bm.organization_id
    WHERE bm.user_id = ${userId} AND bm.branch_id = ${branchId}
      AND bm.organization_id = ${organizationId}
    FOR UPDATE OF bm, u
  `;
  if (!membership) throw new ApiError(404, "Branch membership not found");
  if (membership.access_role === "branch_admin") {
    const [quota] = await tx`
      SELECT p.no_of_users,
        (SELECT count(*)::int FROM "Users" staff
         WHERE staff.organization_id = o.id AND staff.is_active IS TRUE
           AND staff.role IN ('user', 'employee', 'receptionist')
           AND NOT EXISTS (
             SELECT 1 FROM "BranchMemberships" manager
             WHERE manager.user_id = staff.id AND manager.access_role = 'branch_admin'
               AND manager.branch_id <> ${branchId}
           )) AS used_user_accounts
      FROM "Organizations" o JOIN "Plans" p ON p.id = o.plan_id
      WHERE o.id = ${organizationId} AND o.is_active IS TRUE AND p.is_active IS TRUE
    `;
    if (!quota) throw new ApiError(403, "Organization plan is unavailable");
    if (quota.no_of_users != null && quota.used_user_accounts >= quota.no_of_users) {
      throw new ApiError(403, "Removing this branch manager would exceed the plan user limit. Increase the user limit or remove another user account first.");
    }
  }
  const [deleted] = await tx`
    DELETE FROM "BranchMemberships"
    WHERE user_id = ${userId} AND branch_id = ${branchId}
      AND organization_id = ${organizationId}
    RETURNING user_id, access_role
  `;
  return deleted;
});
