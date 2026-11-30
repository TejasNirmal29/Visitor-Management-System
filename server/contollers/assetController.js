import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import { normalizeEmployeeAsset } from "../utils/employeeAssetValidation.js";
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

export const getEmployeeAssetsForUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    throw new ApiError(400, "Invalid employee identifier");
  }
  const rows = await sql`
    SELECT a.id, a.asset_type, a.serial_no, a.make, a.model, a.color,
           a.notes, a.status, a.returned_at, a.return_notes, a.created_at, a.updated_at,
           u.id AS employee_user_id,
           COALESCE(NULLIF(concat_ws(' ', u.first_name, u.last_name), ''), a.employee_name) AS employee_name,
           COALESCE(u.email, a.employee_email) AS employee_email, u.phone,
           d.name AS department_name
    FROM "EmployeeAssets" a
    JOIN "Employee" e ON e.id = a.employee_id AND e.organization_id = a.organization_id
    JOIN "Users" u ON u.id = e.user_id AND u.organization_id = a.organization_id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = a.organization_id
    WHERE u.id = ${userId}
      AND a.organization_id = ${req.user.organization_id}
      AND a.is_active = true
      AND (${req.user.branch_id ?? null}::uuid IS NULL OR u.role = 'admin' OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = u.organization_id AND bm.branch_id = ${req.user.branch_id ?? null}::uuid
      ))
    ORDER BY a.created_at DESC
  `;
  sendResponse(res, 200, rows, "Employee assets loaded");
});

export const getEmployeeAssets = asyncHandler(async (req, res) => {
  const search = searchValue(req.query.search);
  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : null;
  const { page, limit } = paging(req.query);
  const offset = (page - 1) * limit;
  const adminBranchId = getAdminBranchId(req);
  const effectiveBranchId = adminBranchId ?? req.user.branch_id ?? null;
  const [count] = await sql`
    SELECT count(*) AS total
    FROM "EmployeeAssets" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id AND e.organization_id = a.organization_id
    LEFT JOIN "Users" u ON u.id = e.user_id AND u.organization_id = a.organization_id
    WHERE a.organization_id = ${req.user.organization_id} AND a.is_active = true
      AND (${status}::text IS NULL OR a.status = ${status})
      AND (${effectiveBranchId}::uuid IS NULL OR (${!adminBranchId} AND u.role = 'admin') OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = a.organization_id AND bm.branch_id = ${effectiveBranchId}::uuid
      ))
      AND (${search} = '' OR a.serial_no ILIKE ${`%${search}%`}
           OR a.make ILIKE ${`%${search}%`} OR a.model ILIKE ${`%${search}%`}
           OR u.first_name ILIKE ${`%${search}%`} OR u.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', u.first_name, u.last_name) ILIKE ${`%${search}%`}
           OR a.employee_name ILIKE ${`%${search}%`})
  `;
  const rows = await sql`
    SELECT a.id, a.asset_type, a.serial_no, a.make, a.model, a.color,
           a.notes, a.status, a.returned_at, a.return_notes, a.created_at, a.updated_at,
           u.id AS employee_user_id,
           COALESCE(NULLIF(concat_ws(' ', u.first_name, u.last_name), ''), a.employee_name) AS employee_name,
           COALESCE(u.email, a.employee_email) AS employee_email, u.phone,
           d.name AS department_name
    FROM "EmployeeAssets" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id AND e.organization_id = a.organization_id
    LEFT JOIN "Users" u ON u.id = e.user_id AND u.organization_id = a.organization_id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = a.organization_id
    WHERE a.organization_id = ${req.user.organization_id} AND a.is_active = true
      AND (${status}::text IS NULL OR a.status = ${status})
      AND (${effectiveBranchId}::uuid IS NULL OR (${!adminBranchId} AND u.role = 'admin') OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = a.organization_id AND bm.branch_id = ${effectiveBranchId}::uuid
      ))
      AND (${search} = '' OR a.serial_no ILIKE ${`%${search}%`}
           OR a.make ILIKE ${`%${search}%`} OR a.model ILIKE ${`%${search}%`}
           OR u.first_name ILIKE ${`%${search}%`} OR u.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', u.first_name, u.last_name) ILIKE ${`%${search}%`}
           OR a.employee_name ILIKE ${`%${search}%`})
    ORDER BY a.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
  const total = Number(count.total);
  sendResponse(res, 200, { data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, "Employee assets loaded");
});

export const getVisitorAssets = asyncHandler(async (req, res) => {
  const search = searchValue(req.query.search);
  const { page, limit } = paging(req.query);
  const offset = (page - 1) * limit;
  const adminBranchId = getAdminBranchId(req);
  const effectiveBranchId = adminBranchId ?? req.user.branch_id ?? null;

  const [count] = await sql`
    WITH filtered_visitors AS (
      SELECT v.id
      FROM "Visitors" v
      LEFT JOIN "Appointments" a ON a.visitor_id = v.id AND a.organization_id = v.organization_id
      WHERE v.organization_id = ${req.user.organization_id}
        AND (${effectiveBranchId}::uuid IS NULL OR a.branch_id = ${effectiveBranchId}::uuid)
        AND (
          a.is_laptop = true
          OR NULLIF(BTRIM(a.serial_no), '') IS NOT NULL
          OR (COALESCE(a.id_document_type, v.id_document_type) IS NOT NULL AND COALESCE(a.id_document_type, v.id_document_type) != 'none')
          OR v.is_laptop = true
          OR NULLIF(BTRIM(v.laptop_serial_no), '') IS NOT NULL
        )
        AND (${search} = '' OR a.serial_no ILIKE ${`%${search}%`}
             OR a.make ILIKE ${`%${search}%`} OR a.model ILIKE ${`%${search}%`}
             OR COALESCE(a.id_document_number, v.id_document_number) ILIKE ${`%${search}%`}
             OR v.first_name ILIKE ${`%${search}%`} OR v.last_name ILIKE ${`%${search}%`}
             OR v.email ILIKE ${`%${search}%`} OR v.phone ILIKE ${`%${search}%`}
             OR concat_ws(' ', v.first_name, v.last_name) ILIKE ${`%${search}%`})
      GROUP BY v.id
    )
    SELECT count(*) AS total FROM filtered_visitors
  `;

  const rows = await sql`
    WITH visitor_base AS (
      SELECT
        v.id AS visitor_id,
        v.first_name,
        v.last_name,
        v.email,
        v.phone,
        COALESCE(v.company, MAX(a.visitor_company)) AS company,
        COUNT(a.id) AS total_visits,
        MAX(COALESCE(a.check_in, a.date_time, a.created_at)) AS latest_visit_date,
        (
          SELECT jsonb_build_object(
            'appointment_id', a_latest.id,
            'check_in', a_latest.check_in,
            'check_out', a_latest.check_out,
            'date_time', a_latest.date_time,
            'is_approve', a_latest.is_approve,
            'is_rejected', a_latest.is_rejected
          )
          FROM "Appointments" a_latest
          WHERE a_latest.visitor_id = v.id AND a_latest.organization_id = v.organization_id
          ORDER BY COALESCE(a_latest.check_in, a_latest.date_time, a_latest.created_at) DESC
          LIMIT 1
        ) AS latest_appointment,
        (
          SELECT COALESCE(jsonb_agg(DISTINCT l), '[]'::jsonb)
          FROM (
            SELECT
              NULLIF(BTRIM(make), '') AS make,
              NULLIF(BTRIM(model), '') AS model,
              NULLIF(BTRIM(serial_no), '') AS serial_no
            FROM "Appointments"
            WHERE visitor_id = v.id AND organization_id = v.organization_id
              AND (is_laptop = true OR NULLIF(BTRIM(serial_no), '') IS NOT NULL)
            UNION
            SELECT
              NULLIF(BTRIM(laptop_make), '') AS make,
              NULLIF(BTRIM(laptop_model), '') AS model,
              NULLIF(BTRIM(laptop_serial_no), '') AS serial_no
            FROM "Visitors"
            WHERE id = v.id AND organization_id = v.organization_id
              AND (is_laptop = true OR NULLIF(BTRIM(laptop_serial_no), '') IS NOT NULL)
          ) l
          WHERE l.serial_no IS NOT NULL OR l.make IS NOT NULL
        ) AS laptops,
        (
          SELECT COALESCE(jsonb_agg(DISTINCT doc), '[]'::jsonb)
          FROM (
            SELECT
              NULLIF(BTRIM(id_document_type), '') AS id_document_type,
              NULLIF(BTRIM(id_document_name), '') AS id_document_name,
              NULLIF(BTRIM(id_document_number), '') AS id_document_number,
              NULLIF(BTRIM(id_document_url), '') AS id_document_url
            FROM "Appointments"
            WHERE visitor_id = v.id AND organization_id = v.organization_id
              AND id_document_type IS NOT NULL AND id_document_type != 'none'
            UNION
            SELECT
              NULLIF(BTRIM(id_document_type), '') AS id_document_type,
              NULLIF(BTRIM(id_document_name), '') AS id_document_name,
              NULLIF(BTRIM(id_document_number), '') AS id_document_number,
              NULLIF(BTRIM(id_document_url), '') AS id_document_url
            FROM "Visitors"
            WHERE id = v.id AND organization_id = v.organization_id
              AND id_document_type IS NOT NULL AND id_document_type != 'none'
          ) doc
          WHERE doc.id_document_type IS NOT NULL
        ) AS documents
      FROM "Visitors" v
      LEFT JOIN "Appointments" a ON a.visitor_id = v.id AND a.organization_id = v.organization_id
      WHERE v.organization_id = ${req.user.organization_id}
        AND (${effectiveBranchId}::uuid IS NULL OR a.branch_id = ${effectiveBranchId}::uuid)
        AND (
          a.is_laptop = true
          OR NULLIF(BTRIM(a.serial_no), '') IS NOT NULL
          OR (COALESCE(a.id_document_type, v.id_document_type) IS NOT NULL AND COALESCE(a.id_document_type, v.id_document_type) != 'none')
          OR v.is_laptop = true
          OR NULLIF(BTRIM(v.laptop_serial_no), '') IS NOT NULL
        )
        AND (${search} = '' OR a.serial_no ILIKE ${`%${search}%`}
             OR a.make ILIKE ${`%${search}%`} OR a.model ILIKE ${`%${search}%`}
             OR COALESCE(a.id_document_number, v.id_document_number) ILIKE ${`%${search}%`}
             OR v.first_name ILIKE ${`%${search}%`} OR v.last_name ILIKE ${`%${search}%`}
             OR v.email ILIKE ${`%${search}%`} OR v.phone ILIKE ${`%${search}%`}
             OR concat_ws(' ', v.first_name, v.last_name) ILIKE ${`%${search}%`})
      GROUP BY v.id, v.first_name, v.last_name, v.email, v.phone, v.company
    )
    SELECT * FROM visitor_base
    ORDER BY latest_visit_date DESC NULLS LAST
    LIMIT ${limit} OFFSET ${offset}
  `;
  const total = Number(count.total);
  sendResponse(res, 200, { data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, "Visitor asset history loaded");
});

export const addEmployeeAsset = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    throw new ApiError(400, "Invalid employee identifier");
  }
  const isOrgAdmin = req.user.role === "admin";
  const branchId = req.user.branch_id ?? null;
  const { serial_no: serialNo, asset_type: assetType, ...details } = normalizeEmployeeAsset(req.body);
  const asset = await sql.begin(async (tx) => {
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

    const [conflict] = await tx`
      SELECT id FROM "EmployeeAssets"
      WHERE organization_id = ${req.user.organization_id}
        AND lower(btrim(serial_no)) = lower(btrim(${serialNo}))
        AND is_active = true
        AND status = 'assigned'
      LIMIT 1
    `;
    if (conflict) {
      throw new ApiError(409, "This asset serial number is already registered and actively assigned in your organization");
    }

    try {
      const [createdAsset] = await tx`
        INSERT INTO "EmployeeAssets"
          (employee_id, employee_name, employee_email, organization_id, asset_type, serial_no, make, model, color, notes, status, created_by)
        VALUES
          (${employeeId}, ${`${userRow.first_name} ${userRow.last_name}`.trim()}, ${userRow.email}, ${req.user.organization_id}, ${assetType}, ${serialNo},
           ${details.make || null}, ${details.model || null},
           ${details.color || null}, ${details.notes || null}, 'assigned', ${req.user.id})
        RETURNING id, asset_type, serial_no, make, model, color, notes, status, returned_at, return_notes, created_at
      `;
      return createdAsset;
    } catch (error) {
      if (error?.code === "23505") throw new ApiError(409, "This asset serial number is already registered and actively assigned in your organization");
      throw error;
    }
  });
  await auditService({
    ip: req.ip,
    action: "employee_asset_added",
    audit_record: {
      updated_by: req.user,
      asset: {
        id: asset.id,
        asset_type: asset.asset_type,
        serial_no: asset.serial_no,
        make: asset.make,
        model: asset.model,
      },
      employee_id: userId,
      message: `Employee asset ${asset.asset_type} (${asset.serial_no}) assigned`,
    },
  }, req.user.organization_id);
  sendResponse(res, 201, asset, "Employee asset added");
});

export const updateEmployeeAsset = asyncHandler(async (req, res) => {
  const { assetId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId)) {
    throw new ApiError(400, "Invalid asset identifier");
  }
  const isOrgAdmin = req.user.role === "admin";
  const branchId = req.user.branch_id ?? null;
  const { serial_no: serialNo, asset_type: assetType, ...details } = normalizeEmployeeAsset(req.body);
  const employeeUserId = req.body.employee_user_id || req.body.userId;

  const updatedAsset = await sql.begin(async (tx) => {
    const [existing] = await tx`
      SELECT a.*, e.user_id AS employee_user_id
      FROM "EmployeeAssets" a
      LEFT JOIN "Employee" e ON e.id = a.employee_id
      LEFT JOIN "Users" u ON u.id = e.user_id
      WHERE a.id = ${assetId} AND a.organization_id = ${req.user.organization_id}
        AND (${isOrgAdmin} OR (${branchId}::uuid IS NOT NULL AND (
          u.role = 'admin' OR EXISTS (
            SELECT 1 FROM "BranchMemberships" bm
            WHERE bm.user_id = u.id AND bm.organization_id = a.organization_id AND bm.branch_id = ${branchId}::uuid
          )
        )))
      FOR UPDATE OF a
    `;
    if (!existing) throw new ApiError(404, "Asset not found in your organization or branch");

    const [conflict] = await tx`
      SELECT id FROM "EmployeeAssets"
      WHERE organization_id = ${req.user.organization_id}
        AND lower(btrim(serial_no)) = lower(btrim(${serialNo}))
        AND id != ${assetId}
        AND is_active = true
        AND status = 'assigned'
      LIMIT 1
    `;
    if (conflict) {
      throw new ApiError(409, "This asset serial number is already registered and actively assigned to another employee");
    }

    let newEmployee = null;
    if (employeeUserId && employeeUserId !== existing.employee_user_id) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(employeeUserId)) {
        throw new ApiError(400, "Invalid employee identifier");
      }
      const [targetUser] = await tx`
        SELECT u.id, u.first_name, u.last_name, u.email, u.role
        FROM "Users" u
        WHERE u.id = ${employeeUserId}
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
      if (!targetUser) throw new ApiError(404, "Target employee or admin not found in this organization or branch");

      let [emp] = await tx`
        SELECT e.id, e.organization_id
        FROM "Employee" e
        WHERE e.user_id = ${employeeUserId}
          AND (e.organization_id = ${req.user.organization_id} OR e.organization_id IS NULL)
        FOR UPDATE
      `;
      let empId = emp?.id;
      if (!empId) {
        const [newEmp] = await tx`
          INSERT INTO "Employee" (user_id, organization_id, position)
          VALUES (${employeeUserId}, ${req.user.organization_id}, ${targetUser.role === "admin" ? "Administrator" : null})
          RETURNING id, organization_id
        `;
        empId = newEmp.id;
      } else if (!emp.organization_id) {
        await tx`
          UPDATE "Employee" SET organization_id = ${req.user.organization_id}
          WHERE id = ${empId} AND organization_id IS NULL
        `;
      }
      newEmployee = {
        id: empId,
        first_name: targetUser.first_name,
        last_name: targetUser.last_name,
        email: targetUser.email,
      };
    }

    const [updated] = await tx`
      UPDATE "EmployeeAssets"
      SET
        asset_type = ${assetType},
        serial_no = ${serialNo},
        make = ${details.make || null},
        model = ${details.model || null},
        color = ${details.color || null},
        notes = ${details.notes || null},
        employee_id = ${newEmployee ? newEmployee.id : existing.employee_id},
        employee_name = ${newEmployee ? `${newEmployee.first_name} ${newEmployee.last_name}`.trim() : existing.employee_name},
        employee_email = ${newEmployee ? newEmployee.email : existing.employee_email},
        updated_at = now()
      WHERE id = ${assetId} AND organization_id = ${req.user.organization_id}
      RETURNING id, asset_type, serial_no, make, model, color, notes, status, returned_at, return_notes, updated_at
    `;
    return updated;
  });

  await auditService({
    ip: req.ip,
    action: "employee_asset_updated",
    audit_record: {
      updated_by: req.user,
      asset: {
        id: updatedAsset.id,
        asset_type: updatedAsset.asset_type,
        serial_no: updatedAsset.serial_no,
        make: updatedAsset.make,
        model: updatedAsset.model,
      },
      employee_id: employeeUserId || null,
      message: `Employee asset ${updatedAsset.asset_type} (${updatedAsset.serial_no}) updated`,
    },
  }, req.user.organization_id);

  sendResponse(res, 200, updatedAsset, "Employee asset updated");
});

export const returnEmployeeAsset = asyncHandler(async (req, res) => {
  const { assetId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId)) {
    throw new ApiError(400, "Invalid asset identifier");
  }
  const isOrgAdmin = req.user.role === "admin";
  const branchId = req.user.branch_id ?? null;
  const targetStatus = String(req.body.status || "returned").toLowerCase();
  if (!["returned", "assigned"].includes(targetStatus)) {
    throw new ApiError(400, "Invalid status. Must be 'assigned' or 'returned'");
  }
  const returnNotes = req.body.return_notes ? String(req.body.return_notes).trim() : null;

  const result = await sql.begin(async (tx) => {
    const [existing] = await tx`
      SELECT a.id, a.serial_no, a.status
      FROM "EmployeeAssets" a
      LEFT JOIN "Employee" e ON e.id = a.employee_id
      LEFT JOIN "Users" u ON u.id = e.user_id
      WHERE a.id = ${assetId} AND a.organization_id = ${req.user.organization_id} AND a.is_active = true
        AND (${isOrgAdmin} OR (${branchId}::uuid IS NOT NULL AND (
          u.role = 'admin' OR EXISTS (
            SELECT 1 FROM "BranchMemberships" bm
            WHERE bm.user_id = u.id AND bm.organization_id = a.organization_id AND bm.branch_id = ${branchId}::uuid
          )
        )))
      FOR UPDATE OF a
    `;
    if (!existing) throw new ApiError(404, "Asset not found in your organization or branch");

    if (targetStatus === "assigned") {
      const [conflict] = await tx`
        SELECT id FROM "EmployeeAssets"
        WHERE organization_id = ${req.user.organization_id}
          AND lower(btrim(serial_no)) = lower(btrim(${existing.serial_no}))
          AND id != ${assetId}
          AND is_active = true
          AND status = 'assigned'
        LIMIT 1
      `;
      if (conflict) {
        throw new ApiError(409, "Another active asset with this serial number is already assigned");
      }
      const [updated] = await tx`
        UPDATE "EmployeeAssets"
        SET status = 'assigned', returned_at = NULL, return_notes = NULL, updated_at = now()
        WHERE id = ${assetId} AND organization_id = ${req.user.organization_id}
        RETURNING id, status, returned_at, return_notes
      `;
      return updated;
    } else {
      const [updated] = await tx`
        UPDATE "EmployeeAssets"
        SET status = 'returned', returned_at = now(), return_notes = ${returnNotes}, updated_at = now()
        WHERE id = ${assetId} AND organization_id = ${req.user.organization_id}
        RETURNING id, status, returned_at, return_notes
      `;
      return updated;
    }
  });

  await auditService({
    ip: req.ip,
    action: "employee_asset_returned",
    audit_record: {
      updated_by: req.user,
      asset_id: assetId,
      status: targetStatus,
      return_notes: returnNotes,
      message: targetStatus === "returned"
        ? `Employee asset ${assetId} marked as returned`
        : `Employee asset ${assetId} marked as assigned`,
    },
  }, req.user.organization_id);

  const msg = targetStatus === "returned" ? "Employee asset marked as returned" : "Employee asset marked as assigned";
  sendResponse(res, 200, result, msg);
});

export const deleteEmployeeAsset = asyncHandler(async (req, res) => {
  if (req.user.role !== "admin") {
    throw new ApiError(403, "Only organization administrators can delete asset records. Branch managers should mark assets as returned.");
  }
  const { assetId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId)) {
    throw new ApiError(400, "Invalid asset identifier");
  }
  const [asset] = await sql`
    DELETE FROM "EmployeeAssets"
    WHERE id = ${assetId} AND organization_id = ${req.user.organization_id}
    RETURNING id
  `;
  if (!asset) throw new ApiError(404, "Asset not found");
  await auditService({
    ip: req.ip,
    action: "employee_asset_deleted",
    audit_record: {
      updated_by: req.user,
      asset_id: assetId,
      message: `Employee asset record ${assetId} deleted`,
    },
  }, req.user.organization_id);
  sendResponse(res, 200, asset, "Employee asset deleted");
});

export const archiveEmployeeAsset = asyncHandler(async (req, res) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.assetId)) {
    throw new ApiError(400, "Invalid asset identifier");
  }
  const [asset] = await sql`
    UPDATE "EmployeeAssets" SET is_active = false, updated_at = now()
    WHERE id = ${req.params.assetId} AND organization_id = ${req.user.organization_id} AND is_active = true
    RETURNING id
  `;
  if (!asset) throw new ApiError(404, "Asset not found");
  await auditService({
    ip: req.ip,
    action: "employee_asset_deleted",
    audit_record: {
      updated_by: req.user,
      asset_id: req.params.assetId,
      message: `Employee asset ${req.params.assetId} archived`,
    },
  }, req.user.organization_id);
  sendResponse(res, 200, asset, "Employee asset archived");
});

export const exportEmployeeAssets = asyncHandler(async (req, res) => {
  const search = searchValue(req.query.search);
  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : null;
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
    SELECT a.id, a.asset_type, a.serial_no, a.make, a.model, a.color,
           a.notes, a.status, a.returned_at, a.return_notes,
           TO_CHAR(a.created_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH12:MI AM') AS added_on,
           TO_CHAR(a.returned_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH12:MI AM') AS returned_on,
           COALESCE(NULLIF(concat_ws(' ', u.first_name, u.last_name), ''), a.employee_name) AS employee_name,
           COALESCE(u.email, a.employee_email) AS employee_email, u.phone,
           d.name AS department_name
    FROM "EmployeeAssets" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id AND e.organization_id = a.organization_id
    LEFT JOIN "Users" u ON u.id = e.user_id AND u.organization_id = a.organization_id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = a.organization_id
    WHERE a.organization_id = ${req.user.organization_id} AND a.is_active = true
      AND (${status}::text IS NULL OR a.status = ${status})
      AND (${effectiveBranchId}::uuid IS NULL OR (${!adminBranchId} AND u.role = 'admin') OR EXISTS (
        SELECT 1 FROM "BranchMemberships" bm
        WHERE bm.user_id = u.id AND bm.organization_id = a.organization_id AND bm.branch_id = ${effectiveBranchId}::uuid
      ))
      AND (${search} = '' OR a.serial_no ILIKE ${`%${search}%`}
           OR a.make ILIKE ${`%${search}%`} OR a.model ILIKE ${`%${search}%`}
           OR u.first_name ILIKE ${`%${search}%`} OR u.last_name ILIKE ${`%${search}%`}
           OR concat_ws(' ', u.first_name, u.last_name) ILIKE ${`%${search}%`}
           OR a.employee_name ILIKE ${`%${search}%`})
      AND (${fromDate}::date IS NULL OR DATE(a.created_at AT TIME ZONE 'Asia/Kolkata') >= ${fromDate}::date)
      AND (${toDate}::date IS NULL OR DATE(a.created_at AT TIME ZONE 'Asia/Kolkata') <= ${toDate}::date)
    ORDER BY a.created_at DESC
  `;

  const formatted = rows.map((r) => ({
    "Asset Type": r.asset_type ? r.asset_type.charAt(0).toUpperCase() + r.asset_type.slice(1) : "Laptop",
    "Status": r.status ? (r.status.charAt(0).toUpperCase() + r.status.slice(1)) : "Assigned",
    "Serial Number": r.serial_no || "—",
    "Make": r.make || "—",
    "Model": r.model || "—",
    "Color": r.color || "—",
    "Employee Name": r.employee_name || "—",
    "Employee Email": r.employee_email || "—",
    "Phone": r.phone || "—",
    "Department": r.department_name || "—",
    "Notes": r.notes || "—",
    "Added On": r.added_on || "—",
    "Returned On": r.returned_on || "—",
    "Return Notes": r.return_notes || "—",
  }));

  const worksheet = XLSX.utils.json_to_sheet(formatted);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Employee Assets");
  const fileBuffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: format === "csv" ? "csv" : "xlsx",
  });
  const mimeType = format === "csv"
    ? "text/csv; charset=utf-8"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const today = new Date().toISOString().slice(0, 10);
  const fileName = fromDate && toDate
    ? `employee-assets-${fromDate}-to-${toDate}.${format}`
    : `employee-assets-${today}.${format}`;

  res.setHeader("Content-Type", mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.status(200).send(fileBuffer);
});

export const exportVisitorAssets = asyncHandler(async (req, res) => {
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
    WITH visitor_base AS (
      SELECT
        v.id AS visitor_id,
        v.first_name,
        v.last_name,
        v.email,
        v.phone,
        COALESCE(v.company, MAX(a.visitor_company)) AS company,
        COUNT(a.id) AS total_visits,
        MAX(COALESCE(a.check_in, a.date_time, a.created_at)) AS latest_visit_date,
        (
          SELECT jsonb_agg(DISTINCT l)
          FROM (
            SELECT
              NULLIF(BTRIM(make), '') AS make,
              NULLIF(BTRIM(model), '') AS model,
              NULLIF(BTRIM(serial_no), '') AS serial_no
            FROM "Appointments"
            WHERE visitor_id = v.id AND organization_id = v.organization_id
              AND (is_laptop = true OR NULLIF(BTRIM(serial_no), '') IS NOT NULL)
            UNION
            SELECT
              NULLIF(BTRIM(laptop_make), '') AS make,
              NULLIF(BTRIM(laptop_model), '') AS model,
              NULLIF(BTRIM(laptop_serial_no), '') AS serial_no
            FROM "Visitors"
            WHERE id = v.id AND organization_id = v.organization_id
              AND (is_laptop = true OR NULLIF(BTRIM(laptop_serial_no), '') IS NOT NULL)
          ) l
          WHERE l.serial_no IS NOT NULL OR l.make IS NOT NULL
        ) AS laptops,
        (
          SELECT jsonb_agg(DISTINCT doc)
          FROM (
            SELECT
              NULLIF(BTRIM(id_document_type), '') AS id_document_type,
              NULLIF(BTRIM(id_document_name), '') AS id_document_name,
              NULLIF(BTRIM(id_document_number), '') AS id_document_number,
              NULLIF(BTRIM(id_document_url), '') AS id_document_url
            FROM "Appointments"
            WHERE visitor_id = v.id AND organization_id = v.organization_id
              AND id_document_type IS NOT NULL AND id_document_type != 'none'
            UNION
            SELECT
              NULLIF(BTRIM(id_document_type), '') AS id_document_type,
              NULLIF(BTRIM(id_document_name), '') AS id_document_name,
              NULLIF(BTRIM(id_document_number), '') AS id_document_number,
              NULLIF(BTRIM(id_document_url), '') AS id_document_url
            FROM "Visitors"
            WHERE id = v.id AND organization_id = v.organization_id
              AND id_document_type IS NOT NULL AND id_document_type != 'none'
          ) doc
          WHERE doc.id_document_type IS NOT NULL
        ) AS documents
      FROM "Visitors" v
      LEFT JOIN "Appointments" a ON a.visitor_id = v.id AND a.organization_id = v.organization_id
      WHERE a.organization_id = ${req.user.organization_id}
        AND (${effectiveBranchId}::uuid IS NULL OR a.branch_id = ${effectiveBranchId}::uuid)
        AND (
          a.is_laptop = true
          OR NULLIF(BTRIM(a.serial_no), '') IS NOT NULL
          OR (COALESCE(a.id_document_type, v.id_document_type) IS NOT NULL AND COALESCE(a.id_document_type, v.id_document_type) != 'none')
          OR v.is_laptop = true
          OR NULLIF(BTRIM(v.laptop_serial_no), '') IS NOT NULL
        )
        AND (${search} = '' OR a.serial_no ILIKE ${`%${search}%`}
             OR a.make ILIKE ${`%${search}%`} OR a.model ILIKE ${`%${search}%`}
             OR COALESCE(a.id_document_number, v.id_document_number) ILIKE ${`%${search}%`}
             OR v.first_name ILIKE ${`%${search}%`} OR v.last_name ILIKE ${`%${search}%`}
             OR v.email ILIKE ${`%${search}%`} OR v.phone ILIKE ${`%${search}%`}
             OR concat_ws(' ', v.first_name, v.last_name) ILIKE ${`%${search}%`})
        AND (${fromDate}::date IS NULL OR DATE(COALESCE(a.check_in, a.date_time, a.created_at) AT TIME ZONE 'Asia/Kolkata') >= ${fromDate}::date)
        AND (${toDate}::date IS NULL OR DATE(COALESCE(a.check_in, a.date_time, a.created_at) AT TIME ZONE 'Asia/Kolkata') <= ${toDate}::date)
      GROUP BY v.id, v.first_name, v.last_name, v.email, v.phone, v.company
    )
    SELECT * FROM visitor_base
    ORDER BY latest_visit_date DESC NULLS LAST
  `;

  const formatDocName = (type, name) => {
    switch (String(type || "").toLowerCase()) {
      case "aadhaar": return "Aadhaar Card";
      case "pan": return "PAN Card";
      case "passport": return "Passport";
      case "driving_license": return "Driving License";
      case "other": return name ? String(name).trim() : "Other ID";
      default: return name ? String(name).trim() : (type ? String(type).toUpperCase() : "—");
    }
  };

  const formatted = rows.map((r) => {
    const docs = (r.documents || []).map((d) => `${formatDocName(d.id_document_type, d.id_document_name)}: ${d.id_document_number || "on file"}`).join("; ");
    const laptops = (r.laptops || []).map((l) => `${[l.make, l.model].filter(Boolean).join(" ")} (${l.serial_no || "—"})`).join("; ");
    return {
      "Visitor Name": `${r.first_name || ""} ${r.last_name || ""}`.trim() || "—",
      "Visitor Email": r.email || "—",
      "Visitor Phone": r.phone || "—",
      "Company": r.company || "—",
      "Total Visits": Number(r.total_visits || 0),
      "Latest Visit": r.latest_visit_date ? new Date(r.latest_visit_date).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "—",
      "ID Documents": docs || "—",
      "Registered Laptops": laptops || "—",
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(formatted);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Visitor Assets");
  const fileBuffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: format === "csv" ? "csv" : "xlsx",
  });
  const mimeType = format === "csv"
    ? "text/csv; charset=utf-8"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const today = new Date().toISOString().slice(0, 10);
  const fileName = fromDate && toDate
    ? `visitor-assets-${fromDate}-to-${toDate}.${format}`
    : `visitor-assets-${today}.${format}`;

  res.setHeader("Content-Type", mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.status(200).send(fileBuffer);
});
