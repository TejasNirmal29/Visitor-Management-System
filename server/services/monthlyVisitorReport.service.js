import XLSX from "xlsx";
import sql from "../db/database.js";
import { sendEmail } from "../utils/mailer.js";
import { buildBrandedEmail, emailButton } from "../utils/emailTemplate.js";
import escapeHtml from "../utils/escapeHtml.js";
import { logSafeError } from "../utils/safeLogger.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";

const DEFAULT_TIMEZONE = "Asia/Kolkata";

/**
 * Returns true if the given date represents the last calendar day of its month
 * in the specified timezone.
 */
export const isLastDayOfMonth = (date = new Date(), timeZone = DEFAULT_TIMEZONE) => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const todayStr = formatter.format(date);
  const [year, month, day] = todayStr.split("-").map(Number);
  // Tomorrow's date in UTC representation of (year, month - 1, day + 1)
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  return tomorrow.getUTCDate() === 1;
};

/**
 * Returns formatted month bounds, labels, and filenames for a given reference date.
 */
export const getMonthDateRange = (date = new Date(), timeZone = DEFAULT_TIMEZONE) => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const [year, month] = formatter.format(date).split("-").map(Number);

  const fromDateStr = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const toDateStr = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const monthName = new Intl.DateTimeFormat("en-US", { timeZone, month: "long" }).format(
    new Date(Date.UTC(year, month - 1, 15)),
  );

  return {
    year,
    month,
    monthName,
    monthYearLabel: `${monthName} ${year}`,
    monthSlug: monthName.toLowerCase(),
    fromDateStr,
    toDateStr,
    periodLabel: `1 ${monthName} ${year} – ${lastDay} ${monthName} ${year}`,
  };
};

/**
 * Queries visitor appointments and aggregates key monthly statistics for an organization.
 */
export const fetchMonthlyVisitorData = async ({ organizationId, fromDateStr, toDateStr }) => {
  const [summary] = await sql`
    SELECT
      COUNT(*)::int AS total_appointments,
      COUNT(*) FILTER (WHERE a.check_out IS NOT NULL)::int AS completed_visits,
      COUNT(*) FILTER (WHERE a.check_in IS NOT NULL AND a.check_out IS NULL)::int AS currently_checked_in,
      COUNT(*) FILTER (WHERE COALESCE(a.is_preschedule, false) = false)::int AS total_walk_ins,
      COUNT(*) FILTER (WHERE COALESCE(a.is_preschedule, false) = true)::int AS total_preschedule,
      COUNT(*) FILTER (WHERE COALESCE(a.is_approve, false) = true)::int AS total_approved,
      COUNT(*) FILTER (WHERE COALESCE(a.is_rejected, false) = true)::int AS total_rejected,
      COUNT(*) FILTER (
        WHERE a.check_in IS NULL
          AND COALESCE(a.is_rejected, false) = false
          AND COALESCE(a.is_approve, false) = false
      )::int AS total_pending,
      COUNT(*) FILTER (WHERE COALESCE(a.is_laptop, false) = true)::int AS laptops_registered,
      COUNT(*) FILTER (
        WHERE COALESCE(a.is_vehicle, false) = true
           OR NULLIF(BTRIM(a.vehicle_no), '') IS NOT NULL
      )::int AS vehicles_registered,
      COUNT(*) FILTER (WHERE NULLIF(BTRIM(a.pass_id), '') IS NOT NULL)::int AS passes_issued,
      COUNT(DISTINCT a.visitor_id)::int AS unique_visitors
    FROM "Appointments" a
    WHERE a.organization_id = ${organizationId}
      AND DATE(COALESCE(a.date_time, a.check_in, a.created_at) AT TIME ZONE 'Asia/Kolkata')
          BETWEEN ${fromDateStr} AND ${toDateStr}
  `;

  const visits = await sql`
    SELECT
      a.id AS appointment_id,
      a.pass_id,
      TO_CHAR(a.date_time AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM') AS appointment_date,
      TO_CHAR(a.check_in AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM') AS check_in_time,
      TO_CHAR(a.check_out AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM') AS check_out_time,
      COALESCE(a.is_preschedule, false) AS is_preschedule,
      COALESCE(a.is_approve, false) AS is_approve,
      COALESCE(a.is_rejected, false) AS is_rejected,
      a.purpose,
      COALESCE(a.is_laptop, false) AS is_laptop,
      a.make AS laptop_make,
      a.model AS laptop_model,
      a.serial_no AS laptop_serial_no,
      COALESCE(a.is_vehicle, false) AS is_vehicle,
      a.vehicle_no,
      COALESCE(
        NULLIF(BTRIM(concat_ws(' ', v.first_name, v.last_name)), ''),
        NULLIF(BTRIM(concat_ws(' ', vu.first_name, vu.last_name)), ''),
        'Visitor'
      ) AS visitor_name,
      COALESCE(v.email, vu.email, '-') AS visitor_email,
      COALESCE(v.phone, vu.phone::text, '-') AS visitor_phone,
      COALESCE(a.visitor_company, v.company, '-') AS visitor_company,
      COALESCE(a.visitor_position, v.position, '-') AS visitor_position,
      COALESCE(
        NULLIF(BTRIM(a.other_person_name), ''),
        NULLIF(BTRIM(concat_ws(' ', eu.first_name, eu.last_name)), ''),
        'Staff'
      ) AS employee_name,
      COALESCE(a.other_person_email, eu.email, '-') AS employee_email,
      COALESCE(NULLIF(BTRIM(a.other_department), ''), NULLIF(BTRIM(d.name), ''), 'General') AS department_name,
      CASE
        WHEN a.check_out IS NOT NULL THEN 'Checked Out'
        WHEN a.check_in IS NOT NULL THEN 'Checked In'
        WHEN a.is_rejected = true THEN 'Rejected'
        WHEN a.is_approve = true THEN 'Approved'
        ELSE 'Pending'
      END AS status
    FROM "Appointments" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = a.organization_id
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    LEFT JOIN "Users" eu ON eu.id = e.user_id AND eu.organization_id = a.organization_id
    LEFT JOIN "Users" vu ON vu.id = v.user_id AND vu.organization_id = a.organization_id
    WHERE a.organization_id = ${organizationId}
      AND DATE(COALESCE(a.date_time, a.check_in, a.created_at) AT TIME ZONE 'Asia/Kolkata')
          BETWEEN ${fromDateStr} AND ${toDateStr}
    ORDER BY a.date_time ASC, a.created_at ASC
  `;

  const topDepartments = await sql`
    SELECT
      COALESCE(NULLIF(BTRIM(a.other_department), ''), NULLIF(BTRIM(d.name), ''), 'General') AS department_name,
      COUNT(*)::int AS visit_count
    FROM "Appointments" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = a.organization_id
    WHERE a.organization_id = ${organizationId}
      AND DATE(COALESCE(a.date_time, a.check_in, a.created_at) AT TIME ZONE 'Asia/Kolkata')
          BETWEEN ${fromDateStr} AND ${toDateStr}
    GROUP BY 1
    ORDER BY visit_count DESC
    LIMIT 5
  `;

  const topHosts = await sql`
    SELECT
      COALESCE(
        NULLIF(BTRIM(a.other_person_name), ''),
        NULLIF(BTRIM(concat_ws(' ', eu.first_name, eu.last_name)), ''),
        'Staff'
      ) AS host_name,
      COUNT(*)::int AS visit_count
    FROM "Appointments" a
    LEFT JOIN "Employee" e ON e.id = a.employee_id
    LEFT JOIN "Users" eu ON eu.id = e.user_id AND eu.organization_id = a.organization_id
    WHERE a.organization_id = ${organizationId}
      AND DATE(COALESCE(a.date_time, a.check_in, a.created_at) AT TIME ZONE 'Asia/Kolkata')
          BETWEEN ${fromDateStr} AND ${toDateStr}
    GROUP BY 1
    ORDER BY visit_count DESC
    LIMIT 5
  `;

  return {
    summary: summary || {
      total_appointments: 0,
      completed_visits: 0,
      currently_checked_in: 0,
      total_walk_ins: 0,
      total_preschedule: 0,
      total_approved: 0,
      total_rejected: 0,
      total_pending: 0,
      laptops_registered: 0,
      vehicles_registered: 0,
      passes_issued: 0,
      unique_visitors: 0,
    },
    visits,
    topDepartments,
    topHosts,
  };
};

/**
 * Builds an Excel (.xlsx) workbook containing:
 *  - Sheet 1: Monthly Summary KPIs and metadata
 *  - Sheet 2: Itemized Visitor Activity Log
 */
export const buildMonthlyVisitorExcelReport = ({
  organizationName,
  periodLabel,
  summary,
  visits,
}) => {
  const workbook = XLSX.utils.book_new();

  // ── Sheet 1: Monthly Overview ──
  const summaryRows = [
    { Property: "Organization", Value: organizationName },
    { Property: "Reporting Period", Value: periodLabel },
    { Property: "Report Type", Value: "Automated Monthly Visitor Report" },
    { Property: "Generated At (IST)", Value: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) },
    { Property: "", Value: "" },
    { Property: "--- Key Performance Indicators ---", Value: "" },
    { Property: "Total Visits / Appointments", Value: summary.total_appointments },
    { Property: "Unique Visitors", Value: summary.unique_visitors },
    { Property: "Completed Visits (Checked Out)", Value: summary.completed_visits },
    { Property: "Currently Checked In", Value: summary.currently_checked_in },
    { Property: "Walk-in Visits", Value: summary.total_walk_ins },
    { Property: "Pre-scheduled Appointments", Value: summary.total_preschedule },
    { Property: "Approved Appointments", Value: summary.total_approved },
    { Property: "Rejected Appointments", Value: summary.total_rejected },
    { Property: "Pending Appointments", Value: summary.total_pending },
    { Property: "Passes Issued", Value: summary.passes_issued },
    { Property: "Laptops Registered", Value: summary.laptops_registered },
    { Property: "Vehicles Logged", Value: summary.vehicles_registered },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet["!cols"] = [{ wch: 35 }, { wch: 45 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Monthly Overview");

  // ── Sheet 2: Detailed Visitor Log ──
  const visitRows = visits.map((item, index) => ({
    "Sl No": index + 1,
    "Pass ID": item.pass_id || "-",
    "Appointment Date": item.appointment_date || "-",
    "Visitor Name": item.visitor_name || "-",
    "Visitor Email": item.visitor_email || "-",
    "Visitor Phone": item.visitor_phone || "-",
    "Visitor Company": item.visitor_company || "-",
    "Visitor Position": item.visitor_position || "-",
    "Purpose of Visit": item.purpose || "-",
    "Host Employee": item.employee_name || "-",
    "Host Department": item.department_name || "-",
    "Host Email": item.employee_email || "-",
    "Type": item.is_preschedule ? "Pre-scheduled" : "Walk-in",
    "Status": item.status || "-",
    "Check-In Time": item.check_in_time || "-",
    "Check-Out Time": item.check_out_time || "-",
    "Laptop Registered": item.is_laptop ? "Yes" : "No",
    "Laptop Details": item.is_laptop
      ? [item.laptop_make, item.laptop_model, item.laptop_serial_no].filter(Boolean).join(" / ") || "-"
      : "-",
    "Vehicle Registered": item.is_vehicle ? "Yes" : "No",
    "Vehicle Number": item.vehicle_no || "-",
  }));

  const visitsSheet = XLSX.utils.json_to_sheet(
    visitRows.length > 0
      ? visitRows
      : [
          {
            "Status": "No visitor records found for this organization in this month.",
          },
        ],
  );

  visitsSheet["!cols"] = [
    { wch: 8 },  // Sl No
    { wch: 14 }, // Pass ID
    { wch: 24 }, // Appointment Date
    { wch: 22 }, // Visitor Name
    { wch: 26 }, // Visitor Email
    { wch: 16 }, // Visitor Phone
    { wch: 22 }, // Visitor Company
    { wch: 18 }, // Visitor Position
    { wch: 20 }, // Purpose
    { wch: 22 }, // Host Employee
    { wch: 18 }, // Host Department
    { wch: 26 }, // Host Email
    { wch: 16 }, // Type
    { wch: 14 }, // Status
    { wch: 24 }, // Check-In
    { wch: 24 }, // Check-Out
    { wch: 16 }, // Laptop Registered
    { wch: 24 }, // Laptop Details
    { wch: 16 }, // Vehicle Registered
    { wch: 18 }, // Vehicle Number
  ];
  XLSX.utils.book_append_sheet(workbook, visitsSheet, "Visitor Log");

  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
};

/**
 * Builds the branded email HTML for the monthly visitor summary report.
 */
export const buildMonthlyVisitorReportEmail = ({
  adminName,
  organizationName,
  monthYearLabel,
  periodLabel,
  summary,
  topDepartments = [],
  topHosts = [],
}) => {
  const publicAppUrl = getPublicAppUrl();
  const dashboardUrl = new URL("/org/dashboard", publicAppUrl).toString();

  const kpiBox = (label, value) => `
    <td style="width:50%;padding:8px;">
      <div style="padding:14px 16px;background:#faf7f8;border:1px solid #eadde1;border-radius:10px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#7b7174;margin-bottom:6px;">${escapeHtml(label)}</div>
        <div style="font-size:24px;font-weight:800;color:#6f142b;line-height:1.2;">${escapeHtml(String(value))}</div>
      </div>
    </td>
  `;

  const topDepartmentsHtml = topDepartments.length > 0 ? `
    <div style="margin:22px 0 16px;">
      <h3 style="margin:0 0 10px;font-size:14px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#24151a;">Top Host Departments</h3>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;">
        ${topDepartments.map((dept) => `
          <tr>
            <td style="padding:8px 10px 8px 0;border-bottom:1px solid #f0e9eb;color:#51464a;font-weight:600;">${escapeHtml(dept.department_name)}</td>
            <td style="padding:8px 0;border-bottom:1px solid #f0e9eb;color:#6f142b;font-weight:700;text-align:right;">${escapeHtml(String(dept.visit_count))} visits</td>
          </tr>
        `).join("")}
      </table>
    </div>
  ` : "";

  const topHostsHtml = topHosts.length > 0 ? `
    <div style="margin:16px 0 20px;">
      <h3 style="margin:0 0 10px;font-size:14px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#24151a;">Most Visited Staff Members</h3>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;">
        ${topHosts.map((host) => `
          <tr>
            <td style="padding:8px 10px 8px 0;border-bottom:1px solid #f0e9eb;color:#51464a;font-weight:600;">${escapeHtml(host.host_name)}</td>
            <td style="padding:8px 0;border-bottom:1px solid #f0e9eb;color:#6f142b;font-weight:700;text-align:right;">${escapeHtml(String(host.visit_count))} visits</td>
          </tr>
        `).join("")}
      </table>
    </div>
  ` : "";

  const content = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#51464a;">Hello ${escapeHtml(adminName || "Admin")},</p>
    <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#51464a;">
      Here is your automated monthly visitor summary for <strong>${escapeHtml(organizationName)}</strong> for the period of <strong>${escapeHtml(periodLabel)}</strong>.
    </p>

    <!-- KPI Metric Cards Grid -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:18px;">
      <tr>
        ${kpiBox("Total Visits", summary.total_appointments)}
        ${kpiBox("Completed Visits", summary.completed_visits)}
      </tr>
      <tr>
        ${kpiBox("Walk-in Check-ins", summary.total_walk_ins)}
        ${kpiBox("Pre-scheduled Visits", summary.total_preschedule)}
      </tr>
      <tr>
        ${kpiBox("Passes Issued", summary.passes_issued)}
        ${kpiBox("Unique Visitors", summary.unique_visitors)}
      </tr>
    </table>

    <!-- Additional Statistics Breakdown Table -->
    <div style="margin:20px 0;padding:16px;background:#faf9fa;border:1px solid #eee9eb;border-radius:10px;">
      <h3 style="margin:0 0 12px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#6f142b;">Activity Breakdown</h3>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;">
        <tr>
          <td style="padding:7px 0;border-bottom:1px solid #ece7e9;color:#51464a;">Active (Checked In) at Report Time</td>
          <td style="padding:7px 0;border-bottom:1px solid #ece7e9;color:#24151a;font-weight:700;text-align:right;">${escapeHtml(String(summary.currently_checked_in))}</td>
        </tr>
        <tr>
          <td style="padding:7px 0;border-bottom:1px solid #ece7e9;color:#51464a;">Approved Appointments</td>
          <td style="padding:7px 0;border-bottom:1px solid #ece7e9;color:#24151a;font-weight:700;text-align:right;">${escapeHtml(String(summary.total_approved))}</td>
        </tr>
        <tr>
          <td style="padding:7px 0;border-bottom:1px solid #ece7e9;color:#51464a;">Rejected / Denied Requests</td>
          <td style="padding:7px 0;border-bottom:1px solid #ece7e9;color:#24151a;font-weight:700;text-align:right;">${escapeHtml(String(summary.total_rejected))}</td>
        </tr>
        <tr>
          <td style="padding:7px 0;border-bottom:1px solid #ece7e9;color:#51464a;">Laptops / Devices Registered</td>
          <td style="padding:7px 0;border-bottom:1px solid #ece7e9;color:#24151a;font-weight:700;text-align:right;">${escapeHtml(String(summary.laptops_registered))}</td>
        </tr>
        <tr>
          <td style="padding:7px 0;color:#51464a;">Vehicles Logged</td>
          <td style="padding:7px 0;color:#24151a;font-weight:700;text-align:right;">${escapeHtml(String(summary.vehicles_registered))}</td>
        </tr>
      </table>
    </div>

    ${topDepartmentsHtml}
    ${topHostsHtml}

    <!-- Attachment Callout -->
    <div style="margin:24px 0 26px;padding:14px 18px;border-radius:10px;background:#fdf2f4;border:1px solid #f8d7de;color:#6f142b;font-size:13px;line-height:1.6;">
      📎 <strong>Itemized Visitor Log Attached:</strong> A comprehensive spreadsheet (.xlsx) with every visitor name, contact details, host employee, timestamps, pass ID, and vehicle/laptop record is attached to this email.
    </div>

    <!-- CTA Button -->
    <div style="margin:0 0 10px;text-align:center;">
      ${emailButton(dashboardUrl, "Open Admin Dashboard")}
    </div>
  `;

  return buildBrandedEmail({
    title: `Monthly Visitor Report — ${monthYearLabel}`,
    preheader: `Monthly visitor summary for ${organizationName} (${periodLabel}).`,
    content,
    footer: `You are receiving this automated report as an administrator of ${organizationName}. Generated on the last day of the month at 8:00 PM IST.`,
  });
};

/**
 * Sends automated monthly visitor reports to all organization admin emails
 * for every active organization.
 *
 * @param {Object} options
 * @param {Date} [options.targetDate=new Date()] Reference date (defaults to now)
 * @param {boolean} [options.force=false] If true, skips the isLastDayOfMonth check (useful for tests/manual triggers)
 * @param {string} [options.organizationId] Optional org ID filter to run for a specific organization
 */
export const sendMonthlyVisitorReports = async ({
  targetDate = new Date(),
  force = false,
  organizationId = null,
} = {}) => {
  // Guard: Run only on the last day of the month unless forced
  if (!force && !isLastDayOfMonth(targetDate, DEFAULT_TIMEZONE)) {
    return {
      skipped: true,
      reason: "Not the last day of the month in Asia/Kolkata",
      targetDate: targetDate.toISOString(),
    };
  }

  const { monthYearLabel, periodLabel, monthSlug, year, fromDateStr, toDateStr } = getMonthDateRange(
    targetDate,
    DEFAULT_TIMEZONE,
  );

  // Fetch active organizations
  const organizations = await sql`
    SELECT id, name, email, org_admin_id
    FROM "Organizations"
    WHERE is_active = true
      ${organizationId ? sql`AND id = ${organizationId}` : sql``}
    ORDER BY name ASC
  `;

  let sentCount = 0;
  let errorCount = 0;
  const results = [];

  for (const org of organizations) {
    try {
      // 1. Fetch all admin users for this organization
      const admins = await sql`
        SELECT DISTINCT u.id, u.first_name, u.last_name, u.email
        FROM "Users" u
        WHERE u.organization_id = ${org.id}
          AND u.role = 'admin'
          AND u.is_active = true
          AND u.email IS NOT NULL
          AND BTRIM(u.email) <> ''
      `;

      // Fallback: If no role='admin' user found, check org_admin_id
      if (admins.length === 0 && org.org_admin_id) {
        const [orgAdminUser] = await sql`
          SELECT id, first_name, last_name, email
          FROM "Users"
          WHERE id = ${org.org_admin_id}
            AND is_active = true
            AND email IS NOT NULL
            AND BTRIM(email) <> ''
        `;
        if (orgAdminUser) {
          admins.push(orgAdminUser);
        }
      }

      // Final fallback to org email if no admin user profile exists
      if (admins.length === 0 && org.email) {
        admins.push({
          id: null,
          first_name: "Admin",
          last_name: "",
          email: org.email,
        });
      }

      if (admins.length === 0) {
        results.push({
          organizationId: org.id,
          organizationName: org.name,
          status: "skipped_no_admin_email",
        });
        continue;
      }

      // 2. Query monthly visitor statistics and visit records
      const { summary, visits, topDepartments, topHosts } = await fetchMonthlyVisitorData({
        organizationId: org.id,
        fromDateStr,
        toDateStr,
      });

      // 3. Build Excel spreadsheet attachment
      const excelBuffer = buildMonthlyVisitorExcelReport({
        organizationName: org.name,
        periodLabel,
        summary,
        visits,
      });

      const attachmentFilename = `monthly-visitor-report-${org.name.toLowerCase().replace(/[^a-z0-9_-]/g, "_")}-${monthSlug}-${year}.xlsx`;

      // 4. Send email to each organization admin
      // "to all organization admin email, if ther is only one then to that organization admin email"
      const orgEmailResults = [];

      for (const admin of admins) {
        const adminName = [admin.first_name, admin.last_name].filter(Boolean).join(" ") || "Admin";

        const html = buildMonthlyVisitorReportEmail({
          adminName,
          organizationName: org.name,
          monthYearLabel,
          periodLabel,
          summary,
          topDepartments,
          topHosts,
        });

        const subject = `Monthly Visitor Report: ${monthYearLabel} — ${org.name}`;

        const emailResult = await sendEmail({
          to: admin.email,
          subject,
          html,
          attachments: [
            {
              filename: attachmentFilename,
              content: excelBuffer,
              contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            },
          ],
        });

        if (emailResult.success) {
          sentCount += 1;
          orgEmailResults.push({ email: admin.email, status: "sent", messageId: emailResult.messageId });
        } else {
          errorCount += 1;
          orgEmailResults.push({ email: admin.email, status: "failed", error: emailResult.error });
        }
      }

      results.push({
        organizationId: org.id,
        organizationName: org.name,
        status: "processed",
        totalVisits: summary.total_appointments,
        adminsEmailed: orgEmailResults,
      });
    } catch (orgError) {
      errorCount += 1;
      logSafeError("monthly_visitor_report_org_error", orgError, {
        operation: "send_monthly_visitor_report",
        organizationId: org.id,
        organizationName: org.name,
      });
      results.push({
        organizationId: org.id,
        organizationName: org.name,
        status: "error",
        error: orgError?.message,
      });
    }
  }

  return {
    processedAt: new Date().toISOString(),
    monthYearLabel,
    periodLabel,
    totalOrganizations: organizations.length,
    sentCount,
    errorCount,
    results,
  };
};
