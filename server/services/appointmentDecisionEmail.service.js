import sql from "../db/database.js";
import { sendEmail } from "../utils/mailer.js";
import { logSafeError } from "../utils/safeLogger.js";
import escapeHtml from "../utils/escapeHtml.js";
import QRCode from "qrcode";
import { buildBrandedEmail, emailDetailsTable } from "../utils/emailTemplate.js";
import { buildCalendarInviteAttachment } from "../utils/icsInvite.js";
import { loadVisitorPhotoAttachment } from "./visitorService.js";

const formatDate = (value) => {
  if (!value) return "To be confirmed";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "To be confirmed"
    : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
};

export const buildAppointmentDecisionCard = ({ title, subtitle, status, accent, visitor, hostName, organizationName, appointment, forHost, approved, qrCid, photoCid, branchName, gateName }) => {
  // An appointment UUID is an internal database key, not a visitor pass number.
  const passNumber = approved && typeof appointment.pass_id === "string"
    ? appointment.pass_id.trim() || null
    : null;
  const message = forHost
    ? (approved ? (passNumber ? "This visitor appointment has been updated. Please use the visit pass ID above when coordinating their arrival." : "This appointment is approved, but no visit pass ID is available yet.") : "This request was not approved; no visitor pass was issued.")
    : (approved ? (passNumber ? "Show this email or your visit pass ID to reception when you arrive." : "Your visit is approved. Please contact reception to confirm your arrival details.") : "This request was not approved; no visitor pass was issued. If you believe this decision was made in error, please contact your host or the organization.");

  const visitorName = visitor.full_name || "Visitor";
  const categoryLabel = (appointment?.visitor_category || visitor?.visitor_category || "guest").toUpperCase();
  const details = emailDetailsTable([
    ["Visit pass ID", passNumber],
    ["Visitor category", categoryLabel],
    ["Meeting with", hostName],
    ["Branch", branchName],
    ["Gate", gateName],
    ["Date and time", formatDate(appointment.date_time)],
    ["Visitor email", visitor.email],
    ["Visitor phone", visitor.phone],
    ["Organization", organizationName],
  ]);
  const content = `
    <div style="display:inline-block;margin-bottom:16px;padding:6px 11px;border-radius:999px;background:${accent === "green" ? "#e7f5ed" : "#fcebed"};color:${accent === "green" ? "#17633d" : "#9b2936"};font-size:11px;font-weight:800;letter-spacing:.08em;">${escapeHtml(status)}</div>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#51464a;">${escapeHtml(subtitle)}</p>
    <div style="padding:18px;border:1px solid #ece7e9;border-radius:12px;background:#faf9fa;">
      <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#7b7174;">${forHost ? "Visitor details" : approved ? "Your visitor pass" : "Visit request"}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0 14px;">
        <tr>
          ${photoCid ? `<td style="width:64px;vertical-align:middle;padding-right:12px;"><img src="cid:${photoCid}" width="64" height="64" alt="${escapeHtml(visitorName)}" style="display:block;width:64px;height:64px;border-radius:10px;object-fit:cover;border:1px solid #eadde1;"></td>` : ""}
          <td style="vertical-align:middle;">
            <p style="margin:0;font-size:20px;line-height:1.3;font-weight:700;color:#24151a;overflow-wrap:anywhere;">${escapeHtml(visitorName)}</p>
            <p style="margin:4px 0 0;font-size:13px;line-height:1.5;color:#7b7174;">${escapeHtml(visitor.company || "Guest")}${visitor.position ? ` · ${escapeHtml(visitor.position)}` : ""}</p>
          </td>
        </tr>
      </table>
      ${details}
    </div>
    ${qrCid && passNumber ? `<div style="box-sizing:border-box;margin-top:16px;padding:14px;border:1px solid #eadde1;border-radius:12px;background:#ffffff;"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td style="padding-right:14px;vertical-align:middle;"><img src="cid:${qrCid}" width="96" height="96" alt="Visitor pass QR code" style="display:block;width:96px;height:96px;image-rendering:pixelated;"></td><td style="vertical-align:middle;"><div style="font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#7b7174;">Visit pass ID</div><div style="margin-top:5px;font-size:19px;line-height:1.2;font-weight:800;letter-spacing:.04em;color:#6f142b;overflow-wrap:anywhere;">${escapeHtml(passNumber)}</div><div style="margin-top:7px;font-size:11px;line-height:1.5;color:#7b7174;">Show this pass to reception. The QR code identifies the pass.</div></td></tr></table></div>` : ""}
    <p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#51464a;">${escapeHtml(message)}</p>
  `;
  return buildBrandedEmail({
    title,
    preheader: subtitle,
    content,
    footer: `Automated appointment update from ${organizationName || "your organization"}.`,
  });
};

export const sendAppointmentDecisionEmails = async ({
  appointment,
  visitor,
  organizationId,
  approved,
  calendarInviteSent = false,
}) => {
  let organization;
  let location;
  try {
    [organization] = await sql`
      SELECT o.name, p.features
      FROM "Organizations" o
      JOIN "Plans" p ON p.id = o.plan_id
      WHERE o.id = ${organizationId}
    `;
  } catch (error) {
    logSafeError("appointment_email_context_failed", error, { operation: "load_organization_name" });
  }
  if (!organization || organization.features?.email_notifications !== true) return;
  if (appointment.branch_id || appointment.gate_id) {
    try {
      [location] = await sql`
        SELECT b.name AS branch_name, g.name AS gate_name
        FROM "Branches" b
        LEFT JOIN "Gates" g ON g.id = ${appointment.gate_id ?? null}::uuid
          AND g.branch_id = b.id AND g.organization_id = ${organizationId}
        WHERE b.id = ${appointment.branch_id ?? null}::uuid
          AND b.organization_id = ${organizationId}
        LIMIT 1
      `;
    } catch (error) {
      logSafeError("appointment_email_context_failed", error, { operation: "load_branch_and_gate" });
    }
  }
  const organizationName = organization?.name || "Visit MI";
  const hostName = appointment.other_person_name || [appointment.employee_first_name, appointment.employee_last_name].filter(Boolean).join(" ") || "Your host";
  const hostEmail = String(appointment.other_person_email || appointment.employee_email || "").trim().toLowerCase();
  const visitorEmail = String(visitor.email || "").trim().toLowerCase();
  const status = approved ? "APPROVED" : "NOT APPROVED";
  const accent = approved ? "green" : "red";
  const visitorName = visitor.full_name || "Visitor";
  const decisionText = [
    `${organizationName}: your visit was ${approved ? "approved" : "not approved"}.`,
    `Visitor: ${visitorName}`,
    `Meeting with: ${hostName}`,
    `Date and time: ${formatDate(appointment.date_time)}`,
    appointment.branch_name || location?.branch_name ? `Branch: ${appointment.branch_name || location?.branch_name}` : null,
    appointment.gate_name || location?.gate_name ? `Gate: ${appointment.gate_name || location?.gate_name}` : null,
    visitor.email ? `Visitor email: ${visitor.email}` : null,
    visitor.phone ? `Visitor phone: ${visitor.phone}` : null,
    approved && typeof appointment.pass_id === "string" && appointment.pass_id.trim() ? `Visit pass ID: ${appointment.pass_id.trim()}` : null,
    approved ? "Show this email or visit pass ID to reception when you arrive." : "No visitor pass was issued.",
    "Powered by Iravya.",
  ].filter(Boolean).join("\n");
  let passNumber = approved && typeof appointment?.pass_id === "string" && appointment.pass_id.trim()
    ? appointment.pass_id.trim()
    : null;
  if (approved && !passNumber && appointment?.id) {
    try {
      const [passRow] = await sql`
        SELECT pass_id FROM "Appointments"
        WHERE id = ${appointment.id} AND organization_id = ${organizationId}
        LIMIT 1
      `;
      if (passRow?.pass_id?.trim()) {
        passNumber = passRow.pass_id.trim();
        appointment.pass_id = passNumber;
      }
    } catch (error) {
      logSafeError("appointment_pass_lookup_failed", error, { operation: "lookup_appointment_pass_id" });
    }
  }

  let photoRef = appointment?.visitor_img
    || visitor?.photo
    || appointment?.visitor_photo
    || visitor?.visitor_img
    || visitor?.photo_url
    || appointment?.photo;

  if (!photoRef && appointment?.id) {
    try {
      const [photoRow] = await sql`
        SELECT visitor_img
        FROM "Appointments"
        WHERE id = ${appointment.id} AND organization_id = ${organizationId}
        LIMIT 1
      `;
      if (photoRow?.visitor_img) {
        photoRef = photoRow.visitor_img;
      }
    } catch (error) {
      logSafeError("appointment_photo_lookup_failed", error, { operation: "lookup_appointment_photo" });
    }
  }

  const tasks = [];
  let passQrAttachment;
  if (approved && passNumber) {
    try {
      const payload = JSON.stringify({
        version: 1,
        type: "visitmi_visitor_pass",
        organization_id: organizationId,
        pass_id: passNumber,
      });
      passQrAttachment = {
        filename: "visitmi-visitor-pass.png",
        content: await QRCode.toBuffer(payload, { type: "png", errorCorrectionLevel: "M", margin: 2, width: 256 }),
        contentType: "image/png",
        contentDisposition: "inline",
        cid: "visitmi-visitor-pass-qr",
      };
    } catch (error) {
      logSafeError("appointment_pass_qr_generation_failed", error, { operation: "generate_visitor_pass_qr" });
    }
  }
  const qrCid = passQrAttachment?.cid;

  const photoAttachment = await loadVisitorPhotoAttachment(photoRef, "visitor-photo");
  const photoCid = photoAttachment?.cid;

  const branchName = appointment.branch_name || location?.branch_name;
  const gateName = appointment.gate_name || location?.gate_name;
  const calendarAttachment =
    approved && appointment?.is_preschedule && !calendarInviteSent && appointment?.date_time
      ? buildCalendarInviteAttachment({
          uid: appointment?.id ? `appointment-${appointment.id}@visitmi.local` : undefined,
          summary: `${organizationName} Visitor Meeting`,
          description: [
            `Visitor: ${visitorName}`,
            `Meeting with: ${hostName}`,
            visitor.email ? `Email: ${visitor.email}` : null,
            visitor.phone ? `Phone: ${visitor.phone}` : null,
            branchName ? `Branch: ${branchName}` : null,
            gateName ? `Gate: ${gateName}` : null,
          ]
            .filter(Boolean)
            .join("\n"),
          location: [organizationName, branchName, gateName].filter(Boolean).join(" - "),
          startDateTime: appointment.date_time,
          endDateTime: new Date(new Date(appointment.date_time).getTime() + 30 * 60 * 1000).toISOString(),
          organizerEmail: hostEmail || process.env.SMTP_FROM || process.env.EMAIL_USER,
          organizerName: organizationName,
          attendees: [hostEmail, visitorEmail],
        })
      : null;
  const attachmentList = [passQrAttachment, photoAttachment, calendarAttachment].filter(Boolean);
  const attachments = attachmentList.length > 0 ? attachmentList : undefined;

  if (visitorEmail) {
    tasks.push(sendEmail({
      to: visitorEmail,
      subject: `${organizationName}: your visit was ${approved ? "approved" : "not approved"}`,
      text: decisionText,
      html: buildAppointmentDecisionCard({
        title: approved ? "Your visit is approved" : "Visit update",
        subtitle: approved ? `Your meeting with ${hostName} is confirmed.` : `Your meeting request with ${hostName} was not approved.`,
        status,
        accent,
        visitor,
        hostName,
        organizationName,
        appointment,
        forHost: false,
        approved,
        qrCid,
        photoCid,
        branchName: appointment.branch_name || location?.branch_name,
        gateName: appointment.gate_name || location?.gate_name,
      }),
      attachments,
    }));
  }

  if (hostEmail && hostEmail !== visitorEmail) {
    tasks.push(sendEmail({
      to: hostEmail,
      subject: `${organizationName}: ${visitor.full_name || "Visitor"} visit ${approved ? "approved" : "not approved"}`,
      text: decisionText,
      html: buildAppointmentDecisionCard({
        title: approved ? "Visitor appointment approved" : "Visitor appointment rejected",
        subtitle: `${visitor.full_name || "A visitor"} requested a visit with you.`,
        status,
        accent,
        visitor,
        hostName,
        organizationName,
        appointment,
        forHost: true,
        approved,
        qrCid,
        photoCid,
        branchName: appointment.branch_name || location?.branch_name,
        gateName: appointment.gate_name || location?.gate_name,
      }),
      attachments,
    }));
  }

  const results = await Promise.allSettled(tasks);
  results.forEach((result) => {
    if (result.status === "rejected" || !result.value?.success) {
      logSafeError("appointment_decision_email_failed", result.status === "rejected" ? result.reason : null, { operation: "send_decision_email" });
    }
  });
};
