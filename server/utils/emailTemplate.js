import escapeHtml from "./escapeHtml.js";

export const EMAIL_LOGO_CID = "visitmi-logo";

export const emailPillBadge = (text, variant = "default") => {
  const styles = {
    default: "background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;",
    success: "background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;",
    approved: "background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;",
    warning: "background:#fffbeb;color:#b45309;border:1px solid #fde68a;",
    pending: "background:#fffbeb;color:#b45309;border:1px solid #fde68a;",
    danger: "background:#fff1f2;color:#be123c;border:1px solid #fecdd3;",
    rejected: "background:#fff1f2;color:#be123c;border:1px solid #fecdd3;",
    cancelled: "background:#fff1f2;color:#be123c;border:1px solid #fecdd3;",
    maroon: "background:#fbf2f4;color:#6f142b;border:1px solid #eadde1;",
  };
  const badgeStyle = styles[variant] || styles.default;
  return `<span style="display:inline-block;padding:4px 12px;border-radius:9999px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;${badgeStyle}">${escapeHtml(text)}</span>`;
};

export const buildBrandedEmail = ({
  title,
  preheader = "",
  content,
  badge = null,
  footer = "This is an automated notification from Visit MI. Please do not reply directly to this email.",
}) => {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="x-apple-disable-message-reformatting">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>${escapeHtml(title)}</title>
    <style>
      body { margin:0 !important; padding:0 !important; background-color:#f8fafc !important; }
      table { border-spacing:0; }
      @media screen and (max-width:620px) {
        .email-shell { width:100% !important; border-radius:0 !important; border:none !important; }
        .email-pad { padding-left:20px !important; padding-right:20px !important; }
        .email-title { font-size:22px !important; }
        .email-detail-label, .email-detail-value { display:block !important; width:100% !important; text-align:left !important; }
        .email-detail-label { padding-bottom:2px !important; }
        .email-detail-value { padding-top:0 !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;-webkit-text-size-adjust:100%;">
    ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${escapeHtml(preheader)}</div>` : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background-color:#f8fafc;">
      <tr>
        <td align="center" style="padding:32px 12px;">
          <!-- Main Email Container -->
          <table class="email-shell" data-iravya-email-shell="true" role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.05);">
            
            <!-- Brand Accent Bar -->
            <tr>
              <td style="height:4px;background:#6f142b;line-height:4px;font-size:4px;">&nbsp;</td>
            </tr>

            <!-- Header Section -->
            <tr>
              <td class="email-pad" style="padding:24px 32px 20px;border-bottom:1px solid #f1f5f9;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-spacing:0;">
                  <tr>
                    <td valign="middle">
                      <table role="presentation" cellpadding="0" cellspacing="0" style="border-spacing:0;">
                        <tr>
                          <td valign="middle" style="padding-right:12px;">
                            <img src="cid:${EMAIL_LOGO_CID}" alt="Visit MI Logo" width="34" height="34" style="display:block;width:34px;height:34px;border:0;border-radius:8px;object-fit:contain;">
                          </td>
                          <td valign="middle">
                            <div style="font-size:18px;line-height:1.2;font-weight:800;letter-spacing:.08em;color:#6f142b;">VISIT MI</div>
                            <div style="margin-top:2px;font-size:10px;line-height:1.3;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#64748b;">Visitor Management</div>
                          </td>
                        </tr>
                      </table>
                    </td>
                    ${badge ? `<td align="right" valign="middle">${badge}</td>` : ""}
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Body Content -->
            <tr>
              <td class="email-pad" style="padding:32px 32px 28px;">
                <h1 class="email-title" style="margin:0 0 16px;font-size:24px;line-height:1.3;font-weight:700;color:#0f172a;letter-spacing:-0.01em;">${escapeHtml(title)}</h1>
                ${content}
              </td>
            </tr>

            <!-- Footer Section -->
            <tr>
              <td class="email-pad" style="padding:20px 32px;border-top:1px solid #f1f5f9;background-color:#fafafa;color:#64748b;font-size:12px;line-height:1.6;">
                <p style="margin:0 0 6px;">${escapeHtml(footer)}</p>
                <p style="margin:0;font-size:11px;color:#94a3b8;">
                  © ${new Date().getFullYear()} Visit MI · Secured by Iravya Technologies.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
};

export const emailButton = (href, label, variant = "primary") => {
  const styles = {
    primary: "background:#6f142b;color:#ffffff;border:1px solid #6f142b;",
    secondary: "background:#f1f5f9;color:#1e293b;border:1px solid #cbd5e1;",
    success: "background:#047857;color:#ffffff;border:1px solid #047857;",
    danger: "background:#be123c;color:#ffffff;border:1px solid #be123c;",
  };
  const style = styles[variant] || styles.primary;
  return `<a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 24px;border-radius:10px;text-decoration:none;font-size:14px;line-height:1.2;font-weight:600;text-align:center;${style}">${escapeHtml(label)}</a>`;
};

export const emailDetailsTable = (rows) => {
  const validRows = rows.filter(([, value]) => value != null && String(value).trim());
  if (!validRows.length) return "";
  return `
  <div style="margin:20px 0;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:8px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
      ${validRows.map(([label, value], idx) => `
        <tr>
          <td class="email-detail-label" style="width:36%;padding:9px 12px 9px 0;${idx < validRows.length - 1 ? "border-bottom:1px solid #edf2f7;" : ""}color:#64748b;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:.05em;text-transform:uppercase;vertical-align:top;">
            ${escapeHtml(label)}
          </td>
          <td class="email-detail-value" style="width:64%;padding:9px 0;${idx < validRows.length - 1 ? "border-bottom:1px solid #edf2f7;" : ""}color:#0f172a;font-size:13px;line-height:1.5;font-weight:600;text-align:right;overflow-wrap:anywhere;vertical-align:top;">
            ${escapeHtml(value)}
          </td>
        </tr>
      `).join("")}
    </table>
  </div>`;
};
