import bcrypt from "bcryptjs"
import sql from "../db/database.js"
import ApiError from "../utils/ApiError.js"
import { sendEmail } from "../utils/mailer.js"


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const normalizeBranchId = (value) => (typeof value === "string" && UUID_RE.test(value.trim()) ? value.trim() : null);

const analyticsHederDataService = async (login_user, requestedBranchId = null) => {
    const adminBranchId = login_user.role === "admin" ? normalizeBranchId(requestedBranchId) : null;
    const data = await sql`
        SELECT
            COUNT(*)::INT AS total_appointments,

            COUNT(*) FILTER (
                WHERE is_preschedule = false
            )::INT AS total_walk_ins,

            COUNT(*) FILTER (
                WHERE is_preschedule = true
            )::INT AS total_preschedule,

            COUNT(*) FILTER (
                WHERE check_out IS NOT NULL
            )::INT AS total_checkout,

            COUNT(*) FILTER (
                WHERE check_out IS NULL
                  AND COALESCE(is_rejected, false) = false
                  AND COALESCE(is_preschedule, false) = false
                  AND COALESCE(is_approve, false) = false
            )::INT AS total_pendings,

            COUNT(*) FILTER (
                WHERE is_laptop = true
            )::INT AS total_laptop_registered,

            COUNT(*) FILTER (
                WHERE is_vehicle = true
            )::INT AS vehicles_registered,

            COUNT(*) FILTER (
                WHERE is_approve IS TRUE
                  AND COALESCE(is_rejected, false) IS FALSE
                  AND NULLIF(BTRIM(pass_id), '') IS NOT NULL
            )::INT AS total_passes_issued,

            COUNT(*) FILTER (
                WHERE COALESCE(a.id_document_type, 'none') != 'none'
                   OR NULLIF(BTRIM(a.id_document_number), '') IS NOT NULL
            )::INT AS total_id_verified,

            COUNT(*) FILTER (
                WHERE COALESCE(a.disclaimer_accepted, false) = true
            )::INT AS total_safety_acknowledged,

            COALESCE(
                SUM(
                    CASE
                        WHEN jsonb_typeof(a.compliance_documents) = 'array'
                        THEN jsonb_array_length(a.compliance_documents)
                        ELSE 0
                    END
                ),
                0
            )::INT AS total_compliance_docs_filed

        FROM "Appointments" a
        WHERE a.organization_id = ${login_user.organization_id}
          AND (
            (${login_user.role === "admin"} AND (${adminBranchId}::uuid IS NULL OR a.branch_id = ${adminBranchId}::uuid))
            OR (
              (${login_user.branch_id ?? null}::uuid IS NULL OR a.branch_id = ${login_user.branch_id ?? null}::uuid)
              AND EXISTS (
                SELECT 1 FROM "BranchMemberships" bm
                WHERE bm.user_id = ${login_user.id ?? null}::uuid AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
              )
            )
          );
    `;

    return data[0];
};

const analyticsGraphnService = async ({year, month, last_15_days, branch_id}, login_user) => {
    const adminBranchId = login_user.role === "admin" ? normalizeBranchId(branch_id) : null;
    let line_chart = [];
    let department_traffic = [];
    let whereClause = sql`WHERE TRUE`;
    const branchScope = sql`(
      (${login_user.role === "admin"} AND (${adminBranchId}::uuid IS NULL OR a.branch_id = ${adminBranchId}::uuid))
      OR (
        (${login_user.branch_id ?? null}::uuid IS NULL OR a.branch_id = ${login_user.branch_id ?? null}::uuid)
        AND EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          WHERE bm.user_id = ${login_user.id ?? null}::uuid AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
        )
      )
    )`;

    const parsedYear = year && Number(year) > 0 ? Number(year) : null;
    const parsedMonth = month && Number(month) > 0 ? Number(month) : null;
    const isLast15 = last_15_days === true || last_15_days === "true" || (!parsedYear && !parsedMonth);

    // ── Last 15 Days Trend (Default if nothing specified) ──────────
    if (isLast15) {
        line_chart = await sql`
            WITH dates AS (
                SELECT
                    generate_series(
                        CURRENT_DATE - INTERVAL '14 days',
                        CURRENT_DATE,
                        INTERVAL '1 day'
                    )::date AS full_date
            )

            SELECT
                TO_CHAR(d.full_date, 'DD Mon') AS date,

                COALESCE(
                    COUNT(a.id) FILTER (
                        WHERE a.is_preschedule = false
                    ),
                    0
                )::INT AS "walkIn",

                COALESCE(
                    COUNT(a.id) FILTER (
                        WHERE a.is_preschedule = true
                    ),
                    0
                )::INT AS "preScheduled"

            FROM dates d

            LEFT JOIN "Appointments" a
                ON DATE(a.date_time) = d.full_date AND a.organization_id = ${login_user.organization_id} AND ${branchScope}

            GROUP BY d.full_date

            ORDER BY d.full_date;
        `;


        department_traffic = await sql`
            SELECT
                d.name AS department,

                COALESCE(COUNT(a.id), 0)::INT AS count

            FROM "Departments" d

            LEFT JOIN "Employee" e
                ON e.department = d.id
               AND EXISTS (
                    SELECT 1 FROM "Users" employee_user
                    WHERE employee_user.id = e.user_id
                      AND employee_user.organization_id = ${login_user.organization_id}
               )

            LEFT JOIN "Appointments" a
                ON a.employee_id = e.id
            AND a.organization_id = ${login_user.organization_id}
            AND ${branchScope}
            AND DATE(a.date_time) >= CURRENT_DATE - INTERVAL '14 days'

            WHERE d.organization_id = ${login_user.organization_id}
            GROUP BY d.id, d.name

            ORDER BY count DESC, d.name ASC;
        `;
    }

    // ── Monthly Trend For Selected Year ─────────────────
    else if (parsedYear && !parsedMonth) {
        line_chart = await sql`
            WITH months AS (
                SELECT
                    generate_series(1, 12) AS month_no
            )

            SELECT
                TO_CHAR(
                    TO_DATE(months.month_no::text, 'MM'),
                    'Mon'
                ) AS month,

                COALESCE(
                    COUNT(a.id) FILTER (
                        WHERE a.is_preschedule = false
                    ),
                    0
                )::INT AS "walkIn",

                COALESCE(
                    COUNT(a.id) FILTER (
                        WHERE a.is_preschedule = true
                    ),
                    0
                )::INT AS "preScheduled"

            FROM months

            LEFT JOIN "Appointments" a
                ON EXTRACT(MONTH FROM a.date_time) = months.month_no
               AND EXTRACT(YEAR FROM a.date_time) = ${parsedYear}
               AND a.organization_id = ${login_user.organization_id}
               AND ${branchScope}

            GROUP BY months.month_no

            ORDER BY months.month_no;
        `;

        department_traffic = await sql`
            SELECT
                d.name AS department,

                COALESCE(COUNT(a.id), 0)::INT AS count

            FROM "Departments" d

            LEFT JOIN "Employee" e
                ON e.department = d.id
               AND EXISTS (
                    SELECT 1 FROM "Users" employee_user
                    WHERE employee_user.id = e.user_id
                      AND employee_user.organization_id = ${login_user.organization_id}
               )

            LEFT JOIN "Appointments" a
                ON a.employee_id = e.id
            AND EXTRACT(YEAR FROM a.date_time) = ${parsedYear}
            AND a.organization_id = ${login_user.organization_id}
            AND ${branchScope}

            WHERE d.organization_id = ${login_user.organization_id}

            GROUP BY d.id, d.name

            ORDER BY count DESC, d.name ASC;
        `;
    }

    // ── Daily Trend For Selected Month & Year ───────────
    else if (parsedYear && parsedMonth) {
        line_chart = await sql`
            WITH days AS (
                SELECT
                    generate_series(
                        DATE_TRUNC(
                            'month',
                            MAKE_DATE(${parsedYear}, ${parsedMonth}, 1)
                        ),
                        (
                            DATE_TRUNC(
                                'month',
                                MAKE_DATE(${parsedYear}, ${parsedMonth}, 1)
                            )
                            + INTERVAL '1 month'
                            - INTERVAL '1 day'
                        ),
                        INTERVAL '1 day'
                    )::date AS full_date
            )

            SELECT
                TO_CHAR(d.full_date, 'DD Mon') AS date,

                COALESCE(
                    COUNT(a.id) FILTER (
                        WHERE a.is_preschedule = false
                    ),
                    0
                )::INT AS "walkIn",

                COALESCE(
                    COUNT(a.id) FILTER (
                        WHERE a.is_preschedule = true
                    ),
                    0
                )::INT AS "preScheduled"

            FROM days d

            LEFT JOIN "Appointments" a
                ON DATE(a.date_time) = d.full_date AND a.organization_id = ${login_user.organization_id} AND ${branchScope}

            GROUP BY d.full_date

            ORDER BY d.full_date;
        `;

        department_traffic = await sql`
            SELECT
                d.name AS department,

                COALESCE(COUNT(a.id), 0)::INT AS count

            FROM "Departments" d

            LEFT JOIN "Employee" e
                ON e.department = d.id
               AND EXISTS (
                    SELECT 1 FROM "Users" employee_user
                    WHERE employee_user.id = e.user_id
                      AND employee_user.organization_id = ${login_user.organization_id}
               )

            LEFT JOIN "Appointments" a
                ON a.employee_id = e.id
            AND EXTRACT(YEAR FROM a.date_time) = ${parsedYear}
            AND EXTRACT(MONTH FROM a.date_time) = ${parsedMonth}
            AND a.organization_id = ${login_user.organization_id}
            AND ${branchScope}

            WHERE d.organization_id = ${login_user.organization_id}
            GROUP BY d.id, d.name

            ORDER BY count DESC, d.name ASC;
        `;
    }

    if (isLast15) {
        whereClause = sql`
            WHERE DATE(date_time) >= CURRENT_DATE - INTERVAL '14 days'
        `;
    }

    // ── Year Filter ─────────────────────────────────────
    else if (parsedYear && !parsedMonth) {
        whereClause = sql`
            WHERE EXTRACT(YEAR FROM date_time) = ${parsedYear}
        `;
    }

    // ── Year + Month Filter ─────────────────────────────
    else if (parsedYear && parsedMonth) {
        whereClause = sql`
            WHERE EXTRACT(YEAR FROM date_time) = ${parsedYear}
              AND EXTRACT(MONTH FROM date_time) = ${parsedMonth}
        `;
    }

    const approval_status = await sql`
        SELECT * FROM (

            SELECT
                'Approved' AS status,
                COUNT(*)::INT AS count,
                '#639922' AS color
            FROM "Appointments" a
            ${whereClause}
            AND COALESCE(is_approve, false) = true
            AND a.organization_id = ${login_user.organization_id}
            AND ${branchScope}

            UNION ALL

            SELECT
                'Pending' AS status,
                COUNT(*)::INT AS count,
                '#EF9F27' AS color
            FROM "Appointments" a
            ${whereClause}
            AND a.organization_id = ${login_user.organization_id}
            AND ${branchScope}
            AND check_out IS NULL
            AND COALESCE(is_rejected, false) = false
            AND COALESCE(is_approve, false) = false

            UNION ALL

            SELECT
                'Denied' AS status,
                COUNT(*)::INT AS count,
                '#E24B4A' AS color
            FROM "Appointments" a
            ${whereClause}
            AND a.organization_id = ${login_user.organization_id}
            AND ${branchScope}
            AND COALESCE(is_rejected, false) = true

            UNION ALL

            SELECT
                'Checked out' AS status,
                COUNT(*)::INT AS count,
                '#888780' AS color
            FROM "Appointments" a
            ${whereClause}
            AND a.organization_id = ${login_user.organization_id}
            AND ${branchScope}
            AND check_out IS NOT NULL

        ) AS approval_stats;
    `;

    


    const category_distribution = await sql`
        SELECT
            COALESCE(NULLIF(LOWER(BTRIM(a.visitor_category)), ''), 'guest') AS category,
            COUNT(*)::INT AS count
        FROM "Appointments" a
        ${whereClause}
        AND a.organization_id = ${login_user.organization_id}
        AND ${branchScope}
        GROUP BY category
        ORDER BY count DESC, category ASC;
    `;

    return {line_chart, department_traffic, approval_status, category_distribution}
}


export{
    analyticsHederDataService,
    analyticsGraphnService
}
