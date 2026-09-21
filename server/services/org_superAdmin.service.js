import bcrypt from "bcryptjs";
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
            e.*,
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
            ON d.id = e.department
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
            ON d.id = e.department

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

  // Users
  const users = await sql`
        SELECT 
            id,
            CONCAT(first_name, ' ', last_name) AS full_name,
            first_name,
            last_name,
            email,
            phone,
            role,
            last_login,
            created_at

        FROM "Users"

        WHERE 
         role IN ('visitor')
         AND (organization_id = ${login_user.organization_id})
        AND (
                ${search || ""} = ''

                OR email ILIKE ${"%" + search + "%"}
                OR first_name ILIKE ${"%" + search + "%"}
                OR last_name ILIKE ${"%" + search + "%"}
            )

            AND (
                ${role || ""} = ''
                OR role = ${role}
            )

        ORDER BY created_at DESC

        LIMIT ${limit}
        OFFSET ${offset}
    `;

  // Total Count
  const [total_count] = await sql`
        SELECT 
            COUNT(*) AS total_count

        FROM "Users"

        WHERE 
            (organization_id = ${login_user.organization_id})
          AND  (
                ${search || ""} = ''

                OR email ILIKE ${"%" + search + "%"}
                OR first_name ILIKE ${"%" + search + "%"}
                OR last_name ILIKE ${"%" + search + "%"}
            )

            AND (
                ${role || ""} = ''
                OR role = ${role}
            )    `;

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
  },
  user,
  ip,
) => {
  const userExist = await userExistbyemailService(email);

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

  const password = "Pass@123";

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const [user_] = await sql`
        INSERT INTO "Users"
        ("first_name", "last_name", "email", "phone", "role", "password", "birth_date", "organization_id")
        VALUES
        (${first_name}, ${last_name}, ${email}, ${phone}, ${role}, ${hashedPassword}, ${birth_date}, ${user.organization_id})
        RETURNING "id", "first_name", "last_name", "email", "phone", "role" ,"organization_id"
    `;

  const [emp] = await sql`
        INSERT INTO "Employee"
        ("company", "department", "position", "user_id")
        VALUES
        (${company}, ${department}, ${position}, ${user_.id})
        RETURNING *
    `;
  const publicAppUrl = getPublicAppUrl();

  if (role === "user") {
    await sendEmail({
      to: email,
      subject: "Welcome to VisitMi | Account Creation",
      html: `
                <h2>Welcome ${escapeHtml(first_name)}</h2>
                <p>Thank you for registering with VMS. Your account has been created successfully.
                Below are the details -- please keep them safe and do not share your credentials
                with anyone.</p>
                <p>Your Signup Details</p>
                <p>Name: ${escapeHtml(first_name)} ${escapeHtml(last_name)}</p>
                <p>Email: ${escapeHtml(email)}</p>
                <p>Password: ${escapeHtml(password)}</p>
                <div >
                    <a href="${escapeHtml(publicAppUrl)}">Signin to Your Account →</a>
                </div>
            `,
    });
  }

  return {
    user_,
    emp,
  };
};

const addDepartmentService = async ({ name }, login_user) => {
  const dept = await sql`
        INSERT INTO "Departments" ("name", "organization_id")
        VALUES (${name}, ${login_user.organization_id})
        RETURNING *
    `;
  return dept;
};

const updateEmployeeService = async (
  id,
  { first_name, last_name, birth_date,email, phone, company, department, position, role },
  user,
  ip,
) => {
  // Check user exists
  const [existingUser] = await sql`
        SELECT *
        FROM "Users"
        WHERE "id" = ${id}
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

  // Update Employee table
  const [updatedEmployee] = await sql`
        UPDATE "Employee"
        SET
            "company" = ${company},
            "department" = ${department},
            "position" = ${position}
          
        WHERE "user_id" = ${id}
        RETURNING *
    `;

  // Update Users table
  const [updatedUser] = await sql`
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

  return {
    user: updatedUser,
    employee: updatedEmployee,
  };
};

const updateUserService = async (
  id,
  { first_name, last_name, email, phone, role },
  login_user,
) => {
  const [existingUser] = await sql`
        SELECT *
        FROM "Users"
        WHERE "id" = ${id} AND "organization_id" = ${login_user.organization_id}
    `;

  if (!existingUser) {
    throw new ApiError(404, "User not found");
  }
  const [user] = await sql`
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
  return user;
};

const deleteDeparmentService = async (id, user) => {
  const dept = await sql`
        DELETE FROM "Departments"
        WHERE id = ${id} AND organization_id = ${user.organization_id}
        RETURNING *
    `;
  return dept;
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
      WHERE schedule_by = ${id};
    `;

    // Delete employee if it exists
    await sql`
      DELETE FROM "Employee"
      WHERE user_id = ${id};
    `;

    // Delete the user
    const [deletedUser] = await sql`
      DELETE FROM "Users"
      WHERE id = ${id}
        AND organization_id = ${user.organization_id}
      RETURNING *;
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
      e.id AS employee_id,
      e.department AS department_id,
      d.name AS department_name
    FROM "Users" u

    INNER JOIN "Employee" e
      ON e.user_id = u.id
    
    LEFT JOIN "Departments" d
      ON d.id = e.department AND d.organization_id = ${org_plan.organization_id}

    WHERE
      u.organization_id = ${org_plan.organization_id}
    AND  (
        u.role = 'employee'
        OR u.role = 'user'
        OR u.role = 'admin'
      )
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
