import sql from "../db/database.js";
import { sendEmail } from "../utils/mailer.js";
import { logSafeError } from "../utils/safeLogger.js";
import escapeHtml from "../utils/escapeHtml.js";
import { buildBrandedEmail, emailButton, emailDetailsTable, emailPillBadge } from "../utils/emailTemplate.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";
import { loadVisitorPhotoAttachment } from "./visitorService.js";

const formatDateTime = (value) => {
  if (!value) return "To be confirmed";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "To be confirmed"
    : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
};

/**
 * Sends an arrival notification email to the host when a visitor completes check-in at the desk/kiosk.
 */
export const sendVisitorArrivalEmail = async ({ appointmentId, organizationId }) => {
  try {
    const [details] = await sql`
      SELECT 
        a.id, a.check_in, a.pass_id, a.visitor_img,
        v.first_name AS visitor_first_name, v.last_name AS visitor_last_name, 
        v.company AS visitor_company, v.email AS visitor_email, v.phone AS visitor_phone,
        v.photo AS visitor_photo,
        u.email AS host_email, u.first_name AS host_first_name, u.last_name AS host_last_name,
        b.name AS branch_name, g.name AS gate_name, o.name AS organization_name,
        p.features
      FROM "Appointments" a
      JOIN "Visitors" v ON v.id = a.visitor_id
      JOIN "Users" u ON u.id = a.employee_id
      JOIN "Organizations" o ON o.id = a.organization_id
      JOIN "Plans" p ON p.id = o.plan_id
      LEFT JOIN "Branches" b ON b.id = a.branch_id
      LEFT JOIN "Gates" g ON g.id = a.gate_id
      WHERE a.id = ${appointmentId} AND a.organization_id = ${organizationId}
      LIMIT 1
    `;

    if (!details?.host_email) return { success: false, reason: "no_host_email" };
    if (details.features?.email_notifications !== true) return { success: false, reason: "plan_feature_disabled" };

    const visitorName = `${details.visitor_first_name || ""} ${details.visitor_last_name || ""}`.trim() || "Visitor";
    const hostName = details.host_first_name ? `${details.host_first_name} ${details.host_last_name || ""}`.trim() : "Host";
    const checkInTime = formatDateTime(details.check_in);
    const locationName = details.gate_name 
      ? `${details.branch_name || "Main Branch"} · ${details.gate_name}`
      : (details.branch_name || "Front Desk / Lobby");

    const photoRef = details.visitor_img || details.visitor_photo;
    const photoAttachment = await loadVisitorPhotoAttachment(photoRef, "visitor-arrival-photo");
    const photoHtml = photoAttachment
      ? `<div style="margin:0 0 20px;text-align:center;"><img src="cid:${escapeHtml(photoAttachment.cid)}" alt="${escapeHtml(visitorName)}" width="120" height="120" style="display:inline-block;width:120px;height:120px;border-radius:12px;object-fit:cover;border:2px solid #e2e8f0;box-shadow:0 4px 12px rgba(0,0,0,0.08);" /></div>`
      : "";

    const rows = [
      ["Visitor Name", visitorName],
      ["Company", details.visitor_company || "Guest"],
      ["Arrival Time", checkInTime],
      ["Location / Gate", locationName],
      ["Visitor Email", details.visitor_email],
      ["Visitor Phone", details.visitor_phone],
      ...(details.pass_id ? [["Visit Pass ID", details.pass_id]] : []),
    ];

    const portalAppointmentsUrl = `${getPublicAppUrl()}/org/appointments`;
    const subject = `🔔 Visitor Arrival: ${visitorName} has checked in`;
    const html = buildBrandedEmail({
      title: "Your visitor has arrived",
      preheader: `${visitorName} has checked in and is waiting at ${locationName}.`,
      badge: emailPillBadge("Checked In", "success"),
      content: `
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(hostName)}</strong>,</p>
        <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">
          Your visitor <strong>${escapeHtml(visitorName)}</strong>${details.visitor_company ? ` from <strong>${escapeHtml(details.visitor_company)}</strong>` : ""} has arrived at the facility and completed check-in.
        </p>
        ${photoHtml}
        ${emailDetailsTable(rows)}
        <div style="margin:20px 0;padding:14px 18px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;">
          <p style="margin:0;font-size:13px;line-height:1.5;color:#065f46;">
            <strong>Next Step:</strong> Please meet your guest at <strong>${escapeHtml(locationName)}</strong>.
          </p>
        </div>
        <div style="margin-top:24px;">
          ${emailButton(portalAppointmentsUrl, "View in Appointments Portal")}
        </div>
      `,
      footer: `Automated arrival notice from ${details.organization_name || "Visit MI"}.`,
    });

    const text = `Hello ${hostName},\n\nYour visitor ${visitorName} (${details.visitor_company || "Guest"}) has arrived and checked in.\n\nArrival Time: ${checkInTime}\nLocation: ${locationName}\n\nView appointments: ${portalAppointmentsUrl}`;
    return await sendEmail({
      to: details.host_email,
      subject,
      text,
      html,
      attachments: photoAttachment ? [photoAttachment] : undefined,
    });
  } catch (error) {
    logSafeError("visitor_arrival_email_failed", error, { appointmentId });
    return { success: false, error };
  }
};

/**
 * Sends departure confirmation emails when a visitor checks out.
 */
export const sendVisitorCheckoutEmails = async ({ appointmentId, organizationId }) => {
  try {
    const [details] = await sql`
      SELECT 
        a.id, a.check_in, a.check_out, a.pass_id,
        v.first_name AS visitor_first_name, v.last_name AS visitor_last_name, 
        v.company AS visitor_company, v.email AS visitor_email,
        u.email AS host_email, u.first_name AS host_first_name, u.last_name AS host_last_name,
        b.name AS branch_name, o.name AS organization_name,
        p.features
      FROM "Appointments" a
      JOIN "Visitors" v ON v.id = a.visitor_id
      JOIN "Users" u ON u.id = a.employee_id
      JOIN "Organizations" o ON o.id = a.organization_id
      JOIN "Plans" p ON p.id = o.plan_id
      LEFT JOIN "Branches" b ON b.id = a.branch_id
      WHERE a.id = ${appointmentId} AND a.organization_id = ${organizationId}
      LIMIT 1
    `;

    if (!details) return { success: false };
    if (details.features?.email_notifications !== true) return { success: false, reason: "plan_feature_disabled" };

    const visitorName = `${details.visitor_first_name || ""} ${details.visitor_last_name || ""}`.trim() || "Visitor";
    const hostName = details.host_first_name ? `${details.host_first_name} ${details.host_last_name || ""}`.trim() : "Host";
    const orgName = details.organization_name || "Visit MI";
    const checkOutTime = formatDateTime(details.check_out);
    const checkInTime = formatDateTime(details.check_in);

    const tasks = [];

    // 1. Thank-you email to Visitor
    if (details.visitor_email) {
      const visitorRows = [
        ["Organization", orgName],
        ["Host", hostName],
        ["Check-In", checkInTime],
        ["Check-Out", checkOutTime],
        ...(details.pass_id ? [["Pass ID", details.pass_id]] : []),
      ];

      const visitorHtml = buildBrandedEmail({
        title: "Thank you for visiting",
        preheader: `Your visit to ${orgName} has concluded at ${checkOutTime}.`,
        badge: emailPillBadge("Completed", "default"),
        content: `
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(visitorName)}</strong>,</p>
          <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">
            Thank you for visiting <strong>${escapeHtml(orgName)}</strong>. Your check-out has been recorded. We hope you had a productive visit.
          </p>
          ${emailDetailsTable(visitorRows)}
          <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#64748b;">
            Have a safe journey, and we look forward to welcoming you again!
          </p>
        `,
        footer: `Visit departure confirmation from ${orgName}.`,
      });

      tasks.push(sendEmail({
        to: details.visitor_email,
        subject: `Thank you for visiting ${orgName}`,
        text: `Hello ${visitorName},\n\nThank you for visiting ${orgName}. Your check-out was recorded at ${checkOutTime}.\n\nHost: ${hostName}\nBranch: ${details.branch_name || "Main Branch"}\n\nHave a safe journey!`,
        html: visitorHtml,
      }));
    }

    // 2. Notification to Host
    if (details.host_email) {
      const hostRows = [
        ["Visitor Name", visitorName],
        ["Company", details.visitor_company || "Guest"],
        ["Check-In Time", checkInTime],
        ["Check-Out Time", checkOutTime],
        ["Branch", details.branch_name || "Main Branch"],
      ];

      const hostHtml = buildBrandedEmail({
        title: "Visitor checked out",
        preheader: `${visitorName} has completed their visit and checked out.`,
        badge: emailPillBadge("Checked Out", "default"),
        content: `
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(hostName)}</strong>,</p>
          <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">
            Your visitor <strong>${escapeHtml(visitorName)}</strong> has completed their visit and checked out at the front desk.
          </p>
          ${emailDetailsTable(hostRows)}
        `,
        footer: `Visit MI Departure Notification for ${orgName}.`,
      });

      tasks.push(sendEmail({
        to: details.host_email,
        subject: `Visitor Departure: ${visitorName} has checked out`,
        text: `Hello ${hostName},\n\nYour visitor ${visitorName} (${details.visitor_company || "Guest"}) checked out at ${checkOutTime}.\n\nCheck-in was at: ${checkInTime}.`,
        html: hostHtml,
      }));
    }

    await Promise.allSettled(tasks);
    return { success: true };
  } catch (error) {
    logSafeError("visitor_checkout_email_failed", error, { appointmentId });
    return { success: false, error };
  }
};

/**
 * Sends appointment cancellation emails to the visitor and host when an appointment is cancelled.
 */
export const sendAppointmentCancellationEmail = async ({
  appointmentId,
  organizationId,
  cancellationReason = "",
  cancelledByName = "",
}) => {
  try {
    const [details] = await sql`
      SELECT 
        a.id, a.date_time, a.pass_id,
        v.first_name AS visitor_first_name, v.last_name AS visitor_last_name, 
        v.company AS visitor_company, v.email AS visitor_email,
        u.email AS host_email, u.first_name AS host_first_name, u.last_name AS host_last_name,
        b.name AS branch_name, g.name AS gate_name, o.name AS organization_name,
        p.features
      FROM "Appointments" a
      JOIN "Visitors" v ON v.id = a.visitor_id
      JOIN "Users" u ON u.id = a.employee_id
      JOIN "Organizations" o ON o.id = a.organization_id
      JOIN "Plans" p ON p.id = o.plan_id
      LEFT JOIN "Branches" b ON b.id = a.branch_id
      LEFT JOIN "Gates" g ON g.id = a.gate_id
      WHERE a.id = ${appointmentId} AND a.organization_id = ${organizationId}
      LIMIT 1
    `;

    if (!details) return { success: false };
    if (details.features?.email_notifications !== true) return { success: false, reason: "plan_feature_disabled" };

    const visitorName = `${details.visitor_first_name || ""} ${details.visitor_last_name || ""}`.trim() || "Visitor";
    const hostName = details.host_first_name ? `${details.host_first_name} ${details.host_last_name || ""}`.trim() : "Host";
    const orgName = details.organization_name || "Visit MI";
    const meetingTime = formatDateTime(details.date_time);

    const rows = [
      ["Organization", orgName],
      ["Host", hostName],
      ["Original Scheduled Time", meetingTime],
      ["Branch", details.branch_name || "Main Branch"],
      ...(details.pass_id ? [["Cancelled Pass ID", details.pass_id]] : []),
      ...(cancellationReason ? [["Reason", cancellationReason]] : []),
    ];

    const tasks = [];

    // Notice to Visitor
    if (details.visitor_email) {
      const visitorHtml = buildBrandedEmail({
        title: "Scheduled visit cancelled",
        preheader: `Your scheduled visit to ${orgName} on ${meetingTime} has been cancelled.`,
        badge: emailPillBadge("Cancelled", "cancelled"),
        content: `
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(visitorName)}</strong>,</p>
          <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">
            Please note that your upcoming visit to <strong>${escapeHtml(orgName)}</strong> with <strong>${escapeHtml(hostName)}</strong> scheduled for <strong>${escapeHtml(meetingTime)}</strong> has been cancelled.
          </p>
          ${emailDetailsTable(rows)}
          <div style="margin:20px 0;padding:14px 18px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;">
            <p style="margin:0;font-size:13px;line-height:1.5;color:#9f1239;">
              <strong>Important:</strong> Any visitor pass issued for this appointment is no longer valid for building access. If you need to reschedule, please contact your host.
            </p>
          </div>
        `,
        footer: `Visit cancellation notice from ${orgName}.`,
      });

      tasks.push(sendEmail({
        to: details.visitor_email,
        subject: `Notice: Scheduled visit to ${orgName} has been cancelled`,
        text: `Hello ${visitorName},\n\nYour scheduled visit to ${orgName} with ${hostName} on ${meetingTime} has been cancelled.\n${cancellationReason ? `Reason: ${cancellationReason}\n` : ""}Any visitor pass issued for this visit is no longer valid.`,
        html: visitorHtml,
      }));
    }

    await Promise.allSettled(tasks);
    return { success: true };
  } catch (error) {
    logSafeError("appointment_cancellation_email_failed", error, { appointmentId });
    return { success: false, error };
  }
};
