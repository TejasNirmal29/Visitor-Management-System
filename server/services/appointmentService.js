import sql from "../db/database.js";

// export const getAppointmentsService = async ({
//   type,
//   page = 1,
//   limit = 10,
// }) => {

//   const offset = (page - 1) * limit;

//   let whereClause;

//   const today = sql`
//     DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
//   `;

//   const appointmentDate = sql`
//     DATE(a.date_time AT TIME ZONE 'Asia/Kolkata')
//   `;

//   // ─────────────────────────────
//   // TYPE CONDITIONS
//   // ─────────────────────────────

//   if (type === "walkin") {
//     whereClause = sql`
//       ${appointmentDate} = ${today}
//       AND a.is_preschedule = false
//     `;
//   }

//   else if (type === "prescheduled") {
//     whereClause = sql`
//       ${appointmentDate} >= ${today}
//       AND a.is_preschedule = true
//     `;
//   }

//   else if (type === "past") {
//     whereClause = sql`
//       ${appointmentDate} < ${today}
//     `;
//   }

//   else {
//     throw new Error("Invalid appointment type");
//   }

//   // ─────────────────────────────
//   // COUNT
//   // ─────────────────────────────

//   const [countResult] = await sql`
//     SELECT COUNT(*) AS total
//     FROM "Appointments" a
//     WHERE ${whereClause}
//   `;

//   const total = Number(countResult.total);

//   // ─────────────────────────────
//   // DATA
//   // ─────────────────────────────

//   const data = await sql`
//     SELECT
//       -- Appointment
//       a.id AS appointment_id,
//       a.created_at AS appointment_created_at,
//       a.check_in,
//       a.check_out,
//       a.date_time,
//       a.is_preschedule,
//       a.is_approve,
//       a.pass_id,

//       -- Employee
//       e.id AS employee_id,
//       e.position AS employee_position,
//       e.department,

//       -- Employee User
//       eu.first_name AS employee_first_name,
//       eu.last_name AS employee_last_name,
//       eu.email AS employee_email,
//       eu.phone AS employee_phone,

//       -- Visitor
//       v.id AS visitor_id,
//       v.position AS visitor_position,
//       v.company,
//       v.is_laptop,
//       v.laptop_make,
//       v.laptop_model,
//       v.laptop_serial_no,
//       v.is_vehicle,
//       v.vehicle_no,

//       -- Visitor User
//       vu.first_name AS visitor_first_name,
//       vu.last_name AS visitor_last_name,
//       vu.email AS visitor_email,
//       vu.phone AS visitor_phone

//     FROM "Appointments" a

//     JOIN "Employee" e
//       ON e.id = a.employee_id

//     JOIN "Visitors" v
//       ON v.id = a.visitor_id

//     JOIN "Users" eu
//       ON eu.id = e.user_id

//     JOIN "Users" vu
//       ON vu.id = v.user_id

//     WHERE ${whereClause}

//     ORDER BY a.date_time DESC

//     LIMIT ${limit}
//     OFFSET ${offset}
//   `;

//   return {
//     data,

//     pagination: {
//       total,
//       page,
//       limit,
//       totalPages: Math.ceil(total / limit),
//       hasNextPage: page < Math.ceil(total / limit),
//       hasPrevPage: page > 1,
//     },
//   };
// };

// ─────────────────────────────────────────────────────────────
// Normalizes appointment row fields returned from SQL:
// ensures compliance_documents is always a deserialized array
// ─────────────────────────────────────────────────────────────
export const normalizeAppointmentRow = (row) => {
  if (!row) return row;
  let complianceDocs = row.compliance_documents;
  if (typeof complianceDocs === "string") {
    try {
      complianceDocs = JSON.parse(complianceDocs);
      if (typeof complianceDocs === "string") {
        complianceDocs = JSON.parse(complianceDocs);
      }
    } catch {
      complianceDocs = [];
    }
  }
  return {
    ...row,
    compliance_documents: Array.isArray(complianceDocs) ? complianceDocs : [],
  };
};

export const getAppointmentsService = async ({
  type,
  page = 1,
  limit = 10,
  search = "",
  is_approve = null,
  is_preschedule = null,
  is_blacklisted = null,
  date = null,
  branch_id = null,
},login_user) => {
  const offset = (page - 1) * limit;
  const adminBranchId =
    login_user?.role === "admin" &&
    typeof branch_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(branch_id.trim())
      ? branch_id.trim()
      : null;

  const today = sql`
    DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
  `;

  const appointmentDate = sql`
    DATE(a.date_time AT TIME ZONE 'Asia/Kolkata')
  `;

  let whereClause = sql`1=1`;
  let orderClause = sql`a.date_time ASC`;

  if (login_user?.role !== "admin") {
    whereClause = sql`${whereClause} AND EXISTS (
      SELECT 1 FROM "BranchMemberships" bm
      WHERE bm.user_id = ${login_user.id}
        AND bm.organization_id = a.organization_id
        AND bm.branch_id = a.branch_id
    ) AND (
      ${login_user?.branch_id ?? null}::uuid IS NULL
      OR a.branch_id = ${login_user?.branch_id ?? null}::uuid
    )`;
  } else if (adminBranchId) {
    whereClause = sql`${whereClause} AND a.branch_id = ${adminBranchId}::uuid`;
  }

  // -------------------
  // TYPE FILTER
  // -------------------
  if (type === "walkin") {
    whereClause = sql`
      ${whereClause}
      AND ${appointmentDate} = ${today}
      AND a.is_preschedule = false
    `;
    orderClause = sql`
      CASE WHEN a.check_out IS NULL THEN 0 ELSE 1 END,
      a.created_at DESC
    `;
  }

  if (type === "all") {
    whereClause = sql`
      ${whereClause}
      AND ${appointmentDate} = ${today}
    `;
  }

  if (type === "prescheduled") {
    whereClause = sql`
      ${whereClause}
      AND ${appointmentDate} >= ${today}
      AND a.is_preschedule = true
    `;
  }

  if (type === "past") {
    whereClause = sql`
      ${whereClause}
      AND ${appointmentDate} < ${today}
    `;
    // date_time is stored as timestamptz and sorts by absolute instant. The
    // UUID tie-break keeps server pagination stable for equal timestamps.
    orderClause = sql`a.date_time DESC, a.id DESC`;
  }

  // -------------------
  // SEARCH (COMMON)
  // -------------------
  if (search) {
    whereClause = sql`
      ${whereClause}
      AND (
        eu.email ILIKE ${`%${search}%`}
        OR eu.first_name ILIKE ${`%${search}%`}
        OR eu.last_name ILIKE ${`%${search}%`}
        OR a.other_person_name ILIKE ${`%${search}%`}
        OR a.other_department ILIKE ${`%${search}%`}
        OR a.other_person_phone ILIKE ${`%${search}%`}
        OR a.other_person_email ILIKE ${`%${search}%`}
        OR COALESCE(v.email, vu.email) ILIKE ${`%${search}%`}
        OR COALESCE(v.first_name, vu.first_name) ILIKE ${`%${search}%`}
        OR COALESCE(v.last_name, vu.last_name) ILIKE ${`%${search}%`}
        OR COALESCE(a.visitor_company, v.company) ILIKE ${`%${search}%`}
      )
    `;
  }

  // -------------------
  // FILTERS (ONLY APPLY IF PASSED)
  // -------------------
  if (typeof is_blacklisted === "boolean") {
    whereClause = sql`${whereClause} AND EXISTS (
      SELECT 1 FROM "VisitorBlacklist" filter_bl
      WHERE filter_bl.organization_id = a.organization_id
        AND filter_bl.visitor_id = a.visitor_id AND filter_bl.revoked_at IS NULL
    ) = ${is_blacklisted}`;
  }
  if (is_approve !== null) {
    whereClause = sql`
      ${whereClause}
      AND a.is_approve = ${is_approve}
    `;
  }

  if (is_preschedule !== null) {
    whereClause = sql`
      ${whereClause}
      AND a.is_preschedule = ${is_preschedule}
    `;
  }

  if (date) {
    whereClause = sql`
      ${whereClause}
      AND a.date_time::date = ${date}
    `;
  }

  // -------------------
  // DATA QUERY
  // -------------------
  const data = await sql`
    SELECT
    -- Appointment
      a.id AS appointment_id,
      a.organization_id,
      a.branch_id,
      a.gate_id,
      a.created_at AS appointment_created_at,
      a.check_in,
      a.check_out,
      a.date_time,
      a.is_preschedule,
      a.is_approve,
      a.is_rejected,
      a.pass_id,
      a.entry_decision, a.entry_decided_by, a.entry_decided_at, a.blacklisted_at_check_in,
      (bl.visitor_id IS NOT NULL) AS is_blacklisted,
      bl.reason AS blacklist_reason,
      COALESCE(a.visitor_img, v.photo) AS visitor_img,
      COALESCE(a.id_document_type, v.id_document_type) AS id_document_type,
      COALESCE(a.id_document_name, v.id_document_name) AS id_document_name,
      COALESCE(a.id_document_number, v.id_document_number) AS id_document_number,
      COALESCE(a.id_document_url, v.id_document_url) AS id_document_url,
      COALESCE(a.visitor_category, v.visitor_category, 'guest') AS visitor_category,
      COALESCE(a.compliance_documents, v.compliance_documents, '[]'::jsonb) AS compliance_documents,
      COALESCE(a.disclaimer_accepted, false) AS disclaimer_accepted,
      CASE WHEN COALESCE(a.disclaimer_accepted, false) THEN COALESCE(a.check_in, a.created_at) ELSE NULL END AS disclaimer_accepted_at,
      (NOT COALESCE(a.is_laptop, false) AND NULLIF(BTRIM(COALESCE(a.serial_no, v.laptop_serial_no)), '') IS NULL) AS has_no_laptop,
      (NOT COALESCE(a.is_vehicle, false) AND NULLIF(BTRIM(COALESCE(a.vehicle_no, v.vehicle_no)), '') IS NULL) AS has_no_vehicle,
      o.name AS organization_name,
      b.name AS branch_name,
      g.name AS gate_name,

      -- Employee
      e.id AS employee_id,
      e.position AS employee_position,
      e.department,

      -- Employee User
      COALESCE(a.other_person_name, eu.first_name) AS employee_first_name,
      CASE WHEN a.other_person_name IS NOT NULL THEN '' ELSE eu.last_name END AS employee_last_name,
      eu.email AS employee_email,
      eu.phone AS employee_phone,
      a.other_person_name,
      a.other_department,
      a.other_person_phone,
      a.other_person_email,

      -- Visitor
      v.id AS visitor_id,
      COALESCE(a.visitor_position, v.position) AS visitor_position,
      COALESCE(a.visitor_company, v.company) AS company,
      (COALESCE(a.is_laptop, false) OR COALESCE(v.is_laptop, false) OR NULLIF(BTRIM(COALESCE(a.serial_no, v.laptop_serial_no)), '') IS NOT NULL) AS is_laptop,
      COALESCE(NULLIF(BTRIM(a.make), ''), NULLIF(BTRIM(v.laptop_make), '')) AS laptop_make,
      COALESCE(NULLIF(BTRIM(a.model), ''), NULLIF(BTRIM(v.laptop_model), '')) AS laptop_model,
      COALESCE(NULLIF(BTRIM(a.serial_no), ''), NULLIF(BTRIM(v.laptop_serial_no), '')) AS serial_no,
      COALESCE(NULLIF(BTRIM(a.serial_no), ''), NULLIF(BTRIM(v.laptop_serial_no), '')) AS laptop_serial_no,
      (COALESCE(a.is_vehicle, false) OR COALESCE(v.is_vehicle, false) OR NULLIF(BTRIM(COALESCE(a.vehicle_no, v.vehicle_no)), '') IS NOT NULL) AS is_vehicle,
      COALESCE(NULLIF(BTRIM(a.vehicle_no), ''), NULLIF(BTRIM(v.vehicle_no), '')) AS vehicle_no,
      COALESCE(a.id_document_type, v.id_document_type) AS id_document_type,
      COALESCE(a.id_document_name, v.id_document_name) AS id_document_name,
      COALESCE(a.id_document_number, v.id_document_number) AS id_document_number,
      COALESCE(a.id_document_url, v.id_document_url) AS id_document_url,
      COALESCE(a.visitor_category, v.visitor_category, 'guest') AS visitor_category,

      -- Visitor User
      COALESCE(v.first_name, vu.first_name) AS visitor_first_name,
      COALESCE(v.last_name, vu.last_name) AS visitor_last_name,
      COALESCE(v.email, vu.email) AS visitor_email,
      COALESCE(v.phone, vu.phone::text) AS visitor_phone
    FROM "Appointments" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id
      AND EXISTS (SELECT 1 FROM "Users" employee_user WHERE employee_user.id = e.user_id AND employee_user.organization_id = a.organization_id)
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    LEFT JOIN "VisitorBlacklist" bl ON bl.visitor_id = v.id AND bl.organization_id = a.organization_id AND bl.revoked_at IS NULL
    LEFT JOIN "Organizations" o ON o.id = a.organization_id
    LEFT JOIN "Branches" b ON b.id = a.branch_id AND b.organization_id = a.organization_id
    LEFT JOIN "Gates" g ON g.id = a.gate_id AND g.organization_id = a.organization_id AND g.branch_id = a.branch_id
    LEFT JOIN "Users" eu ON eu.id = e.user_id AND eu.organization_id = a.organization_id
    LEFT JOIN "Users" vu ON vu.id = v.user_id AND vu.organization_id = a.organization_id
    WHERE a.organization_id = ${login_user.organization_id} AND ${whereClause}
    ORDER BY ${orderClause}
    LIMIT ${limit}
    OFFSET ${offset}
  `;

  const [countResult] = await sql`
    SELECT COUNT(*) AS total
    FROM "Appointments" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id
      AND EXISTS (SELECT 1 FROM "Users" employee_user WHERE employee_user.id = e.user_id AND employee_user.organization_id = a.organization_id)
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    LEFT JOIN "Users" eu ON eu.id = e.user_id AND eu.organization_id = a.organization_id
    LEFT JOIN "Users" vu ON vu.id = v.user_id AND vu.organization_id = a.organization_id
    WHERE a.organization_id = ${login_user.organization_id} AND ${whereClause}
  `;

  const total = Number(countResult.total);

  return {
    data: data.map(normalizeAppointmentRow),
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

export const getAppointmentByIdService = async (appointmentId, loginUser) => {
  if (!loginUser?.organization_id) return null;
  const [appointment] = await sql`
    SELECT
      a.id AS appointment_id,
      a.organization_id,
      a.branch_id,
      a.gate_id,
      a.created_at AS appointment_created_at,
      a.check_in,
      a.check_out,
      a.date_time,
      a.is_preschedule,
      a.is_approve,
      a.is_rejected,
      a.pass_id,
      a.entry_decision, a.entry_decided_by, a.entry_decided_at, a.blacklisted_at_check_in,
      (bl.visitor_id IS NOT NULL) AS is_blacklisted,
      bl.reason AS blacklist_reason,
      COALESCE(a.visitor_img, v.photo) AS visitor_img,
      COALESCE(a.id_document_type, v.id_document_type) AS id_document_type,
      COALESCE(a.id_document_name, v.id_document_name) AS id_document_name,
      COALESCE(a.id_document_number, v.id_document_number) AS id_document_number,
      COALESCE(a.id_document_url, v.id_document_url) AS id_document_url,
      COALESCE(a.visitor_category, v.visitor_category, 'guest') AS visitor_category,
      COALESCE(a.compliance_documents, v.compliance_documents, '[]'::jsonb) AS compliance_documents,
      COALESCE(a.disclaimer_accepted, false) AS disclaimer_accepted,
      CASE WHEN COALESCE(a.disclaimer_accepted, false) THEN COALESCE(a.check_in, a.created_at) ELSE NULL END AS disclaimer_accepted_at,
      (NOT COALESCE(a.is_laptop, false) AND NULLIF(BTRIM(COALESCE(a.serial_no, v.laptop_serial_no)), '') IS NULL) AS has_no_laptop,
      (NOT COALESCE(a.is_vehicle, false) AND NULLIF(BTRIM(COALESCE(a.vehicle_no, v.vehicle_no)), '') IS NULL) AS has_no_vehicle,
      o.name AS organization_name,
      b.name AS branch_name,
      g.name AS gate_name,
      e.id AS employee_id,
      e.position AS employee_position,
      e.department,
      COALESCE(a.other_person_name, eu.first_name) AS employee_first_name,
      CASE WHEN a.other_person_name IS NOT NULL THEN '' ELSE eu.last_name END AS employee_last_name,
      eu.email AS employee_email,
      eu.phone AS employee_phone,
      a.other_person_name,
      a.other_department,
      a.other_person_phone,
      a.other_person_email,
      v.id AS visitor_id,
      COALESCE(a.visitor_position, v.position) AS visitor_position,
      COALESCE(a.visitor_company, v.company) AS company,
      (COALESCE(a.is_laptop, false) OR COALESCE(v.is_laptop, false) OR NULLIF(BTRIM(COALESCE(a.serial_no, v.laptop_serial_no)), '') IS NOT NULL) AS is_laptop,
      COALESCE(NULLIF(BTRIM(a.make), ''), NULLIF(BTRIM(v.laptop_make), '')) AS laptop_make,
      COALESCE(NULLIF(BTRIM(a.model), ''), NULLIF(BTRIM(v.laptop_model), '')) AS laptop_model,
      COALESCE(NULLIF(BTRIM(a.serial_no), ''), NULLIF(BTRIM(v.laptop_serial_no), '')) AS serial_no,
      COALESCE(NULLIF(BTRIM(a.serial_no), ''), NULLIF(BTRIM(v.laptop_serial_no), '')) AS laptop_serial_no,
      (COALESCE(a.is_vehicle, false) OR COALESCE(v.is_vehicle, false) OR NULLIF(BTRIM(COALESCE(a.vehicle_no, v.vehicle_no)), '') IS NOT NULL) AS is_vehicle,
      COALESCE(NULLIF(BTRIM(a.vehicle_no), ''), NULLIF(BTRIM(v.vehicle_no), '')) AS vehicle_no,
      COALESCE(a.id_document_type, v.id_document_type) AS id_document_type,
      COALESCE(a.id_document_name, v.id_document_name) AS id_document_name,
      COALESCE(a.id_document_number, v.id_document_number) AS id_document_number,
      COALESCE(a.id_document_url, v.id_document_url) AS id_document_url,
      COALESCE(a.visitor_category, v.visitor_category, 'guest') AS visitor_category,
      COALESCE(v.first_name, vu.first_name) AS visitor_first_name,
      COALESCE(v.last_name, vu.last_name) AS visitor_last_name,
      COALESCE(v.email, vu.email) AS visitor_email,
      COALESCE(v.phone, vu.phone::text) AS visitor_phone
    FROM "Appointments" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id
      AND EXISTS (
        SELECT 1 FROM "Users" employee_user
        WHERE employee_user.id = e.user_id
          AND employee_user.organization_id = a.organization_id
      )
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    LEFT JOIN "VisitorBlacklist" bl ON bl.visitor_id = v.id AND bl.organization_id = a.organization_id AND bl.revoked_at IS NULL
    LEFT JOIN "Organizations" o ON o.id = a.organization_id
    LEFT JOIN "Branches" b ON b.id = a.branch_id AND b.organization_id = a.organization_id
    LEFT JOIN "Gates" g ON g.id = a.gate_id AND g.organization_id = a.organization_id AND g.branch_id = a.branch_id
    LEFT JOIN "Users" eu ON eu.id = e.user_id AND eu.organization_id = a.organization_id
    LEFT JOIN "Users" vu ON vu.id = v.user_id AND vu.organization_id = a.organization_id
    WHERE a.id = ${appointmentId}
      AND a.organization_id = ${loginUser.organization_id}
      AND (
        ${loginUser.role === "admin"}
        OR (
          (${loginUser.branch_id ?? null}::uuid IS NULL OR a.branch_id = ${loginUser.branch_id ?? null}::uuid)
          AND EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          WHERE bm.user_id = ${loginUser.id ?? null}::uuid
            AND bm.organization_id = a.organization_id
            AND bm.branch_id = a.branch_id
          )
        )
      )
    LIMIT 1
  `;
  return appointment ? normalizeAppointmentRow(appointment) : null;
};

const checkSlugService = async (slug) => {
  const trimmed = String(slug ?? "").trim().toLowerCase();

  if (!trimmed) {
    return { exists: false, organization: null };
  }

  const [organization] = await sql`
    SELECT
      id,
      name,
      slug,
      is_active,
      checkin_form_config
    FROM "Organizations"
    WHERE LOWER(slug) = ${trimmed}
      AND is_active = true
    LIMIT 1;
  `;

   if (!organization) {
    return { exists: false, organization: null };
  }

  return {
    exists: true,
    organization,
  };

  // return result
}

export{
  checkSlugService
}
