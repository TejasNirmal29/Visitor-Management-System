import escapeHtml from "./escapeHtml.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";

export const buildBrandedEmail = ({ title, preheader = "", content, footer = "This is an automated message. Please do not reply to this email." }) => {
  const logoUrl = new URL("/logo.png", getPublicAppUrl()).toString();

  return `
  <!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <meta name="x-apple-disable-message-reformatting">
      <title>${escapeHtml(title)}</title>
      <style>
        body { margin:0 !important; padding:0 !important; background:#f3f4f6; }
        table { border-spacing:0; }
        @media screen and (max-width:620px) {
          .email-shell { width:100% !important; }
          .email-pad { padding-left:20px !important; padding-right:20px !important; }
          .email-title { font-size:23px !important; }
          .email-detail-label,.email-detail-value { display:block !important; width:100% !important; text-align:left !important; }
          .email-detail-label { padding-bottom:2px !important; }
          .email-detail-value { padding-top:0 !important; }
        }
      </style>
    </head>
    <body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;-webkit-text-size-adjust:100%;">
      ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}</div>` : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background:#f3f4f6;">
        <tr><td align="center" style="padding:28px 12px;">
          <table class="email-shell" data-iravya-email-shell="true" role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
            <tr><td class="email-pad" style="padding:22px 32px;background:#6f142b;color:#ffffff;">
              <table role="presentation" cellpadding="0" cellspacing="0" style="border-spacing:0;">
                <tr>
                  <td valign="middle" style="padding:0 11px 0 0;">
                    <img src="${escapeHtml(logoUrl)}" alt="Visit MI logo" width="34" height="34" style="display:block;width:34px;height:34px;border:0;border-radius:6px;background:#ffffff;object-fit:contain;">
                  </td>
                  <td valign="middle">
                    <div style="font-size:20px;line-height:1.1;font-weight:800;letter-spacing:.14em;">VISIT MI</div>
                    <div style="margin-top:5px;font-size:10px;line-height:1.4;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:#f4dce3;">Visitor management</div>
                  </td>
                </tr>
              </table>
            </td></tr>
            <tr><td class="email-pad" style="padding:30px 32px 28px;">
              <h1 class="email-title" style="margin:0 0 18px;font-size:26px;line-height:1.25;font-weight:700;color:#24151a;">${escapeHtml(title)}</h1>
              ${content}
            </td></tr>
            <tr><td class="email-pad" style="padding:16px 32px;border-top:1px solid #ece7e9;background:#faf9fa;color:#7b7174;font-size:11px;line-height:1.6;">
              ${escapeHtml(footer)}<br><span style="font-weight:700;color:#6f142b;">Powered by Iravya</span>
            </td></tr>
          </table>
        </td></tr>
      </table>
    </body>
  </html>
`;
};

export const emailButton = (href, label) => `<a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#6f142b;color:#ffffff;text-decoration:none;font-size:14px;line-height:1.2;font-weight:700;">${escapeHtml(label)}</a>`;

export const emailDetailsTable = (rows) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
    ${rows.filter(([, value]) => value != null && String(value).trim()).map(([label, value]) => `
      <tr>
        <td class="email-detail-label" style="width:38%;padding:10px 12px 10px 0;border-bottom:1px solid #eee9eb;color:#7b7174;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:.05em;text-transform:uppercase;vertical-align:top;">${escapeHtml(label)}</td>
        <td class="email-detail-value" style="width:62%;padding:10px 0;border-bottom:1px solid #eee9eb;color:#24151a;font-size:14px;line-height:1.5;font-weight:600;text-align:right;overflow-wrap:anywhere;vertical-align:top;">${escapeHtml(value)}</td>
      </tr>
    `).join("")}
  </table>
`;
