import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { scheduleEvent } from "../config/googleCalender.js";
import { auditService } from "./audit.service.js";
import escapeHtml from "../utils/escapeHtml.js";
import { buildBrandedEmail, emailDetailsTable } from "../utils/emailTemplate.js";
import { normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";
import { logSafeError } from "../utils/safeLogger.js";

const chekIsApproveService = async (is_approve, appointment_id, ip, login_user, org_slug) => {
  const [org] = await sql`
    SELECT * FROM "Organizations"
    WHERE LOWER(BTRIM(slug)) = LOWER(BTRIM(${String(org_slug ?? "")}))
  `
  if (!org) throw new ApiError(404, "Organization not found");
  const [amp] = await sql`
    WITH updated AS (
      UPDATE "Appointments"
      SET 
        "is_approve" = ${is_approve},
        "is_rejected" = ${!is_approve},
        "pass_id" = CASE
          WHEN ${is_approve} THEN COALESCE(NULLIF(BTRIM("pass_id"), ''), 'VIS-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', '') FROM 1 FOR 16)))
          ELSE "pass_id"
        END
      WHERE "id" = ${appointment_id} 
      AND COALESCE("is_approve", FALSE) = FALSE
      AND COALESCE("is_rejected", FALSE) = FALSE
      AND "check_out" IS NULL
      AND organization_id = ${org.id}
      RETURNING *
    )

    SELECT 
      updated.*,

      u."first_name" AS employee_first_name,
      u."last_name" AS employee_last_name,
      u."email" AS employee_email,
      u."phone" AS employee_phone
      
      
    FROM updated
      LEFT JOIN "Employee" e 
        ON e."id" = updated."employee_id"

      LEFT JOIN "Users" u 
        ON u."id" = e."user_id" AND u.organization_id = ${org.id}

  `;

  if (!amp) {
    const [existing] = await sql`
      SELECT a.id, a.is_approve, a.is_rejected, a.check_out,
             a.organization_id, o.id AS org_id
      FROM "Appointments" a
      JOIN "Organizations" o ON o.id = a.organization_id
      WHERE a.id = ${appointment_id} AND o.slug = ${org_slug}
    `;

    if (existing && (existing.is_approve || existing.is_rejected)) {
      return { already_decided: true, amp: existing, org: { id: existing.org_id } };
    }

    const audit_data = {
      ip: ip,
      action: "checkin_approval_failed",
      audit_record: {
        updated_by: "employee",
        approval_status: is_approve,
        appointment_id: appointment_id,
        message: "Appointment not found",
      },
    };

    await auditService(audit_data, org.id);
    throw new ApiError(404, "Appointment not found");
  }

  const [visitor] = await sql`
        SELECT
            CONCAT(COALESCE(v.first_name, u.first_name), ' ', COALESCE(v.last_name, u.last_name)) AS full_name,
            COALESCE(v.email, u.email) AS email,
            COALESCE(v.phone, u.phone::text) AS phone,
            v.company,
            v.position
        FROM "Visitors" v
        LEFT JOIN "Users" u ON v.user_id = u.id AND u.organization_id = ${org.id}
        WHERE v.id = ${amp.visitor_id}
          AND v.organization_id = ${org.id}
    `;

  if (!visitor) {
    const audit_data = {
      ip: ip,
      action: "checkin_approval_failed",
      audit_record: {
        updated_by: {
          email: amp.employee_email,
          name: `${amp.employee_first_name} ${amp.employee_email}`,
          phone: amp.employee_phone,
        },
        approval_status: is_approve,
        ...amp,
        message: "Visitor not found",
      },
    };

    await auditService(audit_data, org.id);
    throw new ApiError(404, "Visitor not found");
  }

  return { amp, visitor, org };
};

const preScheduleService = async (
  { visitors, date_time, employee_email, login_user, other_host, branch_id, gate_id },
  ip, plan
) => {
  if (other_host) {
    other_host = {
      ...other_host,
      name: normalizePersonName(other_host.name, "Person to meet"),
      phone: normalizeIndianPhone(other_host.phone),
      email: other_host.email?.trim().toLowerCase() || null,
    };
    if (other_host.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(other_host.email)) {
      throw new ApiError(400, "Enter a valid other host email address");
    }
  }
  let employee = null;
  const hostBranchId = login_user?.branch_id ?? branch_id ?? null;
  if (!other_host) [employee] = await sql`
        SELECT
            e.id AS employee_id,
            u.id AS user_id,
            e.department,
            e.position,

            u.first_name,
            u.last_name,
            u.email,
            u.phone
        FROM "Users" u
        LEFT JOIN "Employee" e
            ON e.user_id = u.id
           AND e.organization_id = u.organization_id
        WHERE LOWER(BTRIM(u.email)) = LOWER(BTRIM(${String(employee_email ?? "")}))
          AND u.organization_id = ${plan.organization_id}
          AND u.is_active = true
          AND u.role IN ('employee', 'admin', 'user', 'receptionist')
          AND (
            ${hostBranchId}::uuid IS NULL
            OR EXISTS (
              SELECT 1 FROM "BranchMemberships" host_membership
              WHERE host_membership.user_id = u.id
                AND host_membership.organization_id = u.organization_id
                AND host_membership.branch_id = ${hostBranchId}::uuid
            )
          )
    `;

  const preschedule_by = login_user?.email || employee_email;
  if (!other_host && !employee) {
    const audit_data = {
      ip: ip,
      action: "preschedule_failed",
      audit_record: {
        updated_by: {
          email: preschedule_by,
        },
        ...visitors,
        date_time,
        employee_email,
        message: "Host account not found in this organization",
      },
    };

    await auditService(audit_data, plan.organization_id);
    throw new ApiError(404, "Host account not found in this organization");
  }

  if (login_user?.branch_access_role === "branch_admin" && login_user.branch_id && branch_id && String(branch_id) !== String(login_user.branch_id)) {
    throw new ApiError(403, "You can only schedule visits for your assigned branch.");
  }
  const requestedBranchId = login_user?.branch_access_role === "branch_admin" && login_user.branch_id
    ? login_user.branch_id
    : branch_id || login_user?.branch_id || null;
  const [branch] = login_user?.role === "admin"
    ? await sql`
        SELECT id, name FROM "Branches"
        WHERE organization_id = ${plan.organization_id} AND is_active IS TRUE
          AND (${requestedBranchId}::uuid IS NULL OR id = ${requestedBranchId}::uuid)
        ORDER BY created_at, id LIMIT 1
      `
    : login_user
      ? await sql`
          SELECT b.id, b.name FROM "BranchMemberships" bm
          JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
          WHERE bm.user_id = ${login_user.id} AND bm.organization_id = ${plan.organization_id}
            AND b.is_active IS TRUE
            AND (${requestedBranchId}::uuid IS NULL OR b.id = ${requestedBranchId}::uuid)
          ORDER BY b.created_at, b.id LIMIT 1
        `
      : await sql`
          SELECT id, name FROM "Branches" WHERE organization_id = ${plan.organization_id} AND is_active IS TRUE
          AND (${requestedBranchId}::uuid IS NULL OR id = ${requestedBranchId}::uuid)
          ORDER BY created_at, id LIMIT 1
        `;
  if (!branch) throw new ApiError(403, "Select a branch you are assigned to before scheduling this visit.");

  let appointmentGateId = null;
  let appointmentGateName = null;
  if (gate_id) {
    const [gate] = await sql`
      SELECT id, name FROM "Gates"
      WHERE id = ${gate_id} AND organization_id = ${plan.organization_id}
        AND branch_id = ${branch.id} AND is_active IS TRUE
    `;
    if (!gate) throw new ApiError(400, "Select an active gate in the chosen branch.");
    appointmentGateId = gate.id;
    appointmentGateName = gate.name;
  } else {
    const [availableGate] = await sql`
      SELECT id, name FROM "Gates"
      WHERE organization_id = ${plan.organization_id} AND branch_id = ${branch.id}
        AND is_active IS TRUE
      LIMIT 1
    `;
    if (availableGate) throw new ApiError(400, "Select an active gate for this branch.");
  }
  const locationDescription = `Branch: ${branch.name}\nGate: ${appointmentGateName || "No gate assigned"}`;

  const { amp, vs } = await sql.begin(async (tx) => {
    const amp = [];
    const vs = [];

    for (const visitorInput of visitors) {
      const normalizedEmail = String(visitorInput.email).trim().toLowerCase();
      await tx`SELECT pg_advisory_xact_lock(hashtext(${plan.organization_id}::text), hashtext(${normalizedEmail}))`;
      const [existingVisitor] = await tx`
        SELECT id FROM "Visitors"
        WHERE organization_id = ${plan.organization_id}
          AND LOWER(email) = ${normalizedEmail}
        ORDER BY created_at, id
        LIMIT 1
      `;
      if (!existingVisitor) {
        await tx`
          SELECT id FROM "Organizations"
          WHERE id = ${plan.organization_id} AND is_active = true
          FOR UPDATE
        `;
        const [quota] = await tx`
          SELECT p.no_of_visitors,
                 (SELECT COUNT(*)::int FROM "Visitors" v
                  WHERE v.organization_id = o.id
                    AND v.created_at >= date_trunc('month', CURRENT_DATE)) AS used
          FROM "Organizations" o
          JOIN "Plans" p ON p.id = o.plan_id
          WHERE o.id = ${plan.organization_id}
        `;
        if (!quota || (quota.no_of_visitors != null && quota.used >= quota.no_of_visitors)) {
          throw new ApiError(403, "Visitor limit reached");
        }
      }
      let visitor = existingVisitor;
      if (!visitor) {
        [visitor] = await tx`
        INSERT INTO "Visitors"
          (first_name, last_name, email, phone, organization_id, "position", company)
        VALUES (
          ${visitorInput.first_name}, ${visitorInput.last_name}, ${normalizedEmail},
          ${String(visitorInput.phone ?? "")}, ${plan.organization_id},
          ${visitorInput.position}, ${visitorInput.company}
        )
        RETURNING *
        `;
      }

      if (existingVisitor) {
        await tx`
          UPDATE "Visitors"
          SET first_name = ${visitorInput.first_name}, last_name = ${visitorInput.last_name},
              phone = ${String(visitorInput.phone ?? "")}, "position" = ${visitorInput.position},
              company = ${visitorInput.company}
          WHERE id = ${visitor.id} AND organization_id = ${plan.organization_id}
        `;
      }

      const [appointment] = await tx`
        INSERT INTO "Appointments"
          ("employee_id", "visitor_id", "is_preschedule", "date_time", "is_approve", "visitor_company", "visitor_position", "organization_id", "other_person_name", "other_department", "other_person_phone", "other_person_email", "branch_id", "gate_id")
        VALUES (
          ${employee?.employee_id ?? null}, ${visitor.id}, ${true}, ${date_time}, ${Boolean(login_user)},
          ${visitorInput.company}, ${visitorInput.position}, ${plan.organization_id},
          ${other_host?.name ?? (employee && !employee.employee_id ? `${employee.first_name} ${employee.last_name}`.trim() : null)}, ${null},
          ${other_host?.phone ?? (employee && !employee.employee_id ? employee.phone : null)},
          ${other_host?.email ?? (employee && !employee.employee_id ? employee.email : null)}, ${branch.id}, ${appointmentGateId}
        )
        RETURNING *
      `;

      amp.push(appointment);
      vs.push(visitor);
    }

    return { amp, vs };
  });

  const descriptions = `
    Visitor Details:

    ${visitors
      .map(
        (visitor, index) => `
      Visitor ${index + 1}:

      Name: ${visitor.first_name} ${visitor.last_name}
      Email: ${visitor.email}
      Phone: ${visitor.phone}
      Company: ${visitor.company}
      ${locationDescription}
    `,
      )
      .join("\n")}
`;

  const hostEmail = other_host ? (other_host.email || null) : employee_email;
  const hostName = other_host?.name || (employee ? `${employee.first_name} ${employee.last_name}` : "the selected host");
  const formattedMeetingTime = new Date(date_time).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  const visitorListText = visitors.map((visitor) => `${visitor.first_name} ${visitor.last_name} (${visitor.email})`).join("\n");
  const visitorListHtml = visitors.map((visitor) => `<li style="margin:0 0 7px;color:#51464a;font-size:14px;line-height:1.5;"><strong>${escapeHtml(`${visitor.first_name} ${visitor.last_name}`)}</strong> <span style="color:#7b7174;">${escapeHtml(visitor.email)}</span></li>`).join("");
  const event = {
    summary: `${plan.organization_name} Visitor Meeting`,

    description: descriptions,

    startDateTime: new Date(date_time).toISOString(),

    endDateTime: new Date(
      new Date(date_time).getTime() + 30 * 60000,
    ).toISOString(),

    attendees: [
      // Employee
      ...(hostEmail ? [hostEmail] : []),

      // Visitors
      ...visitors.map((visitor) => visitor.email),
    ],
  };
  // The meeting belongs on the selected employee's calendar. `login_user` is
  // the admin who created it and may not have a connected calendar.
  const invitationRecipients = [...new Set([...(hostEmail ? [hostEmail] : []), ...visitors.map((visitor) => visitor.email)])];
  let invitation_delivery;
  if (!login_user) {
    invitation_delivery = { channel: "approval", total: 0, sent: 0, failed: 0 };
  } else {
    try {
      if (other_host) throw new Error("Other hosts do not have a connected calendar account");
      await scheduleEvent(event, employee.user_id);
      invitation_delivery = {
        channel: "google_calendar",
        total: invitationRecipients.length,
        sent: invitationRecipients.length,
        failed: 0,
      };
    } catch (calendarError) {
      logSafeError("calendar_invitation_unavailable", calendarError, { operation: "schedule_preschedule" });
      const emailResults = await Promise.all(
        invitationRecipients.map((to) =>
          sendEmail({
            to,
            subject: `${plan.organization_name} | Visitor meeting invitation`,
            text: `${plan.organization_name} has scheduled a visitor meeting with ${hostName} for ${formattedMeetingTime}.\n\n${locationDescription}\n\nVisitors:\n${visitorListText}`,
            html: buildBrandedEmail({
              title: "Visitor meeting scheduled",
              preheader: `Your visit to ${plan.organization_name} is scheduled for ${formattedMeetingTime}.`,
              content: `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#51464a;">${escapeHtml(plan.organization_name)} has scheduled a visitor meeting. Keep these details handy for arrival.</p>${emailDetailsTable([["Meeting with", hostName], ["Host email", hostEmail], ["Date and time", formattedMeetingTime], ["Branch", branch.name], ["Gate", appointmentGateName || "No gate assigned"], ...(other_host?.phone ? [["Host phone", other_host.phone]] : [])])}<h2 style="margin:24px 0 10px;font-size:15px;line-height:1.4;color:#24151a;">Visitor${visitors.length === 1 ? "" : "s"}</h2><ul style="margin:0;padding:0 0 0 20px;">${visitorListHtml}</ul>`,
              footer: `This visitor meeting was scheduled through ${plan.organization_name}.`,
            }),
          }),
        ),
      );
      const sent = emailResults.filter((result) => result.success).length;
      invitation_delivery = {
        channel: "email",
        total: invitationRecipients.length,
        sent,
        failed: invitationRecipients.length - sent,
      };
      if (emailResults.some((result) => !result.success)) {
        logSafeError("preschedule_email_delivery_failed", null, { operation: "send_preschedule_emails" });
      }
    }
  }

  return {
    amp,
    employee,
    vs,
    invitation_delivery,
    host_invitation: other_host && !hostEmail ? "missing_email" : "included",
  };
};

const employeeEsistService = async (email, organizationId, loginUser = null, requiredBranchId = null) => {
  const [emp] = await sql`
        SELECT
            u.id AS user_id,
            u.first_name,
            u.last_name,
            u.email,
            u.phone,
            u.role,
            u.organization_id,
            u.google_calendar_connected,
            e.id AS employee_id,
            e.position,
            e.department,
            e.company
        FROM "Users" u
        LEFT JOIN "Employee" e
            ON e.user_id = u.id
           AND e.organization_id = u.organization_id
        WHERE LOWER(BTRIM(u.email)) = LOWER(BTRIM(${email}))
          AND u.organization_id = ${organizationId}
          AND u.is_active = true
          AND u.role IN ('employee', 'admin', 'user', 'receptionist')
          AND (
            ${requiredBranchId}::uuid IS NULL
            OR EXISTS (
              SELECT 1 FROM "BranchMemberships" host_membership
              WHERE host_membership.user_id = u.id
                AND host_membership.organization_id = u.organization_id
                AND host_membership.branch_id = ${requiredBranchId}::uuid
            )
          )
          AND (
            ${!loginUser || loginUser.role === "admin" || !loginUser.branch_id}
            OR EXISTS (
              SELECT 1 FROM "BranchMemberships" host_membership
              WHERE host_membership.user_id = u.id
                AND host_membership.organization_id = u.organization_id
                AND host_membership.branch_id = ${loginUser?.branch_id ?? null}::uuid
            )
          )
    `;
  return emp;
};

export const sendPrescheduledCalendarInvitation = async ({ appointment, visitor, organizationId }) => {
  if (!appointment?.is_preschedule || !appointment?.date_time || !visitor?.email) return false;
  const hostEmail = String(appointment.employee_email || appointment.other_person_email || "").trim().toLowerCase();
  if (!hostEmail) return false;
  try {
    const [[host], [organization], [location]] = await Promise.all([
      sql`SELECT id, google_calendar_connected FROM "Users"
          WHERE organization_id = ${organizationId} AND LOWER(email) = ${hostEmail} AND is_active IS TRUE LIMIT 1`,
      sql`SELECT name FROM "Organizations" WHERE id = ${organizationId}`,
      sql`SELECT b.name AS branch_name, g.name AS gate_name
          FROM "Branches" b
          LEFT JOIN "Gates" g ON g.id = ${appointment.gate_id ?? null}::uuid
            AND g.branch_id = b.id AND g.organization_id = ${organizationId}
          WHERE b.id = ${appointment.branch_id ?? null}::uuid AND b.organization_id = ${organizationId}
          LIMIT 1`,
    ]);
    const organizationName = organization?.name || "Visitor management";
    const branchName = location?.branch_name || "Not provided";
    const gateName = location?.gate_name || "No gate assigned";
    const event = {
      summary: `${organizationName} Visitor Meeting`,
      description: `Visitor: ${visitor.full_name || "Visitor"}\nEmail: ${visitor.email}\nPhone: ${visitor.phone || "Not provided"}\nBranch: ${branchName}\nGate: ${gateName}`,
      startDateTime: new Date(appointment.date_time).toISOString(),
      endDateTime: new Date(new Date(appointment.date_time).getTime() + 30 * 60 * 1000).toISOString(),
      attendees: [...new Set([hostEmail, visitor.email].filter(Boolean))],
    };
    if (!host?.google_calendar_connected) return false;
    await scheduleEvent(event, host.id);
    return true;
  } catch (error) {
    logSafeError("approved_preschedule_calendar_invitation_failed", error, { operation: "approve_preschedule" });
    return false;
  }
};

const allSuperAdminService = async (organizationId) => {
  if (!organizationId) return [];
  const organizationAdmins = await sql`
        SELECT id, first_name, last_name, email
        FROM "Users"
        WHERE role = 'admin'
          AND organization_id = ${organizationId}
          AND is_active = true
    `;
  return organizationAdmins;
};

export const getGoogleCalendarStatusService = async (email, organizationId) => {
  if (!organizationId) return null;
  const [emp] = await sql`
        SELECT u.google_calendar_connected
        FROM "Users" u
        WHERE 
          lower(btrim(u.email)) = lower(btrim(${email}))
          AND u.organization_id = ${organizationId}
          AND u.is_active = true
          AND u.role IN ('employee', 'admin', 'user', 'receptionist')
    `;
  // console.log(emp);

  return emp;
};

export {
  chekIsApproveService,
  preScheduleService,
  allSuperAdminService,
  employeeEsistService,
};
