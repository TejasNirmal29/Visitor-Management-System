import sql from "../db/database.js";
import { buildBrandedEmail, emailButton } from "../utils/emailTemplate.js";
import escapeHtml from "../utils/escapeHtml.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";
import { sendEmail } from "../utils/mailer.js";

const copyForEmail = (email) => {
  const metadata = email.metadata ?? {};
  const plan = metadata.planName || "your Visit MI plan";
  switch (email.email_type) {
    case "trial_ending": {
      const days = Number(metadata.daysRemaining);
      const when = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
      return {
        subject: `Your Visit MI trial ends ${when}`,
        title: "Your free trial is ending soon",
        intro: `Your ${plan} free trial ends ${when}${metadata.trialEndDate ? `, on ${metadata.trialEndDate}` : ""}. Review your subscription to keep using Visit MI without interruption.`,
        action: "Review subscription",
      };
    }
    case "subscription_ending": {
      const days = Number(metadata.daysRemaining);
      const when = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
      return {
        subject: `Your Visit MI subscription ends ${when}`,
        title: "Your subscription is ending soon",
        intro: `${plan} is scheduled to end ${when}${metadata.trialEndDate ? `, on ${metadata.trialEndDate}` : ""}. Review your subscription if you want to continue service.`,
        action: "Review subscription",
      };
    }
    case "payment_success":
      return {
        subject: "Visit MI subscription payment received",
        title: "Subscription payment received",
        intro: `The latest payment for ${plan} was received successfully. Your subscription remains active.`,
        action: "View subscription",
      };
    case "subscription_activated":
      return {
        subject: "Your Visit MI subscription is active",
        title: "Subscription active",
        intro: `${plan} is now active for your organization. You can review the plan and billing details at any time.`,
        action: "View subscription",
      };
    case "payment_action_required":
      return {
        subject: "Action needed for your Visit MI subscription payment",
        title: "Subscription payment needs attention",
        intro: `A payment for ${plan} could not be completed. Please review your payment method to avoid an interruption to your Visit MI service.`,
        action: "Review payment",
      };
    case "subscription_halted":
      return {
        subject: "Your Visit MI subscription is on hold",
        title: "Subscription on hold",
        intro: `Razorpay has halted ${plan}, usually after repeated payment failures. Update your payment method or contact support to restore service.`,
        action: "Review subscription",
      };
    case "subscription_cancelled":
      return {
        subject: "Your Visit MI subscription was cancelled",
        title: "Subscription cancelled",
        intro: metadata.endsOn
          ? `${plan} is scheduled to end on ${metadata.endsOn}. You can review your subscription before then.`
          : `${plan} was cancelled. Visit MI access may end immediately. You can review your subscription if this was unexpected.`,
        action: "View subscription",
      };
    case "subscription_ended":
      return {
        subject: "Your Visit MI subscription has ended",
        title: "Subscription ended",
        intro: `${plan} has ended. Choose a plan to restore subscription access.`,
        action: "Choose a plan",
      };
    case "subscription_resumed":
      return {
        subject: "Your Visit MI subscription is active again",
        title: "Subscription resumed",
        intro: `${plan} has resumed and your subscription is active again.`,
        action: "View subscription",
      };
    default:
      return null;
  }
};

export const enqueueSubscriptionEmail = async ({ dedupeKey, organizationId, emailType, metadata = {} }) => {
  if (!dedupeKey || !organizationId || !emailType) return false;
  const [queued] = await sql`
    INSERT INTO "SubscriptionEmailOutbox" (dedupe_key, organization_id, email_type, metadata)
    VALUES (${dedupeKey}, ${organizationId}::uuid, ${emailType}, ${sql.json(metadata)})
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING id
  `;
  return Boolean(queued);
};

const claimSubscriptionEmails = async (limit) => sql`
  WITH candidates AS (
    SELECT id
    FROM "SubscriptionEmailOutbox"
    WHERE (status = 'pending' AND next_attempt_at <= now())
       OR (status = 'sending' AND claim_expires_at <= now())
    ORDER BY created_at
    FOR UPDATE SKIP LOCKED
    LIMIT ${limit}
  )
  UPDATE "SubscriptionEmailOutbox" AS queued
  SET status = 'sending', attempts = attempts + 1,
      claim_expires_at = now() + interval '5 minutes', updated_at = now()
  FROM candidates
  WHERE queued.id = candidates.id
  RETURNING queued.id, queued.organization_id, queued.email_type, queued.metadata, queued.attempts
`;

const deliverSubscriptionEmail = async (email) => {
  const [organization] = await sql`
    SELECT o.name, p.name AS plan_name
    FROM "Organizations" o
    LEFT JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${email.organization_id}
  `;
  if (!organization) return { success: true };

  const admins = await sql`
    SELECT DISTINCT email
    FROM "Users"
    WHERE organization_id = ${email.organization_id}
      AND role = 'admin' AND is_active IS TRUE
      AND email IS NOT NULL AND btrim(email) <> ''
  `;
  const recipients = admins.map(({ email: address }) => address.trim()).filter(Boolean);
  if (!recipients.length) return { success: false };

  const copy = copyForEmail({ ...email, metadata: { ...email.metadata, planName: email.metadata?.planName ?? organization.plan_name } });
  if (!copy) return { success: true };
  const orgName = escapeHtml(organization.name || "your organization");
  const message = `${copy.intro}\n\nOrganization: ${organization.name || "your organization"}`;
  const html = buildBrandedEmail({
    title: copy.title,
    preheader: copy.intro,
    content: `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#51464a;">${escapeHtml(copy.intro)}</p><p style="margin:0 0 22px;font-size:13px;line-height:1.5;color:#7b7174;">Organization: <strong>${orgName}</strong></p>${emailButton(`${getPublicAppUrl()}/org/subscription`, copy.action)}`,
  });
  return sendEmail({ to: recipients, subject: copy.subject, text: message, html });
};

export const processPendingSubscriptionEmails = async (limit = 25) => {
  const claimed = await claimSubscriptionEmails(Math.max(1, Math.min(100, Number(limit) || 25)));
  let sent = 0;
  for (const email of claimed) {
    const result = await deliverSubscriptionEmail(email).catch(() => ({ success: false }));
    if (result.success) {
      await sql`
        UPDATE "SubscriptionEmailOutbox"
        SET status = 'sent', sent_at = now(), claim_expires_at = NULL, updated_at = now()
        WHERE id = ${email.id}::uuid
      `;
      sent += 1;
    } else {
      await sql`
        UPDATE "SubscriptionEmailOutbox"
        SET status = 'pending',
            next_attempt_at = now() + (LEAST(360, 5 * power(2, LEAST(attempts, 6)))::int * interval '1 minute'),
            claim_expires_at = NULL, updated_at = now()
        WHERE id = ${email.id}::uuid
      `;
    }
  }
  return { claimed: claimed.length, sent };
};
