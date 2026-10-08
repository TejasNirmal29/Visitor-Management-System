import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { userExistbyemailService } from "./auth.service.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";
import escapeHtml from "../utils/escapeHtml.js";
import { auditService } from "./audit.service.js";

const getALLEmployeesservice = async (
  { page = 1, limit = 10, search = "", department = null, role = null },
  user,
) => {
  const offset = (page - 1) * limit;

  // console.log(user.organization_id);

  // Employee Data
  const emp = await sql`
        SELECT 
            e.id AS employee_id,
            e.created_at AS employee_created_at,
            e.position,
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
    AND u.is_active = true

    AND (
        ${role || null}::varchar IS NULL
        OR u.role = ${role}
    )

        ORDER BY e.created_at DESC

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
    AND u.is_active = true

    AND (
        ${role || null}::varchar IS NULL
        OR u.role = ${role}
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

const assertAdminCapacity = async (tx, organizationId, userId) => {
  const [lockedOrganization] = await tx`
    SELECT id FROM "Organizations"
    WHERE id = ${organizationId} AND is_active = true
    FOR UPDATE
  `;
  if (!lockedOrganization) throw new ApiError(403, "Organization is unavailable");
  const [quota] = await tx`
    SELECT p.no_of_admins,
           (SELECT COUNT(*)::int FROM "Users" u
            WHERE u.organization_id = o.id AND u.role = 'admin' AND u.is_active = true AND u.id <> ${userId}) AS used
    FROM "Organizations" o
    JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${organizationId} AND o.is_active = true AND p.is_active = true
  `;
  if (!quota) throw new ApiError(403, "Organization plan is unavailable");
  if (quota.no_of_admins != null && quota.used >= quota.no_of_admins) {
    throw new ApiError(403, "Organization admin limit reached. Upgrade your plan to add another admin.");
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
  },
  user,
  ip,
) => {
  role = role || "employee";
  if (!['employee', 'user'].includes(role)) {
    throw new ApiError(400, "New staff can only be assigned employee or user access");
  }
  if (!Array.isArray(vehicles) || vehicles.length > 10) {
    throw new ApiError(400, "Add no more than 10 employee vehicles at a time");
  }
  const seenVehicleNumbers = new Set();
  const normalizedVehicles = vehicles.map((vehicle) => {
    const vehicleNumber = String(vehicle?.vehicle_number || "").trim().toUpperCase();
    const vehicleType = String(vehicle?.vehicle_type || "car").trim().toLowerCase();
    if (!vehicleNumber || vehicleNumber.length > 64 || !/^[a-z0-9 -]+$/i.test(vehicleNumber)) {
      throw new ApiError(400, "Enter a valid employee vehicle number");
    }
    if (!['car', 'motorcycle', 'scooter', 'van', 'truck', 'other'].includes(vehicleType)) {
      throw new ApiError(400, "Select a valid employee vehicle type");
    }
    const key = vehicleNumber.toLowerCase();
    if (seenVehicleNumbers.has(key)) throw new ApiError(400, "Vehicle numbers must be unique in this form");
    seenVehicleNumbers.add(key);
    const details = {
      make: String(vehicle?.make || '').trim(),
      model: String(vehicle?.model || '').trim(),
      color: String(vehicle?.color || '').trim(),
      notes: String(vehicle?.notes || '').trim(),
    };
    if (details.make.length > 100 || details.model.length > 100 || details.color.length > 50 || details.notes.length > 500) {
      throw new ApiError(400, "Employee vehicle details exceed the allowed length");
    }
    return { ...details, vehicle_number: vehicleNumber, vehicle_type: vehicleType };
  });
  const normalizedEmail = String(email ?? "").trim().toLowerCase();
  const userExist = await userExistbyemailService(normalizedEmail);

  if (userExist.length) {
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
    throw new ApiError(409, "Employee already exists");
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
    const [quota] = await tx`
      SELECT p.no_of_users,
             (SELECT COUNT(*)::int FROM "Users" u
              WHERE u.organization_id = o.id AND u.role IN ('employee', 'user') AND u.is_active = true) AS used
      FROM "Organizations" o
      JOIN "Plans" p ON p.id = o.plan_id
      WHERE o.id = ${user.organization_id} AND o.is_active = true AND p.is_active = true
    `;
    if (!quota) throw new ApiError(403, "Organization plan is unavailable");
    if (quota.no_of_users != null && quota.used >= quota.no_of_users) {
      throw new ApiError(403, "Staff seat limit reached. Upgrade your plan to add more staff.");
    }

    const [user_] = await tx`
        INSERT INTO "Users"
        ("first_name", "last_name", "email", "phone", "role", "password", "birth_date", "organization_id")
        VALUES
        (${first_name}, ${last_name}, ${normalizedEmail}, ${phone}, ${role}, ${hashedPassword}, ${birth_date}, ${user.organization_id})
        ON CONFLICT DO NOTHING
        RETURNING "id", "first_name", "last_name", "email", "phone", "role" ,"organization_id"
    `;
    if (!user_) throw new ApiError(409, "This email is already registered. Use another email address.");

    const [emp] = await tx`
        INSERT INTO "Employee"
        ("company", "department", "position", "user_id", "organization_id")
    VALUES
        (${company}, ${department || null}, ${position || null}, ${user_.id}, ${user.organization_id})
        RETURNING *
    `;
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
    if (error?.code === "23505") throw new ApiError(409, "A vehicle number or account already exists in this organization");
    throw error;
  }
  const publicAppUrl = getPublicAppUrl();

  try {
    await sendEmail({
      to: email,
      subject: "Welcome to VisitMi | Account Creation",
      html: `
                <h2>Welcome ${escapeHtml(first_name)}</h2>
                <p>Your VisitMi staff account has been created. Use the password reset option on the sign-in page to set a password.</p>
                <p>Name: ${escapeHtml(first_name)} ${escapeHtml(last_name)}</p>
                <p>Email: ${escapeHtml(email)}</p>
                <div >
                    <a href="${escapeHtml(publicAppUrl)}">Open VisitMi →</a>
                </div>
            `,
    });
  } catch (error) {
    console.error("Staff account created but welcome email failed:", error?.message || error);
  }

  return {
    user_: created.user_,
    emp: created.emp,
  };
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
  { first_name, last_name, birth_date,email, phone, company, department, position, role },
  user,
  ip,
) => {
  if (!['admin', 'user', 'employee'].includes(role)) {
    throw new ApiError(400, "Invalid organization role");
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

  const updated = await sql.begin(async (tx) => {
    if (role === "admin" && existingUser.role !== "admin") {
      await assertAdminCapacity(tx, user.organization_id, id);
    }

    const [updatedEmployee] = await tx`
        UPDATE "Employee"
        SET
            "company" = ${company},
            "department" = ${department},
            "position" = ${position}
          
        WHERE "user_id" = ${id}
          AND EXISTS (
            SELECT 1 FROM "Users" u
            WHERE u.id = "Employee".user_id
              AND u.organization_id = ${user.organization_id}
          )
        RETURNING *
    `;

    const [updatedUser] = await tx`
        UPDATE "Users"
        SET
            "first_name" = ${first_name},
            "last_name" = ${last_name},
            "email" = ${email},
            "phone" = ${phone},
            "role" = ${role},
            "birth_date" = ${birth_date}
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
    return { user: updatedUser, employee: updatedEmployee };
  });
  return updated;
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
    if (role === "admin" && existingUser.role !== "admin") {
      await assertAdminCapacity(tx, login_user.organization_id, id);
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
  return await sql.begin(async (sql) => {
    // Verify the user belongs to the organization
    const [existingUser] = await sql`
      SELECT *
      FROM "Users"
        WHERE id = ${id}
        AND organization_id = ${user.organization_id};
    `;

    if (!existingUser) {
      throw new ApiError(404, "User not found");
    }

    // Remove the reference from appointments
    await sql`
      UPDATE "Appointments"
      SET schedule_by = NULL
      WHERE schedule_by = ${id}
        AND organization_id = ${user.organization_id};
    `;

    await sql`
      UPDATE "Appointments"
      SET employee_id = NULL
      WHERE employee_id IN (
        SELECT e.id FROM "Employee" e WHERE e.user_id = ${id}
      )
        AND organization_id = ${user.organization_id};
    `;

    // Delete employee if it exists
    await sql`
      DELETE FROM "Employee"
      WHERE user_id = ${id}
        AND EXISTS (
          SELECT 1 FROM "Users" u
          WHERE u.id = "Employee".user_id
            AND u.organization_id = ${user.organization_id}
        );
    `;

    // Delete the user
    const [deletedUser] = await sql`
      DELETE FROM "Users"
      WHERE id = ${id}
        AND organization_id = ${user.organization_id}
      RETURNING id, first_name, last_name, email, phone, role, organization_id, is_active, created_at;
    `;

    return deletedUser;
  });
};

const getEmpbySearchService = async (search, org_plan) => {
  const page = 1,
    limit = 10;
  const offset = (page - 1) * limit;

  const users = await sql`
    SELECT
      u.first_name,
      u.last_name,
      u.email,
      u.phone,
      e.position,
      COALESCE(e.id, u.id) AS employee_id,
      e.department AS department_id,
      d.name AS department_name
    FROM "Users" u

    LEFT JOIN "Employee" e
      ON e.user_id = u.id
    
    LEFT JOIN "Departments" d
      ON d.id = e.department AND d.organization_id = ${org_plan.organization_id}

    WHERE
      u.organization_id = ${org_plan.organization_id}
    AND  u.role IN ('employee', 'user', 'admin')
      AND (
        CONCAT(u.first_name, ' ', u.last_name)
          ILIKE ${`%${search}%`}

        OR u.first_name ILIKE ${`%${search}%`}

        OR u.last_name ILIKE ${`%${search}%`}

        OR u.email ILIKE ${`%${search}%`}

        OR CAST(u.phone AS TEXT)
          ILIKE ${`%${search}%`}
      )

    ORDER BY u.first_name ASC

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

export {
  getALLEmployeesservice,
  getAllUserService,
  addEmployeeService,
  addDepartmentService,
  updateEmployeeService,
  updateUserService,
  deleteDeparmentService,
  deleteEmployeeService,
  getEmpbySearchService,
  getAllAuditService,
};
