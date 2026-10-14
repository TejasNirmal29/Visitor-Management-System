import nodemailer from "nodemailer";
import { logSafeError } from "./safeLogger.js";

const OTP_COPY = Object.freeze({
  email_login: {
    subject: "Your VisitMI sign-in code",
    action: "sign in to VisitMI",
  },
  password_reset: {
    subject: "Your VisitMI password reset code",
    action: "reset your VisitMI password",
  },
  visitor_check_in: {
    subject: "Your VisitMI check-in verification code",
    action: "verify your email and continue your visitor check-in",
  },
  employee_preschedule: {
    subject: "Your VisitMI pre-schedule verification code",
    action: "verify your email for a visitor pre-schedule",
  },
});

export const buildVerificationCodeMessage = (code, purpose) => {
  const copy = OTP_COPY[purpose];
  const value = String(code ?? "");
  if (!copy || !/^\d{6}$/.test(value)) {
    throw new TypeError("A supported email verification purpose and six-digit code are required");
  }

  const text = `Use this code to ${copy.action}: ${value}\n\nIt expires in 5 minutes. If you did not request this code, you can ignore this email.`;
  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#202124;line-height:1.5">
      <p>Use this code to ${copy.action}:</p>
      <p style="margin:24px 0;font-size:30px;font-weight:700;letter-spacing:8px;color:#202124">${value}</p>
      <p>This code expires in 5 minutes.</p>
      <p>If you did not request this code, you can ignore this email.</p>
      <p style="margin-top:28px;color:#5f6368">VisitMI</p>
    </div>`;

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
  });

  return transporter;
};

// ─── Send Email ───────────────────────────────────────────────────────────────
export const sendEmail = async ({ to, subject, text, html, attachments }) => {
  try {
    const transporter = getTransporter();

    const fromAddress = process.env.SMTP_FROM || process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.EMAIL_USER;
    if (!fromAddress) {
      throw new Error("Configure SMTP_FROM (or SMTP_USER) with an authenticated sender address");
    }

    const info = await transporter.sendMail({
      from: { name: "VisitMI", address: fromAddress },
      replyTo: process.env.SMTP_REPLY_TO || undefined,
      to,
      subject,
      text,
      html,
      attachments,
    });

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error) {
    logSafeError("email_delivery_failed", error, { operation: "send_email" });

    return {
      success: false,
      error: "Email delivery failed",
    };
  }
};
