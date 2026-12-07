import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { userExistbyemailService } from "./auth.service.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";
import escapeHtml from "../utils/escapeHtml.js";
import { buildBrandedEmail, emailButton, emailDetailsTable } from "../utils/emailTemplate.js";
import { auditService } from "./audit.service.js";
import { normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";
import { normalizeEmployeeVehicle } from "../utils/employeeVehicleValidation.js";
import { logSafeError } from "../utils/safeLogger.js";
import { generatePasswordResetToken, issueEmailOtp } from "./emailOtp.service.js";
import XLSX from "xlsx";
import { Parser } from "json2csv";
import PDFDocument from "pdfkit";

const mapStaffUniqueConflict = (error) => {
  if (error?.code !== "23505") return error;
  const constraintName = error.constraint_name || error.constraint;
  if (constraintName === "Users_org_staff_phone_key") {
    return new ApiError(409, "This phone number is already used by a staff member in this organization");
  }
  if (["EmployeeVehicles_employee_org_number_active_key", "employee_vehicles_org_number_active_key"].includes(constraintName)) {
    return new ApiError(409, "This vehicle number is already active in your organization");
  }
  if (["Users_email_key", "Users_email_lower_key"].includes(constraintName)) {
    return new ApiError(409, "This email is already registered. Use another email address.");
  }
  return new ApiError(409, "A staff account or vehicle with these details already exists");
};

const getALLEmployeesservice = async (
  { page = 1, limit = 10, search = "", department = null, role = null, branch = null },
  user,
) => {
  const offset = (page - 1) * limit;
  const branchFilter = typeof branch === "string" ? branch.trim() : "";
  const branchId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(branchFilter)
    ? branchFilter
    : null;
  if (branchFilter && !branchId) {
    throw new ApiError(400, "Select a valid branch filter.");
  }

  // console.log(user.organization_id);

  // Employee Data
  const emp = await sql`
        SELECT 
            e.id AS employee_id,
            e.created_at AS employee_created_at,
            COALESCE(e.position, CASE WHEN u.role = 'admin' THEN 'Administrator' ELSE NULL END) AS position,
            e.department,
            e.user_id,
            e.company,
            e.google_calendar_connected,
            u.id,
            u.email,
            u.phone,
            u.is_active,
            u.birth_date,
            u.last_login,
            u.role,
            DATE(u.birth_date AT TIME ZONE 'Asia/Kolkata'),
            COALESCE((
              SELECT array_agg(
                b.name || CASE WHEN b.is_active IS TRUE THEN '' ELSE ' (Archived)' END
                ORDER BY lower(b.name)
              )
              FROM "BranchMemberships" bm
              JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
              WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id
                AND (${user.role === "admin"} OR ${user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user.branch_id ?? null}::uuid)
            ), ARRAY[]::text[]) AS branch_names,
            COALESCE((
              SELECT json_agg(json_build_object(
                'branch_id', b.id,
                'branch_name', b.name,
                'access_role', bm.access_role,
                'gate_ids', COALESCE((
                  SELECT array_agg(ga.gate_id ORDER BY ga.gate_id)
                  FROM "GateAssignments" ga
                  WHERE ga.user_id = bm.user_id AND ga.branch_id = bm.branch_id
                ), ARRAY[]::uuid[])
              ) ORDER BY lower(b.name))
              FROM "BranchMemberships" bm
              JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
              WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id
                AND (${user.role === "admin"} OR ${user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user.branch_id ?? null}::uuid)
            ), '[]'::json) AS branch_assignments,

            CONCAT(u.first_name, ' ', u.last_name) AS full_name,

            d.name AS department_name

        FROM "Users" u

        LEFT JOIN "Employee" e
            ON u.id = e.user_id

        LEFT JOIN "Departments" d
            ON d.id = e.department AND d.organization_id = u.organization_id
    WHERE
        u.organization_id = ${user.organization_id}

    AND (
        ${search || ""} = ''
        OR u.email ILIKE ${"%" + search + "%"}
        OR u.first_name ILIKE ${"%" + search + "%"}
        OR u.last_name ILIKE ${"%" + search + "%"}
        OR d.name ILIKE ${"%" + search + "%"}
    )

    AND (
        ${department}::varchar IS NULL
        OR d.name = ${department}
    )

    AND u.role IN ('employee', 'admin', 'user')
    AND (u.is_active = true OR (${user.role === "admin"} AND u.role = 'admin'))
    AND (${user.role === "admin"} OR u.role <> 'admin')
    AND (
      ${user.role === "admin"}
      OR ${user.branch_id ?? null}::uuid IS NULL
      OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id
          AND bm.branch_id = ${user.branch_id ?? null}::uuid
      )
    )

    AND (
        ${role || null}::varchar IS NULL
        OR u.role = ${role}
    )

    AND (
      ${!branchFilter}
      OR (${Boolean(branchId)} AND EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id
          AND bm.branch_id = ${branchId}::uuid
      ))
    )

        ORDER BY COALESCE(e.created_at, u.created_at) DESC

        LIMIT ${limit}
        OFFSET ${offset}
    `;

  // Total Count
  const [total_count] = await sql`
        SELECT 
            COUNT(*) AS total_count

        FROM "Users" u

        LEFT JOIN "Employee" e
            ON u.id = e.user_id

        LEFT JOIN "Departments" d
            ON d.id = e.department AND d.organization_id = u.organization_id

        WHERE 
        u.organization_id = ${user.organization_id}

    AND (
        ${search || ""} = ''
        OR u.email ILIKE ${"%" + search + "%"}
        OR u.first_name ILIKE ${"%" + search + "%"}
        OR u.last_name ILIKE ${"%" + search + "%"}
        OR d.name ILIKE ${"%" + search + "%"}
    )

    AND (
        ${department}::varchar IS NULL
        OR d.name = ${department}
    )

    AND u.role IN ('employee', 'admin', 'user')
    AND (u.is_active = true OR (${user.role === "admin"} AND u.role = 'admin'))
    AND (${user.role === "admin"} OR u.role <> 'admin')
    AND (
      ${user.role === "admin"}
      OR ${user.branch_id ?? null}::uuid IS NULL
      OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id
          AND bm.branch_id = ${user.branch_id ?? null}::uuid
      )
    )

    AND (
        ${role || null}::varchar IS NULL
        OR u.role = ${role}
    )

    AND (
      ${!branchFilter}
      OR (${Boolean(branchId)} AND EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id
          AND bm.branch_id = ${branchId}::uuid
      ))
    )    `;

  const total = Number(total_count.total_count);

  return {
    data: emp,

    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page < Math.ceil(total / limit),
      hasPrevPage: page > 1,
    },
  };
};

const getAllUserService = async (
  { page = 1, limit = 10, search = "", role = null },
  login_user,
) => {
  const offset = (page - 1) * limit;

  const users = await sql`
    SELECT id, CONCAT(first_name, ' ', last_name) AS full_name,
           first_name, last_name, email, phone, 'visitor'::text AS role,
           NULL::timestamptz AS last_login, created_at
    FROM "Visitors"
    WHERE organization_id = ${login_user.organization_id}
      AND (${search || ""} = '' OR email ILIKE ${"%" + search + "%"}
           OR first_name ILIKE ${"%" + search + "%"}
           OR last_name ILIKE ${"%" + search + "%"})
    ORDER BY created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  // Total Count
  const [total_count] = await sql`
        SELECT 
            COUNT(*) AS total_count

        FROM "Visitors"
        WHERE organization_id = ${login_user.organization_id}
          AND (${search || ""} = '' OR email ILIKE ${"%" + search + "%"}
               OR first_name ILIKE ${"%" + search + "%"}
               OR last_name ILIKE ${"%" + search + "%"})
    `;

  const total = Number(total_count.total_count);

  return {
    data: users,

    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page < Math.ceil(total / limit),
      hasPrevPage: page > 1,
    },
  };
};

const assertAdminCapacity = async (tx, organizationId, userId = null) => {
  const [lockedOrganization] = await tx`
    SELECT id FROM "Organizations"
    WHERE id = ${organizationId} AND is_active = true
    FOR UPDATE
  `;
  if (!lockedOrganization) throw new ApiError(403, "Organization is unavailable");
  const [quota] = await tx`
    SELECT p.no_of_admins,
           (SELECT COUNT(*)::int FROM "Users" u
            WHERE u.organization_id = o.id AND u.is_active = true
              AND u.role = 'admin'
              AND (${userId}::uuid IS NULL OR u.id <> ${userId})) AS used
    FROM "Organizations" o
    JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${organizationId} AND o.is_active = true AND p.is_active = true
  `;
  if (!quota) throw new ApiError(403, "Organization plan is unavailable");
  if (quota.no_of_admins != null && quota.used >= quota.no_of_admins) {
    throw new ApiError(403, "Admin account limit reached. Upgrade your plan to add another administrator.");
  }
};

const addEmployeeService = async (
  {
    first_name,
    last_name,
    email,
    phone,
    company,
    department,
    position,
    role,
    birth_date,
    vehicles = [],
    branch_id = null,
    branch_ids = [],
    branch_assignments = [],
    gate_ids = [],
    branch_access_role = null,
    branch_name = null,
  },
  user,
  ip,
  allowOrganizationAdmin = false,
) => {
  role = role || "employee";
  let normalizedBranchAssignments = [];
  if (Array.isArray(branch_assignments) && branch_assignments.length > 0) {
    normalizedBranchAssignments = branch_assignments
      .filter((a) => a && a.branch_id)
      .map((a) => ({
        branch_id: a.branch_id,
        access_role: a.access_role || "staff",
        gate_ids: Array.isArray(a.gate_ids) ? a.gate_ids : [],
      }));
  } else if (Array.isArray(branch_ids) && branch_ids.length > 0) {
    normalizedBranchAssignments = branch_ids.filter(Boolean).map((bId) => ({
      branch_id: bId,
      access_role: "staff",
      gate_ids: Array.isArray(gate_ids) ? gate_ids : [],
    }));
  } else if (branch_id) {
    normalizedBranchAssignments = [{
      branch_id,
      access_role: branch_access_role || "staff",
      gate_ids: Array.isArray(gate_ids) ? gate_ids : [],
    }];
  } else if (user.branch_id) {
    normalizedBranchAssignments = [{
      branch_id: user.branch_id,
      access_role: branch_access_role || "staff",
      gate_ids: Array.isArray(gate_ids) ? gate_ids : [],
    }];
  }

  if (user.branch_id && normalizedBranchAssignments.some((a) => a.branch_id !== user.branch_id)) {
    throw new ApiError(403, "You can add staff only to your assigned branch");
  }
  company = company ?? null;
  department = department || null;
  position = position || null;
  birth_date = birth_date || null;
  first_name = normalizePersonName(first_name, "First name");
  last_name = normalizePersonName(last_name, "Last name");
  phone = normalizeIndianPhone(phone);
  if (!['employee', 'user'].includes(role) && !(allowOrganizationAdmin && role === "admin")) {
    throw new ApiError(400, "New staff can only be assigned employee or user access");
  }
  if (branch_access_role && !["staff", "branch_admin"].includes(branch_access_role)) {
    throw new ApiError(400, "Select valid access for this branch");
  }
  if (branch_access_role === "branch_admin" && role !== "user") {
    throw new ApiError(400, "A branch manager must have a user account");
  }
  if (branch_access_role && normalizedBranchAssignments.length === 0) throw new ApiError(400, "Select a branch for this account");
  if (!Array.isArray(gate_ids) || gate_ids.length > 50) throw new ApiError(400, "Select valid usual gates");
  if (gate_ids.length && role !== "user") throw new ApiError(400, "Only user accounts can have a usual gate assigned");
  if (gate_ids.length && normalizedBranchAssignments.length === 0) throw new ApiError(400, "Select a branch before assigning a usual gate");
  if (!Array.isArray(vehicles) || vehicles.length > 10) {
    throw new ApiError(400, "Add no more than 10 employee vehicles at a time");
  }
  const seenVehicleNumbers = new Set();
  const normalizedVehicles = vehicles.map((vehicle) => {
    const normalizedVehicle = normalizeEmployeeVehicle(vehicle);
    const vehicleNumber = normalizedVehicle.vehicle_number;
    const key = vehicleNumber.toLowerCase();
    if (seenVehicleNumbers.has(key)) throw new ApiError(400, "Vehicle numbers must be unique in this form");
    seenVehicleNumbers.add(key);
    return normalizedVehicle;
  });
  const normalizedEmail = String(email ?? "").trim().toLowerCase();
  const userExist = await userExistbyemailService(normalizedEmail);

  const userWithSamePhone = await sql`
    SELECT * FROM "Users" 
    WHERE phone=${phone}
  `;

  // if(userWithSamePhone) throw new ApiError(409, "Employee already exists.");

  if (userExist.length || userWithSamePhone.length > 0) {
    const audit_data = {
      ip: ip,
      action: "add_employee",
      audit_record: {
        updated_by: {
          ...user,
        },
        first_name,
        last_name,
        email,
        phone,
        company,
        department,
        position,
        role,
        birth_date,
        message: "Employee already exists",
      },
    };
    await auditService(audit_data, user.organization_id);
    throw new ApiError(409, "Employee with email or phone already exists");
  }

  if (department) {
    const [departmentExists] = await sql`
      SELECT id FROM "Departments"
      WHERE id = ${department} AND organization_id = ${user.organization_id}
    `;
    if (!departmentExists) throw new ApiError(400, "Select a department in this organization");
  }

  const password = crypto.randomBytes(32).toString("hex");
  const hashedPassword = await bcrypt.hash(password, 10);
  let created;
  try {
    created = await sql.begin(async (tx) => {
    const [lockedOrganization] = await tx`
      SELECT id FROM "Organizations"
      WHERE id = ${user.organization_id} AND is_active = true
      FOR UPDATE
    `;
    if (!lockedOrganization) throw new ApiError(403, "Organization is unavailable");
    // Organization admins are organization-wide accounts and do not belong to
    // a single branch. Regular team accounts still need a branch when the
    // organization has active branches.
    if (role !== "admin" && normalizedBranchAssignments.length === 0) {
      const [activeBranches] = await tx`
        SELECT count(*)::int AS count FROM "Branches"
        WHERE organization_id = ${user.organization_id} AND is_active IS TRUE
      `;
      if (activeBranches.count > 0) throw new ApiError(400, "Select the branch for this team account");
    }
    for (const assignment of normalizedBranchAssignments) {
      const [branch] = await tx`
        SELECT id FROM "Branches"
        WHERE id = ${assignment.branch_id} AND organization_id = ${user.organization_id} AND is_active IS TRUE
        FOR SHARE
      `;
      if (!branch) throw new ApiError(400, "Select an active branch in this organization");
      if (assignment.gate_ids.length) {
        const validGates = await tx`
          SELECT id FROM "Gates"
          WHERE organization_id = ${user.organization_id} AND branch_id = ${assignment.branch_id}
            AND is_active IS TRUE AND id = ANY(${assignment.gate_ids}::uuid[])
        `;
        if (validGates.length !== new Set(assignment.gate_ids).size) throw new ApiError(400, "Select active gates in the selected branch");
      }
    }
    if (role === "admin") {
      await assertAdminCapacity(tx, user.organization_id);
    } else {
      const [quota] = await tx`
      SELECT p.no_of_users,
             (SELECT COUNT(*)::int FROM "Users" u
              WHERE u.organization_id = o.id AND u.role IN ('employee', 'user', 'receptionist') AND u.is_active = true) AS used
      FROM "Organizations" o
      JOIN "Plans" p ON p.id = o.plan_id
      WHERE o.id = ${user.organization_id} AND o.is_active = true AND p.is_active = true
      `;
      if (!quota) throw new ApiError(403, "Organization plan is unavailable");
      if (quota.no_of_users != null && quota.used >= quota.no_of_users) {
        throw new ApiError(403, "User limit reached. Upgrade your plan to add more team members.");
      }
    }

    const [user_] = await tx`
        INSERT INTO "Users"
        ("first_name", "last_name", "email", "phone", "role", "password", "birth_date", "organization_id")
        VALUES
        (${first_name}, ${last_name}, ${normalizedEmail}, ${phone}, ${role}, ${hashedPassword}, ${birth_date}, ${user.organization_id})
        RETURNING "id", "first_name", "last_name", "email", "phone", "role" ,"organization_id"
    `;

    const [emp] = await tx`
        INSERT INTO "Employee"
        ("company", "department", "position", "user_id", "organization_id")
    VALUES
        (${company}, ${department || null}, ${position || null}, ${user_.id}, ${user.organization_id})
        RETURNING *
    `;
    for (const assignment of normalizedBranchAssignments) {
      await tx`
        INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
        VALUES (${user_.id}, ${user.organization_id}, ${assignment.branch_id}, ${assignment.access_role || "staff"})
        ON CONFLICT (user_id, branch_id) DO UPDATE
        SET access_role = EXCLUDED.access_role, updated_at = now()
      `;
      for (const gateId of assignment.gate_ids) {
        await tx`
          INSERT INTO "GateAssignments" (user_id, organization_id, branch_id, gate_id)
          VALUES (${user_.id}, ${user.organization_id}, ${assignment.branch_id}, ${gateId})
          ON CONFLICT DO NOTHING
        `;
      }
    }
    for (const vehicle of normalizedVehicles) {
      await tx`
        INSERT INTO "EmployeeVehicles"
          (employee_id, employee_name, employee_email, organization_id, vehicle_type,
           vehicle_number, make, model, color, notes, created_by)
        VALUES
          (${emp.id}, ${`${first_name} ${last_name}`.trim()}, ${normalizedEmail}, ${user.organization_id},
           ${vehicle.vehicle_type}, ${vehicle.vehicle_number}, ${String(vehicle.make || '').trim() || null},
           ${String(vehicle.model || '').trim() || null}, ${String(vehicle.color || '').trim() || null},
           ${String(vehicle.notes || '').trim() || null}, ${user.id})
      `;
    }
      return { user_, emp };
    });
  } catch (error) {
    if (error?.code === "23505") throw mapStaffUniqueConflict(error);
    throw error;
  }
  const publicAppUrl = getPublicAppUrl();

  try {
    const isAdminAccount = role === "admin";
    const branchManagerWelcome = branch_access_role === "branch_admin";
    const isStaffUserWithDashboard = role === "user" || role === "receptionist";
    const hasDashboardAccess = isAdminAccount || branchManagerWelcome || isStaffUserWithDashboard;

    let setupLink = `${publicAppUrl}/forget-password?email=${encodeURIComponent(email)}`;
    if (hasDashboardAccess && !branchManagerWelcome) {
      try {
        const inviteToken = generatePasswordResetToken();
        await issueEmailOtp(email, inviteToken, user.organization_id, "password_reset_link", 48 * 60 * 60);
        const setupUrl = new URL("/forget-password", publicAppUrl);
        setupUrl.searchParams.set("token", inviteToken);
        setupUrl.searchParams.set("email", email);
        setupLink = setupUrl.toString();
      } catch (tokenErr) {
        logSafeError("staff_invite_token_failed", tokenErr);
      }
    }

    const emailSubject = branchManagerWelcome
      ? `Your Visit MI branch manager account for ${company || "your organization"}`
      : isAdminAccount
      ? `You've been invited as an Organization Admin on Visit MI (${company || "your organization"})`
      : isStaffUserWithDashboard
      ? `You've been invited as staff on Visit MI (${company || "your organization"})`
      : `Welcome to Visit MI | Host profile created for ${company || "your organization"}`;

    const emailText = branchManagerWelcome
      ? `Welcome ${first_name}. Your branch manager account for ${company || "your organization"} · ${branch_name || "your branch"} is ready.\n\nEmail: ${email}\nTemporary password: ${password}\n\nSign in: ${publicAppUrl}/?email=${encodeURIComponent(email)}`
      : isAdminAccount
      ? `Welcome ${first_name}. You have been invited as an Organization Administrator for ${company || "your organization"} on Visit MI.\n\nSet up your password and get started: ${setupLink}`
      : isStaffUserWithDashboard
      ? `Welcome ${first_name}. You have been invited to join ${company || "your organization"} on Visit MI with dashboard access.\n\nSet up your password and get started: ${setupLink}`
      : `Welcome ${first_name}. You have been added as a team member and host for ${company || "your organization"} on Visit MI.\n\nWhen visitors schedule meetings with you or check in at the reception desk, you will receive real-time email notifications and one-click visitor approval requests directly in your inbox. No dashboard login is required.`;

    const emailContent = branchManagerWelcome
      ? `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(first_name)}</strong>, your branch manager account is ready for <strong>${escapeHtml(company || "your organization")}</strong> at <strong>${escapeHtml(branch_name || "your branch")}</strong>.</p>${emailDetailsTable([["Name", `${first_name} ${last_name}`], ["Email", email], ["Temporary password", password]])}<div style="margin:18px 0;padding:14px 16px;border:1px solid #fde68a;border-radius:10px;background:#fffbeb;color:#92400e;font-size:13px;line-height:1.5;"><strong>Security reminder:</strong> Sign in with your temporary password and update it immediately in your account settings.</div><div style="margin-top:24px;">${emailButton(`${publicAppUrl}/?email=${encodeURIComponent(email)}`, "Sign In to Visit MI")}</div>`
      : isAdminAccount
      ? `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(first_name)}</strong>, you have been invited to join <strong>${escapeHtml(company || "your organization")}</strong> as an <strong>Organization Administrator</strong> on Visit MI.</p>${emailDetailsTable([["Name", `${first_name} ${last_name}`], ["Email", email], ["Role", "Organization Admin"]])}<p style="margin:16px 0;font-size:14px;line-height:1.5;color:#475569;">Click the button below to set up your password and access the administration portal.</p><div style="margin-top:24px;">${emailButton(setupLink, "Set Up Password & Get Started")}</div>`
      : isStaffUserWithDashboard
      ? `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(first_name)}</strong>, you have been invited to join <strong>${escapeHtml(company || "your organization")}</strong> as staff on Visit MI.</p>${emailDetailsTable([["Name", `${first_name} ${last_name}`], ["Email", email], ["Role", "Staff"]])}<p style="margin:16px 0;font-size:14px;line-height:1.5;color:#475569;">Click the button below to set up your password and access your dashboard.</p><div style="margin-top:24px;">${emailButton(setupLink, "Set Up Password & Access Dashboard")}</div>`
      : `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(first_name)}</strong>, you have been added as a team member and host for <strong>${escapeHtml(company || "your organization")}</strong> on Visit MI.</p>${emailDetailsTable([["Name", `${first_name} ${last_name}`], ["Email", email], ["Role", "Host / Employee"]])}<div style="margin:20px 0;padding:16px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;"><p style="margin:0 0 8px;font-size:13px;font-weight:600;color:#0f172a;">How visitor notifications work:</p><ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;color:#475569;"><li>When a visitor arrives to meet you, you will receive real-time email alerts.</li><li>Walk-in visits can be approved or declined directly from your email with a single click—no password or dashboard login required.</li><li>Scheduled meetings will automatically sync to your calendar.</li></ul></div>`;

    await sendEmail({
      to: email,
      subject: emailSubject,
      text: emailText,
      html: buildBrandedEmail({
        title: `Welcome, ${first_name}`,
        preheader: branchManagerWelcome
          ? "Your branch manager account is ready."
          : isAdminAccount
          ? "Your organization admin account is ready to set up."
          : isStaffUserWithDashboard
          ? "Your staff account is ready to set up."
          : "Your host profile has been created.",
        content: emailContent,
      }),
    });
  } catch (error) {
    logSafeError("staff_welcome_email_failed", error, { operation: "send_welcome_email" });
  }

  return {
    user_: created.user_,
    emp: created.emp,
    ...(branch_access_role === "branch_admin" ? { temporary_password: password } : {}),
  };
};

const addOrganizationAdminService = async (data, user, ip) => {
  const email = String(data.email ?? "").trim().toLowerCase();
  const created = await addEmployeeService({
    ...data,
    email,
    birth_date: data.birth_date || null,
    company: data.company || user.company || "Organization",
    department: data.department || null,
    position: data.position || "Administrator",
    role: "admin",
    branch_ids: data.branch_ids,
    branch_assignments: data.branch_assignments,
    gate_ids: data.gate_ids,
  }, user, ip, true);
  return created.user_;
};

const addDepartmentService = async ({ name }, login_user) => {
  const normalizedName = String(name ?? "").trim().replace(/\s+/g, " ");
  if (!normalizedName) throw new ApiError(400, "Department name is required");
  const [dept] = await sql`
        INSERT INTO "Departments" ("name", "organization_id")
        VALUES (${normalizedName}, ${login_user.organization_id})
        ON CONFLICT (organization_id, (LOWER(name)))
          WHERE organization_id IS NOT NULL AND name IS NOT NULL
        DO NOTHING
        RETURNING *
    `;
  if (!dept) throw new ApiError(409, "This department already exists");
  return dept;
};

const updateEmployeeService = async (
  id,
  { first_name, last_name, birth_date, email, phone, company, department, position, role, branch_id, branch_ids, branch_assignments, gate_ids },
  user,
  ip,
) => {
  first_name = normalizePersonName(first_name, "First name");
  last_name = normalizePersonName(last_name, "Last name");
  phone = normalizeIndianPhone(phone);
  if (!['admin', 'user', 'employee'].includes(role)) {
    throw new ApiError(400, "Invalid organization role");
  }
  if (user.branch_id && role === "admin") {
    throw new ApiError(403, "Branch managers cannot create or edit organization admins");
  }
  if (user.branch_id && String(id) === String(user.id)) {
    throw new ApiError(403, "Branch managers cannot change their own team account");
  }
  email = String(email ?? "").trim().toLowerCase();
  if (department) {
    const [departmentExists] = await sql`
      SELECT id FROM "Departments"
      WHERE id = ${department} AND organization_id = ${user.organization_id}
    `;
    if (!departmentExists) throw new ApiError(400, "Select a department in this organization");
  }
  // Check user exists
  const [existingUser] = await sql`
        SELECT *
        FROM "Users"
        WHERE "id" = ${id}
          AND "organization_id" = ${user.organization_id}
    `;

  if (!existingUser) {
    const audit_data = {
      ip: ip,
      action: "update_employee",
      audit_record: {
        updated_by: {
          ...user,
        },
        first_name,
        last_name,
        email,
        phone,
        company,
        department,
        position,
        role,
        id,
        message: "Employee not found",
      },
    };
    await auditService(audit_data);
    throw new ApiError(404, "Employee not found");
  }

  let updated;
  try {
    updated = await sql.begin(async (tx) => {
    await tx`SELECT id FROM "Organizations" WHERE id = ${user.organization_id} FOR UPDATE`;
    const [currentUser] = await tx`
      SELECT role, is_active FROM "Users"
      WHERE id = ${id} AND organization_id = ${user.organization_id}
      FOR UPDATE
    `;
    if (!currentUser) throw new ApiError(404, "Employee not found");
    if (user.branch_id) {
      const [branchMember] = await tx`
        SELECT 1 FROM "BranchMemberships"
        WHERE user_id = ${id} AND organization_id = ${user.organization_id}
          AND branch_id = ${user.branch_id}
      `;
      if (!branchMember || currentUser.role === "admin") throw new ApiError(404, "Employee not found in this branch");
    }
    const [emailOwner] = await tx`
      SELECT id FROM "Users"
      WHERE LOWER(BTRIM(email)) = ${email} AND id <> ${id}
      LIMIT 1
    `;
    if (emailOwner) throw new ApiError(409, "This email is already registered. Use another email address.");
    if (role === "admin" && currentUser.role !== "admin") {
      await assertAdminCapacity(tx, user.organization_id, id);
    }
    if (currentUser.role === "admin" && currentUser.is_active && role !== "admin") {
      const [activeAdmins] = await tx`
        SELECT COUNT(*)::int AS count FROM "Users"
        WHERE organization_id = ${user.organization_id} AND role = 'admin' AND is_active = true
      `;
      if (activeAdmins.count <= 1) {
        throw new ApiError(409, "The last active organization admin cannot be changed to another role. Add or activate another admin first.");
      }
    }

    let [updatedEmployee] = await tx`
        UPDATE "Employee"
        SET
            "company" = ${company ?? null},
            "department" = ${department ?? null},
            "position" = ${position ?? (role === "admin" ? "Administrator" : null)}
          
        WHERE "user_id" = ${id}
          AND EXISTS (
            SELECT 1 FROM "Users" u
            WHERE u.id = "Employee".user_id
              AND u.organization_id = ${user.organization_id}
          )
        RETURNING *
    `;

    if (!updatedEmployee) {
      [updatedEmployee] = await tx`
        INSERT INTO "Employee" ("user_id", "organization_id", "company", "department", "position")
        VALUES (${id}, ${user.organization_id}, ${company ?? null}, ${department ?? null}, ${position ?? (role === "admin" ? "Administrator" : null)})
        RETURNING *
      `;
    }

    const [updatedUser] = await tx`
        UPDATE "Users"
        SET
            "first_name" = ${first_name},
            "last_name" = ${last_name},
            "email" = ${email},
            "phone" = ${phone},
            "role" = ${role},
            "birth_date" = ${birth_date ?? null}
        WHERE "id" = ${id}
          AND "organization_id" = ${user.organization_id}
        RETURNING
            "id",
            "first_name",
            "last_name",
            "email",
            "phone",
            "role"
    `;

    if (!updatedUser) throw new ApiError(404, "Employee not found");
    if (role === "employee") {
      await tx`DELETE FROM "GateAssignments" WHERE user_id = ${id} AND organization_id = ${user.organization_id}`;
    }
    const hasBranchUpdates = branch_assignments !== undefined || branch_ids !== undefined || branch_id !== undefined;
    if (hasBranchUpdates) {
        let normalizedBranchAssignments = [];
        if (Array.isArray(branch_assignments)) {
          normalizedBranchAssignments = branch_assignments
            .filter((a) => a && a.branch_id)
            .map((a) => ({
              branch_id: a.branch_id,
              access_role: a.access_role || "staff",
              gate_ids: Array.isArray(a.gate_ids) ? a.gate_ids : [],
            }));
        } else if (Array.isArray(branch_ids)) {
          normalizedBranchAssignments = branch_ids.filter(Boolean).map((bId) => ({
            branch_id: bId,
            access_role: "staff",
            gate_ids: Array.isArray(gate_ids) ? gate_ids : [],
          }));
        } else if (branch_id) {
          normalizedBranchAssignments = [{
            branch_id,
            access_role: "staff",
            gate_ids: Array.isArray(gate_ids) ? gate_ids : [],
          }];
        }

        const targetBranchIds = normalizedBranchAssignments.map((a) => a.branch_id);
        if (targetBranchIds.length === 0) {
          await tx`
            DELETE FROM "BranchMemberships"
            WHERE user_id = ${id} AND organization_id = ${user.organization_id}
              AND access_role <> 'branch_admin'
          `;
          await tx`
            DELETE FROM "GateAssignments"
            WHERE user_id = ${id} AND organization_id = ${user.organization_id}
          `;
        } else {
          await tx`
            DELETE FROM "BranchMemberships"
            WHERE user_id = ${id} AND organization_id = ${user.organization_id}
              AND access_role <> 'branch_admin'
              AND branch_id <> ALL(${targetBranchIds}::uuid[])
          `;
          await tx`
            DELETE FROM "GateAssignments"
            WHERE user_id = ${id} AND organization_id = ${user.organization_id}
              AND branch_id <> ALL(${targetBranchIds}::uuid[])
          `;
        }

        for (const assignment of normalizedBranchAssignments) {
          await tx`
            INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
            VALUES (${id}, ${user.organization_id}, ${assignment.branch_id}, ${assignment.access_role || "staff"})
            ON CONFLICT (user_id, branch_id) DO UPDATE SET updated_at = now()
          `;
          if (assignment.gate_ids.length > 0) {
            await tx`DELETE FROM "GateAssignments" WHERE user_id = ${id} AND branch_id = ${assignment.branch_id}`;
            for (const gateId of assignment.gate_ids) {
              await tx`
                INSERT INTO "GateAssignments" (user_id, organization_id, branch_id, gate_id)
                VALUES (${id}, ${user.organization_id}, ${assignment.branch_id}, ${gateId})
                ON CONFLICT DO NOTHING
              `;
            }
          }
        }
      }
    if (currentUser.role === "admin" && role !== "admin") {
      await tx`
        UPDATE "Organizations" o
        SET org_admin_id = (
          SELECT u.id FROM "Users" u
          WHERE u.organization_id = o.id AND u.role = 'admin' AND u.is_active = true
          ORDER BY u.created_at, u.id LIMIT 1
        )
        WHERE o.id = ${user.organization_id} AND o.org_admin_id = ${id}
      `;
    }
    return { user: updatedUser, employee: updatedEmployee, previousRole: currentUser.role };
    });
  } catch (error) {
    if (error?.code === "23505") throw mapStaffUniqueConflict(error);
    throw error;
  }
  if (updated.previousRole === "employee" && ["user", "admin"].includes(updated.user.role)) {
    const publicAppUrl = getPublicAppUrl();
    const fullName = `${updated.user.first_name} ${updated.user.last_name}`.trim();
    const isOrganizationAdmin = updated.user.role === "admin";
    try {
      await sendEmail({
        to: updated.user.email,
        subject: isOrganizationAdmin ? "Your Visit MI organization admin access is enabled" : "Your Visit MI dashboard access is enabled",
        text: isOrganizationAdmin
          ? `Hello ${fullName}. You have been assigned organization admin access in Visit MI. Sign in with ${updated.user.email}. Use Forgot password on the sign-in page to set your password: ${publicAppUrl}`
          : `Hello ${fullName}. You can now sign in to Visit MI with ${updated.user.email}. Your account is the same account you already use. If you have not set a password or have forgotten it, choose Forgot password on the sign-in page: ${publicAppUrl}`,
        html: buildBrandedEmail({
          title: isOrganizationAdmin ? "Your organization admin access is enabled" : "Your dashboard access is enabled",
          preheader: isOrganizationAdmin ? "Your Visit MI organization admin account is ready." : "Your Visit MI account can now sign in to the dashboard.",
          content: isOrganizationAdmin
            ? `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#51464a;">Hello ${escapeHtml(fullName)}, you have been assigned organization-wide admin access in Visit MI.</p>${emailDetailsTable([["Name", fullName], ["Sign-in email", updated.user.email]])}<p style="margin:20px 0;font-size:14px;line-height:1.6;color:#51464a;">Use <strong>Forgot password</strong> on the sign-in page to set a password for your account.</p><div style="margin-top:24px;">${emailButton(publicAppUrl, "Sign in to Visit MI")}</div>`
            : `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#51464a;">Hello ${escapeHtml(fullName)}, dashboard access has been enabled for your Visit MI account. Your employee profile and account stay together, so your existing profile remains available for visitor check-in and prescheduled visits.</p>${emailDetailsTable([["Name", fullName], ["Sign-in email", updated.user.email]])}<p style="margin:20px 0;font-size:14px;line-height:1.6;color:#51464a;">Your existing password continues to work. If you have not set a password or have forgotten it, choose <strong>Forgot password</strong> on the sign-in page.</p><div style="margin-top:24px;">${emailButton(publicAppUrl, "Sign in to Visit MI")}</div>`,
        }),
      });
    } catch (error) {
      logSafeError("staff_dashboard_access_email_failed", error, { operation: "notify_role_promotion" });
    }
  }
  return { user: updated.user, employee: updated.employee };
};

const updateOrganizationAdminService = async (id, data, user, ip) => {
  const result = await updateEmployeeService(
    id,
    {
      ...data,
      role: "admin",
      department: data.department || null,
      position: data.position || "Administrator",
      company: data.company || user.company || "Organization",
    },
    user,
    ip,
  );
  return {
    ...result.user,
    department: result.employee?.department || null,
    position: result.employee?.position || null,
    company: result.employee?.company || null,
    employee: result.employee,
  };
};

const updateMyOrganizationService = async (data, user) => {
  if (user?.role !== "admin" || !user.organization_id) {
    throw new ApiError(403, "Organization administrator access required");
  }
  const name = String(data.name ?? "").trim();
  const email = String(data.email ?? "").trim().toLowerCase();
  if (name.length < 2 || !email) throw new ApiError(400, "Organization name and email are required");
  const update = {
    name,
    email,
    phone: String(data.phone ?? "").trim(),
    address: String(data.address ?? "").trim() || null,
    city: String(data.city ?? "").trim(),
    state: String(data.state ?? "").trim(),
    country: String(data.country ?? "").trim(),
    pincode: String(data.pincode ?? "").trim(),
    gstin: String(data.gstin ?? "").trim() || null,
  };
  const [organization] = await sql`
    UPDATE "Organizations"
    SET ${sql(update)}, updated_at = NOW()
    WHERE id = ${user.organization_id}
    RETURNING id, name, slug, email, phone, address, city, state, country, pincode, gstin, updated_at
  `;
  if (!organization) throw new ApiError(404, "Organization not found");
  return organization;
};

const DEFAULT_DISCLAIMER_TEXT =
  "I confirm that the details provided are accurate and agree to follow all visitor safety, security, and confidentiality policies while on the premises.";

const updateCheckInConfigService = async (config, user) => {
  if (user?.role !== "admin" || !user.organization_id) {
    throw new ApiError(403, "Organization administrator access required");
  }
  const cleanConfig = {
    require_id_document: Boolean(config?.require_id_document),
    require_id_document_upload: Boolean(config?.require_id_document_upload),
    require_visitor_photo: config?.require_visitor_photo !== false,
    require_company: config?.require_company !== false,
    require_laptop: Boolean(config?.require_laptop),
    require_vehicle: Boolean(config?.require_vehicle),
    require_email: config?.require_email !== false,
    require_phone: config?.require_phone !== false,
    require_host: config?.require_host !== false,
    require_purpose: config?.require_purpose !== false,
    require_disclaimer: Boolean(config?.require_disclaimer),
    disclaimer_text: typeof config?.disclaimer_text === "string" && config.disclaimer_text.trim()
      ? config.disclaimer_text.trim().slice(0, 1000)
      : DEFAULT_DISCLAIMER_TEXT,
    require_compliance_documents: Boolean(config?.require_compliance_documents),
    compliance_documents: Array.isArray(config?.compliance_documents)
      ? config.compliance_documents.slice(0, 10).map((doc, idx) => ({
          id: typeof doc?.id === "string" && doc.id.trim() ? doc.id.trim() : `doc_${idx + 1}`,
          name: typeof doc?.name === "string" ? doc.name.trim().slice(0, 100) : `Document ${idx + 1}`,
          description: typeof doc?.description === "string" ? doc.description.trim().slice(0, 255) : "",
          is_mandatory: Boolean(doc?.is_mandatory),
        })).filter((doc) => doc.name.length > 0)
      : [],
    custom_id_types: Array.isArray(config?.custom_id_types)
      ? Array.from(
          new Set(
            config.custom_id_types
              .map((t) => (typeof t === "string" ? t.trim() : ""))
              .filter((t) => t.length > 0 && t.length <= 50)
          )
        ).slice(0, 15)
      : [],
    enabled_default_id_types: Array.isArray(config?.enabled_default_id_types) && config.enabled_default_id_types.length > 0
      ? config.enabled_default_id_types
          .map((t) => String(t).trim().toLowerCase())
          .filter((t) => ["aadhaar", "pan", "driving_license", "passport"].includes(t))
      : ["aadhaar", "pan", "driving_license", "passport"],
    require_visitor_category: Boolean(config?.require_visitor_category),
    enabled_default_categories: Array.isArray(config?.enabled_default_categories) && config.enabled_default_categories.length > 0
      ? config.enabled_default_categories
          .map((c) => String(c).trim().toLowerCase())
          .filter((c) => ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"].includes(c))
      : ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"],
    custom_visitor_categories: Array.isArray(config?.custom_visitor_categories)
      ? Array.from(
          new Set(
            config.custom_visitor_categories
              .map((c) => (typeof c === "string" ? c.trim() : ""))
              .filter((c) => c.length > 0 && c.length <= 50)
          )
        ).slice(0, 15)
      : [],
    default_visitor_category: typeof config?.default_visitor_category === "string" && config.default_visitor_category.trim()
      ? config.default_visitor_category.trim().toLowerCase().slice(0, 50)
      : "guest",
  };
  const [organization] = await sql`
    UPDATE "Organizations"
    SET checkin_form_config = ${sql.json(cleanConfig)}, updated_at = NOW()
    WHERE id = ${user.organization_id}
    RETURNING id, name, slug, checkin_form_config, updated_at
  `;
  if (!organization) throw new ApiError(404, "Organization not found");
  return organization;
};

const setOrganizationAdminStatusService = async (id, isActive, user) => sql.begin(async (tx) => {
  if (typeof isActive !== "boolean") throw new ApiError(400, "Admin status must be true or false");
  if (!isActive && String(id).toLowerCase() === String(user.id).toLowerCase()) {
    throw new ApiError(400, "You cannot deactivate your own admin account");
  }
  // Serialize admin status changes with admin creation and role-promotion paths.
  const [organization] = await tx`
    SELECT id FROM "Organizations"
    WHERE id = ${user.organization_id}
    FOR UPDATE
  `;
  if (!organization) throw new ApiError(404, "Organization not found");
  const [admin] = await tx`
    SELECT id, first_name, last_name, email, phone, role, organization_id, is_active FROM "Users"
    WHERE id = ${id} AND organization_id = ${user.organization_id}
      AND role = 'admin'
    FOR UPDATE
  `;
  if (!admin) throw new ApiError(404, "Organization admin not found");
  if (admin.is_active === isActive) return admin;

  if (isActive) {
    // Only active administrators consume plan seats. Reactivation must reserve
    // a seat just like adding or promoting another admin.
    await assertAdminCapacity(tx, user.organization_id, id);
    const [activated] = await tx`
      UPDATE "Users" SET is_active = true, session_version = session_version + 1
      WHERE id = ${id} AND organization_id = ${user.organization_id} AND role = 'admin'
      RETURNING id, first_name, last_name, email, phone, role, organization_id, is_active
    `;
    return activated;
  }

  const [activeAdmins] = await tx`
    SELECT COUNT(*)::int AS count
    FROM "Users"
    WHERE organization_id = ${user.organization_id}
      AND role = 'admin' AND is_active = true
  `;
  const [replacement] = await tx`
    SELECT id FROM "Users"
    WHERE organization_id = ${user.organization_id}
      AND role = 'admin' AND is_active = true AND id <> ${id}
    ORDER BY created_at, id
    LIMIT 1
    FOR UPDATE
  `;
  if (activeAdmins.count <= 1 || !replacement) {
    throw new ApiError(409, "The last active organization admin cannot be deactivated. Add or activate another admin first.");
  }
  const [deactivated] = await tx`
    UPDATE "Users" SET is_active = false, session_version = session_version + 1
    WHERE id = ${id} AND organization_id = ${user.organization_id} AND role = 'admin'
    RETURNING id, first_name, last_name, email, phone, role, organization_id, is_active
  `;
  await tx`
    UPDATE "Organizations" o
    SET org_admin_id = (
      SELECT u.id FROM "Users" u
      WHERE u.organization_id = o.id AND u.role = 'admin' AND u.is_active = true
      ORDER BY u.created_at, u.id LIMIT 1
    )
    WHERE o.id = ${user.organization_id} AND o.org_admin_id = ${id}
  `;
  return deactivated;
});

const deleteOrganizationAdminService = async (id, user) => {
  return await sql.begin(async (tx) => {
    if (String(id).toLowerCase() === String(user.id).toLowerCase()) {
      throw new ApiError(400, "You cannot delete your own administrator account");
    }

    const [organization] = await tx`
      SELECT id, name, org_admin_id
      FROM "Organizations"
      WHERE id = ${user.organization_id} AND is_active = true
      FOR UPDATE
    `;
    if (!organization) throw new ApiError(404, "Organization not found");

    if (String(organization.org_admin_id).toLowerCase() === String(id).toLowerCase()) {
      throw new ApiError(
        400,
        "The Main Admin (Account Owner) cannot be deleted. Transfer ownership to another administrator first using 'Make Main Admin'."
      );
    }

    const [targetAdmin] = await tx`
      SELECT id, first_name, last_name, email, phone, role, organization_id, is_active
      FROM "Users"
      WHERE id = ${id} AND organization_id = ${user.organization_id}
        AND role = 'admin'
      FOR UPDATE
    `;
    if (!targetAdmin) throw new ApiError(404, "Administrator not found in this organization");

    const [activeAdmins] = await tx`
      SELECT COUNT(*)::int AS count
      FROM "Users"
      WHERE organization_id = ${user.organization_id}
        AND role = 'admin' AND is_active = true
    `;
    if (targetAdmin.is_active && activeAdmins.count <= 1) {
      throw new ApiError(409, "The last active administrator cannot be removed. Add or activate another administrator first.");
    }

    // Retain appointment records while removing references to the deleted administrator.
    await tx`
      UPDATE "Appointments"
      SET schedule_by = CASE WHEN schedule_by = ${id} THEN NULL ELSE schedule_by END,
          approved_by = CASE WHEN approved_by = ${id} THEN NULL ELSE approved_by END,
          checkout_by = CASE WHEN checkout_by = ${id} THEN NULL ELSE checkout_by END,
          employee_id = CASE
            WHEN employee_id IN (SELECT e.id FROM "Employee" e WHERE e.user_id = ${id}) THEN NULL
            ELSE employee_id
          END
      WHERE (schedule_by = ${id} OR approved_by = ${id} OR checkout_by = ${id}
        OR employee_id IN (SELECT e.id FROM "Employee" e WHERE e.user_id = ${id}))
    `;

    // Clean up notifications belonging to the deleted account
    await tx`
      DELETE FROM "Notifications"
      WHERE user_id = ${id}
    `;

    // Preserve visitor history but detach any legacy visitor profile linked to this account
    await tx`
      UPDATE "Visitors"
      SET user_id = NULL
      WHERE user_id = ${id}
    `;

    await tx`
      DELETE FROM "Receptionist" WHERE user_id = ${id}
    `;

    // Delete linked employee record if it exists
    await tx`
      DELETE FROM "Employee"
      WHERE user_id = ${id}
        AND EXISTS (
          SELECT 1 FROM "Users" u
          WHERE u.id = "Employee".user_id
            AND u.organization_id = ${user.organization_id}
        )
    `;

    // Delete the administrator record from Users
    const [deletedAdmin] = await tx`
      DELETE FROM "Users"
      WHERE id = ${id}
        AND organization_id = ${user.organization_id}
        AND role = 'admin'
      RETURNING id, first_name, last_name, email, phone, role, organization_id, is_active, created_at
    `;

    return deletedAdmin;
  });
};

const transferOrganizationOwnershipService = async (targetAdminId, user, ip) => {
  const transferResult = await sql.begin(async (tx) => {
    const [lockedOrganization] = await tx`
      SELECT id, name, org_admin_id
      FROM "Organizations"
      WHERE id = ${user.organization_id} AND is_active = true
      FOR UPDATE
    `;
    if (!lockedOrganization) throw new ApiError(404, "Organization not found");

    const [targetAdmin] = await tx`
      SELECT id, first_name, last_name, email, role, is_active
      FROM "Users"
      WHERE id = ${targetAdminId} AND organization_id = ${user.organization_id}
      FOR UPDATE
    `;

    if (!targetAdmin) {
      throw new ApiError(404, "Administrator not found in this organization");
    }

    if (targetAdmin.role !== "admin") {
      throw new ApiError(400, "Only organization administrators can become the Main Admin");
    }

    if (!targetAdmin.is_active) {
      throw new ApiError(400, "Inactive administrators cannot become the Main Admin. Activate the administrator first.");
    }

    if (lockedOrganization.org_admin_id === targetAdmin.id) {
      throw new ApiError(400, "This administrator is already the Main Admin");
    }

    const previousAdminId = lockedOrganization.org_admin_id;

    const [updatedOrg] = await tx`
      UPDATE "Organizations"
      SET org_admin_id = ${targetAdmin.id}, updated_at = now()
      WHERE id = ${user.organization_id}
      RETURNING id, name, org_admin_id, updated_at
    `;

    const result = {
      success: true,
      message: `Account ownership successfully transferred to ${targetAdmin.first_name} ${targetAdmin.last_name}`.trim(),
      organization_id: updatedOrg.id,
      new_org_admin_id: updatedOrg.org_admin_id,
      previous_org_admin_id: previousAdminId,
      targetAdminName: `${targetAdmin.first_name} ${targetAdmin.last_name}`.trim(),
      targetAdminEmail: targetAdmin.email,
    };

    return result;
  });

  const audit_data = {
    ip,
    action: "organization_admin_ownership_transferred",
    audit_record: {
      performed_by: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      previous_org_admin_id: transferResult.previous_org_admin_id,
      new_org_admin_id: transferResult.new_org_admin_id,
      new_org_admin_name: transferResult.targetAdminName,
      new_org_admin_email: transferResult.targetAdminEmail,
      organization_id: user.organization_id,
      timestamp: new Date().toISOString(),
    },
  };
  try {
    await auditService(audit_data, user.organization_id);
  } catch (auditErr) {
    console.warn("Audit log failed for ownership transfer", auditErr);
  }

  return {
    success: transferResult.success,
    message: transferResult.message,
    organization_id: transferResult.organization_id,
    new_org_admin_id: transferResult.new_org_admin_id,
    previous_org_admin_id: transferResult.previous_org_admin_id,
  };
};

const updateUserService = async (
  id,
  { first_name, last_name, email, phone, role },
  login_user,
) => {
  if (!['admin', 'user', 'employee', 'receptionist'].includes(role)) {
    throw new ApiError(400, "Invalid organization role");
  }
  email = String(email ?? "").trim().toLowerCase();
  const [existingUser] = await sql`
        SELECT *
        FROM "Users"
        WHERE "id" = ${id} AND "organization_id" = ${login_user.organization_id}
    `;

  if (!existingUser) {
    throw new ApiError(404, "User not found");
  }
  return sql.begin(async (tx) => {
    await tx`SELECT id FROM "Organizations" WHERE id = ${login_user.organization_id} FOR UPDATE`;
    const [currentUser] = await tx`
      SELECT id, role, is_active FROM "Users"
      WHERE id = ${id} AND organization_id = ${login_user.organization_id}
      FOR UPDATE
    `;
    if (!currentUser) throw new ApiError(404, "User not found");
    if (role === "admin" && currentUser.role !== "admin") {
      await assertAdminCapacity(tx, login_user.organization_id, id);
    }
    if (currentUser.role === "admin" && currentUser.is_active && role !== "admin") {
      const [activeAdmins] = await tx`
        SELECT COUNT(*)::int AS count FROM "Users"
        WHERE organization_id = ${login_user.organization_id}
          AND role = 'admin' AND is_active = true
      `;
      if (activeAdmins.count <= 1) {
        throw new ApiError(409, "The last active organization admin cannot be changed to another role. Add or activate another admin first.");
      }
    }
    const [user] = await tx`
        UPDATE "Users"
        SET
            "first_name" = ${first_name},
            "last_name" = ${last_name},
            "email" = ${email},
            "phone" = ${phone},
            "role" = ${role}
        WHERE "id" = ${id} AND "organization_id" = ${login_user.organization_id}
        RETURNING
            "id",
            "first_name",
            "last_name",
            "email",
            "phone",
            "role"
    `;
    if (!user) throw new ApiError(404, "User not found");
    if (currentUser.role === "admin" && role !== "admin") {
      await tx`
        UPDATE "Organizations" o
        SET org_admin_id = (
          SELECT u.id FROM "Users" u
          WHERE u.organization_id = o.id AND u.role = 'admin' AND u.is_active = true
          ORDER BY u.created_at, u.id LIMIT 1
        )
        WHERE o.id = ${login_user.organization_id} AND o.org_admin_id = ${id}
      `;
    }
    return user;
  });
};

const deleteDeparmentService = async (id, user) => {
  return sql.begin(async (tx) => {
    const [existingDepartment] = await tx`
      SELECT id FROM "Departments"
      WHERE id = ${id} AND organization_id = ${user.organization_id}
      FOR UPDATE
    `;
    if (!existingDepartment) return null;

    await tx`
      UPDATE "Employee" e
      SET department = NULL
      FROM "Users" u
      WHERE e.user_id = u.id
        AND u.organization_id = ${user.organization_id}
        AND e.department = ${id}
    `;
    const [department] = await tx`
      DELETE FROM "Departments"
      WHERE id = ${id} AND organization_id = ${user.organization_id}
      RETURNING *
    `;
    return department ?? null;
  });
};
const deleteEmployeeService = async (id, user) => {
  return await sql.begin(async (tx) => {
    if (String(id).toLowerCase() === String(user.id).toLowerCase()) {
      throw new ApiError(400, "You cannot delete your own organization account");
    }
    // Verify the user belongs to the organization
    const [existingUser] = await tx`
      SELECT id, first_name, last_name, email, phone, role, organization_id, is_active, created_at
      FROM "Users"
      WHERE id = ${id}
        AND organization_id = ${user.organization_id}
      FOR UPDATE
    `;

    if (!existingUser) {
      throw new ApiError(404, "User not found");
    }
    if (existingUser.role === "admin") {
      throw new ApiError(409, "Organization admins must be deactivated through the organization admin workflow");
    }

    // Retain appointment records while removing references to the deleted team account.
    await tx`
      UPDATE "Appointments"
      SET schedule_by = CASE WHEN schedule_by = ${id} THEN NULL ELSE schedule_by END,
          approved_by = CASE WHEN approved_by = ${id} THEN NULL ELSE approved_by END,
          checkout_by = CASE WHEN checkout_by = ${id} THEN NULL ELSE checkout_by END,
          employee_id = CASE
            WHEN employee_id IN (SELECT e.id FROM "Employee" e WHERE e.user_id = ${id}) THEN NULL
            ELSE employee_id
          END
      WHERE (schedule_by = ${id} OR approved_by = ${id} OR checkout_by = ${id}
        OR employee_id IN (SELECT e.id FROM "Employee" e WHERE e.user_id = ${id}));
    `;

    // Notifications belong to the removed account and cannot be retained without its user FK.
    await tx`
      DELETE FROM "Notifications"
      WHERE user_id = ${id}
    `;

    // Preserve visitor history but detach any legacy visitor profile linked to this account.
    await tx`
      UPDATE "Visitors"
      SET user_id = NULL
      WHERE user_id = ${id}
    `;

    await tx`
      DELETE FROM "Receptionist" WHERE user_id = ${id}
    `;

    await tx`
      UPDATE "Organizations" o
      SET org_admin_id = (
        SELECT u.id FROM "Users" u
        WHERE u.organization_id = o.id AND u.role = 'admin' AND u.is_active = true
        ORDER BY u.created_at, u.id LIMIT 1
      )
      WHERE o.id = ${user.organization_id} AND o.org_admin_id = ${id}
    `;

    // Delete employee if it exists
    await tx`
      DELETE FROM "Employee"
      WHERE user_id = ${id}
        AND EXISTS (
          SELECT 1 FROM "Users" u
          WHERE u.id = "Employee".user_id
            AND u.organization_id = ${user.organization_id}
        );
    `;

    // Delete the user
    const [deletedUser] = await tx`
      DELETE FROM "Users"
      WHERE id = ${id}
        AND organization_id = ${user.organization_id}
      RETURNING id, first_name, last_name, email, phone, role, organization_id, is_active, created_at;
    `;

    return deletedUser;
  });
};

const getEmpbySearchService = async (search, org_plan, user = null) => {
  const page = 1,
    limit = 10;
  const offset = (page - 1) * limit;

  const users = await sql`
    SELECT
      u.first_name,
      u.last_name,
      u.email,
      e.position,
      COALESCE(e.id, u.id) AS employee_id,
      e.department AS department_id,
      d.name AS department_name,
      COALESCE((
        SELECT array_agg(b.name ORDER BY lower(b.name))
        FROM "BranchMemberships" bm
        JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
        WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id AND b.is_active IS TRUE
      ), ARRAY[]::text[]) AS branch_names
    FROM "Users" u

    LEFT JOIN "Employee" e
      ON e.user_id = u.id
    
    LEFT JOIN "Departments" d
      ON d.id = e.department AND d.organization_id = ${org_plan.organization_id}

    WHERE
      u.organization_id = ${org_plan.organization_id}
      AND u.is_active IS TRUE
      AND u.role IN ('employee', 'user', 'admin')
      AND (
        CONCAT(u.first_name, ' ', u.last_name)
          ILIKE ${`%${search}%`}

        OR u.first_name ILIKE ${`%${search}%`}

        OR u.last_name ILIKE ${`%${search}%`}

        OR u.email ILIKE ${`%${search}%`}

        OR CAST(u.phone AS TEXT)
          ILIKE ${`%${search}%`}
      )

    ORDER BY u.first_name ASC, u.last_name ASC

        LIMIT ${limit}
        OFFSET ${offset}
  `;

  return users;
};

const getAllAuditService = async (
  { page = 1, limit = 10, action, date },
  login_user,
) => {
  const offset = (page - 1) * limit;

  const audits = await sql`
    SELECT *
    FROM "Audits"
    WHERE
      organization_id = ${login_user.organization_id}
      AND (
        ${action || null}::text IS NULL
        OR LOWER("action"::text) = LOWER(${action || null})
      )

      AND (
        ${date || null}::text IS NULL
        OR "created_at"::date = ${date || null}::date
      )

    ORDER BY "created_at" DESC
    LIMIT ${limit}
    OFFSET ${offset}
  `;

  const [totalCountResult] = await sql`
    SELECT COUNT(*) AS total
    FROM "Audits"
    WHERE
      organization_id = ${login_user.organization_id}
      AND(
        ${action || null}::text IS NULL
        OR LOWER("action"::text) = LOWER(${action || null})
      )

      AND (
        ${date || null}::text IS NULL
        OR "created_at"::date = ${date || null}::date
      )
  `;

  const total = Number(totalCountResult.total);

  return {
    data: audits,
    pagination: {
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
      has_next_page: page * limit < total,
      has_prev_page: page > 1,
    },
  };
};

const getAuditActorLabel = (auditRecord, action) => {
  let record = auditRecord && typeof auditRecord === "object" ? auditRecord : {};
  if (typeof auditRecord === "string") {
    try {
      const parsed = JSON.parse(auditRecord);
      if (parsed && typeof parsed === "object") record = parsed;
    } catch {
      record = {};
    }
  }
  const candidates = [
    record.updated_by,
    record.performed_by,
    record.actor,
    record.checkin_by,
    record.login_user,
    record.profile,
    record.user,
  ];

  for (const candidate of candidates) {
    const source = candidate?.email && typeof candidate.email === "object"
      ? candidate.email
      : candidate;
    if (source && typeof source === "object") {
      const name = typeof source.name === "string"
        ? source.name.trim()
        : [source.first_name, source.last_name]
          .filter((part) => typeof part === "string" && part.trim())
          .join(" ")
          .trim();
      const email = typeof source.email === "string" ? source.email.trim() : "";
      const role = typeof source.role === "string" ? source.role.trim() : "";
      const label = [name, email].filter(Boolean).join(" · ");
      if (label) return label;
      if (role) return role;
    }
  }

  // Successful sign-in events record the signed-in account at the root of
  // audit_record rather than under updated_by.
  if (["signin", "signin_failed"].includes(String(action).toLowerCase())) {
    const name = typeof record.name === "string" ? record.name.trim() : "";
    const email = typeof record.email === "string" ? record.email.trim() : "";
    const label = [name, email].filter(Boolean).join(" · ");
    if (label) return label;
  }

  return "Not recorded";
};

const summarizeAuditDetails = (action, auditRecord) => {
  if (!auditRecord) return "—";
  let rec = auditRecord;
  if (typeof rec === "string") {
    try {
      rec = JSON.parse(rec);
    } catch {
      return rec;
    }
  }
  if (!rec || typeof rec !== "object") return String(rec || "—");

  const parts = [];

  if (rec.message && typeof rec.message === "string") {
    parts.push(rec.message);
  }

  const act = String(action || "").toLowerCase();

  if (act.includes("checkin") || act.includes("checkout") || act.includes("preschedule")) {
    const v = rec.visitor?.[0] || rec.visitorexist || rec.visitor || {};
    const visitorName = [v.first_name || rec.first_name, v.last_name || rec.last_name].filter(Boolean).join(" ");
    if (visitorName) parts.push(`Visitor: ${visitorName}`);
    if (rec.company || v.company) parts.push(`Company: ${rec.company || v.company}`);
    const host = rec.employee || {};
    const hostName = [host.first_name, host.last_name].filter(Boolean).join(" ") || rec.other_person_name;
    if (hostName) parts.push(`Host: ${hostName}`);
    if (rec.purpose) parts.push(`Purpose: ${rec.purpose}`);
  } else if (act.includes("vehicle")) {
    const v = rec.vehicle || rec;
    if (v.vehicle_number) parts.push(`Vehicle: ${v.vehicle_number}`);
    if (v.vehicle_type) parts.push(`Type: ${v.vehicle_type}`);
    if (v.make || v.model) parts.push(`Model: ${[v.make, v.model].filter(Boolean).join(" ")}`);
  } else if (act.includes("asset")) {
    const a = rec.asset || rec;
    if (a.asset_type) parts.push(`Asset: ${a.asset_type}`);
    if (a.serial_no) parts.push(`Serial: ${a.serial_no}`);
    if (a.status) parts.push(`Status: ${a.status}`);
    if (rec.return_notes) parts.push(`Return Notes: ${rec.return_notes}`);
  } else if (act.includes("ownership")) {
    if (rec.new_org_admin_name || rec.new_org_admin_email) {
      parts.push(`New Owner: ${[rec.new_org_admin_name, rec.new_org_admin_email ? `(${rec.new_org_admin_email})` : ""].filter(Boolean).join(" ")}`.trim());
    }
  } else if (act.includes("branch") || act.includes("gate")) {
    if (rec.branch?.name) parts.push(`Branch: ${rec.branch.name}`);
    if (rec.gate?.name) parts.push(`Gate: ${rec.gate.name}`);
  } else if (act.includes("organization") || act.includes("checkin_rules")) {
    if (rec.organization?.name) parts.push(`Organization: ${rec.organization.name}`);
    if (rec.status) parts.push(`Status: ${rec.status}`);
  } else if (act.includes("employee")) {
    const empName = [rec.first_name, rec.last_name].filter(Boolean).join(" ") || rec.name;
    if (empName) parts.push(`Employee: ${empName}`);
    if (rec.email) parts.push(`Email: ${rec.email}`);
    if (rec.department) parts.push(`Dept: ${rec.department}`);
    if (rec.position) parts.push(`Position: ${rec.position}`);
  } else if (act.includes("signin") || act.includes("logout")) {
    if (rec.email) parts.push(`Account: ${rec.email}`);
    if (rec.reason) parts.push(`Reason: ${rec.reason}`);
  } else if (act.includes("profile") || act.includes("password")) {
    const p = rec.profile || rec.user || rec;
    const pName = [p.first_name, p.last_name].filter(Boolean).join(" ") || p.name;
    if (pName) parts.push(`Name: ${pName}`);
    if (p.email) parts.push(`Email: ${p.email}`);
    if (rec.reason) parts.push(`Reason: ${rec.reason}`);
  }

  if (parts.length > 0) {
    return parts.join("  |  ");
  }

  const simpleKeys = Object.entries(rec)
    .filter(([k, v]) => typeof v === "string" || typeof v === "number" || typeof v === "boolean")
    .filter(([k]) => !["user_id", "organization_id", "branch_id", "gate_id", "id", "updated_by"].includes(k))
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
    .slice(0, 4);

  return simpleKeys.length > 0 ? simpleKeys.join("; ") : "Action completed";
};

const getAuditExportService = async ({ from_date, to_date, format = "xlsx" }, login_user) => {
  if (!["csv", "xlsx", "pdf"].includes(format)) {
    throw new ApiError(400, "Choose CSV, XLSX, or PDF format.");
  }

  const audits = await sql`
    SELECT
      TO_CHAR("created_at" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS') AS date_time,
      audit."action"::text AS action,
      COALESCE(audit."ip_address", '') AS ip_address,
      audit."audit_record",
      actor.first_name AS actor_first_name,
      actor.last_name AS actor_last_name,
      actor.email AS actor_email
    FROM "Audits" audit
    LEFT JOIN LATERAL (
      SELECT user_account.first_name, user_account.last_name, user_account.email
      FROM "Users" user_account
      WHERE user_account.id::text = COALESCE(
        audit."audit_record"->'updated_by'->>'id',
        audit."audit_record"->'performed_by'->>'id',
        audit."audit_record"->'actor'->>'id',
        audit."audit_record"->'checkin_by'->>'id',
        audit."audit_record"->'login_user'->>'id',
        audit."audit_record"->'profile'->>'id',
        audit."audit_record"->'user'->>'id',
        audit."audit_record"->>'user_id'
      )
        OR (
          audit."action"::text IN ('signin', 'signin_failed')
          AND LOWER(BTRIM(user_account.email)) = LOWER(BTRIM(audit."audit_record"->>'email'))
        )
      LIMIT 1
    ) actor ON true
    WHERE audit.organization_id = ${login_user.organization_id}
      AND DATE(audit."created_at" AT TIME ZONE 'Asia/Kolkata') BETWEEN ${from_date}::date AND ${to_date}::date
    ORDER BY audit."created_at" DESC
  `;

  const rows = audits.map((row) => ({
    date_time: row.date_time,
    action: row.action,
    performed_by: [row.actor_first_name, row.actor_last_name].filter(Boolean).join(" ").trim()
      ? `${[row.actor_first_name, row.actor_last_name].filter(Boolean).join(" ").trim()}${row.actor_email ? ` (${row.actor_email})` : ""}`
      : row.actor_email || getAuditActorLabel(row.audit_record, row.action),
    ip_address: row.ip_address || "—",
    details: summarizeAuditDetails(row.action, row.audit_record),
  }));
  const safeRows = rows.map((row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      const text = String(value ?? "");
      return [key, /^[=+@-]/.test(text) ? `'${text}` : text];
    }),
  ));
  const fileName = `audit-trail-${from_date}-to-${to_date}.${format}`;
  let fileBuffer;
  let mimeType;

  if (format === "csv") {
    const fields = [
      { label: "Date & time", value: "date_time" },
      { label: "Action", value: "action" },
      { label: "Performed by", value: "performed_by" },
      { label: "IP address", value: "ip_address" },
      { label: "Details", value: "details" },
    ];
    fileBuffer = Buffer.from(new Parser({ fields }).parse(safeRows), "utf8");
    mimeType = "text/csv; charset=utf-8";
  } else if (format === "xlsx") {
    const worksheet = XLSX.utils.aoa_to_sheet([
      ["Date & time", "Action", "Performed by", "IP address", "Details"],
      ...safeRows.map((row) => [row.date_time, row.action, row.performed_by, row.ip_address, row.details]),
    ]);
    worksheet["!cols"] = [{ wch: 22 }, { wch: 28 }, { wch: 38 }, { wch: 20 }, { wch: 80 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Audit Trail");
    fileBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  } else {
    fileBuffer = await new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: "A4",
        layout: "landscape",
        margin: 32,
        bufferPages: true,
      });
      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("error", reject);
      doc.on("end", () => resolve(Buffer.concat(chunks)));

      const PAGE_WIDTH = doc.page.width;
      const PAGE_HEIGHT = doc.page.height;
      const MARGIN_LEFT = 32;
      const MARGIN_TOP = 32;
      const MARGIN_BOTTOM = 36;
      const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT * 2;

      const formatActionName = (action) => {
        return String(action || "")
          .split("_")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");
      };

      const columns = [
        { key: "index", label: "#", width: 28, align: "center" },
        { key: "date_time", label: "Date & Time", width: 105, align: "left" },
        { key: "action", label: "Action", width: 95, align: "left" },
        { key: "performed_by", label: "Performed By", width: 155, align: "left" },
        { key: "ip_address", label: "IP Address", width: 85, align: "left" },
        { key: "details", label: "Details & Event Summary", width: 309, align: "left" },
      ];

      const drawReportHeader = () => {
        doc.font("Helvetica-Bold").fontSize(15).fillColor("#6f142b").text("Audit Trail Report", MARGIN_LEFT, MARGIN_TOP);
        doc.font("Helvetica").fontSize(8.5).fillColor("#64748b").text(
          `Date Range: ${from_date} to ${to_date}   |   Total Records: ${rows.length}`,
          MARGIN_LEFT,
          MARGIN_TOP + 18
        );

        const printDate = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
        doc.font("Helvetica").fontSize(8).fillColor("#94a3b8").text(
          `Generated: ${printDate}`,
          MARGIN_LEFT,
          MARGIN_TOP + 18,
          { width: CONTENT_WIDTH, align: "right" }
        );

        doc.strokeColor("#cbd5e1").lineWidth(0.75).moveTo(MARGIN_LEFT, MARGIN_TOP + 32).lineTo(MARGIN_LEFT + CONTENT_WIDTH, MARGIN_TOP + 32).stroke();
      };

      const HEADER_ROW_HEIGHT = 20;

      const drawTableHeader = (y) => {
        let x = MARGIN_LEFT;
        doc.rect(x, y, CONTENT_WIDTH, HEADER_ROW_HEIGHT).fill("#6f142b");

        doc.font("Helvetica-Bold").fontSize(8).fillColor("#ffffff");
        for (const col of columns) {
          doc.text(col.label, x + 4, y + 5.5, {
            width: col.width - 8,
            align: col.align,
            ellipsis: true,
          });
          x += col.width;
        }
      };

      drawReportHeader();
      let currentY = MARGIN_TOP + 40;

      if (rows.length === 0) {
        doc.rect(MARGIN_LEFT, currentY, CONTENT_WIDTH, 40).fillAndStroke("#f8fafc", "#e2e8f0");
        doc.font("Helvetica").fontSize(9.5).fillColor("#64748b").text(
          "No audit records found for the selected date range.",
          MARGIN_LEFT,
          currentY + 14,
          { width: CONTENT_WIDTH, align: "center" }
        );
      } else {
        drawTableHeader(currentY);
        currentY += HEADER_ROW_HEIGHT;

        doc.font("Helvetica").fontSize(7.5);

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const actionText = formatActionName(row.action);
          const performedByText = row.performed_by || "—";
          const detailsText = row.details || "—";
          const ipText = row.ip_address || "—";
          const dateTimeText = row.date_time || "—";

          const detailsHeight = doc.heightOfString(detailsText, { width: 309 - 8 });
          const performedByHeight = doc.heightOfString(performedByText, { width: 155 - 8 });
          const calculatedHeight = Math.max(detailsHeight, performedByHeight, 14);
          const rowHeight = Math.max(18, Math.min(60, calculatedHeight + 6));

          if (currentY + rowHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
            doc.addPage();
            drawReportHeader();
            currentY = MARGIN_TOP + 40;
            drawTableHeader(currentY);
            currentY += HEADER_ROW_HEIGHT;
            doc.font("Helvetica").fontSize(7.5);
          }

          const isEven = i % 2 === 0;
          const bgCol = isEven ? "#ffffff" : "#f8fafc";

          doc.rect(MARGIN_LEFT, currentY, CONTENT_WIDTH, rowHeight).fillAndStroke(bgCol, "#e2e8f0");

          let x = MARGIN_LEFT;

          // 1. Index
          doc.fillColor("#64748b").text(String(i + 1), x + 2, currentY + 4.5, {
            width: 28 - 4,
            align: "center",
          });
          x += 28;

          // 2. Date & Time
          doc.fillColor("#334155").text(dateTimeText, x + 4, currentY + 4.5, {
            width: 105 - 8,
            align: "left",
          });
          x += 105;

          // 3. Action
          doc.font("Helvetica-Bold").fillColor("#0f172a").text(actionText, x + 4, currentY + 4.5, {
            width: 95 - 8,
            align: "left",
          });
          doc.font("Helvetica");
          x += 95;

          // 4. Performed By
          doc.fillColor("#334155").text(performedByText, x + 4, currentY + 4.5, {
            width: 155 - 8,
            align: "left",
          });
          x += 155;

          // 5. IP Address
          doc.fillColor("#64748b").text(ipText, x + 4, currentY + 4.5, {
            width: 85 - 8,
            align: "left",
          });
          x += 85;

          // 6. Details
          doc.fillColor("#1e293b").text(detailsText, x + 4, currentY + 4.5, {
            width: 309 - 8,
            align: "left",
            lineBreak: true,
            ellipsis: true,
            height: rowHeight - 5,
          });

          currentY += rowHeight;
        }
      }

      const pages = doc.bufferedPageRange();
      for (let p = 0; p < pages.count; p++) {
        doc.switchToPage(p);
        doc.font("Helvetica").fontSize(7.5).fillColor("#94a3b8").text(
          `Page ${p + 1} of ${pages.count}   |   Confidential - Internal Audit Record`,
          MARGIN_LEFT,
          PAGE_HEIGHT - 22,
          { width: CONTENT_WIDTH, align: "center" }
        );
      }

      doc.end();
    });
    mimeType = "application/pdf";
  }

  return { fileName, mimeType, fileBuffer };
};

export {
  getALLEmployeesservice,
  getAllUserService,
  addEmployeeService,
  addOrganizationAdminService,
  addDepartmentService,
  updateEmployeeService,
  updateOrganizationAdminService,
  updateMyOrganizationService,
  updateCheckInConfigService,
  updateUserService,
  deleteDeparmentService,
  deleteEmployeeService,
  deleteOrganizationAdminService,
  setOrganizationAdminStatusService,
  transferOrganizationOwnershipService,
  getEmpbySearchService,
  getAllAuditService,
  getAuditExportService,
  getAuditActorLabel,
  summarizeAuditDetails,
};
