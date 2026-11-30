import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import { normalizeEmployeeVehicle } from "../utils/employeeVehicleValidation.js";
import { auditService } from "../services/audit.service.js";
import XLSX from "xlsx";

const searchValue = (value) => String(value || "").trim().slice(0, 100);
const paging = (query) => ({
  page: Math.max(1, Math.min(Number.parseInt(query.page, 10) || 1, 100000)),
  limit: Math.max(1, Math.min(Number.parseInt(query.limit, 10) || 50, 100)),
});
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const getAdminBranchId = (req) =>
  req.user?.role === "admin" && typeof req.query?.branch_id === "string" && UUID_RE.test(req.query.branch_id.trim())
    ? req.query.branch_id.trim()
    : null;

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
      AND (${req.user.branch_id ?? null}::uuid IS NULL OR u.role = 'admin' OR EXISTS (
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
  const adminBranchId = getAdminBranchId(req);
  const effectiveBranchId = adminBranchId ?? req.user.branch_id ?? null;
  const [count] = await sql`
    SELECT count(*) AS total
    FROM "EmployeeVehicles" v
    LEFT JOIN "Employee" e ON e.id = v.employee_id AND e.organization_id = v.organization_id
    LEFT JOIN "Users" u ON u.id = e.user_id AND u.organization_id = v.organization_id
    WHERE v.organization_id = ${req.user.organization_id} AND v.is_active = true
      AND (${effectiveBranchId}::uuid IS NULL OR (${!adminBranchId} AND u.role = 'admin') OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = v.organization_id AND bm.branch_id = ${effectiveBranchId}::uuid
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
      AND (${effectiveBranchId}::uuid IS NULL OR (${!adminBranchId} AND u.role = 'admin') OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = v.organization_id AND bm.branch_id = ${effectiveBranchId}::uuid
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
  const adminBranchId = getAdminBranchId(req);
  const effectiveBranchId = adminBranchId ?? req.user.branch_id ?? null;
  const [count] = await sql`
    SELECT count(*) AS total
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    WHERE a.organization_id = ${req.user.organization_id}
      AND NULLIF(BTRIM(a.vehicle_no), '') IS NOT NULL
      AND (${effectiveBranchId}::uuid IS NULL OR a.branch_id = ${effectiveBranchId}::uuid)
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
      AND (${effectiveBranchId}::uuid IS NULL OR a.branch_id = ${effectiveBranchId}::uuid)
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
  const isOrgAdmin = req.user.role === "admin";
  const branchId = req.user.branch_id ?? null;
  const { vehicle_number: vehicleNumber, vehicle_type: vehicleType, ...details } = normalizeEmployeeVehicle(req.body);
  const vehicle = await sql.begin(async (tx) => {
    const [userRow] = await tx`
      SELECT u.id, u.organization_id, u.first_name, u.last_name, u.email, u.role
      FROM "Users" u
      WHERE u.id = ${userId}
        AND u.organization_id = ${req.user.organization_id}
        AND u.role IN ('employee', 'admin', 'user')
        AND u.is_active = true
        AND (${isOrgAdmin} OR (${branchId}::uuid IS NOT NULL AND (
          u.role = 'admin' OR EXISTS (
            SELECT 1 FROM "BranchMemberships" bm
            WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id AND bm.branch_id = ${branchId}::uuid
          )
        )))
      FOR UPDATE
    `;
    if (!userRow) throw new ApiError(404, "Employee or admin not found in this organization or branch");

    let [employee] = await tx`
      SELECT e.id, e.organization_id
      FROM "Employee" e
      WHERE e.user_id = ${userId}
        AND (e.organization_id = ${req.user.organization_id} OR e.organization_id IS NULL)
      FOR UPDATE
    `;

    let employeeId = employee?.id;
    if (!employeeId) {
      const [newEmp] = await tx`
        INSERT INTO "Employee" (user_id, organization_id, position)
        VALUES (${userId}, ${req.user.organization_id}, ${userRow.role === "admin" ? "Administrator" : null})
        RETURNING id, organization_id
      `;
      employeeId = newEmp.id;
    } else if (!employee.organization_id) {
      await tx`
        UPDATE "Employee" SET organization_id = ${req.user.organization_id}
        WHERE id = ${employeeId} AND organization_id IS NULL
      `;
    }

    try {
      const [createdVehicle] = await tx`
        INSERT INTO "EmployeeVehicles"
          (employee_id, employee_name, employee_email, organization_id, vehicle_type, vehicle_number, make, model, color, notes, created_by)
        VALUES
          (${employeeId}, ${`${userRow.first_name} ${userRow.last_name}`.trim()}, ${userRow.email}, ${req.user.organization_id}, ${vehicleType}, ${vehicleNumber},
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
  await auditService({
    ip: req.ip,
    action: "employee_vehicle_added",
    audit_record: {
      updated_by: req.user,
      vehicle: {
        id: vehicle.id,
        vehicle_number: vehicle.vehicle_number,
        vehicle_type: vehicle.vehicle_type,
        make: vehicle.make,
        model: vehicle.model,
      },
      employee_id: userId,
      message: `Employee vehicle ${vehicle.vehicle_number} registered`,
    },
  }, req.user.organization_id);
  sendResponse(res, 201, vehicle, "Employee vehicle added");
});

export const archiveEmployeeVehicle = asyncHandler(async (req, res) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.vehicleId)) {
    throw new ApiError(400, "Invalid vehicle identifier");
  }
  const isOrgAdmin = req.user.role === "admin";
  const branchId = req.user.branch_id ?? null;

  const [vehicle] = await sql`
    UPDATE "EmployeeVehicles" v
    SET is_active = false, updated_at = now()
    FROM "Employee" e
    JOIN "Users" u ON u.id = e.user_id AND u.organization_id = e.organization_id
    WHERE v.id = ${req.params.vehicleId}
      AND v.employee_id = e.id
      AND v.organization_id = ${req.user.organization_id}
      AND v.is_active = true
      AND (${isOrgAdmin} OR (${branchId}::uuid IS NOT NULL AND (
        u.role = 'admin' OR EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          WHERE bm.user_id = u.id AND bm.organization_id = v.organization_id AND bm.branch_id = ${branchId}::uuid
        )
      )))
    RETURNING v.id, v.vehicle_number
  `;
  if (!vehicle) throw new ApiError(404, "Vehicle not found");
  await auditService({
    ip: req.ip,
    action: "employee_vehicle_archived",
    audit_record: {
      updated_by: req.user,
      vehicle_id: req.params.vehicleId,
      vehicle_number: vehicle.vehicle_number,
      message: `Employee vehicle ${vehicle.vehicle_number || req.params.vehicleId} archived`,
    },
  }, req.user.organization_id);
  sendResponse(res, 200, vehicle, "Employee vehicle archived");
});

export const exportEmployeeVehicles = asyncHandler(async (req, res) => {
  const search = searchValue(req.query.search);
  const format = String(req.query.format || "xlsx").toLowerCase() === "csv" ? "csv" : "xlsx";
  const fromDate = req.query.from_date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.from_date).trim())
    ? String(req.query.from_date).trim()
    : null;
  const toDate = req.query.to_date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.to_date).trim())
    ? String(req.query.to_date).trim()
    : null;
  const adminBranchId = getAdminBranchId(req);
  const effectiveBranchId = adminBranchId ?? req.user.branch_id ?? null;

  const rows = await sql`
    SELECT v.id, v.vehicle_type, v.vehicle_number, v.make, v.model, v.color,
           v.notes,
           TO_CHAR(v.created_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH12:MI AM') AS added_on,
           COALESCE(NULLIF(concat_ws(' ', u.first_name, u.last_name), ''), v.employee_name) AS employee_name,
           COALESCE(u.email, v.employee_email) AS employee_email, u.phone,
           d.name AS department_name
    FROM "EmployeeVehicles" v
    LEFT JOIN "Employee" e ON e.id = v.employee_id AND e.organization_id = v.organization_id
    LEFT JOIN "Users" u ON u.id = e.user_id AND u.organization_id = v.organization_id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = v.organization_id
    WHERE v.organization_id = ${req.user.organization_id} AND v.is_active = true
      AND (${effectiveBranchId}::uuid IS NULL OR (${!adminBranchId} AND u.role = 'admin') OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = v.organization_id AND bm.branch_id = ${effectiveBranchId}::uuid
      ))
      AND (${search} = '' OR v.vehicle_number ILIKE ${`%${search}%`}
           OR u.first_name ILIKE ${`%${search}%`} OR u.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', u.first_name, u.last_name) ILIKE ${`%${search}%`}
           OR v.employee_name ILIKE ${`%${search}%`})
      AND (${fromDate}::date IS NULL OR DATE(v.created_at AT TIME ZONE 'Asia/Kolkata') >= ${fromDate}::date)
      AND (${toDate}::date IS NULL OR DATE(v.created_at AT TIME ZONE 'Asia/Kolkata') <= ${toDate}::date)
    ORDER BY v.created_at DESC
  `;

  const formatted = rows.map((r) => ({
    "Vehicle Number": r.vehicle_number || "—",
    "Vehicle Type": r.vehicle_type ? r.vehicle_type.charAt(0).toUpperCase() + r.vehicle_type.slice(1) : "—",
    "Make": r.make || "—",
    "Model": r.model || "—",
    "Color": r.color || "—",
    "Employee Name": r.employee_name || "—",
    "Employee Email": r.employee_email || "—",
    "Phone": r.phone || "—",
    "Department": r.department_name || "—",
    "Notes": r.notes || "—",
    "Added On": r.added_on || "—",
  }));

  const worksheet = XLSX.utils.json_to_sheet(formatted);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Employee Vehicles");
  const fileBuffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: format === "csv" ? "csv" : "xlsx",
  });
  const mimeType = format === "csv"
    ? "text/csv; charset=utf-8"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const today = new Date().toISOString().slice(0, 10);
  const fileName = fromDate && toDate
    ? `employee-vehicles-${fromDate}-to-${toDate}.${format}`
    : `employee-vehicles-${today}.${format}`;

  res.setHeader("Content-Type", mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.status(200).send(fileBuffer);
});

export const exportVisitorVehicles = asyncHandler(async (req, res) => {
  const search = searchValue(req.query.search);
  const format = String(req.query.format || "xlsx").toLowerCase() === "csv" ? "csv" : "xlsx";
  const fromDate = req.query.from_date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.from_date).trim())
    ? String(req.query.from_date).trim()
    : null;
  const toDate = req.query.to_date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.to_date).trim())
    ? String(req.query.to_date).trim()
    : null;
  const adminBranchId = getAdminBranchId(req);
  const effectiveBranchId = adminBranchId ?? req.user.branch_id ?? null;

  const rows = await sql`
    SELECT a.id AS appointment_id, a.vehicle_no AS vehicle_number,
           TO_CHAR(a.date_time AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH12:MI AM') AS visit_date,
           TO_CHAR(a.check_in AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH12:MI AM') AS check_in_time,
           TO_CHAR(a.check_out AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH12:MI AM') AS check_out_time,
           a.is_preschedule, a.is_approve, a.is_rejected,
           a.visitor_company AS company,
           a.pass_id,
           v.first_name, v.last_name, v.email, v.phone,
           COALESCE(NULLIF(concat_ws(' ', eu.first_name, eu.last_name), ''), a.other_person_name) AS host_name,
           COALESCE(ed.name, a.other_department) AS host_department
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    LEFT JOIN "Employee" e ON e.id = a.employee_id AND e.organization_id = a.organization_id
    LEFT JOIN "Users" eu ON eu.id = e.user_id AND eu.organization_id = a.organization_id
    LEFT JOIN "Departments" ed ON ed.id = e.department AND ed.organization_id = a.organization_id
    WHERE a.organization_id = ${req.user.organization_id}
      AND NULLIF(BTRIM(a.vehicle_no), '') IS NOT NULL
      AND (${effectiveBranchId}::uuid IS NULL OR a.branch_id = ${effectiveBranchId}::uuid)
      AND (${search} = '' OR a.vehicle_no ILIKE ${`%${search}%`}
           OR v.first_name ILIKE ${`%${search}%`} OR v.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', v.first_name, v.last_name) ILIKE ${`%${search}%`})
      AND (${fromDate}::date IS NULL OR DATE(COALESCE(a.check_in, a.date_time, a.created_at) AT TIME ZONE 'Asia/Kolkata') >= ${fromDate}::date)
      AND (${toDate}::date IS NULL OR DATE(COALESCE(a.check_in, a.date_time, a.created_at) AT TIME ZONE 'Asia/Kolkata') <= ${toDate}::date)
    ORDER BY COALESCE(a.check_in, a.date_time, a.created_at) DESC
  `;

  const formatted = rows.map((r) => {
    const status = r.check_out_time
      ? "Checked out"
      : r.check_in_time
      ? "Checked in"
      : r.is_rejected
      ? "Rejected"
      : r.is_approve
      ? "Approved"
      : "Scheduled";
    return {
      "Vehicle Number": r.vehicle_number || "—",
      "Visitor Name": `${r.first_name || ""} ${r.last_name || ""}`.trim() || "—",
      "Visitor Email": r.email || "—",
      "Visitor Phone": r.phone || "—",
      "Company": r.company || "—",
      "Visit Status": status,
      "Scheduled Visit": r.visit_date || "—",
      "Check-in Time": r.check_in_time || "—",
      "Check-out Time": r.check_out_time || "—",
      "Host Employee": r.host_name || "—",
      "Host Department": r.host_department || "—",
      "Pass ID": r.pass_id || "—",
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(formatted);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Visitor Vehicles");
  const fileBuffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: format === "csv" ? "csv" : "xlsx",
  });
  const mimeType = format === "csv"
    ? "text/csv; charset=utf-8"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const today = new Date().toISOString().slice(0, 10);
  const fileName = fromDate && toDate
    ? `visitor-vehicles-${fromDate}-to-${toDate}.${format}`
    : `visitor-vehicles-${today}.${format}`;

  res.setHeader("Content-Type", mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.status(200).send(fileBuffer);
});
