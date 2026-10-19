import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import { normalizeEmployeeVehicle } from "../utils/employeeVehicleValidation.js";

const searchValue = (value) => String(value || "").trim().slice(0, 100);
const paging = (query) => ({
  page: Math.max(1, Math.min(Number.parseInt(query.page, 10) || 1, 100000)),
  limit: Math.max(1, Math.min(Number.parseInt(query.limit, 10) || 50, 100)),
});

export const getEmployeeVehiclesForUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    throw new ApiError(400, "Invalid employee identifier");
  }
  const rows = await sql`
    SELECT v.id, v.vehicle_type, v.vehicle_number, v.make, v.model, v.color,
           v.notes, v.created_at, v.updated_at,
           u.id AS employee_user_id,
           COALESCE(NULLIF(concat_ws(' ', u.first_name, u.last_name), ''), v.employee_name) AS employee_name,
           COALESCE(u.email, v.employee_email) AS employee_email, u.phone,
           d.name AS department_name
    FROM "EmployeeVehicles" v
    JOIN "Employee" e ON e.id = v.employee_id AND e.organization_id = v.organization_id
    JOIN "Users" u ON u.id = e.user_id AND u.organization_id = v.organization_id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = v.organization_id
    WHERE u.id = ${userId}
      AND v.organization_id = ${req.user.organization_id}
      AND v.is_active = true
      AND (${req.user.branch_id ?? null}::uuid IS NULL OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id AND bm.branch_id = ${req.user.branch_id ?? null}::uuid
      ))
    ORDER BY v.created_at DESC
  `;
  sendResponse(res, 200, rows, "Employee vehicles loaded");
});

export const getEmployeeVehicles = asyncHandler(async (req, res) => {
  const search = searchValue(req.query.search);
  const { page, limit } = paging(req.query);
  const offset = (page - 1) * limit;
  const [count] = await sql`
    SELECT count(*) AS total
    FROM "EmployeeVehicles" v
    LEFT JOIN "Employee" e ON e.id = v.employee_id AND e.organization_id = v.organization_id
    LEFT JOIN "Users" u ON u.id = e.user_id AND u.organization_id = v.organization_id
    WHERE v.organization_id = ${req.user.organization_id} AND v.is_active = true
      AND (${req.user.branch_id ?? null}::uuid IS NULL OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = v.organization_id AND bm.branch_id = ${req.user.branch_id ?? null}::uuid
      ))
      AND (${search} = '' OR v.vehicle_number ILIKE ${`%${search}%`}
           OR u.first_name ILIKE ${`%${search}%`} OR u.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', u.first_name, u.last_name) ILIKE ${`%${search}%`}
           OR v.employee_name ILIKE ${`%${search}%`})
  `;
  const rows = await sql`
    SELECT v.id, v.vehicle_type, v.vehicle_number, v.make, v.model, v.color,
           v.notes, v.created_at, v.updated_at,
           u.id AS employee_user_id,
           COALESCE(NULLIF(concat_ws(' ', u.first_name, u.last_name), ''), v.employee_name) AS employee_name,
           COALESCE(u.email, v.employee_email) AS employee_email, u.phone,
           d.name AS department_name
    FROM "EmployeeVehicles" v
    LEFT JOIN "Employee" e ON e.id = v.employee_id AND e.organization_id = v.organization_id
    LEFT JOIN "Users" u ON u.id = e.user_id AND u.organization_id = v.organization_id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = v.organization_id
    WHERE v.organization_id = ${req.user.organization_id} AND v.is_active = true
      AND (${req.user.branch_id ?? null}::uuid IS NULL OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = v.organization_id AND bm.branch_id = ${req.user.branch_id ?? null}::uuid
      ))
      AND (${search} = '' OR v.vehicle_number ILIKE ${`%${search}%`}
           OR u.first_name ILIKE ${`%${search}%`} OR u.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', u.first_name, u.last_name) ILIKE ${`%${search}%`}
           OR v.employee_name ILIKE ${`%${search}%`})
    ORDER BY v.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
  const total = Number(count.total);
  sendResponse(res, 200, { data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, "Employee vehicles loaded");
});

export const getVisitorVehicles = asyncHandler(async (req, res) => {
  const search = searchValue(req.query.search);
  const { page, limit } = paging(req.query);
  const offset = (page - 1) * limit;
  const [count] = await sql`
    SELECT count(*) AS total
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    WHERE a.organization_id = ${req.user.organization_id}
      AND NULLIF(BTRIM(a.vehicle_no), '') IS NOT NULL
      AND (${req.user.branch_id ?? null}::uuid IS NULL OR a.branch_id = ${req.user.branch_id ?? null}::uuid)
      AND (${search} = '' OR a.vehicle_no ILIKE ${`%${search}%`}
           OR v.first_name ILIKE ${`%${search}%`} OR v.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', v.first_name, v.last_name) ILIKE ${`%${search}%`})
  `;
  const rows = await sql`
    SELECT a.id AS appointment_id, a.vehicle_no AS vehicle_number, a.date_time,
           a.check_in, a.check_out, a.is_preschedule, a.is_approve, a.is_rejected,
           a.visitor_company AS company, a.organization_id,
           v.id AS visitor_id, v.first_name, v.last_name, v.email, v.phone
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    WHERE a.organization_id = ${req.user.organization_id}
      AND NULLIF(BTRIM(a.vehicle_no), '') IS NOT NULL
      AND (${req.user.branch_id ?? null}::uuid IS NULL OR a.branch_id = ${req.user.branch_id ?? null}::uuid)
      AND (${search} = '' OR a.vehicle_no ILIKE ${`%${search}%`}
           OR v.first_name ILIKE ${`%${search}%`} OR v.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', v.first_name, v.last_name) ILIKE ${`%${search}%`})
    ORDER BY COALESCE(a.check_in, a.date_time, a.created_at) DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
  const total = Number(count.total);
  sendResponse(res, 200, { data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, "Visitor vehicle history loaded");
});

export const addEmployeeVehicle = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    throw new ApiError(400, "Invalid employee identifier");
  }
  const { vehicle_number: vehicleNumber, vehicle_type: vehicleType, ...details } = normalizeEmployeeVehicle(req.body);
  const vehicle = await sql.begin(async (tx) => {
    const [employee] = await tx`
      SELECT e.id, e.organization_id, u.first_name, u.last_name, u.email
      FROM "Employee" e JOIN "Users" u ON u.id = e.user_id
      WHERE e.user_id = ${userId}
        AND u.organization_id = ${req.user.organization_id}
        AND (e.organization_id = ${req.user.organization_id} OR e.organization_id IS NULL)
      FOR UPDATE OF e
    `;
    if (!employee) throw new ApiError(404, "Employee not found in this organization");

    // Older employee creation/import paths did not fill this tenant column.
    // Repair only a NULL value after confirming ownership from Users.
    if (!employee.organization_id) {
      await tx`
        UPDATE "Employee" SET organization_id = ${req.user.organization_id}
        WHERE id = ${employee.id} AND organization_id IS NULL
      `;
    }

    try {
      const [createdVehicle] = await tx`
        INSERT INTO "EmployeeVehicles"
          (employee_id, employee_name, employee_email, organization_id, vehicle_type, vehicle_number, make, model, color, notes, created_by)
        VALUES
          (${employee.id}, ${`${employee.first_name} ${employee.last_name}`.trim()}, ${employee.email}, ${req.user.organization_id}, ${vehicleType}, ${vehicleNumber},
           ${details.make || null}, ${details.model || null},
           ${details.color || null}, ${details.notes || null}, ${req.user.id})
        RETURNING id, vehicle_type, vehicle_number, make, model, color, notes, created_at
      `;
      return createdVehicle;
    } catch (error) {
      if (error?.code === "23505") throw new ApiError(409, "This vehicle number is already active in your organization");
      throw error;
    }
  });
  sendResponse(res, 201, vehicle, "Employee vehicle added");
});

export const archiveEmployeeVehicle = asyncHandler(async (req, res) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.vehicleId)) {
    throw new ApiError(400, "Invalid vehicle identifier");
  }
  const [vehicle] = await sql`
    UPDATE "EmployeeVehicles" SET is_active = false, updated_at = now()
    WHERE id = ${req.params.vehicleId} AND organization_id = ${req.user.organization_id} AND is_active = true
    RETURNING id
  `;
  if (!vehicle) throw new ApiError(404, "Vehicle not found");
  sendResponse(res, 200, vehicle, "Employee vehicle archived");
});
