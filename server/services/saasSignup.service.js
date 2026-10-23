import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { addOrganizationService } from "./superAdmin.service.js";
import {
  createRazorpaySubscription,
  fetchRazorpaySubscription,
  getRazorpayKeyId,
  verifySubscriptionCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "./razorpaySubscription.service.js";

const publicPlanFields = (plan) => ({
  id: plan.id,
  name: plan.name,
  type: plan.type,
  description: plan.description ?? "",
  price: Number(plan.price),
  list_price: plan.list_price == null ? null : Number(plan.list_price),
  billing_interval: plan.billing_interval,
  trial_days: Number(plan.trial_days ?? 0),
  no_of_users: plan.no_of_users,
  no_of_admins: plan.no_of_admins,
  no_of_visitors: plan.no_of_visitors,
  storage_gb: plan.storage_gb,
  support: plan.support,
  features: plan.features ?? {},
});

export const listCheckoutPlans = async () => {
  const plans = await sql`
    SELECT id, name, type, description, price, list_price, billing_interval,
           trial_days, no_of_users, no_of_admins, no_of_visitors, storage_gb,
           support, features
    FROM "Plans"
    WHERE is_active IS TRUE AND razorpay_plan_id IS NOT NULL
    ORDER BY created_at ASC, name ASC
  `;
  return plans.map(publicPlanFields);
};

const checkSignupAvailability = async ({ slug, admin_email, planId }) => {
  const normalizedSlug = String(slug).trim().toLowerCase();
  const normalizedAdminEmail = String(admin_email).trim().toLowerCase();
  const [organization] = await sql`
    SELECT id FROM "Organizations" WHERE LOWER(BTRIM(slug)) = ${normalizedSlug} LIMIT 1
  `;
  if (organization) throw new ApiError(409, "This organization URL is already in use.");
  const [existingUser] = await sql`
    SELECT id FROM "Users" WHERE LOWER(email) = ${normalizedAdminEmail} LIMIT 1
  `;
  if (existingUser) throw new ApiError(409, "This admin email is already registered.");
  const [plan] = await sql`
    SELECT id, name, type, price, list_price, billing_interval, trial_days,
           no_of_users, no_of_admins, no_of_visitors, storage_gb, support,
           features, razorpay_plan_id
    FROM "Plans"
    WHERE id = ${planId}::uuid AND is_active IS TRUE AND razorpay_plan_id IS NOT NULL
  `;
  if (!plan) throw new ApiError(400, "That plan is unavailable for online signup. Choose another plan.");
  return { plan, normalizedSlug, normalizedAdminEmail };
};

export const startOrganizationCheckout = async (data) => {
  const quantity = Number(data.quantity);
  const { plan, normalizedSlug, normalizedAdminEmail } = await checkSignupAvailability(data);
  const maxSeats = plan.no_of_users == null || plan.no_of_admins == null
    ? null
    : Number(plan.no_of_users) + Number(plan.no_of_admins);
  if (!Number.isInteger(quantity) || quantity < 1 || (maxSeats != null && quantity > maxSeats)) {
    throw new ApiError(400, `Choose between 1 and ${maxSeats ?? "the permitted"} user seats for this plan.`);
  }
  if (Number(plan.no_of_admins ?? 0) < 1) throw new ApiError(400, "This plan does not include an organization admin account.");

  await sql`DELETE FROM "PendingOrganizationSignups" WHERE status IN ('pending', 'failed') AND expires_at < now()`;
  const adminPasswordHash = await bcrypt.hash(data.admin_password, 12);
  const details = {
    name: String(data.name).trim(),
    slug: normalizedSlug,
    email: String(data.email).trim().toLowerCase(),
    phone: data.phone,
    gstin: data.gstin || null,
    address: data.address || null,
    city: data.city || null,
    state: data.state || null,
    country: data.country || "India",
    pincode: data.pincode || null,
    planId: plan.id,
    admin_first_name: String(data.admin_first_name).trim(),
    admin_last_name: String(data.admin_last_name).trim(),
    admin_email: normalizedAdminEmail,
    admin_phone: data.admin_phone,
  };

  const [pending] = await sql`
    INSERT INTO "PendingOrganizationSignups" (plan_id, quantity, details, admin_password_hash)
    VALUES (${plan.id}, ${quantity}, ${sql.json(details)}, ${adminPasswordHash})
    RETURNING id
  `;

  try {
    const subscription = await createRazorpaySubscription({
      planId: plan.razorpay_plan_id,
      quantity,
      trialDays: plan.trial_days,
      signupId: pending.id,
      billingInterval: plan.billing_interval,
    });
    await sql`
      UPDATE "PendingOrganizationSignups"
      SET razorpay_subscription_id = ${subscription.id}, updated_at = now()
      WHERE id = ${pending.id}::uuid
    `;
    return {
      signup_id: pending.id,
      subscription_id: subscription.id,
      key_id: getRazorpayKeyId(),
      organization_name: details.name,
      plan_name: plan.name,
      price: Number(plan.price),
      billing_interval: plan.billing_interval,
      quantity,
      trial_days: Number(plan.trial_days ?? 0),
      prefill: {
        name: `${details.admin_first_name} ${details.admin_last_name}`,
        email: details.admin_email,
        contact: details.admin_phone,
      },
    };
  } catch (error) {
    await sql`UPDATE "PendingOrganizationSignups" SET status = 'failed', updated_at = now() WHERE id = ${pending.id}::uuid`;
    throw error;
  }
};

const finalizePendingSignup = async ({ signupId, subscription, paymentId = null }) => {
  const [pending] = await sql`
    SELECT id, plan_id, quantity, details, admin_password_hash,
           razorpay_subscription_id, status, expires_at
    FROM "PendingOrganizationSignups" WHERE id = ${signupId}::uuid
  `;
  if (!pending) throw new ApiError(404, "Signup checkout was not found. Start signup again.");
  if (pending.status === "completed") {
    return { completed: true, organization: null };
  }
  if (pending.status !== "pending" || new Date(pending.expires_at).getTime() < Date.now()) {
    throw new ApiError(410, "This signup checkout expired. Start signup again.");
  }
  if (subscription.id !== pending.razorpay_subscription_id || subscription.notes?.visitmi_signup_id !== pending.id) {
    throw new ApiError(400, "The Razorpay subscription does not match this signup.");
  }
  if (!(["authenticated", "active"].includes(subscription.status))) {
    throw new ApiError(409, "Razorpay has not authorized this subscription yet. Complete the payment authorization and try again.");
  }

  const planId = pending.plan_id;
  const [plan] = await sql`SELECT razorpay_plan_id, trial_days FROM "Plans" WHERE id = ${planId}::uuid`;
  if (!plan?.razorpay_plan_id || subscription.plan_id !== plan.razorpay_plan_id || Number(subscription.quantity ?? 1) !== Number(pending.quantity)) {
    throw new ApiError(400, "The subscription plan or user quantity does not match the selected VisitMI plan.");
  }

  const org = await addOrganizationService({
    ...pending.details,
    planId,
    subscriptionEndsOn: Number(plan.trial_days) === 0 && subscription.current_end
      ? new Date(Number(subscription.current_end) * 1000).toISOString().slice(0, 10)
      : null,
    admin_password_hash: pending.admin_password_hash,
  }, {
    signupId: pending.id,
    subscriptionId: subscription.id,
    paymentId,
    razorpayPlanId: plan.razorpay_plan_id,
    quantity: pending.quantity,
    status: subscription.status,
    startAt: subscription.start_at,
    currentStart: subscription.current_start,
    currentEnd: subscription.current_end,
  });
  return {
    completed: true,
    organization: { id: org.organization.id, name: org.organization.name, slug: org.organization.slug },
  };
};

export const verifySignupCheckout = async ({ signupId, paymentId, subscriptionId, signature }) => {
  if (!verifySubscriptionCheckoutSignature({ paymentId, subscriptionId, signature })) {
    throw new ApiError(400, "Razorpay could not verify this payment authorization.");
  }
  const subscription = await fetchRazorpaySubscription(subscriptionId);
  return finalizePendingSignup({ signupId, subscription, paymentId });
};

export const handleRazorpaySubscriptionWebhook = async (rawBody, signature) => {
  if (!verifyRazorpayWebhookSignature(rawBody, signature)) throw new ApiError(400, "Invalid Razorpay webhook signature.");
  const event = JSON.parse(rawBody.toString("utf8"));
  const subscription = event?.payload?.subscription?.entity;
  if (!subscription?.id) return { received: true };

  if (["subscription.authenticated", "subscription.activated"].includes(event.event) && subscription.notes?.visitmi_signup_id) {
    const paymentId = event?.payload?.payment?.entity?.id ?? null;
    await finalizePendingSignup({ signupId: subscription.notes.visitmi_signup_id, subscription, paymentId });
  }

  const status = String(subscription.status ?? event.event.replace("subscription.", ""));
  const currentEnd = subscription.current_end ? new Date(Number(subscription.current_end) * 1000) : null;
  await sql.begin(async (tx) => {
    const [record] = await tx`
      UPDATE "OrganizationSubscriptions"
      SET status = ${status},
          current_start = ${subscription.current_start ? new Date(Number(subscription.current_start) * 1000) : null},
          current_end = ${currentEnd}, updated_at = now()
      WHERE razorpay_subscription_id = ${subscription.id}
      RETURNING organization_id
    `;
    if (!record) return;
    if (currentEnd) {
      await tx`UPDATE "Organizations" SET subscription_ends_on = ${currentEnd.toISOString().slice(0, 10)} WHERE id = ${record.organization_id}`;
    } else if (["halted", "cancelled", "completed", "expired"].includes(status)) {
      await tx`UPDATE "Organizations" SET subscription_ends_on = CURRENT_DATE WHERE id = ${record.organization_id}`;
    }
  });
  return { received: true };
};
