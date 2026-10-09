import sql from "../db/database.js";
import { sendEmail } from "../utils/mailer.js";
import escapeHtml from "../utils/escapeHtml.js";

const formatDate = (value) => {
  if (!value) return "To be confirmed";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "To be confirmed"
    : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
};

const field = (label, value) => value
  ? `<tr><td class="email-label" style="width:36%;padding:8px 8px 8px 0;color:#64748b;font-size:12px;text-transform:uppercase;letter-spacing:.04em;vertical-align:top;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(label)}</td><td class="email-value" style="width:64%;padding:8px 0;text-align:right;color:#0f172a;font-size:14px;font-weight:600;vertical-align:top;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(value)}</td></tr>`
  : "";

const card = ({ title, subtitle, status, accent, visitor, hostName, organizationName, appointment, forHost }) => {
  const passNumber = appointment.pass_id || String(appointment.id || "").slice(0, 8).toUpperCase();
  const safeOrg = escapeHtml(organizationName || "VisitMI");
  const safeStatus = escapeHtml(status);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    @media screen and (max-width:480px) {
      .email-body { padding:12px 8px !important; }
      .email-card { border-radius:14px !important; }
      .email-header,.email-content,.email-footer { padding-left:16px !important; padding-right:16px !important; }
      .email-title { font-size:21px !important; line-height:1.25 !important; }
      .email-person-name { font-size:20px !important; }
      .email-details td { display:block !important; width:100% !important; text-align:left !important; padding:3px 0 !important; overflow-wrap:anywhere !important; word-break:break-word !important; }
      .email-details .email-value { padding-bottom:10px !important; }
    }
  </style></head><body class="email-body" style="margin:0;background:#f1f5f9;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
    <div class="email-card" style="box-sizing:border-box;width:100%;max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden">
      <div class="email-header" style="background:#701c2c;padding:24px 28px;color:#fff"><div style="font-size:12px;line-height:1.5;letter-spacing:.08em;text-transform:uppercase;opacity:.8;overflow-wrap:anywhere;word-break:break-word">${safeOrg} · VISITOR PASS</div><h1 class="email-title" style="font-size:24px;line-height:1.3;overflow-wrap:anywhere;word-break:break-word;margin:12px 0 4px">${escapeHtml(title)}</h1><p style="margin:0;color:#f8dfe5;font-size:14px;line-height:1.5;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(subtitle)}</p></div>
      <div class="email-content" style="padding:24px 28px"><div style="display:inline-block;border-radius:999px;background:${accent === "green" ? "#dcfce7" : "#fee2e2"};color:${accent === "green" ? "#166534" : "#991b1b"};padding:7px 12px;font-size:12px;font-weight:700;letter-spacing:.08em">${safeStatus}</div>
        <div style="box-sizing:border-box;margin-top:18px;padding:18px;border:1px dashed #cbd5e1;border-radius:14px;background:#f8fafc"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:#64748b">${forHost ? "Visitor" : "Visitor ID"}</div><div class="email-person-name" style="font-size:23px;line-height:1.3;font-weight:700;margin:7px 0 2px;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(visitor.full_name || "Visitor")}</div><div style="font-size:13px;line-height:1.5;color:#64748b;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(visitor.company || "Guest")}${visitor.position ? ` · ${escapeHtml(visitor.position)}` : ""}</div>
          <div style="height:1px;background:#e2e8f0;margin:16px 0"></div><table class="email-details" role="presentation" style="width:100%;table-layout:fixed;border-collapse:collapse">${field("Visit ID", passNumber)}${field("Meeting with", hostName)}${field("Date and time", formatDate(appointment.date_time))}${field("Visitor email", visitor.email)}${field("Visitor phone", visitor.phone)}${field("Organization", organizationName)}</table>
        </div><p style="font-size:13px;line-height:1.6;color:#64748b;margin:18px 0 0">${forHost ? "This visitor appointment has been updated. Please use the visit ID above when coordinating their arrival." : accent === "green" ? "Show this email or your visit ID to reception when you arrive." : "If you believe this decision was made in error, please contact your host or the organization."}</p>
      </div><div class="email-footer" style="padding:15px 28px;border-top:1px solid #e2e8f0;color:#94a3b8;font-size:11px;line-height:1.5;overflow-wrap:anywhere;word-break:break-word">Automated message from ${safeOrg}. Please do not reply to this email.</div>
    </div></body></html>`;
};

export const sendAppointmentDecisionEmails = async ({ appointment, visitor, organizationId, approved }) => {
  let organization;
  try {
    [organization] = await sql`
      SELECT name FROM "Organizations" WHERE id = ${organizationId}
    `;
  } catch (error) {
    console.error("Could not load organization name for appointment email", error);
  }
  const organizationName = organization?.name || "VisitMI";
  const hostName = appointment.other_person_name || [appointment.employee_first_name, appointment.employee_last_name].filter(Boolean).join(" ") || "Your host";
  const hostEmail = String(appointment.other_person_email || appointment.employee_email || "").trim().toLowerCase();
  const visitorEmail = String(visitor.email || "").trim().toLowerCase();
  const status = approved ? "APPROVED" : "NOT APPROVED";
  const accent = approved ? "green" : "red";
  const tasks = [];

  if (visitorEmail) {
    tasks.push(sendEmail({
      to: visitorEmail,
      subject: `${organizationName}: your visit was ${approved ? "approved" : "not approved"}`,
      html: card({
        title: approved ? "Your visit is approved" : "Visit update",
        subtitle: approved ? `Your meeting with ${hostName} is confirmed.` : `Your meeting request with ${hostName} was not approved.`,
        status,
        accent,
        visitor,
        hostName,
        organizationName,
        appointment,
        forHost: false,
      }),
    }));
  }

  if (hostEmail && hostEmail !== visitorEmail) {
    tasks.push(sendEmail({
      to: hostEmail,
      subject: `${organizationName}: ${visitor.full_name || "Visitor"} visit ${approved ? "approved" : "not approved"}`,
      html: card({
        title: approved ? "Visitor appointment approved" : "Visitor appointment rejected",
        subtitle: `${visitor.full_name || "A visitor"} requested a visit with you.`,
        status,
        accent,
        visitor,
        hostName,
        organizationName,
        appointment,
        forHost: true,
      }),
    }));
  }

  const results = await Promise.allSettled(tasks);
  results.forEach((result) => {
    if (result.status === "rejected" || !result.value?.success) {
      console.error("Appointment decision email delivery failed", result.status === "rejected" ? result.reason : result.value?.error);
    }
  });
};
