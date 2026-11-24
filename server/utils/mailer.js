import fs from "node:fs";
import nodemailer from "nodemailer";
import { logSafeError } from "./safeLogger.js";
import { buildBrandedEmail, emailButton, EMAIL_LOGO_CID } from "./emailTemplate.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";

let cachedLogoBuffer = null;

export const getLogoAttachment = () => {
  if (!cachedLogoBuffer) {
    const candidatePaths = [
      new URL("../assets/visitmi-logo.png", import.meta.url),
      new URL("../assets/iravya-logo.png", import.meta.url),
      new URL("../../client/public/app.png", import.meta.url),
      new URL("../../client/public/logo.png", import.meta.url),
    ];
    for (const candidate of candidatePaths) {
      try {
        if (fs.existsSync(candidate)) {
          cachedLogoBuffer = fs.readFileSync(candidate);
          break;
        }
      } catch {
        // try next candidate
      }
    }
  }

  if (!cachedLogoBuffer) return null;

  return {
    filename: "visitmi-logo.png",
    content: cachedLogoBuffer,
    contentType: "image/png",
    contentDisposition: "inline",
    cid: EMAIL_LOGO_CID,
  };
};

export const buildPasswordResetLinkMessage = (token) => {
  const value = String(token ?? "");
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) {
    throw new TypeError("A valid password reset token is required");
  }
  const resetUrl = new URL("/forget-password", getPublicAppUrl());
  resetUrl.searchParams.set("token", value);
  const link = resetUrl.toString();
  const text = `Use this secure link to reset your Visit MI password: ${link}\n\nThe link expires in 15 minutes and can only be used once. If you did not request a password reset, you can ignore this email.`;
  const html = buildBrandedEmail({
    title: "Reset your Visit MI password",
    preheader: "Your secure password reset link expires in 15 minutes.",
    content: `
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello, we received a request to reset the password for your Visit MI account.</p>
      <p style="margin:20px 0 24px;">${emailButton(link, "Reset Password")}</p>
      <div style="margin:0 0 16px;padding:12px 16px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;">
        <p style="margin:0;font-size:13px;line-height:1.5;color:#475569;"><strong>Security Note:</strong> This link expires in 15 minutes and can only be used once.</p>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#94a3b8;">If you did not request this reset, you can safely ignore this email. Your password will remain unchanged.</p>
    `,
  });
  return { subject: "Reset your Visit MI password", text, html };
};

export const sendPasswordResetLinkEmail = ({ to, token }) =>
  sendEmail({ to, ...buildPasswordResetLinkMessage(token) });

const OTP_COPY = Object.freeze({
  email_login: {
    subject: "Your Visit MI sign-in code",
    action: "sign in to Visit MI",
  },
  password_reset: {
    subject: "Your Visit MI password reset code",
    action: "reset your Visit MI password",
  },
  visitor_check_in: {
    subject: "Your Visit MI check-in verification code",
    action: "verify your email and continue your visitor check-in",
  },
  visitor_preschedule: {
    subject: "Your Visit MI appointment request verification code",
    action: "verify your email and submit a visitor appointment request",
  },
  employee_preschedule: {
    subject: "Your Visit MI pre-schedule verification code",
    action: "verify your email for a visitor pre-schedule",
  },
});

export const buildVerificationCodeMessage = (code, purpose) => {
  const copy = OTP_COPY[purpose];
  const value = String(code ?? "");
  if (!copy || !/^\d{6}$/.test(value)) {
    throw new TypeError("A supported email verification purpose and six-digit code are required");
  }

  const text = `Use this code to ${copy.action}: ${value}\n\nIt expires in 5 minutes. If you did not request this code, you can ignore this email.\n\nPowered by Iravya.`;
  const html = buildBrandedEmail({
    title: "Your verification code",
    preheader: `Your code to ${copy.action} expires in 5 minutes.`,
    content: `
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello, please use the 6-digit verification code below to ${copy.action}:</p>
      <div style="margin:20px 0;padding:22px 16px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;text-align:center;">
        <span style="font-size:36px;line-height:1;font-weight:800;letter-spacing:10px;color:#6f142b;font-family:monospace;">${value}</span>
      </div>
      <div style="margin:0 0 16px;padding:12px 16px;border-radius:10px;background:#fffbeb;border:1px solid #fde68a;">
        <p style="margin:0;font-size:13px;line-height:1.5;color:#92400e;"><strong>This code expires in 5 minutes.</strong> Never share this code with anyone.</p>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#94a3b8;">If you did not request this verification code, you can safely ignore this email.</p>
    `,
  });

  return { subject: copy.subject, text, html };
};

export const sendVerificationCodeEmail = ({ to, code, purpose }) =>
  sendEmail({ to, ...buildVerificationCodeMessage(code, purpose) });

// ─── Transporter (singleton) ──────────────────────────────────────────────────
let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;

  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || process.env.EMAIL_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587),
    secure: (process.env.SMTP_SECURE || process.env.EMAIL_SECURE) === "true",
    auth: user && pass ? { user, pass } : undefined,
    tls: {
      rejectUnauthorized: process.env.NODE_ENV === "production" && process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== "false",
    },
  });

  return transporter;
};

const htmlToPlainText = (html) => String(html ?? "")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
  .replace(/<br\s*\/?\s*>/gi, "\n")
  .replace(/<\/(p|div|tr|h[1-6]|li|section|article)>/gi, "\n")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/gi, " ")
  .replace(/&amp;/gi, "&")
  .replace(/&lt;/gi, "<")
  .replace(/&gt;/gi, ">")
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'")
  .replace(/[ \t]+/g, " ")
  .replace(/\n\s+/g, "\n")
  .trim();

// ─── Send Email ───────────────────────────────────────────────────────────────
export const sendEmail = async ({ to, subject, text, html, attachments }) => {
  try {
    const transporter = getTransporter();

    const fromAddress = process.env.SMTP_FROM || process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.EMAIL_USER;
    if (!fromAddress) {
      throw new Error("Configure SMTP_FROM (or SMTP_USER) with an authenticated sender address");
    }

    const brandedHtml = html
      ? html.includes('data-iravya-email-shell="true"')
        ? html
        : buildBrandedEmail({ title: subject || "Visit MI notification", content: html })
      : undefined;

    const allAttachments = Array.isArray(attachments) ? [...attachments] : [];
    if (brandedHtml && brandedHtml.includes(`cid:${EMAIL_LOGO_CID}`)) {
      const alreadyAttached = allAttachments.some((att) => att && att.cid === EMAIL_LOGO_CID);
      if (!alreadyAttached) {
        const logoAttachment = getLogoAttachment();
        if (logoAttachment) {
          allAttachments.push(logoAttachment);
        }
      }
    }

    const info = await transporter.sendMail({
      from: { name: "Visit MI", address: fromAddress },
      replyTo: process.env.SMTP_REPLY_TO || undefined,
      to,
      subject,
      text: text || (brandedHtml ? htmlToPlainText(brandedHtml) : undefined),
      html: brandedHtml,
      attachments: allAttachments.length > 0 ? allAttachments : undefined,
    });

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error) {
    logSafeError("email_delivery_failed", error, { operation: "send_email" });
    if (process.env.NODE_ENV !== "production") {
      console.error("[Email Delivery Error]:", error);
    }

    return {
      success: false,
      error: error?.message || "Email delivery failed",
    };
  }
};
