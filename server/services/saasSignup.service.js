import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { addOrganizationService } from "./superAdmin.service.js";
import {
  createRazorpaySubscription,
  createRazorpayOrder,
  cancelRazorpaySubscription,
  cancelRazorpayScheduledSubscriptionChanges,
  fetchRazorpaySubscription,
  updateRazorpaySubscription,
  fetchRazorpayScheduledSubscriptionChanges,
  fetchRazorpayPayment,
  fetchRazorpayInvoice,
  fetchRazorpayOrder,
  listRazorpayOrderPayments,
  refundRazorpayPayment,
  fetchRazorpayPaymentCard,
  listRazorpaySubscriptionInvoices,
  getRazorpayKeyId,
  verifySubscriptionCheckoutSignature,
  verifyOrderCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "./razorpaySubscription.service.js";
import { createOrReuseRazorpayPlan, createRazorpayPlan, fetchRazorpayPlan } from "./razorpayPlan.service.js";
import { normalizeRazorpayCurrency, toRazorpaySubunits } from "./razorpayCurrency.js";
import {
  calculateIntervalAwareProratedGrossAmount,
  calculateProratedGrossAmount,
  calculateSubscriptionTax,
  calculateUpgradeProration,
  isAuthenticatedTrialAuthorization,
} from "./subscriptionTax.js";
import {
  isTerminalRazorpaySubscriptionStatus,
  isRazorpaySignupAuthorizationConfirmed,
  normalizeRazorpaySubscriptionEvent,
} from "../utils/razorpaySubscriptionState.js";
import { notifyPlatformSuperAdmins } from "./inAppNotification.service.js";
import { enqueueSubscriptionEmail } from "./subscriptionEmail.service.js";
import { logSafeError } from "../utils/safeLogger.js";

const resolveSubscriptionTaxPlan = async ({ plan, currency, country, basePrice, basePlanId }) => {
  const tax = calculateSubscriptionTax({ baseAmount: basePrice, currency, country });
  if (tax.taxRateBps === 0) return { ...tax, razorpayPlanId: basePlanId };
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`visitmi-tax-plan:${plan.id}:${currency}:${tax.taxJurisdiction}:${tax.taxRateBps}`}))`;
    const [existing] = await tx`
      SELECT razorpay_plan_id FROM "RazorpaySubscriptionTaxPlanMappings"
      WHERE plan_id = ${plan.id}::uuid AND currency = ${currency}
        AND tax_jurisdiction = ${tax.taxJurisdiction} AND tax_rate_bps = ${tax.taxRateBps}
        AND taxable_amount = ${tax.taxableAmount} AND tax_amount = ${tax.taxAmount}
        AND gross_amount = ${tax.grossAmount}
    `;
    if (existing?.razorpay_plan_id) return { ...tax, razorpayPlanId: existing.razorpay_plan_id };
    const providerPlan = await createOrReuseRazorpayPlan({
      name: `${plan.name} (GST included)`, type: plan.type,
      price: tax.grossAmount, billing_interval: plan.billing_interval,
      description: `Recurring total includes ${tax.taxRateBps / 100}% GST`, currency,
    });
    const [claimedByOther] = await tx`
      SELECT plan_id FROM "RazorpaySubscriptionTaxPlanMappings"
      WHERE razorpay_plan_id = ${providerPlan.id}
    `;
    let chosenPlanId = providerPlan.id;
    if (claimedByOther && String(claimedByOther.plan_id) !== String(plan.id)) {
      const freshPlan = await createRazorpayPlan({
        name: `${plan.name} (GST included)`, type: plan.type,
        price: tax.grossAmount, billing_interval: plan.billing_interval,
        description: `Recurring total includes ${tax.taxRateBps / 100}% GST`, currency,
      });
      chosenPlanId = freshPlan.id;
    }
    await tx`
      INSERT INTO "RazorpaySubscriptionTaxPlanMappings" (
        plan_id, currency, tax_jurisdiction, tax_rate_bps, taxable_amount,
        tax_amount, gross_amount, razorpay_plan_id
      ) VALUES (
        ${plan.id}::uuid, ${currency}, ${tax.taxJurisdiction}, ${tax.taxRateBps},
        ${tax.taxableAmount}, ${tax.taxAmount}, ${tax.grossAmount}, ${chosenPlanId}
      ) ON CONFLICT (plan_id, currency, tax_jurisdiction, tax_rate_bps) DO UPDATE
      SET razorpay_plan_id = EXCLUDED.razorpay_plan_id,
          taxable_amount = EXCLUDED.taxable_amount,
          tax_amount = EXCLUDED.tax_amount,
          gross_amount = EXCLUDED.gross_amount,
          updated_at = now()
    `;
    const [mapping] = await tx`
      SELECT razorpay_plan_id FROM "RazorpaySubscriptionTaxPlanMappings"
      WHERE plan_id = ${plan.id}::uuid AND currency = ${currency}
        AND tax_jurisdiction = ${tax.taxJurisdiction} AND tax_rate_bps = ${tax.taxRateBps}
    `;
    return { ...tax, razorpayPlanId: mapping.razorpay_plan_id };
  });
};

const publicPlanFields = (plan) => ({
  id: plan.id,
  tier: `${String(plan.type).toLowerCase()}_${plan.billing_interval === "year" ? "yearly" : "monthly"}`,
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
  currency_prices: plan.currency_prices ?? {},
});

export const listCheckoutPlans = async () => {
  const plans = await sql`
    SELECT id, name, type, description, price, list_price, billing_interval,
           trial_days, no_of_users, no_of_admins, no_of_visitors, storage_gb,
           support, features, is_public, razorpay_plan_id,
           COALESCE((
             SELECT jsonb_object_agg(mapping.currency, mapping.amount)
             FROM "RazorpayPlanCurrencyMappings" mapping
             WHERE mapping.plan_id = "Plans".id
           ), '{}'::jsonb) || jsonb_build_object(
             'INR', COALESCE((
               SELECT mapping.amount
               FROM "RazorpayPlanCurrencyMappings" mapping
               WHERE mapping.plan_id = "Plans".id
                 AND mapping.currency = 'INR'
             ), "Plans".price)
           ) AS currency_prices,
           (
             SELECT mapping.amount
             FROM "RazorpayPlanCurrencyMappings" mapping
             WHERE mapping.plan_id = "Plans".id AND mapping.currency = 'INR'
           ) AS inr_mapped_amount
    FROM "Plans"
    WHERE is_active IS TRUE AND is_public IS TRUE
      AND lower(type) IN ('basic', 'business', 'enterprise')
    ORDER BY
      CASE lower(type)
        WHEN 'basic' THEN 1
        WHEN 'business' THEN 2
        WHEN 'enterprise' THEN 3
        ELSE 4
      END ASC,
      price ASC,
      (razorpay_plan_id IS NOT NULL) DESC,
      created_at DESC
  `;
  const uniquePlans = new Map();
  for (const plan of plans) {
    if (
      ["basic", "business", "enterprise"].includes(String(plan.type).toLowerCase()) &&
      plan.inr_mapped_amount != null &&
      Number(plan.inr_mapped_amount) !== Number(plan.price)
    ) {
      continue;
    }
    const featureSignature = Object.entries(plan.features ?? {})
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, enabled]) => `${key}:${Boolean(enabled)}`)
      .join(",");
    const signature = [
      String(plan.name ?? "").trim().toLowerCase(),
      String(plan.type ?? "").trim().toLowerCase(),
      plan.billing_interval,
      Number(plan.price),
      plan.no_of_users,
      plan.no_of_admins,
      plan.no_of_visitors,
      plan.storage_gb,
      featureSignature,
    ].join("|");
    if (!uniquePlans.has(signature)) uniquePlans.set(signature, plan);
  }
  return [...uniquePlans.values()].map((plan) => ({
    ...publicPlanFields(plan),
    requires_quote: Boolean(plan.requires_quote) || (String(plan.type).toLowerCase() === "enterprise" && !plan.is_public),
  }));
};

export const createEnterpriseQuoteRequest = async (details) => {
  const [request] = await sql`
    INSERT INTO "EnterpriseQuoteRequests" (
      organization_name, contact_name, contact_email, phone,
      requested_users, requested_admins, expected_visitors_per_month,
      requested_storage_gb, billing_interval, requirements
    ) VALUES (
      ${String(details.organization_name).trim()},
      ${String(details.contact_name).trim()},
      ${String(details.contact_email).trim().toLowerCase()},
      ${details.phone}, ${details.requested_users}, ${details.requested_admins},
      ${details.expected_visitors_per_month}, ${details.requested_storage_gb},
      ${details.billing_interval}, ${String(details.requirements ?? "").trim() || null}
    )
    RETURNING id
  `;
  await notifyPlatformSuperAdmins({
    title: "New Enterprise quote request",
    message: `${String(details.organization_name).trim()} requested a customized package.`,
    type: "subscription_update",
    link: "/admin/plans",
  }).catch(() => {});
  return { request_id: request.id };
};

export const getEnterpriseQuoteRequests = async ({ page = 1, limit = 10, search = "" } = {}) => {
  const currentPage = Math.max(1, Math.floor(Number(page) || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(limit) || 10)));
  const offset = (currentPage - 1) * pageSize;
  const searchPattern = String(search).trim() ? `%${String(search).trim()}%` : null;
  const requests = await sql`
    SELECT id, organization_name, contact_name, contact_email, phone,
           requested_users, requested_admins, expected_visitors_per_month,
           requested_storage_gb, billing_interval, requirements, status, created_at
    FROM "EnterpriseQuoteRequests"
    WHERE (
      ${searchPattern}::text IS NULL
      OR organization_name ILIKE ${searchPattern}
      OR contact_name ILIKE ${searchPattern}
      OR contact_email ILIKE ${searchPattern}
      OR phone ILIKE ${searchPattern}
      OR COALESCE(requirements, '') ILIKE ${searchPattern}
      OR status ILIKE ${searchPattern}
      OR requested_users::text ILIKE ${searchPattern}
      OR requested_admins::text ILIKE ${searchPattern}
      OR expected_visitors_per_month::text ILIKE ${searchPattern}
      OR requested_storage_gb::text ILIKE ${searchPattern}
      OR CASE billing_interval WHEN 'year' THEN 'annual' ELSE 'monthly' END ILIKE ${searchPattern}
    )
    ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'contacted' THEN 1 WHEN 'quoted' THEN 2 ELSE 3 END,
             created_at DESC
    LIMIT ${pageSize}
    OFFSET ${offset}
  `;
  const [{ total }] = await sql`
    SELECT COUNT(*)::int AS total
    FROM "EnterpriseQuoteRequests"
    WHERE (
      ${searchPattern}::text IS NULL
      OR organization_name ILIKE ${searchPattern}
      OR contact_name ILIKE ${searchPattern}
      OR contact_email ILIKE ${searchPattern}
      OR phone ILIKE ${searchPattern}
      OR COALESCE(requirements, '') ILIKE ${searchPattern}
      OR status ILIKE ${searchPattern}
      OR requested_users::text ILIKE ${searchPattern}
      OR requested_admins::text ILIKE ${searchPattern}
      OR expected_visitors_per_month::text ILIKE ${searchPattern}
      OR requested_storage_gb::text ILIKE ${searchPattern}
      OR CASE billing_interval WHEN 'year' THEN 'annual' ELSE 'monthly' END ILIKE ${searchPattern}
    )
  `;
  const totalPages = Math.ceil(total / pageSize);
  return {
    requests,
    pagination: {
      page: currentPage,
      limit: pageSize,
      total,
      total_pages: totalPages,
    },
  };
};

export const updateEnterpriseQuoteRequestStatus = async (id, status) => {
  const [request] = await sql`
    UPDATE "EnterpriseQuoteRequests"
    SET status = ${status}, updated_at = now()
    WHERE id = ${id}::uuid
    RETURNING id, status
  `;
  if (!request) throw new ApiError(404, "Enterprise quote request not found.");
  return request;
};

const checkSignupAvailability = async ({ slug, admin_email, planId }) => {
  const normalizedSlug = String(slug).trim().toLowerCase();
  const normalizedAdminEmail = String(admin_email).trim().toLowerCase();
  const [organization] = await sql`
    SELECT id FROM "Organizations" WHERE LOWER(BTRIM(slug)) = ${normalizedSlug} LIMIT 1
  `;
  if (organization)
    throw new ApiError(409, "This organization slug is already in use.");
  const [existingUser] = await sql`
    SELECT id FROM "Users" WHERE LOWER(email) = ${normalizedAdminEmail} LIMIT 1
  `;
  if (existingUser)
    throw new ApiError(409, "This admin email is already registered.");
  let plan;
  if (planId) {
    [plan] = await sql`
      SELECT id, name, type, price, list_price, billing_interval, trial_days,
             no_of_users, no_of_admins, no_of_visitors, storage_gb, support,
             features, razorpay_plan_id, is_public
      FROM "Plans"
      WHERE id = ${planId}::uuid AND is_active IS TRUE AND is_public IS TRUE
        AND lower(type) IN ('basic', 'business', 'enterprise')
    `;
    if (!plan)
      throw new ApiError(
        400,
        "That plan is unavailable for online signup. Choose another plan.",
      );
  } else {
    [plan] = await sql`
      SELECT id, name, type, price, list_price, billing_interval, trial_days,
             no_of_users, no_of_admins, no_of_visitors, storage_gb, support,
             features, razorpay_plan_id, is_public
      FROM "Plans"
      WHERE is_active IS TRUE AND is_public IS TRUE
        AND lower(type) = 'basic'
      ORDER BY CASE WHEN billing_interval = 'month' THEN 1 ELSE 2 END, created_at ASC
      LIMIT 1
    `;
    if (!plan)
      throw new ApiError(
        500,
        "The default Basic plan is currently unavailable. Please contact support.",
      );
  }
  const [priorTrialSignup] = await sql`
    SELECT signup.id, signup.status, signup.razorpay_subscription_id
    FROM "PendingOrganizationSignups" signup
    LEFT JOIN "Plans" previous_plan ON previous_plan.id = signup.plan_id
    WHERE (
        signup.status = 'completed'
        OR (signup.status = 'pending' AND signup.expires_at > now()
            AND signup.razorpay_subscription_id IS NOT NULL)
      )
      AND LOWER(BTRIM(signup.details->>'admin_email')) = ${normalizedAdminEmail}
      AND (
        CASE
          WHEN signup.details ? 'trial_days_for_checkout'
            THEN COALESCE(NULLIF(signup.details->>'trial_days_for_checkout', '')::integer, 0) > 0
          ELSE COALESCE(previous_plan.trial_days, 0) > 0
            OR LOWER(COALESCE(previous_plan.type, '')) = 'basic'
        END
      )
    ORDER BY (signup.status = 'completed') DESC, signup.created_at DESC
    LIMIT 1
  `;
  let trialPreviouslyUsed = priorTrialSignup?.status === "completed";
  if (!trialPreviouslyUsed && priorTrialSignup?.razorpay_subscription_id) {
    const priorSubscription = await fetchRazorpaySubscription(priorTrialSignup.razorpay_subscription_id);
    trialPreviouslyUsed = ["authenticated", "active"].includes(priorSubscription.status);
  }
  return {
    plan,
    normalizedSlug,
    normalizedAdminEmail,
    trialPreviouslyUsed,
  };
};

const ensureRazorpayPlanLinked = async (plan) => {
  if (plan.razorpay_plan_id) return plan.razorpay_plan_id;
  const planPrice = Number(plan.price ?? plan.catalog_price ?? plan.currency_price);
  const providerPlan = await createOrReuseRazorpayPlan({
    name: plan.name,
    type: plan.type,
    price: planPrice,
    billing_interval: plan.billing_interval,
    description: plan.description,
  });
  const [saved] = await sql`
    UPDATE "Plans"
    SET razorpay_plan_id = COALESCE(razorpay_plan_id, ${providerPlan.id})
    WHERE id = ${plan.id}::uuid
    RETURNING razorpay_plan_id
  `;
  return saved?.razorpay_plan_id ?? providerPlan.id;
};

const getCurrencyPlan = async ({ plan, tier, currency }) => {
  let [mapping] = await sql`
    SELECT amount, razorpay_plan_id
    FROM "RazorpayPlanCurrencyMappings"
    WHERE plan_id = ${plan.id}::uuid AND currency = ${currency}
  `;
  if (!mapping && currency === "INR") {
    const razorpayPlanId = await ensureRazorpayPlanLinked(plan);
    await sql`
      INSERT INTO "RazorpayPlanCurrencyMappings" (plan_id, currency, amount, razorpay_plan_id)
      VALUES (${plan.id}::uuid, 'INR', ${plan.price}, ${razorpayPlanId})
      ON CONFLICT (plan_id, currency) DO NOTHING
    `;
    [mapping] = await sql`
      SELECT amount, razorpay_plan_id
      FROM "RazorpayPlanCurrencyMappings"
      WHERE plan_id = ${plan.id}::uuid AND currency = 'INR'
    `;
  }
  if (!mapping?.razorpay_plan_id) {
    throw new ApiError(409, `The ${currency} plan for ${tier} is not configured yet.`);
  }
  // INR catalog prices are the public base prices shown to customers. A
  // stale mapping must never silently turn (for example) ₹2,499/month into
  // an authorization for ₹24,999/month, even when that Razorpay plan itself
  // matches the stale mapping.
  if (
    currency === "INR" &&
    ["basic", "business", "enterprise"].includes(String(plan.type).toLowerCase()) &&
    Number(mapping.amount) !== Number(plan.price)
  ) {
    throw new ApiError(409, `The INR Razorpay price mapped to ${tier} does not match its listed base price. Contact platform support.`);
  }
  const expectedAmount = toRazorpaySubunits(mapping.amount, currency);
  const providerPlan = await fetchRazorpayPlan(mapping.razorpay_plan_id);
  if (
    providerPlan.item?.currency !== currency ||
    Number(providerPlan.item?.amount) !== expectedAmount
  ) {
    throw new ApiError(409, `The Razorpay plan mapped to ${tier} (${currency}) does not match the configured currency and price.`);
  }
  return { amount: Number(mapping.amount), razorpayPlanId: mapping.razorpay_plan_id };
};

const getTaxCurrencyPlan = async ({ plan, tier, currency, country, basePlan }) => {
  const tax = calculateSubscriptionTax({ baseAmount: basePlan.amount, currency, country });
  if (!tax.taxRateBps) return { ...basePlan, ...tax };
  return sql.begin(async (tx) => {
  const lockKey = `${plan.id}:${currency}:${tax.taxJurisdiction}:${tax.taxRateBps}`;
  await tx`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
  const [mapping] = await tx`
    SELECT razorpay_plan_id, taxable_amount, tax_amount, gross_amount
    FROM "RazorpaySubscriptionTaxPlanMappings"
    WHERE plan_id = ${plan.id}::uuid AND currency = ${currency}
      AND tax_jurisdiction = ${tax.taxJurisdiction} AND tax_rate_bps = ${tax.taxRateBps}
  `;
  if (mapping && Number(mapping.taxable_amount) === tax.taxableAmount && Number(mapping.tax_amount) === tax.taxAmount && Number(mapping.gross_amount) === tax.grossAmount) {
    const providerPlan = await fetchRazorpayPlan(mapping.razorpay_plan_id);
    if (providerPlan.item?.currency !== currency || Number(providerPlan.item?.amount) !== toRazorpaySubunits(tax.grossAmount, currency)) {
      throw new ApiError(409, `The GST-inclusive Razorpay plan mapped to ${tier} (${currency}) does not match its configured gross price.`);
    }
    return { ...tax, razorpayPlanId: mapping.razorpay_plan_id };
  }
  const providerPlan = await createRazorpayPlan({
    name: `Visit MI ${plan.name} ${currency} incl. GST`, type: plan.type,
    price: tax.grossAmount, billing_interval: plan.billing_interval,
    description: `Base ${tax.taxableAmount} ${currency}; GST ${tax.taxRateBps / 100}% ${tax.taxAmount} ${currency}`,
    currency,
  });
  try {
    await tx`
      INSERT INTO "RazorpaySubscriptionTaxPlanMappings"
        (plan_id, currency, tax_jurisdiction, tax_rate_bps, taxable_amount, tax_amount, gross_amount, razorpay_plan_id)
      VALUES (${plan.id}::uuid, ${currency}, ${tax.taxJurisdiction}, ${tax.taxRateBps}, ${tax.taxableAmount}, ${tax.taxAmount}, ${tax.grossAmount}, ${providerPlan.id})
      ON CONFLICT (plan_id, currency, tax_jurisdiction, tax_rate_bps) DO UPDATE SET
        taxable_amount = EXCLUDED.taxable_amount, tax_amount = EXCLUDED.tax_amount,
        gross_amount = EXCLUDED.gross_amount, razorpay_plan_id = EXCLUDED.razorpay_plan_id, updated_at = now()
    `;
  } catch (error) {
    const [raced] = await tx`
      SELECT razorpay_plan_id FROM "RazorpaySubscriptionTaxPlanMappings"
      WHERE plan_id = ${plan.id}::uuid AND currency = ${currency}
        AND tax_jurisdiction = ${tax.taxJurisdiction} AND tax_rate_bps = ${tax.taxRateBps}
    `;
    if (!raced?.razorpay_plan_id) throw error;
    return { ...tax, razorpayPlanId: raced.razorpay_plan_id };
  }
  return { ...tax, razorpayPlanId: providerPlan.id };
  });
};

export const startOrganizationTrial = async (data) => {
  const { plan, normalizedSlug, normalizedAdminEmail, trialPreviouslyUsed } =
    await checkSignupAvailability(data);

  if (trialPreviouslyUsed) {
    throw new ApiError(
      409,
      "This admin email has already used a Visit MI trial. Please sign in or contact sales.",
    );
  }

  if (plan.no_of_admins != null && Number(plan.no_of_admins) < 1) {
    throw new ApiError(
      400,
      "This plan does not include an organization admin account.",
    );
  }

  const trialDays = 30;
  const [dateRow] = await sql`
    SELECT to_char((CURRENT_DATE + ${trialDays}::int)::date, 'YYYY-MM-DD') AS trial_end_date
  `;
  const subscriptionEndsOn = dateRow?.trial_end_date;

  const adminPasswordHash = await bcrypt.hash(data.admin_password, 12);
  const currency = normalizeRazorpayCurrency(data.currency || "INR");

  const orgData = {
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
    subscriptionEndsOn,
    admin_first_name: String(data.admin_first_name).trim(),
    admin_last_name: String(data.admin_last_name).trim(),
    admin_email: normalizedAdminEmail,
    admin_phone: data.admin_phone,
    admin_password_hash: adminPasswordHash,
  };

  const result = await addOrganizationService(orgData, null);

  try {
    await sql`
      INSERT INTO "PendingOrganizationSignups" (
        organization_id, plan_id, quantity, details, admin_password_hash,
        currency, status, expires_at
      ) VALUES (
        ${result.organization.id}, ${plan.id}, 1,
        ${sql.json({
          ...orgData,
          trial_days_for_checkout: trialDays,
          trial_claimed_at: new Date().toISOString(),
          is_free_trial: true,
        })},
        ${adminPasswordHash},
        ${currency},
        'completed',
        now() + interval '30 days'
      )
    `;
  } catch (auditErr) {
    logSafeError("pending_signup_trial_audit_record", auditErr);
  }

  try {
    await enqueueSubscriptionEmail({
      dedupeKey: `trial_activated:${result.organization.id}`,
      organizationId: result.organization.id,
      emailType: "subscription_activated",
      metadata: { trialEndsOn: subscriptionEndsOn, planName: plan.name },
    });
  } catch (emailErr) {
    logSafeError("trial_welcome_email_failed", emailErr);
  }

  return {
    organization_id: result.organization.id,
    slug: result.organization.slug,
    admin_email: normalizedAdminEmail,
    trial_ends_on: subscriptionEndsOn,
    plan_name: plan.name,
  };
};

export const startOrganizationCheckout = async (data) => {
  // Plan prices are organization-level monthly charges. Account limits are
  // enforced separately from Razorpay subscription quantity.
  const quantity = 1;
  const { plan, normalizedSlug, normalizedAdminEmail, trialPreviouslyUsed } =
    await checkSignupAvailability(data);
  const currency = normalizeRazorpayCurrency(data.currency);
  const tier = `${String(plan.type).toLowerCase()}_${plan.billing_interval === "year" ? "yearly" : "monthly"}`;
  if (String(data.tier ?? "").trim().toLowerCase() !== tier) {
    throw new ApiError(400, "The selected tier does not match the selected subscription plan.");
  }
  const currencyPlan = await getCurrencyPlan({ plan, tier, currency });
  const taxPlan = await getTaxCurrencyPlan({ plan, tier, currency, country: data.country, basePlan: currencyPlan });
  const trialSuppressed = trialPreviouslyUsed && Number(plan.trial_days ?? 0) > 0;
  const trialDays = trialSuppressed ? 0 : Number(plan.trial_days ?? 0);
  if (plan.no_of_admins != null && Number(plan.no_of_admins) < 1)
    throw new ApiError(
      400,
      "This plan does not include an organization admin account.",
    );

  // Keep expired attempts as recovery records. A provider authorization can
  // arrive after the browser closes or the local checkout window elapses.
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
    currency,
    tier,
    trial_days_for_checkout: trialDays,
    taxable_amount: taxPlan.taxableAmount,
    tax_rate_bps: taxPlan.taxRateBps,
    tax_amount: taxPlan.taxAmount,
    gross_amount: taxPlan.grossAmount,
    tax_jurisdiction: taxPlan.taxJurisdiction,
    admin_first_name: String(data.admin_first_name).trim(),
    admin_last_name: String(data.admin_last_name).trim(),
    admin_email: normalizedAdminEmail,
    admin_phone: data.admin_phone,
  };

  const checkoutResponse = (signupId, subscription) => ({
    signup_id: signupId,
    subscription_id: subscription.id,
    razorpay_response: subscription,
    key_id: getRazorpayKeyId(),
    organization_name: details.name,
    plan_name: plan.name,
    price: currencyPlan.amount,
    taxable_amount: taxPlan.taxableAmount,
    tax_rate_bps: taxPlan.taxRateBps,
    tax_amount: taxPlan.taxAmount,
    gross_amount: taxPlan.grossAmount,
    tax_jurisdiction: taxPlan.taxJurisdiction,
    currency,
    billing_interval: plan.billing_interval,
    quantity,
    trial_days: trialDays,
    trial_previously_used: trialSuppressed,
    prefill: {
      name: `${details.admin_first_name} ${details.admin_last_name}`,
      email: details.admin_email,
      contact: details.admin_phone,
    },
  });
  const openSignups = await sql`
    SELECT id, plan_id, quantity, currency, razorpay_subscription_id,
           razorpay_payment_id, status, details
    FROM "PendingOrganizationSignups"
    WHERE (status IN ('pending', 'expired') OR
           (status = 'failed' AND razorpay_subscription_id IS NOT NULL))
      AND LOWER(BTRIM(details->>'admin_email')) = ${normalizedAdminEmail}
    ORDER BY created_at DESC
  `;
  let reusableCheckout = null;
  for (const openSignup of openSignups) {
    if (!openSignup.razorpay_subscription_id) {
      throw new ApiError(409, "Your previous signup checkout is still being prepared. Please wait a moment before trying again.");
    }
    const existingSubscription = await fetchRazorpaySubscription(openSignup.razorpay_subscription_id);
    if (existingSubscription.notes?.visitmi_signup_id !== openSignup.id) {
      throw new ApiError(409, "A previous signup checkout is still being confirmed. Please wait before starting another subscription.");
    }
    if (["authenticated", "active"].includes(existingSubscription.status)) {
      throw new ApiError(409, "Your previous Razorpay authorization is being confirmed. Visit MI will finish signup automatically; do not start another payment.");
    }
    if (["created", "pending"].includes(existingSubscription.status)) {
      if (openSignup.razorpay_payment_id) {
        let priorPayment;
        try {
          priorPayment = await fetchRazorpayPayment(openSignup.razorpay_payment_id);
        } catch {
          throw new ApiError(503, "We could not confirm the previous payment status. Please wait and try again; do not start another checkout yet.");
        }
        if (priorPayment.status === "captured") {
          throw new ApiError(409, "Razorpay reports a captured payment for the previous checkout, but its subscription is not active. Do not retry checkout to avoid a duplicate charge; contact support to reconcile it.");
        }
        if (priorPayment.status === "authorized") {
          throw new ApiError(409, "Your previous payment authorization is still being confirmed. Please wait and retry verification; do not start another checkout.");
        }
        if (!["refunded", "failed"].includes(priorPayment.status)) {
          throw new ApiError(409, "Razorpay has not confirmed the previous payment outcome yet. Please wait before starting another checkout.");
        }
      }
      const sameSubscription =
        String(openSignup.plan_id) === String(plan.id) &&
        openSignup.currency === currency &&
        Number(openSignup.details?.trial_days_for_checkout ?? 0) === trialDays &&
        openSignup.details?.tax_jurisdiction === taxPlan.taxJurisdiction &&
        Number(openSignup.details?.tax_rate_bps ?? 0) === taxPlan.taxRateBps &&
        Number(openSignup.details?.gross_amount ?? 0) === taxPlan.grossAmount &&
        existingSubscription.plan_id === taxPlan.razorpayPlanId &&
        Number(existingSubscription.quantity ?? 1) === quantity;
      if (sameSubscription) {
        if (reusableCheckout) {
          throw new ApiError(409, "Another signup checkout for this admin email is still open. Finish or close that checkout before starting another.");
        }
        reusableCheckout = { signup: openSignup, subscription: existingSubscription };
        continue;
      }
      throw new ApiError(409, "A previous Razorpay checkout is still open for this admin email. Finish or close it before changing plans or starting another payment.");
    } else if (["halted", "cancelled", "completed", "expired"].includes(existingSubscription.status)) {
      if (openSignup.razorpay_payment_id) {
        let priorPayment;
        try {
          priorPayment = await fetchRazorpayPayment(openSignup.razorpay_payment_id);
        } catch {
          throw new ApiError(503, "We could not confirm the previous payment status. Please wait and try again; do not start another checkout yet.");
        }
        if (priorPayment.status === "captured") {
          throw new ApiError(409, "Razorpay reports a captured payment for the previous checkout, but its subscription is closed. Do not retry checkout to avoid a duplicate charge; contact support to reconcile it.");
        }
        if (!["refunded", "failed"].includes(priorPayment.status)) {
          throw new ApiError(409, "Razorpay has not confirmed the previous payment outcome yet. Please wait before starting another checkout.");
        }
      }
      await sql`
        UPDATE "PendingOrganizationSignups"
        SET status = 'failed', updated_at = now()
        WHERE id = ${openSignup.id}::uuid AND status IN ('pending', 'expired')
      `;
    } else {
      throw new ApiError(409, "A previous Razorpay checkout is still processing. Please wait before starting another subscription.");
    }
  }
  if (reusableCheckout) {
    await sql`
      UPDATE "PendingOrganizationSignups"
      SET status = 'pending',
          details = ${sql.json(details)},
          admin_password_hash = ${adminPasswordHash},
          expires_at = now() + interval '24 hours',
          updated_at = now()
      WHERE id = ${reusableCheckout.signup.id}::uuid
        AND status IN ('pending', 'failed', 'expired')
    `;
    return checkoutResponse(reusableCheckout.signup.id, reusableCheckout.subscription);
  }

  // Serialize the final reservation check per admin email. A concurrent
  // checkout may have inserted a pending row after the provider-state scan;
  // in that case let the caller reuse/check that attempt instead of creating
  // a second Razorpay subscription.
  const [pending] = await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${normalizedAdminEmail}, 0))`;
    const [inFlight] = await tx`
      SELECT id FROM "PendingOrganizationSignups"
      WHERE status IN ('pending', 'expired')
        AND LOWER(BTRIM(details->>'admin_email')) = ${normalizedAdminEmail}
      ORDER BY created_at DESC
      LIMIT 1
    `;
    if (inFlight) {
      throw new ApiError(409, "A signup checkout is already being prepared for this admin email. Please wait before trying again.");
    }
    return tx`
      INSERT INTO "PendingOrganizationSignups" (
        plan_id, quantity, details, admin_password_hash, currency,
        taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction
      ) VALUES (
        ${plan.id}, ${quantity}, ${sql.json(details)}, ${adminPasswordHash}, ${currency},
        ${taxPlan.taxableAmount}, ${taxPlan.taxRateBps}, ${taxPlan.taxAmount}, ${taxPlan.grossAmount}, ${taxPlan.taxJurisdiction}
      )
      RETURNING id
    `;
  });

  try {
    const subscription = await createRazorpaySubscription({
      planId: taxPlan.razorpayPlanId,
      quantity,
      trialDays,
      signupId: pending.id,
      billingInterval: plan.billing_interval,
    });
    await sql`
      UPDATE "PendingOrganizationSignups"
      SET razorpay_subscription_id = ${subscription.id}, updated_at = now()
      WHERE id = ${pending.id}::uuid
    `;
    return checkoutResponse(pending.id, subscription);
  } catch (error) {
    // A network timeout or provider 5xx can happen after Razorpay accepted the
    // subscription. Keep this reservation blocking retries until it can be
    // reconciled; only a definitive provider 4xx is safe to mark failed.
    if (Number(error?.statusCode) < 500) {
      await sql`UPDATE "PendingOrganizationSignups" SET status = 'failed', updated_at = now() WHERE id = ${pending.id}::uuid`;
    }
    throw error;
  }
};

const finalizePendingSignup = async ({
  signupId,
  subscription,
  paymentId = null,
  authorizedAt = Date.now(),
}) => {
  const [pending] = await sql`
    SELECT id, plan_id, quantity, details, admin_password_hash,
           currency, razorpay_subscription_id, status, expires_at
    FROM "PendingOrganizationSignups" WHERE id = ${signupId}::uuid
  `;
  if (!pending)
    throw new ApiError(
      404,
      "Signup checkout was not found. Start signup again.",
    );
  if (
    subscription.id !== pending.razorpay_subscription_id ||
    subscription.notes?.visitmi_signup_id !== pending.id
  ) {
    throw new ApiError(
      400,
      "The Razorpay subscription does not match this signup.",
    );
  }
  if (pending.status === "completed") {
    if (paymentId) {
      await sql`
        UPDATE "OrganizationSubscriptions"
        SET razorpay_payment_id = COALESCE(razorpay_payment_id, ${paymentId}), updated_at = now()
        WHERE razorpay_subscription_id = ${subscription.id}
      `;
      await sql`
        UPDATE "PendingOrganizationSignups"
        SET razorpay_payment_id = COALESCE(razorpay_payment_id, ${paymentId}), updated_at = now()
        WHERE id = ${pending.id}::uuid
      `;
    }
    return { completed: true, organization: null };
  }
  const recoverableSignupFailure =
    pending.status === "failed" &&
    pending.razorpay_subscription_id === subscription.id;
  if (
    (pending.status !== "pending" && !recoverableSignupFailure && pending.status !== "expired")
  ) {
    throw new ApiError(
      410,
      "This signup checkout expired. Start signup again.",
    );
  }
  if (!isRazorpaySignupAuthorizationConfirmed({
    subscriptionStatus: subscription.status,
    checkoutSignatureVerified: true,
  })) {
    throw new ApiError(
      409,
      "Razorpay has not authorized this subscription yet. Complete the payment authorization and try again.",
    );
  }

  const planId = pending.plan_id;
  const currency = normalizeRazorpayCurrency(pending.currency ?? pending.details?.currency);
  const tier = String(pending.details?.tier ?? "").trim().toLowerCase();
  const [plan] = await sql`
    SELECT plan.trial_days, mapping.amount,
           COALESCE(tax_mapping.razorpay_plan_id, mapping.razorpay_plan_id) AS razorpay_plan_id
    FROM "Plans" plan
    JOIN "RazorpayPlanCurrencyMappings" mapping
      ON mapping.plan_id = plan.id AND mapping.currency = ${currency}
    LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
      ON tax_mapping.plan_id = plan.id AND tax_mapping.currency = ${currency}
      AND tax_mapping.tax_jurisdiction = ${pending.details?.tax_jurisdiction ?? "UNKNOWN"}
      AND tax_mapping.tax_rate_bps = ${Number(pending.details?.tax_rate_bps ?? 0)}
    WHERE plan.id = ${planId}::uuid
  `;
  const trialDaysForCheckout = Number(
    pending.details?.trial_days_for_checkout ?? plan?.trial_days ?? 0,
  );
  let subscriptionEndsOn = null;
  const trialBillingStart = Number(subscription.start_at);
  if (trialDaysForCheckout > 0 && (!Number.isFinite(trialBillingStart) || trialBillingStart <= 0)) {
    throw new ApiError(502, "Razorpay did not return the trial billing start date. The organization was not activated.");
  }
  const accessBoundary = trialDaysForCheckout > 0
    ? trialBillingStart
    : Number(subscription.current_end ?? 0);
  if (accessBoundary > 0) {
    const daysBeforeBoundary = trialDaysForCheckout > 0 ? 1 : 0;
    const [accessEnd] = await sql`
      SELECT to_char(
        (to_timestamp(${accessBoundary}) AT TIME ZONE 'Asia/Kolkata')::date - ${daysBeforeBoundary}::int,
        'YYYY-MM-DD'
      ) AS access_end_date
    `;
    subscriptionEndsOn = accessEnd?.access_end_date ?? null;
  }
  if (
    !plan?.razorpay_plan_id ||
    subscription.plan_id !== plan.razorpay_plan_id ||
    Number(subscription.quantity ?? 1) !== Number(pending.quantity)
  ) {
    throw new ApiError(
      400,
      "The subscription plan does not match the selected Visit MI plan.",
    );
  }

  const org = await addOrganizationService(
    {
      ...pending.details,
      planId,
      subscriptionEndsOn,
      admin_password_hash: pending.admin_password_hash,
    },
    {
      signupId: pending.id,
      subscriptionId: subscription.id,
      paymentId,
      razorpayPlanId: plan.razorpay_plan_id,
      currency,
      amount: Number(plan.amount),
      taxableAmount: Number(pending.details?.taxable_amount ?? plan.amount),
      taxRateBps: Number(pending.details?.tax_rate_bps ?? 0),
      taxAmount: Number(pending.details?.tax_amount ?? 0),
      grossAmount: Number(pending.details?.gross_amount ?? plan.amount),
      taxJurisdiction: String(pending.details?.tax_jurisdiction ?? "UNKNOWN"),
      quantity: pending.quantity,
      status: subscription.status,
      startAt: subscription.start_at,
      currentStart: subscription.current_start,
      currentEnd: subscription.current_end,
    },
  );
  return {
    completed: true,
    organization: {
      id: org.organization.id,
      name: org.organization.name,
      slug: org.organization.slug,
    },
  };
};

export const verifySignupCheckout = async ({
  signupId,
  paymentId,
  subscriptionId,
  signature,
}) => {
  if (
    !verifySubscriptionCheckoutSignature({
      paymentId,
      subscriptionId,
      signature,
    })
  ) {
    throw new ApiError(
      400,
      "Razorpay could not verify this payment authorization.",
    );
  }
  const [pending] = await sql`
    SELECT id, status, expires_at, razorpay_subscription_id
    FROM "PendingOrganizationSignups" WHERE id = ${signupId}::uuid
  `;
  if (!pending) {
    throw new ApiError(404, "Signup checkout was not found. Start signup again.");
  }
  if (pending.razorpay_subscription_id !== subscriptionId) {
    throw new ApiError(400, "The Razorpay subscription does not match this signup.");
  }
  if (pending.status === "completed") {
    await sql`
      UPDATE "OrganizationSubscriptions"
      SET razorpay_payment_id = COALESCE(razorpay_payment_id, ${paymentId}), updated_at = now()
      WHERE razorpay_subscription_id = ${subscriptionId}
    `;
    await sql`
      UPDATE "PendingOrganizationSignups"
      SET razorpay_payment_id = COALESCE(razorpay_payment_id, ${paymentId}), updated_at = now()
      WHERE id = ${pending.id}::uuid
    `;
    return { completed: true, organization: null };
  }

  let subscription = await fetchRazorpaySubscription(subscriptionId);
  const recoverableSignupFailure =
    pending.status === "failed" &&
    pending.razorpay_subscription_id === subscriptionId;
  // Expiry prevents a new checkout from being opened; it is not proof that a
  // provider authorization failed. Never cancel an authorized mandate here.
  if (
    subscription.id !== pending.razorpay_subscription_id ||
    subscription.notes?.visitmi_signup_id !== pending.id
  ) {
    throw new ApiError(400, "The Razorpay subscription does not match this signup.");
  }
  await sql`
    UPDATE "PendingOrganizationSignups"
    SET razorpay_payment_id = COALESCE(razorpay_payment_id, ${paymentId}), updated_at = now()
    WHERE id = ${pending.id}::uuid AND status IN ('pending', 'failed')
  `;
  if (isTerminalRazorpaySubscriptionStatus(subscription.status)) {
    let payment;
    try {
      payment = await fetchRazorpayPayment(paymentId);
    } catch {
      throw new ApiError(503, "Razorpay closed this subscription, but Visit MI could not confirm the payment outcome. Retry verification later; do not start another checkout yet.");
    }
    if (payment?.subscription_id && payment.subscription_id !== subscriptionId) {
      throw new ApiError(400, "The Razorpay payment does not match this subscription.");
    }
    logSafeError(
      "razorpay_signup_verification_terminal",
      new Error("Razorpay returned a terminal subscription during signup verification."),
      {
        operation: "signup_verification",
        providerState: `${subscription.status}_${payment.status}`,
      },
    );
    if (payment.status === "captured") {
      await sql`
        UPDATE "PendingOrganizationSignups"
        SET razorpay_payment_id = COALESCE(razorpay_payment_id, ${paymentId}), updated_at = now()
        WHERE id = ${pending.id}::uuid AND status = 'pending'
      `;
      throw new ApiError(409, "Razorpay reports that payment was captured, but the subscription is closed. Do not retry checkout to avoid a duplicate charge; contact support to reconcile it.");
    }
    if (!["authorized", "refunded", "failed"].includes(payment.status)) {
      await sql`
        UPDATE "PendingOrganizationSignups"
        SET razorpay_payment_id = COALESCE(razorpay_payment_id, ${paymentId}), updated_at = now()
        WHERE id = ${pending.id}::uuid AND status = 'pending'
      `;
      throw new ApiError(503, "Razorpay closed this subscription, but the payment outcome is not final yet. Visit MI will retry verification; do not start another checkout yet.");
    }
    if (["refunded", "failed"].includes(payment.status)) {
      await sql`
        UPDATE "PendingOrganizationSignups"
        SET status = 'failed', updated_at = now()
        WHERE id = ${pending.id}::uuid AND status IN ('pending', 'expired')
      `;
      return { completed: false, failed: true, reason: "Razorpay closed this subscription. No Visit MI account was created. You can start a new checkout." };
    }
    throw new ApiError(409, "Razorpay cancelled this subscription before activation. Your organization was not created. Check the payment status in Razorpay before starting another checkout.");
  }
  if (!["authenticated", "active"].includes(subscription.status)) {
    // Razorpay can invoke Checkout's success handler before its subscription
    // resource reflects the authorization. The signed callback is bound to
    // this payment and subscription; confirm the payment itself before
    // treating that brief status lag as an authenticated subscription.
    const payment = await fetchRazorpayPayment(paymentId).catch(() => null);
    if (payment?.subscription_id && payment.subscription_id !== subscriptionId) {
      throw new ApiError(400, "The Razorpay payment does not match this subscription.");
    }
    if (isRazorpaySignupAuthorizationConfirmed({
      subscriptionStatus: subscription.status,
      paymentStatus: payment?.status,
      checkoutSignatureVerified: true,
    })) {
      // Razorpay may omit subscription_id from a payment resource. The
      // verified Checkout signature already binds this payment ID to the
      // supplied subscription ID; reject only an explicit mismatch.
      subscription = { ...subscription, status: "authenticated" };
    } else if (pending.status !== "completed") {
      return { completed: false, processing: true };
    }
  }
  return finalizePendingSignup({ signupId, subscription, paymentId });
};

const finalizeOrganizationSubscriptionStart = async ({ startId, subscription, paymentId = null, authorizedAt = Date.now() }) => {
  let supersededSubscriptionId = null;
  const [pending] = await sql`
    SELECT id, organization_id, plan_id, currency, razorpay_subscription_id, status, expires_at
    FROM "PendingOrganizationSubscriptionStarts"
    WHERE id = ${startId}::uuid
  `;
  if (!pending) throw new ApiError(404, "Subscription checkout was not found.");
  if (pending.status === "completed") return { completed: true };
  if (pending.status !== "pending" || new Date(pending.expires_at).getTime() < authorizedAt) {
    throw new ApiError(410, "This subscription checkout expired. Start again from Billing.");
  }
  const [plan] = await sql`
    SELECT COALESCE(tax_mapping.razorpay_plan_id, mapping.razorpay_plan_id) AS razorpay_plan_id,
           mapping.amount, billing_plan.billing_interval, billing_plan.trial_days,
           pending.taxable_amount, pending.tax_rate_bps, pending.tax_amount, pending.gross_amount, pending.tax_jurisdiction
    FROM "Plans" billing_plan
    JOIN "RazorpayPlanCurrencyMappings" mapping
      ON mapping.plan_id = billing_plan.id AND mapping.currency = ${pending.currency}
    JOIN "PendingOrganizationSubscriptionStarts" pending ON pending.plan_id = billing_plan.id AND pending.id = ${pending.id}::uuid
    LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
      ON tax_mapping.plan_id = billing_plan.id AND tax_mapping.currency = pending.currency
      AND tax_mapping.tax_jurisdiction = COALESCE(pending.tax_jurisdiction, 'UNKNOWN')
      AND tax_mapping.tax_rate_bps = COALESCE(pending.tax_rate_bps, 0)
    WHERE billing_plan.id = ${pending.plan_id}::uuid AND billing_plan.is_active IS TRUE
  `;
  if (!plan?.razorpay_plan_id || subscription.id !== pending.razorpay_subscription_id ||
      subscription.notes?.visitmi_subscription_start_id !== pending.id ||
      subscription.plan_id !== plan.razorpay_plan_id ||
      !["authenticated", "active"].includes(subscription.status) ||
      Number(subscription.quantity ?? 1) !== 1) {
    throw new ApiError(409, "Razorpay has not authorized the assigned organization plan.");
  }

  await sql.begin(async (tx) => {
    const [claimed] = await tx`
      UPDATE "PendingOrganizationSubscriptionStarts"
      SET status = 'completed', razorpay_payment_id = ${paymentId}, updated_at = now()
      WHERE id = ${pending.id}::uuid AND status = 'pending'
      RETURNING id
    `;
    if (!claimed) return;

    // Prevent double-billing: Find and cancel any superseded active subscription
    const [previousActive] = await tx`
      SELECT id, razorpay_subscription_id FROM "OrganizationSubscriptions"
      WHERE organization_id = ${pending.organization_id}
        AND razorpay_subscription_id <> ${subscription.id}
        AND status IN ('authenticated', 'active', 'pending')
      ORDER BY created_at DESC LIMIT 1
    `;
    if (previousActive?.razorpay_subscription_id) {
      supersededSubscriptionId = previousActive.razorpay_subscription_id;
      await tx`
        UPDATE "OrganizationSubscriptions"
        SET status = 'cancelled', cancel_at_cycle_end = true, updated_at = now()
        WHERE id = ${previousActive.id}
      `;
    }

    await tx`
      INSERT INTO "OrganizationSubscriptions" (
        organization_id, plan_id, razorpay_plan_id, razorpay_subscription_id,
        razorpay_payment_id, quantity, status, start_at, current_start, current_end, currency,
        price, taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction
      ) VALUES (
        ${pending.organization_id}, ${pending.plan_id}, ${plan.razorpay_plan_id},
        ${subscription.id}, ${paymentId}, 1, ${subscription.status},
        ${subscription.start_at ? new Date(Number(subscription.start_at) * 1000) : null},
        ${subscription.current_start ? new Date(Number(subscription.current_start) * 1000) : null},
        ${subscription.current_end ? new Date(Number(subscription.current_end) * 1000) : null},
        ${pending.currency}, ${plan.amount}, ${plan.taxable_amount ?? plan.amount},
        ${plan.tax_rate_bps ?? 0}, ${plan.tax_amount ?? 0},
        ${plan.gross_amount ?? plan.amount}, ${plan.tax_jurisdiction ?? 'UNKNOWN'}
      )
    `;
    const startAtEpoch = Number(subscription.start_at ?? 0);
    const isFutureTrialStart =
      startAtEpoch > Math.floor(Date.now() / 1000) && !subscription.current_end;
    let startSubscriptionEndsOn = null;
    if (isFutureTrialStart) {
      const [calculatedEnd] = await tx`
        SELECT to_char(
          (to_timestamp(${startAtEpoch}) AT TIME ZONE 'Asia/Kolkata')::date - 1::int,
          'YYYY-MM-DD'
        ) AS access_end_date
      `;
      startSubscriptionEndsOn = calculatedEnd?.access_end_date ?? null;
    }
    await tx`
      UPDATE "Organizations" SET subscription_ends_on = ${startSubscriptionEndsOn}, plan_id = ${pending.plan_id}
      WHERE id = ${pending.organization_id}
    `;
  });

  if (supersededSubscriptionId) {
    try {
      await cancelRazorpaySubscription(supersededSubscriptionId, { atCycleEnd: false, operation: "cancel_superseded_subscription" });
    } catch (err) {
      logSafeError("cancel_superseded_subscription_failed", err, { previousSubscriptionId: supersededSubscriptionId });
    }
  }

  return { completed: true };
};

export const startOrganizationSubscription = async (organizationId, requestedPlanId = null, requestedCurrency = null) => {
  const [org] = await sql`
    SELECT o.id, o.name, o.country, o.plan_id AS current_plan_id,
           to_char(o.subscription_ends_on, 'YYYY-MM-DD') AS subscription_ends_on,
           (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on > CURRENT_DATE) AS is_trial_active,
           COALESCE((
             SELECT os.currency FROM "OrganizationSubscriptions" os
             WHERE os.organization_id = o.id
             ORDER BY os.created_at DESC LIMIT 1
           ), 'INR') AS current_currency,
           u.first_name, u.last_name, u.email AS admin_email, u.phone AS admin_phone
    FROM "Organizations" o
    LEFT JOIN "Users" u ON u.id = o.org_admin_id
    WHERE o.id = ${organizationId}
  `;
  if (!org) throw new ApiError(404, "Organization or assigned plan was not found.");
  const selectedPlanId = requestedPlanId || org.current_plan_id;
  if (!selectedPlanId) throw new ApiError(409, "Assign an active package before starting a subscription.");
  const [plan] = await sql`
    SELECT id, name, type, price, billing_interval, trial_days, razorpay_plan_id, is_public, description,
           no_of_users, no_of_admins, no_of_branches, features
    FROM "Plans" WHERE id = ${selectedPlanId}::uuid AND is_active IS TRUE
  `;
  if (!plan) throw new ApiError(404, "The selected package is no longer available.");
  const isAssignedPackage = plan.id === org.current_plan_id;
  const canStartPackage = isAssignedPackage || (plan.is_public && ["basic", "business", "enterprise"].includes(String(plan.type).toLowerCase()));
  if (!canStartPackage) {
    throw new ApiError(400, "Choose an available Basic, Business, or Enterprise plan. Private enterprise packages require a custom quote.");
  }

  // Generic Pre-Flight Quota Guardrail: compare current active usage against targetPlan limits
  const [currentUsage] = await sql`
    SELECT
      COUNT(DISTINCT u.id) FILTER (
        WHERE u.role IN ('user', 'employee', 'receptionist') AND u.is_active IS TRUE
      )::INT AS active_users,
      COUNT(DISTINCT u.id) FILTER (
        WHERE u.is_active IS TRUE AND u.role = 'admin'
      )::INT AS active_admins,
      COUNT(DISTINCT b.id) FILTER (WHERE b.is_active IS TRUE)::INT AS active_branches
    FROM "Organizations" o
    LEFT JOIN "Users" u ON u.organization_id = o.id
    LEFT JOIN "Branches" b ON b.organization_id = o.id
    WHERE o.id = ${organizationId}
    GROUP BY o.id
  `;

  const violations = [];
  if (plan.no_of_users != null && (currentUsage?.active_users ?? 0) > plan.no_of_users) {
    violations.push({
      resource: "users",
      label: "staff accounts",
      current: currentUsage.active_users,
      limit: plan.no_of_users,
    });
  }
  if (plan.no_of_admins != null && (currentUsage?.active_admins ?? 0) > plan.no_of_admins) {
    violations.push({
      resource: "admins",
      label: "admin accounts",
      current: currentUsage.active_admins,
      limit: plan.no_of_admins,
    });
  }
  if (plan.no_of_branches != null && (currentUsage?.active_branches ?? 0) > plan.no_of_branches) {
    violations.push({
      resource: "branches",
      label: "branches",
      current: currentUsage.active_branches,
      limit: plan.no_of_branches,
    });
  }

  if (violations.length > 0) {
    throw new ApiError(400, "Organization usage exceeds target plan limits", [], "", violations);
  }
  const subscriptionCurrency = String(requestedCurrency ?? org.current_currency ?? "INR").trim().toUpperCase();
  if (!["INR", "EUR", "USD", "JPY", "GBP"].includes(subscriptionCurrency)) {
    throw new ApiError(400, "Choose a supported billing currency.");
  }
  const tier = `${String(plan.type).toLowerCase()}_${plan.billing_interval === "year" ? "yearly" : "monthly"}`;
  const currencyPlan = await getCurrencyPlan({ plan, tier, currency: subscriptionCurrency });
  const taxPlan = await getTaxCurrencyPlan({ plan, tier, currency: subscriptionCurrency, country: org.country, basePlan: currencyPlan });

  const [activeSubscription] = await sql`
    SELECT os.id FROM "OrganizationSubscriptions" os
    JOIN "Organizations" o ON o.id = os.organization_id
    WHERE os.organization_id = ${organizationId}
      AND (
        (
          os.status IN ('authenticated', 'active', 'pending', 'halted')
          AND (
            os.current_end >= now()
            OR (os.current_end IS NULL AND (o.subscription_ends_on IS NULL OR o.subscription_ends_on >= CURRENT_DATE))
          )
        )
        OR (
          os.status IN ('cancelled', 'completed', 'expired')
          AND (
            os.current_end >= now()
            OR (os.current_end IS NULL AND o.subscription_ends_on >= CURRENT_DATE)
          )
        )
      )
    ORDER BY
      (os.plan_id = o.plan_id) DESC,
      (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
      (COALESCE(os.start_at, os.created_at) <= now()) DESC,
      os.created_at DESC
    LIMIT 1
  `;
  // Prevent duplicate subscription if already on this exact plan; allow if switching plans or intervals
  if (activeSubscription && (!requestedPlanId || String(requestedPlanId) === String(org.current_plan_id))) {
    throw new ApiError(409, "Your current subscription for this plan is already active. Choose a different plan or billing interval to switch.");
  }

  const [pending] = await sql`
    SELECT id, plan_id, currency, razorpay_subscription_id, expires_at FROM "PendingOrganizationSubscriptionStarts"
    WHERE organization_id = ${organizationId} AND status = 'pending' AND expires_at > now()
    ORDER BY created_at DESC LIMIT 1
  `;
  let checkoutSubscription = null;
  let startId = pending?.id;
  let reusePendingCheckout = false;
  if (pending) {
    let pendingSubscription = null;
    if (pending.razorpay_subscription_id) {
      pendingSubscription = await fetchRazorpaySubscription(pending.razorpay_subscription_id);
      if (pending.plan_id === plan.id && pending.currency === subscriptionCurrency && pendingSubscription.status === "created") {
        checkoutSubscription = pendingSubscription;
        reusePendingCheckout = true;
      }
      if (!reusePendingCheckout) {
      const hasStartedBilling = Boolean(
        pendingSubscription.current_start ||
        pendingSubscription.current_end ||
        pendingSubscription.status === "active",
      );
      if (
        ["authenticated", "active"].includes(pendingSubscription.status) &&
        (pending.plan_id === plan.id || hasStartedBilling)
      ) {
        await finalizeOrganizationSubscriptionStart({
          startId: pending.id,
          subscription: pendingSubscription,
          paymentId: null,
        });
        throw new ApiError(409, "The previous subscription has already been authorized. Refresh Billing to see its status before starting another plan.");
      }
      if (!["cancelled", "completed", "expired"].includes(pendingSubscription.status)) {
        await cancelRazorpaySubscription(pending.razorpay_subscription_id, { atCycleEnd: false });
      }
      }
    }
    if (!reusePendingCheckout) {
      await sql`
        UPDATE "PendingOrganizationSubscriptionStarts"
        SET status = 'expired', updated_at = now()
        WHERE id = ${pending.id}::uuid AND status = 'pending'
      `;
      startId = null;
    }
  }
  const razorpayPlanId = taxPlan.razorpayPlanId;
  if (!reusePendingCheckout) {
    const [created] = await sql`
      INSERT INTO "PendingOrganizationSubscriptionStarts" (organization_id, plan_id, currency, taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction)
      VALUES (${organizationId}, ${plan.id}, ${subscriptionCurrency}, ${taxPlan.taxableAmount}, ${taxPlan.taxRateBps}, ${taxPlan.taxAmount}, ${taxPlan.grossAmount}, ${taxPlan.taxJurisdiction}) RETURNING id
    `;
    startId = created.id;
    try {
      // When an organization starts or upgrades to a paid subscription from a trial,
      // charge the full recurring price immediately and start the paid billing cycle today.
      const startAtEpoch = undefined;

      checkoutSubscription = await createRazorpaySubscription({
        planId: razorpayPlanId,
        quantity: 1,
        trialDays: 0,
        startAtEpoch,
        billingInterval: plan.billing_interval,
        expiresInSeconds: 30 * 60,
        notes: { visitmi_subscription_start_id: startId },
      });
      await sql`
        UPDATE "PendingOrganizationSubscriptionStarts"
        SET razorpay_subscription_id = ${checkoutSubscription.id}, updated_at = now()
        WHERE id = ${startId}::uuid
      `;
    } catch (error) {
      await sql`UPDATE "PendingOrganizationSubscriptionStarts" SET status = 'failed', updated_at = now() WHERE id = ${startId}::uuid`;
      throw error;
    }
  }
  return {
    start_id: startId,
    subscription_id: checkoutSubscription.id,
    key_id: getRazorpayKeyId(),
    plan_id: plan.id,
    plan_name: plan.name,
    price: currencyPlan.amount,
    taxable_amount: taxPlan.taxableAmount,
    tax_rate_bps: taxPlan.taxRateBps,
    tax_amount: taxPlan.taxAmount,
    gross_amount: taxPlan.grossAmount,
    tax_jurisdiction: taxPlan.taxJurisdiction,
    currency: subscriptionCurrency,
    billing_interval: plan.billing_interval,
    trial_days: 0,
    prefill: {
      name: [org.first_name, org.last_name].filter(Boolean).join(" "),
      email: org.admin_email,
      contact: org.admin_phone,
    },
  };
};

export const verifyOrganizationSubscriptionStart = async ({ organizationId, startId, paymentId, subscriptionId, signature }) => {
  const [pending] = await sql`
    SELECT id, razorpay_subscription_id, status, expires_at
    FROM "PendingOrganizationSubscriptionStarts"
    WHERE id = ${startId}::uuid AND organization_id = ${organizationId}
  `;
  if (!pending) throw new ApiError(404, "Subscription checkout was not found.");
  if (pending.status === "completed") return { completed: true };
  if (pending.razorpay_subscription_id !== subscriptionId ||
      !verifySubscriptionCheckoutSignature({ paymentId, subscriptionId, signature })) {
    throw new ApiError(400, "Razorpay could not verify this subscription authorization.");
  }
  const subscription = await fetchRazorpaySubscription(subscriptionId);
  if (pending.status !== "pending" || new Date(pending.expires_at).getTime() < Date.now()) {
    if (subscription.notes?.visitmi_subscription_start_id === pending.id) {
      await cancelStaleAuthorizedSubscription({ subscription, paymentId, operation: "expired_organization_start" });
    }
    await sql`
      UPDATE "PendingOrganizationSubscriptionStarts"
      SET status = CASE WHEN status = 'pending' THEN 'expired' ELSE status END,
          updated_at = now()
      WHERE id = ${startId}::uuid
    `;
    throw new ApiError(410, "This subscription checkout expired. Start again from Billing.");
  }
  return finalizeOrganizationSubscriptionStart({ startId, subscription, paymentId });
};

export const cancelOrganizationSubscription = async (organizationId) => {
  const [record] = await sql`
    SELECT os.razorpay_subscription_id, os.status, os.cancel_at_cycle_end,
           os.start_at, os.current_end, p.trial_days,
           o.subscription_ends_on AS local_access_ends_on,
           (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE) AS local_access_ended
    FROM "OrganizationSubscriptions" os
    JOIN "Plans" p ON p.id = os.plan_id
    JOIN "Organizations" o ON o.id = os.organization_id
    WHERE os.organization_id = ${organizationId}
    ORDER BY
      (os.plan_id = o.plan_id) DESC,
      (os.cancel_at_cycle_end = false) DESC,
      (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
      (COALESCE(os.start_at, os.created_at) <= now()) DESC,
      os.created_at DESC
    LIMIT 1
  `;
  if (!record) throw new ApiError(404, "No online subscription is linked to this organization.");
  if (
    record.local_access_ended &&
    (!record.current_end || new Date(record.current_end).getTime() < Date.now())
  ) {
    throw new ApiError(409, "This subscription has already ended.");
  }
  const current = await fetchRazorpaySubscription(record.razorpay_subscription_id);
  if (["cancelled", "completed", "expired"].includes(current.status ?? record.status)) {
    throw new ApiError(409, "This subscription has already ended.");
  }
  if (current.cancel_at_cycle_end ?? record.cancel_at_cycle_end) {
    await sql`
      UPDATE "OrganizationSubscriptions"
      SET cancel_at_cycle_end = true, status = ${current.status ?? record.status}, updated_at = now()
      WHERE razorpay_subscription_id = ${record.razorpay_subscription_id}
    `;
    return { cancel_at_cycle_end: true, status: current.status ?? record.status, already_scheduled: true };
  }

  // Razorpay cannot schedule cycle-end cancellation until the first billing
  // cycle has begun. Cancel future-start authorizations immediately so they
  // cannot renew, while preserving VisitMI access through its already-paid
  // period (or the free-trial end date).
  const trialStartAt = Number(
    current.start_at ?? (record.start_at ? Math.floor(new Date(record.start_at).getTime() / 1000) : 0),
  );
  const isUnstartedFutureSubscription =
    ["authenticated", "active"].includes(String(current.status ?? "").toLowerCase()) &&
    !current.current_start &&
    !current.current_end &&
    trialStartAt > Math.floor(Date.now() / 1000);

  if (isUnstartedFutureSubscription) {
    const isTrial = Number(record.trial_days ?? 0) > 0;
    const trialAccessEnd = isTrial ? new Date((trialStartAt - 24 * 60 * 60) * 1000) : null;
    const cancelled = await cancelRazorpaySubscription(record.razorpay_subscription_id, { atCycleEnd: false });
    await sql.begin(async (tx) => {
      await tx`
        UPDATE "OrganizationSubscriptions"
        SET status = ${cancelled.status ?? "cancelled"},
            cancel_at_cycle_end = true,
            current_end = COALESCE(${trialAccessEnd}, current_end),
            updated_at = now()
        WHERE razorpay_subscription_id = ${record.razorpay_subscription_id}
      `;
      if (isTrial) {
        await tx`
          UPDATE "Organizations"
          SET subscription_ends_on =
            (to_timestamp(${trialStartAt}) AT TIME ZONE 'Asia/Kolkata')::date - 1
          WHERE id = ${organizationId}
        `;
      } else if (!record.local_access_ends_on) {
        await tx`
          UPDATE "Organizations"
          SET subscription_ends_on = (to_timestamp(${trialStartAt}) AT TIME ZONE 'Asia/Kolkata')::date
          WHERE id = ${organizationId}
        `;
      }
    });
    return {
      cancel_at_cycle_end: true,
      status: cancelled.status ?? "cancelled",
      current_end: trialAccessEnd ?? record.local_access_ends_on ?? null,
      trial_cancelled: isTrial,
    };
  }

  const subscription = await cancelRazorpaySubscriptionAtCycleEnd(record.razorpay_subscription_id);
  await sql`
    UPDATE "OrganizationSubscriptions"
    SET cancel_at_cycle_end = true,
        updated_at = now()
    WHERE razorpay_subscription_id = ${record.razorpay_subscription_id}
  `;
  return {
    cancel_at_cycle_end: true,
    status: subscription.status ?? record.status,
    current_end: subscription.current_end ?? null,
  };
};

const completeRestoredSubscriptionRenewal = async ({ organizationId, renewalId, paymentId = null }) => {
  return sql.begin(async (tx) => {
    const [renewal] = await tx`
      SELECT * FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${renewalId}::uuid AND organization_id = ${organizationId}
      FOR UPDATE
    `;
    if (!renewal) throw new ApiError(404, "Renewal checkout was not found. Start again from Billing.");
    if (!renewal.restores_renewal_id) throw new ApiError(409, "This checkout does not restore a scheduled plan change.");
    if (renewal.status === "completed") {
      const [completedPlan] = await tx`SELECT name FROM "Plans" WHERE id = ${renewal.plan_id}::uuid`;
      return { completed: true, restored_scheduled_plan_change: true, renewal_id: renewal.id, plan_name: completedPlan?.name ?? "Current plan" };
    }
    if (renewal.status !== "pending") throw new ApiError(410, "This restoration checkout has expired. Start again from Billing.");

    const [scheduled] = await tx`
      SELECT change.id, change.status, change.start_at, change.source_subscription_id,
             change.razorpay_subscription_id, change.razorpay_payment_id, change.plan_id AS target_plan_id,
             source.plan_id AS source_plan_id, source.quantity, source.currency,
             source.cancel_at_cycle_end, source.current_start AS source_current_start,
             source.current_end AS source_current_end
      FROM "PendingOrganizationSubscriptionRenewals" change
      JOIN "OrganizationSubscriptions" source
        ON source.organization_id = change.organization_id
       AND source.razorpay_subscription_id = change.source_subscription_id
      WHERE change.id = ${renewal.restores_renewal_id}::uuid
        AND change.organization_id = ${organizationId}
      FOR UPDATE OF change
    `;
    if (!scheduled || scheduled.status !== "completed" ||
        scheduled.source_subscription_id !== renewal.source_subscription_id ||
        String(scheduled.source_plan_id) !== String(renewal.plan_id)) {
      throw new ApiError(409, "The scheduled plan change no longer matches this renewal. Refresh Billing.");
    }

    const replacement = await fetchRazorpaySubscription(renewal.razorpay_subscription_id);
    if (replacement.notes?.visitmi_renewal_id !== renewal.id ||
        replacement.notes?.visitmi_upgrade_mode ||
        !["authenticated", "active"].includes(replacement.status) ||
        Number(replacement.quantity ?? 1) !== Number(renewal.quantity)) {
      throw new ApiError(409, "Razorpay has not confirmed the current-plan renewal authorization yet.");
    }
    const [plan] = await tx`
      SELECT plan.name, plan.billing_interval,
             COALESCE(tax_mapping.razorpay_plan_id, currency_mapping.razorpay_plan_id, plan.razorpay_plan_id) AS razorpay_plan_id,
             COALESCE(currency_mapping.amount, tax_mapping.taxable_amount, plan.price) AS price
      FROM "Plans" plan
      LEFT JOIN "RazorpayPlanCurrencyMappings" currency_mapping
        ON currency_mapping.plan_id = plan.id AND currency_mapping.currency = ${renewal.currency ?? "INR"}
      LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
        ON tax_mapping.plan_id = plan.id AND tax_mapping.currency = ${renewal.currency ?? "INR"}
       AND tax_mapping.tax_jurisdiction = COALESCE(${renewal.tax_jurisdiction}, 'UNKNOWN')
       AND tax_mapping.tax_rate_bps = COALESCE(${renewal.tax_rate_bps}, 0)
      WHERE plan.id = ${renewal.plan_id}::uuid
    `;
    if (!plan?.razorpay_plan_id || replacement.plan_id !== plan.razorpay_plan_id) {
      throw new ApiError(409, "The authorized renewal does not match the current plan.");
    }

    if (!scheduled.razorpay_subscription_id) {
      throw new ApiError(409, "The scheduled replacement subscription could not be verified. Contact support.");
    }
    const scheduledReplacement = await fetchRazorpaySubscription(scheduled.razorpay_subscription_id);
    if (scheduledReplacement.notes?.visitmi_renewal_id !== scheduled.id ||
        scheduledReplacement.notes?.visitmi_upgrade_mode !== "renewal") {
      throw new ApiError(409, "The scheduled upgrade could not be verified with Razorpay. Contact support.");
    }

    const effectiveAt = Math.floor(new Date(scheduled.start_at).getTime() / 1000);
    // Keep the source ending at the existing boundary. First confirm a
    // replacement for the current plan, then remove the upgrade replacement.
    try {
      await scheduleSourceSubscriptionEnd(organizationId, scheduled.source_subscription_id, effectiveAt);
    } catch (error) {
      // If the source cannot be confirmed to end, tear down both replacement
      // mandates and keep the original subscription as the only possible
      // renewal. This avoids leaving two future charges after a failed restore.
      await cancelStaleAuthorizedSubscription({
        subscription: replacement,
        paymentId,
        operation: "restore_current_plan_source_cancel_failed",
      });
      await cancelStaleAuthorizedSubscription({
        subscription: scheduledReplacement,
        paymentId: scheduled.razorpay_payment_id,
        operation: "restore_cancel_upgrade_source_cancel_failed",
      });
      await tx`
        UPDATE "PendingOrganizationSubscriptionRenewals"
        SET status = 'cancelled', updated_at = now()
        WHERE id = ${scheduled.id}::uuid AND status = 'completed'
      `;
      await tx`
        UPDATE "PendingOrganizationSubscriptionRenewals"
        SET status = 'failed', updated_at = now()
        WHERE id = ${renewal.id}::uuid AND status = 'pending'
      `;
      throw error;
    }
    if (!["cancelled", "completed", "expired"].includes(String(scheduledReplacement.status).toLowerCase())) {
      try {
        await cancelRazorpaySubscription(scheduled.razorpay_subscription_id, {
          atCycleEnd: false,
          operation: "restore_current_plan_cancel_scheduled_upgrade",
        });
      } catch (error) {
        const latest = await fetchRazorpaySubscription(scheduled.razorpay_subscription_id).catch(() => null);
        if (!latest || !["cancelled", "completed", "expired"].includes(String(latest.status).toLowerCase())) throw error;
      }
    }
    const cancelledReplacement = await fetchRazorpaySubscription(scheduled.razorpay_subscription_id);
    if (!["cancelled", "completed", "expired"].includes(String(cancelledReplacement.status).toLowerCase())) {
      throw new ApiError(502, "Razorpay has not confirmed cancellation of the scheduled upgrade. Retry from Billing.");
    }

    await tx`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'cancelled', updated_at = now()
      WHERE id = ${scheduled.id}::uuid AND organization_id = ${organizationId} AND status = 'completed'
    `;
    await tx`
      INSERT INTO "OrganizationSubscriptions" (
        organization_id, plan_id, razorpay_plan_id, razorpay_subscription_id,
        razorpay_payment_id, quantity, status, start_at, current_start, current_end, currency,
        price, taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction,
        cancel_at_cycle_end
      ) VALUES (
        ${organizationId}, ${renewal.plan_id}, ${plan.razorpay_plan_id}, ${replacement.id},
        ${paymentId ?? renewal.razorpay_payment_id}, ${renewal.quantity}, ${replacement.status},
        ${new Date(Number(replacement.start_at ?? Math.floor(new Date(renewal.start_at).getTime() / 1000)) * 1000)},
        ${replacement.current_start ? new Date(Number(replacement.current_start) * 1000) : scheduled.source_current_start},
        ${replacement.current_end ? new Date(Number(replacement.current_end) * 1000) : scheduled.source_current_end},
        ${renewal.currency ?? "INR"}, ${plan.price}, ${renewal.taxable_amount}, ${renewal.tax_rate_bps},
        ${renewal.tax_amount}, ${renewal.gross_amount}, ${renewal.tax_jurisdiction ?? "UNKNOWN"}, false
      ) ON CONFLICT (razorpay_subscription_id) DO NOTHING
    `;
    const startAt = Number(replacement.start_at ?? Math.floor(new Date(renewal.start_at).getTime() / 1000));
    const retainTrialDate = startAt > Math.floor(Date.now() / 1000) && !replacement.current_end;
    await tx`
      UPDATE "Organizations"
      SET plan_id = ${renewal.plan_id},
          subscription_ends_on = CASE WHEN ${retainTrialDate}
            THEN (to_timestamp(${startAt}) AT TIME ZONE 'Asia/Kolkata')::date - 1
            ELSE NULL END
      WHERE id = ${organizationId}
    `;
    await tx`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'completed', razorpay_payment_id = COALESCE(${paymentId}, razorpay_payment_id), updated_at = now()
      WHERE id = ${renewal.id}::uuid AND status = 'pending'
    `;
    return {
      completed: true,
      restored_scheduled_plan_change: true,
      renewal_id: renewal.id,
      plan_name: plan.name,
      current_plan_name: plan.name,
      effective_at: effectiveAt,
    };
  });
};

export const startOrganizationSubscriptionRenewal = async (organizationId, { restoreScheduledPlanChangeId = null } = {}) => {
  const [record] = await sql`
    SELECT os.id AS source_row_id, os.razorpay_subscription_id,
           os.status AS local_status, os.cancel_at_cycle_end,
           os.start_at AS local_start_at, os.current_end AS local_current_end,
           os.quantity, os.plan_id, os.currency, p.name AS plan_name, p.type AS plan_type, p.price AS plan_price,
           p.razorpay_plan_id AS catalog_razorpay_plan_id,
           os.razorpay_plan_id AS subscription_razorpay_plan_id,
           currency_mapping.amount AS currency_plan_price,
           currency_mapping.razorpay_plan_id AS currency_razorpay_plan_id,
           p.billing_interval, p.trial_days,
           o.subscription_ends_on AS local_access_ends_on,
           (o.subscription_ends_on >= CURRENT_DATE) AS has_local_access_remaining,
           o.name AS organization_name, o.country AS billing_country, u.first_name, u.last_name,
           u.email AS admin_email, u.phone AS admin_phone
    FROM "OrganizationSubscriptions" os
    JOIN "Plans" p ON p.id = os.plan_id
    LEFT JOIN "RazorpayPlanCurrencyMappings" currency_mapping
      ON currency_mapping.plan_id = p.id AND currency_mapping.currency = os.currency
    JOIN "Organizations" o ON o.id = os.organization_id
    LEFT JOIN "Users" u ON u.id = o.org_admin_id
    WHERE os.organization_id = ${organizationId}
    ORDER BY
      (os.plan_id = o.plan_id) DESC,
      (os.cancel_at_cycle_end = false) DESC,
      (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
      (COALESCE(os.start_at, os.created_at) <= now()) DESC,
      os.created_at DESC
    LIMIT 1
  `;
  if (!record) throw new ApiError(404, "No online subscription is linked to this organization.");

  const current = await fetchRazorpaySubscription(record.razorpay_subscription_id);
  const isScheduledToEnd = Boolean(current.cancel_at_cycle_end || record.cancel_at_cycle_end);
  const [scheduledPlanChange] = await sql`
    SELECT id, start_at
    FROM "PendingOrganizationSubscriptionRenewals"
    WHERE organization_id = ${organizationId}
      AND source_subscription_id = ${record.razorpay_subscription_id}
      AND status = 'completed'
      AND start_at > now()
      AND plan_id <> ${record.plan_id}::uuid
    ORDER BY created_at DESC
    LIMIT 1
  `;
  if (restoreScheduledPlanChangeId) {
    const [existingRestoration] = await sql`
      SELECT id, status FROM "PendingOrganizationSubscriptionRenewals"
      WHERE organization_id = ${organizationId}
        AND restores_renewal_id = ${restoreScheduledPlanChangeId}::uuid
        AND status = 'completed'
      ORDER BY updated_at DESC LIMIT 1
    `;
    if (existingRestoration) {
      return {
        completed: true,
        already_authorized: true,
        restored_scheduled_plan_change: true,
        renewal_id: existingRestoration.id,
        plan_name: record.plan_name,
      };
    }
    if (!scheduledPlanChange || scheduledPlanChange.id !== restoreScheduledPlanChangeId) {
      throw new ApiError(404, "The scheduled plan change could not be found. Refresh Billing.");
    }
  } else if (scheduledPlanChange) {
    throw new ApiError(409, "A plan change is already scheduled for your next billing date. You do not need to renew the current plan separately.");
  }
  if (!isScheduledToEnd && !restoreScheduledPlanChangeId) {
    throw new ApiError(409, "This subscription is not scheduled to end. It will continue renewing as usual.");
  }

  const now = Math.floor(Date.now() / 1000);
  const savedStartAt = record.local_start_at
    ? Math.floor(new Date(record.local_start_at).getTime() / 1000)
    : 0;
  const providerStartAt = Number(current.start_at ?? 0);
  const isCancelledSubscriptionWithAccessRemaining =
    ["cancelled", "authenticated"].includes(current.status) &&
    !current.current_start &&
    !current.current_end &&
    Math.max(providerStartAt, savedStartAt) > now &&
    (Number(record.trial_days ?? 0) > 0 || record.has_local_access_remaining);
  const nextBillingAt = isCancelledSubscriptionWithAccessRemaining
    ? Math.max(providerStartAt, savedStartAt)
    : Number(current.current_end ?? (record.local_current_end
      ? Math.floor(new Date(record.local_current_end).getTime() / 1000)
      : 0));
  if (!Number.isFinite(nextBillingAt) || nextBillingAt <= now) {
    throw new ApiError(409, "This subscription period has ended. Contact support to restart your plan.");
  }
  const renewalBasePrice = Number(record.currency_plan_price ?? record.plan_price ?? 0);
  const renewalBasePlanId = record.currency_razorpay_plan_id ?? record.catalog_razorpay_plan_id;
  const basePlanForRenewal = renewalBasePlanId && renewalBasePrice > 0
    ? { amount: renewalBasePrice, razorpayPlanId: renewalBasePlanId }
    : null;
  if (!basePlanForRenewal) {
    throw new ApiError(409, "This plan cannot be renewed online. Contact platform support.");
  }
  const taxedPlanForRenewal = await getTaxCurrencyPlan({
    plan: { id: record.plan_id, name: record.plan_name, type: record.plan_type ?? "basic", billing_interval: record.billing_interval, description: null },
    tier: `${String(record.plan_type ?? "basic").toLowerCase()}_${record.billing_interval === "year" ? "yearly" : "monthly"}`,
    currency: record.currency ?? "INR", country: record.billing_country, basePlan: basePlanForRenewal,
  });
  const razorpayPlanId = taxedPlanForRenewal.razorpayPlanId;
  if (record.currency === "INR" && !record.catalog_razorpay_plan_id && record.subscription_razorpay_plan_id) {
    await sql`
      UPDATE "Plans"
      SET razorpay_plan_id = ${record.subscription_razorpay_plan_id}
      WHERE id = ${record.plan_id}::uuid AND razorpay_plan_id IS NULL
    `;
  }

  const [openRenewal] = await sql`
    SELECT id, source_subscription_id, plan_id, quantity, start_at, restores_renewal_id,
           taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction,
           razorpay_subscription_id, razorpay_payment_id, status, expires_at
    FROM "PendingOrganizationSubscriptionRenewals"
    WHERE organization_id = ${organizationId} AND status = 'pending'
    ORDER BY created_at DESC
    LIMIT 1
  `;
  if (openRenewal) {
    const isSameRenewal = openRenewal.source_subscription_id === record.razorpay_subscription_id &&
      String(openRenewal.plan_id) === String(record.plan_id) &&
      String(openRenewal.restores_renewal_id ?? "") === String(restoreScheduledPlanChangeId ?? "") &&
      Number(openRenewal.gross_amount) === taxedPlanForRenewal.grossAmount &&
      Number(openRenewal.tax_rate_bps) === taxedPlanForRenewal.taxRateBps &&
      openRenewal.tax_jurisdiction === taxedPlanForRenewal.taxJurisdiction;
    if (!isSameRenewal) {
      throw new ApiError(409, "Another subscription or plan change checkout is already being processed. Refresh Billing before starting renewal.");
    }
    const expiresAt = new Date(openRenewal.expires_at).getTime();
    let pendingSubscription = null;
    if (openRenewal.razorpay_subscription_id) {
      pendingSubscription = await fetchRazorpaySubscription(openRenewal.razorpay_subscription_id)
        .catch(() => null);
      if (!pendingSubscription) {
        throw new ApiError(502, "Could not confirm the existing Razorpay renewal checkout. Refresh Billing and try again shortly.");
      }
    }
    if (expiresAt > Date.now()) {
      if (pendingSubscription?.status === "created") {
        return {
          renewal_id: openRenewal.id,
          subscription_id: pendingSubscription.id,
          key_id: getRazorpayKeyId(),
          plan_name: record.plan_name,
          organization_name: record.organization_name,
          currency: record.currency ?? "INR",
          price: Number(record.currency_plan_price ?? record.plan_price ?? 0),
          taxable_amount: Number(openRenewal.taxable_amount), tax_rate_bps: Number(openRenewal.tax_rate_bps),
          tax_amount: Number(openRenewal.tax_amount), gross_amount: Number(openRenewal.gross_amount),
          quantity: 1,
          start_at: nextBillingAt,
          prefill: {
            name: [record.first_name, record.last_name].filter(Boolean).join(" "),
            email: record.admin_email,
            contact: record.admin_phone,
          },
        };
      }
      if (["authenticated", "active"].includes(pendingSubscription?.status)) {
        if (pendingSubscription.notes?.visitmi_renewal_id !== openRenewal.id ||
            pendingSubscription.notes?.visitmi_upgrade_mode ||
            pendingSubscription.plan_id !== taxedPlanForRenewal.razorpayPlanId ||
            Number(pendingSubscription.quantity ?? 1) !== Number(openRenewal.quantity ?? 1)) {
          throw new ApiError(409, "Razorpay has authorized a different subscription checkout. Contact support before retrying.");
        }

        if (openRenewal.restores_renewal_id) {
          return completeRestoredSubscriptionRenewal({
            organizationId,
            renewalId: openRenewal.id,
            paymentId: openRenewal.razorpay_payment_id,
          });
        }

        await sql.begin(async (tx) => {
          const [claimed] = await tx`
            UPDATE "PendingOrganizationSubscriptionRenewals"
            SET status = 'completed',
                razorpay_payment_id = COALESCE(razorpay_payment_id, ${openRenewal.razorpay_payment_id}),
                updated_at = now()
            WHERE id = ${openRenewal.id}::uuid AND status = 'pending'
            RETURNING id
          `;
          if (!claimed) return;
          if (openRenewal.source_subscription_id) {
            await tx`
              UPDATE "OrganizationSubscriptions"
              SET cancel_at_cycle_end = false, updated_at = now()
              WHERE organization_id = ${organizationId}
                AND razorpay_subscription_id = ${openRenewal.source_subscription_id}
            `;
          }
          await tx`
            INSERT INTO "OrganizationSubscriptions" (
              organization_id, plan_id, razorpay_plan_id, razorpay_subscription_id,
              razorpay_payment_id, quantity, status, start_at, current_start, current_end, currency,
              price, taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction
            ) VALUES (
              ${organizationId}, ${record.plan_id}, ${taxedPlanForRenewal.razorpayPlanId},
              ${pendingSubscription.id}, ${openRenewal.razorpay_payment_id}, ${openRenewal.quantity},
              ${pendingSubscription.status},
              ${new Date(Number(pendingSubscription.start_at ?? Math.floor(new Date(openRenewal.start_at).getTime() / 1000)) * 1000)},
              ${pendingSubscription.current_start ? new Date(Number(pendingSubscription.current_start) * 1000) : null},
              ${pendingSubscription.current_end ? new Date(Number(pendingSubscription.current_end) * 1000) : null},
              ${record.currency ?? "INR"}, ${record.currency_plan_price ?? record.plan_price},
              ${openRenewal.taxable_amount}, ${openRenewal.tax_rate_bps}, ${openRenewal.tax_amount},
              ${openRenewal.gross_amount}, ${openRenewal.tax_jurisdiction ?? "UNKNOWN"}
            ) ON CONFLICT (razorpay_subscription_id) DO NOTHING
          `;
          await tx`
            UPDATE "Organizations"
            SET plan_id = ${record.plan_id}, subscription_ends_on = NULL
            WHERE id = ${organizationId}
          `;
        });
        return {
          completed: true,
          already_authorized: true,
          renewal_id: openRenewal.id,
          plan_name: record.plan_name,
        };
      }
      if (!pendingSubscription) {
        throw new ApiError(409, "The renewal checkout is still being prepared. Refresh Billing and try again shortly.");
      }
    } else if (["authenticated", "active"].includes(pendingSubscription?.status)) {
      throw new ApiError(409, "Razorpay authorized the earlier renewal and Visit MI is reconciling it. Refresh Billing or contact support before retrying.");
    } else if (pendingSubscription && !["cancelled", "completed", "expired"].includes(pendingSubscription.status)) {
      await cancelRazorpaySubscription(openRenewal.razorpay_subscription_id, { atCycleEnd: false });
    }
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'expired', updated_at = now()
      WHERE id = ${openRenewal.id}::uuid AND status = 'pending'
    `;
  }
  const [renewal] = await sql`
    INSERT INTO "PendingOrganizationSubscriptionRenewals" (
      organization_id, source_subscription_id, plan_id, quantity, start_at, currency,
      taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction, restores_renewal_id
    ) VALUES (
      ${organizationId}, ${record.razorpay_subscription_id}, ${record.plan_id},
      1, ${new Date(nextBillingAt * 1000)}, ${record.currency ?? "INR"},
      ${taxedPlanForRenewal.taxableAmount}, ${taxedPlanForRenewal.taxRateBps}, ${taxedPlanForRenewal.taxAmount},
      ${taxedPlanForRenewal.grossAmount}, ${taxedPlanForRenewal.taxJurisdiction}, ${restoreScheduledPlanChangeId}
    )
    ON CONFLICT DO NOTHING
    RETURNING id
  `;
  if (!renewal) {
    throw new ApiError(409, "A renewal authorization is already being prepared. Refresh Billing and retry.");
  }

  try {
    const subscription = await createRazorpaySubscription({
      planId: razorpayPlanId,
      quantity: 1,
      billingInterval: record.billing_interval,
      startAtEpoch: nextBillingAt,
      expiresInSeconds: 30 * 60,
      notes: {
        visitmi_renewal_id: renewal.id,
        ...(restoreScheduledPlanChangeId ? { visitmi_renewal_restoration: "true" } : {}),
      },
    });
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET razorpay_subscription_id = ${subscription.id}, updated_at = now()
      WHERE id = ${renewal.id}::uuid
    `;
    return {
      renewal_id: renewal.id,
      subscription_id: subscription.id,
      key_id: getRazorpayKeyId(),
      plan_name: record.plan_name,
      organization_name: record.organization_name,
      currency: record.currency ?? "INR",
      price: Number(record.currency_plan_price ?? record.plan_price ?? 0),
          taxable_amount: taxedPlanForRenewal.taxableAmount, tax_rate_bps: taxedPlanForRenewal.taxRateBps,
          tax_amount: taxedPlanForRenewal.taxAmount, gross_amount: taxedPlanForRenewal.grossAmount,
      taxable_amount: taxedPlanForRenewal.taxableAmount, tax_rate_bps: taxedPlanForRenewal.taxRateBps,
      tax_amount: taxedPlanForRenewal.taxAmount, gross_amount: taxedPlanForRenewal.grossAmount,
      quantity: 1,
      start_at: nextBillingAt,
      prefill: {
        name: [record.first_name, record.last_name].filter(Boolean).join(" "),
        email: record.admin_email,
        contact: record.admin_phone,
      },
    };
  } catch (error) {
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'failed', updated_at = now()
      WHERE id = ${renewal.id}::uuid AND status = 'pending'
    `;
    throw error;
  }
};

export const startOrganizationPlanUpgrade = async (
  organizationId,
  targetPlanId,
  mode,
  { allowReplacement = false } = {},
) => {
  const [source] = await sql`
    SELECT os.razorpay_subscription_id, os.razorpay_payment_id, os.status, os.cancel_at_cycle_end,
           os.current_start AS local_current_start, os.current_end AS local_current_end,
           os.start_at AS local_start_at, os.created_at AS activated_at, os.currency,
           os.price AS source_base_price, os.taxable_amount AS source_taxable_amount,
           os.tax_rate_bps AS source_tax_rate_bps, os.tax_amount AS source_tax_amount,
           os.gross_amount AS source_gross_amount,
           os.plan_id AS source_plan_id, source_plan.name AS source_plan_name, source_plan.type AS source_plan_type,
           source_plan.price AS source_plan_price,
           source_plan.billing_interval AS source_billing_interval,
           source_plan.trial_days AS trial_days,
           paid_replacement.period_start AS paid_replacement_period_start,
           paid_replacement.period_end AS paid_replacement_period_end,
           paid_replacement.proration_payment_id AS paid_replacement_proration_payment_id,
           paid_replacement.prior_subscription_status AS paid_replacement_prior_status,
           paid_replacement.prior_subscription_current_start AS paid_replacement_prior_current_start,
           paid_replacement.prior_subscription_current_end AS paid_replacement_prior_current_end,
           o.name AS organization_name, o.country AS billing_country, o.plan_id AS assigned_plan_id,
           o.subscription_ends_on,
           u.first_name, u.last_name, u.email AS admin_email, u.phone AS admin_phone
    FROM "OrganizationSubscriptions" os
    JOIN "Plans" source_plan ON source_plan.id = os.plan_id
    JOIN "Organizations" o ON o.id = os.organization_id
    LEFT JOIN "Users" u ON u.id = o.org_admin_id
    LEFT JOIN LATERAL (
      SELECT prior_subscription.current_start AS period_start,
             change.start_at AS period_end,
             change.proration_payment_id,
             prior_subscription.status AS prior_subscription_status,
             prior_subscription.current_start AS prior_subscription_current_start,
             prior_subscription.current_end AS prior_subscription_current_end
      FROM "PendingOrganizationSubscriptionRenewals" change
      LEFT JOIN "OrganizationSubscriptions" prior_subscription
        ON prior_subscription.organization_id = change.organization_id
       AND prior_subscription.razorpay_subscription_id = change.source_subscription_id
      WHERE change.organization_id = os.organization_id
        AND change.plan_id = os.plan_id
        AND change.razorpay_subscription_id = os.razorpay_subscription_id
        AND change.status = 'completed'
        AND change.proration_payment_id IS NOT NULL
        AND change.start_at > now()
      ORDER BY change.updated_at DESC, change.created_at DESC
      LIMIT 1
    ) paid_replacement ON true
    WHERE os.organization_id = ${organizationId}
    ORDER BY
      (os.plan_id = o.plan_id) DESC,
      (os.cancel_at_cycle_end = false) DESC,
      (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
      (COALESCE(os.start_at, os.created_at) <= now()) DESC,
      os.created_at DESC
    LIMIT 1
  `;
  if (!source) throw new ApiError(404, "No active subscription is available to upgrade.");
  const current = await fetchRazorpaySubscription(source.razorpay_subscription_id);
  if (!(["active", "authenticated"].includes(current.status))) {
    throw new ApiError(409, "Only an active or authenticated subscription can be upgraded mid-cycle.");
  }
  if (current.cancel_at_cycle_end) {
    throw new ApiError(409, "This subscription is already scheduled to end. Restart it before requesting an upgrade.");
  }
  if (source.cancel_at_cycle_end && !current.cancel_at_cycle_end) {
    await sql`
      UPDATE "OrganizationSubscriptions"
      SET cancel_at_cycle_end = false, updated_at = now()
      WHERE razorpay_subscription_id = ${source.razorpay_subscription_id}
    `;
    source.cancel_at_cycle_end = false;
  }

  const [target] = await sql`
    SELECT plan.id, plan.name, plan.type, plan.price, plan.price AS catalog_price,
           COALESCE(currency_mapping.amount, plan.price) AS currency_price,
           currency_mapping.amount AS mapped_currency_price,
           plan.billing_interval, plan.trial_days,
           COALESCE(currency_mapping.razorpay_plan_id, plan.razorpay_plan_id) AS currency_razorpay_plan_id,
           plan.is_public, plan.description
    FROM "Plans" plan
    LEFT JOIN "RazorpayPlanCurrencyMappings" currency_mapping
      ON currency_mapping.plan_id = plan.id AND currency_mapping.currency = ${source.currency ?? "INR"}
    WHERE plan.id = ${targetPlanId}::uuid AND plan.is_active IS TRUE
  `;
  const isEnterpriseUpgrade = Boolean(
    target && String(target.type).toLowerCase() === "enterprise" && target.is_public === false,
  );
  let enterpriseOffer = null;
  if (isEnterpriseUpgrade) {
    [enterpriseOffer] = await sql`
      SELECT id, start_at, currency, status, expires_at, razorpay_subscription_id,
             enterprise_offer_id
      FROM "PendingOrganizationSubscriptionRenewals"
      WHERE organization_id = ${organizationId}
        AND source_subscription_id = ${source.razorpay_subscription_id}
        AND plan_id = ${target.id}::uuid
        AND status IN ('offered', 'pending')
        AND (enterprise_offer_id IS NULL OR EXISTS (
          SELECT 1 FROM "EnterpriseOffers" enterprise_offer
          WHERE enterprise_offer.id = "PendingOrganizationSubscriptionRenewals".enterprise_offer_id
            AND enterprise_offer.status = 'quoted'
        ))
        AND start_at > now()
      ORDER BY created_at DESC LIMIT 1
    `;
  }
  if (!target || (
    !(target.is_public && ["basic", "business", "enterprise"].includes(String(target.type).toLowerCase())) &&
    !(isEnterpriseUpgrade && enterpriseOffer)
  )) {
    throw new ApiError(400, "Choose an available public Basic, Business, or Enterprise plan, or an Enterprise package approved for this organization.");
  }
  if (String(target.id) === String(source.source_plan_id)) {
    throw new ApiError(400, "Choose a plan different from your current subscription.");
  }
  if (!target.currency_razorpay_plan_id && (source.currency ?? "INR") === "INR") {
    const linkedPlanId = await ensureRazorpayPlanLinked(target);
    target.currency_razorpay_plan_id = linkedPlanId;
    await sql`
      INSERT INTO "RazorpayPlanCurrencyMappings" (plan_id, currency, amount, razorpay_plan_id)
      VALUES (${target.id}::uuid, 'INR', ${target.price ?? target.catalog_price}, ${linkedPlanId})
      ON CONFLICT (plan_id, currency) DO UPDATE
      SET razorpay_plan_id = EXCLUDED.razorpay_plan_id
    `.catch(() => {});
  }
  if (!target.currency_razorpay_plan_id || !Number.isFinite(Number(target.currency_price))) {
    throw new ApiError(409, `The ${source.currency ?? "INR"} price for this upgrade is not configured. Contact platform support.`);
  }
  if (
    String(source.currency ?? "INR").toUpperCase() === "INR" &&
    target.is_public &&
    ["basic", "business", "enterprise"].includes(String(target.type).toLowerCase()) &&
    target.mapped_currency_price != null &&
    Number(target.mapped_currency_price) !== Number(target.catalog_price)
  ) {
    throw new ApiError(409, "The INR Razorpay price for this plan does not match its listed base price. Contact platform support before continuing.");
  }
  const targetTax = await resolveSubscriptionTaxPlan({
    plan: target, currency: source.currency ?? "INR", country: source.billing_country,
    basePrice: Number(target.currency_price), basePlanId: target.currency_razorpay_plan_id,
  });
  target.taxable_amount = targetTax.taxableAmount;
  target.tax_rate_bps = targetTax.taxRateBps;
  target.tax_amount = targetTax.taxAmount;
  target.gross_price = targetTax.grossAmount;
  target.tax_jurisdiction = targetTax.taxJurisdiction;
  target.currency_razorpay_plan_id = targetTax.razorpayPlanId;
  const planTier = { basic: 1, business: 2, enterprise: 3 };
  const targetTier = planTier[String(target.type).toLowerCase()] ?? 0;
  const sourceTier = planTier[String(source.source_plan_type).toLowerCase()] ?? 0;
  if (targetTier < sourceTier) {
    throw new ApiError(400, "Choose a higher plan tier.");
  }
  if (targetTier === sourceTier && target.billing_interval === source.source_billing_interval) {
    throw new ApiError(400, "Choose a different plan tier or billing interval.");
  }
  if (targetTier === sourceTier) {
    mode = "renewal";
  }

  const now = Math.floor(Date.now() / 1000);
  const hasPaidReplacementForCurrentPeriod = Boolean(
    current.status === "authenticated" &&
    !current.current_start && !current.current_end &&
    source.paid_replacement_proration_payment_id &&
    source.paid_replacement_period_end,
  );
  const paidReplacementPeriodStart = source.paid_replacement_period_start
    ? Math.floor(new Date(source.paid_replacement_period_start).getTime() / 1000)
    : 0;
  const paidReplacementPeriodEnd = source.paid_replacement_period_end
    ? Math.floor(new Date(source.paid_replacement_period_end).getTime() / 1000)
    : 0;
  const paidReplacementStartedDuringTrial = Boolean(
    hasPaidReplacementForCurrentPeriod &&
    source.paid_replacement_prior_status === "authenticated" &&
    !source.paid_replacement_prior_current_start &&
    !source.paid_replacement_prior_current_end,
  );
  const sourcePlanIsTrialEligible = Boolean(
    Number(source.trial_days ?? 0) > 0 ||
    String(source.source_plan_type).toLowerCase() === "basic"
  );
  const authenticatedTrialStartAt = sourcePlanIsTrialEligible && isAuthenticatedTrialAuthorization({
    status: current.status,
    currentStart: current.current_start,
    currentEnd: current.current_end,
    hasPaidProrationForCurrentPeriod: hasPaidReplacementForCurrentPeriod,
    trialDays: source.trial_days,
    planType: source.source_plan_type,
  })
      ? Number(current.start_at ?? Math.floor(new Date(source.local_start_at ?? 0).getTime() / 1000))
      : 0;
  const currentPeriodEndAt = Number(
    current.current_end ??
    (source.local_current_end ? Math.floor(new Date(source.local_current_end).getTime() / 1000) : null) ??
    (hasPaidReplacementForCurrentPeriod && paidReplacementPeriodEnd > now ? paidReplacementPeriodEnd : null) ??
    (authenticatedTrialStartAt > now ? authenticatedTrialStartAt : null) ??
    (current.status === "authenticated" && Number(current.start_at ?? current.charge_at ?? 0) > now
      ? Number(current.start_at ?? current.charge_at)
      : null) ??
    (source.local_start_at && Math.floor(new Date(source.local_start_at).getTime() / 1000) > now
      ? Math.floor(new Date(source.local_start_at).getTime() / 1000)
      : null) ??
    (source.subscription_ends_on && Math.floor(new Date(source.subscription_ends_on).getTime() / 1000) > now
      ? Math.floor(new Date(source.subscription_ends_on).getTime() / 1000)
      : null) ??
    0,
  );
  const effectiveAt = currentPeriodEndAt;
  if (!Number.isFinite(effectiveAt) || effectiveAt <= now) {
    throw new ApiError(409, "The current billing period has ended. Choose the new plan from Billing instead.");
  }

  let proratedAmount = 0;
  const subscriptionCurrency = String(source.currency ?? "INR").toUpperCase();
  const subunitMultiplier = subscriptionCurrency === "JPY" ? 1 : 100;
  const sourceTaxablePrice = Number(source.source_taxable_amount ?? source.source_base_price ?? source.source_plan_price);
  const sourceStoredTax = source.source_tax_amount == null ? null : Number(source.source_tax_amount);
  const sourceStoredTaxRateBps = source.source_tax_rate_bps == null ? null : Number(source.source_tax_rate_bps);
  const sourceGrossPrice = source.source_gross_amount != null
    ? Number(source.source_gross_amount)
    : source.source_taxable_amount != null && sourceStoredTax != null
      ? Number(source.source_taxable_amount) + sourceStoredTax
      : source.source_taxable_amount != null && sourceStoredTaxRateBps != null
        ? (Math.round(sourceTaxablePrice * subunitMultiplier) + Math.round(
            Math.round(sourceTaxablePrice * subunitMultiplier) * sourceStoredTaxRateBps / 10_000,
          )) / subunitMultiplier
      : calculateSubscriptionTax({
          baseAmount: sourceTaxablePrice,
          currency: subscriptionCurrency,
          country: source.billing_country,
        }).grossAmount;
  let sourcePrice = sourceGrossPrice;
  let sourceBillingInterval = source.source_billing_interval;
  if (current.plan_id) {
    const razorpaySourcePlan = await fetchRazorpayPlan(current.plan_id).catch(() => null);
    const providerAmount = Number(razorpaySourcePlan?.item?.amount);
    if (Number.isFinite(providerAmount) && providerAmount >= 0) {
      if (razorpaySourcePlan?.item?.currency && razorpaySourcePlan.item.currency !== subscriptionCurrency) {
        throw new ApiError(409, "The saved subscription currency does not match its Razorpay plan. Contact support before upgrading.");
      }
      sourcePrice = providerAmount / subunitMultiplier;
    }
    const providerPeriod = String(razorpaySourcePlan?.period ?? "").toLowerCase();
    if (providerPeriod.includes("year")) sourceBillingInterval = "year";
    if (providerPeriod.includes("month")) sourceBillingInterval = "month";
  }
  if (mode === "now") {
    const billingIntervalMatches = target.billing_interval === sourceBillingInterval;
    // During a Basic trial, used days stay free. Prorate the target plan for
    // the remaining trial days, then begin recurring billing at trial end.
    if (sourcePlanIsTrialEligible && authenticatedTrialStartAt > now) {
      if (String(target.type).toLowerCase() === String(source.source_plan_type).toLowerCase()) {
        proratedAmount = 0;
      } else {
        const trialStartedAt = Math.floor(new Date(source.activated_at).getTime() / 1000);
        if (!Number.isFinite(trialStartedAt) || trialStartedAt <= 0 || trialStartedAt >= currentPeriodEndAt) {
          throw new ApiError(409, "The trial dates could not be confirmed, so Visit MI cannot safely price an immediate upgrade. Choose At renewal or contact support.");
        }
        const secondsPerDay = 24 * 60 * 60;
        const targetCycleDays = target.billing_interval === "year" ? 365 : 30;
        const trialDays = Math.ceil((currentPeriodEndAt - trialStartedAt) / secondsPerDay);
        const elapsedTrialDays = Math.max(0, Math.floor((now - trialStartedAt) / secondsPerDay));
        const remainingTrialDays = Math.max(0, Math.min(targetCycleDays, trialDays - elapsedTrialDays));
        proratedAmount = calculateUpgradeProration({
          sourceGrossAmount: 0,
          targetGrossAmount: Number(target.gross_price),
          remainingFraction: remainingTrialDays / targetCycleDays,
          currency: subscriptionCurrency,
        });
        if (!Number.isSafeInteger(proratedAmount)) {
          throw new ApiError(409, "The immediate upgrade amount could not be calculated safely. Choose At renewal or contact support.");
        }
        if (proratedAmount < subunitMultiplier) proratedAmount = 0;
      }
    } else {
    const paidTrialSourceCycleSeconds = (sourceBillingInterval === "year" ? 365 : 30) * 24 * 60 * 60;
    let periodStart = Number(current.current_start ?? Math.floor(new Date(source.local_current_start ?? 0).getTime() / 1000));
    if (paidReplacementStartedDuringTrial || (!current.current_start && !current.current_end)) {
      // A pre-cycle replacement subscription (no Razorpay current_start/current_end yet)
      // has not started its recurring cycle; use the source plan's normal cycle length.
      periodStart = effectiveAt - paidTrialSourceCycleSeconds;
    } else if ((!Number.isFinite(periodStart) || periodStart <= 0 || periodStart >= effectiveAt) &&
        hasPaidReplacementForCurrentPeriod && paidReplacementPeriodStart > 0) {
      periodStart = paidReplacementPeriodStart;
    }
    if (!Number.isFinite(periodStart) || periodStart <= 0 || periodStart >= effectiveAt) {
      const candidateStart = Number(current.start_at ?? Math.floor(new Date(source.local_start_at ?? source.activated_at).getTime() / 1000));
      if (Number.isFinite(candidateStart) && candidateStart > 0 && candidateStart < effectiveAt) {
        periodStart = candidateStart;
      }
    }
    if (!Number.isFinite(periodStart) || periodStart <= 0 || periodStart >= effectiveAt) {
      const activatedAtEpoch = source.activated_at ? Math.floor(new Date(source.activated_at).getTime() / 1000) : 0;
      if (activatedAtEpoch > 0 && activatedAtEpoch < effectiveAt) {
        periodStart = activatedAtEpoch;
      } else {
        periodStart = effectiveAt - paidTrialSourceCycleSeconds;
      }
    }
    if (!Number.isFinite(periodStart) || periodStart <= 0 || periodStart >= effectiveAt) {
      throw new ApiError(409, "Razorpay has not provided the current billing period start, so the prorated amount cannot be calculated safely.");
    }
    const secondsPerDay = 24 * 60 * 60;
    const currentPeriodSeconds = effectiveAt - periodStart;
    const totalCycleDays = Math.max(1, Math.round(currentPeriodSeconds / secondsPerDay));
    const elapsedDays = Math.max(0, Math.floor((now - periodStart) / secondsPerDay));
    const remainingDays = Math.max(0, Math.min(totalCycleDays, totalCycleDays - elapsedDays));
    const remainingFraction = Math.max(0, Math.min(1, remainingDays / totalCycleDays));
    const remainingSeconds = remainingDays * secondsPerDay;
    if (billingIntervalMatches && Number(target.gross_price) <= sourcePrice) {
      throw new ApiError(400, "Upgrade now requires a higher recurring price. Choose at renewal to change billing intervals or contact support for a quote.");
    }
    if (paidReplacementStartedDuringTrial) {
      // The earlier upgrade already charged for the current plan through the
      // trial end. Credit that plan's daily recurring value for the remaining
      // trial time instead of treating its future-start authorization as free.
      const paidTrialRemainingFraction = Math.max(0, Math.min(1, remainingSeconds / paidTrialSourceCycleSeconds));
      proratedAmount = billingIntervalMatches
        ? calculateProratedGrossAmount({
          currentGrossAmount: sourcePrice,
          targetGrossAmount: Number(target.gross_price),
          remainingFraction: paidTrialRemainingFraction,
          currency: subscriptionCurrency,
        })
        : calculateIntervalAwareProratedGrossAmount({
          currentGrossAmount: sourcePrice,
          targetGrossAmount: Number(target.gross_price),
          remainingSeconds,
          currentPeriodSeconds: paidTrialSourceCycleSeconds,
          targetInterval: target.billing_interval,
          currency: subscriptionCurrency,
        });
    } else {
      proratedAmount = billingIntervalMatches
        ? calculateProratedGrossAmount({
          currentGrossAmount: sourcePrice,
          targetGrossAmount: Number(target.gross_price),
          remainingFraction,
          currency: subscriptionCurrency,
        })
        : calculateIntervalAwareProratedGrossAmount({
          currentGrossAmount: sourcePrice,
          targetGrossAmount: Number(target.gross_price),
          remainingSeconds,
          currentPeriodSeconds,
          targetInterval: target.billing_interval,
          currency: subscriptionCurrency,
        });
    }
    if (!Number.isSafeInteger(proratedAmount)) {
      throw new ApiError(409, "The immediate upgrade amount could not be calculated safely. Choose At renewal or contact support.");
    }
    if (proratedAmount < subunitMultiplier) proratedAmount = 0;
    }
  } else if (mode !== "renewal") {
    throw new ApiError(400, "Choose whether the upgrade should start now or at renewal.");
  }

  const [pendingChange] = await sql`
    SELECT change.id, change.status, change.razorpay_subscription_id,
           change.razorpay_payment_id, change.expires_at, change.start_at,
           change.plan_id
    FROM "PendingOrganizationSubscriptionRenewals" change
    LEFT JOIN "Organizations" organization ON organization.id = change.organization_id
    WHERE change.organization_id = ${organizationId}
      AND change.source_subscription_id = ${source.razorpay_subscription_id}
      AND (change.status = 'pending'
        OR (change.status = 'completed' AND change.start_at > now()
          AND organization.plan_id <> change.plan_id))
    ORDER BY change.created_at DESC LIMIT 1
  `;
  if (pendingChange?.status === "completed") {
    let replacement = null;
    if (pendingChange.razorpay_subscription_id) {
      replacement = await fetchRazorpaySubscription(pendingChange.razorpay_subscription_id)
        .catch(() => null);
    }
    if (replacement && ["cancelled", "completed", "expired"].includes(replacement.status)) {
      await sql`
        UPDATE "PendingOrganizationSubscriptionRenewals"
        SET status = 'cancelled', updated_at = now()
        WHERE id = ${pendingChange.id}::uuid
      `;
    } else {
      throw new ApiError(409, "A plan change is already scheduled for renewal. Refresh Billing to see its status.");
    }
  }
  if (pendingChange?.status === "pending") {
    let pendingSubscription = null;
    if (pendingChange.razorpay_subscription_id) {
      pendingSubscription = await fetchRazorpaySubscription(pendingChange.razorpay_subscription_id)
        .catch(() => null);
      if (!pendingSubscription) {
        throw new ApiError(502, "Could not confirm the earlier Razorpay checkout. Refresh Billing and try again shortly.");
      }
      if (["authenticated", "active"].includes(pendingSubscription.status)) {
        const reconciled = await reconcileOrganizationPlanUpgrade({
          organizationId,
          renewalId: pendingChange.id,
        });
        return {
          renewal_id: pendingChange.id,
          subscription_id: pendingChange.razorpay_subscription_id,
          plan_name: reconciled.plan_name ?? target.name,
          mode,
          proration_amount: reconciled.proration_amount ?? proratedAmount / subunitMultiplier,
          start_at: reconciled.effective_at ?? effectiveAt,
          reconciled: true,
          scheduled: Boolean(reconciled.scheduled),
          applied_now: Boolean(reconciled.applied_now),
        };
      }
    }
    // Pending attempts left by the old two-checkout flow can be safely
    // discarded only before mandate authorization succeeds. Abort also
    // refunds any captured one-time proration payment before retrying.
    await abortOrganizationPlanUpgrade({ organizationId, renewalId: pendingChange.id });
  }

  const razorpayPlanId = target.currency_razorpay_plan_id;
  // Ask Razorpay to update any saved card subscription in place. Razorpay
  // decides whether that card/plan combination is eligible. If it refuses,
  // return a confirmation step instead of opening a replacement checkout
  // automatically, since that can require a fresh mandate authorization.
  let paymentMethod = current.payment_method ?? null;
  let isInternationalCard = null;
  if (source.razorpay_payment_id) {
    const paymentDetails = await fetchRazorpayPayment(source.razorpay_payment_id).catch(() => null);
    paymentMethod = paymentDetails?.method ?? paymentMethod;
    if (paymentDetails?.method === "card" && typeof paymentDetails.international === "boolean") {
      isInternationalCard = paymentDetails.international;
    }
  }
  // Enterprise quotes always use a replacement subscription so the agreed
  // custom price, fresh authorization, and old-plan end date are explicit.
  // For public tiers, only eligible card subscriptions use the in-place path.
  const billingIntervalMatches = target.billing_interval === sourceBillingInterval;
  const canTryInPlaceCardUpdate = !isEnterpriseUpgrade && billingIntervalMatches && paymentMethod === "card" && isInternationalCard !== false && !authenticatedTrialStartAt;
  const replacementRequiredResponse = (reason) => ({
    renewal_id: null,
    subscription_id: null,
    order_id: null,
    key_id: getRazorpayKeyId(),
    replacement_required: true,
    replacement_reason: reason,
    plan_name: target.name,
    plan_price: Number(target.currency_price), taxable_amount: target.taxable_amount,
    tax_rate_bps: target.tax_rate_bps, tax_amount: target.tax_amount, gross_amount: target.gross_price,
    currency: subscriptionCurrency,
    billing_interval: target.billing_interval,
    mode,
    proration_amount: proratedAmount / subunitMultiplier,
    start_at: effectiveAt,
    prefill: {
      name: [source.first_name, source.last_name].filter(Boolean).join(" "),
      email: source.admin_email,
      contact: source.admin_phone,
    },
  });
  if (!canTryInPlaceCardUpdate && !allowReplacement && (isEnterpriseUpgrade || !authenticatedTrialStartAt)) {
    return replacementRequiredResponse(
      isEnterpriseUpgrade
        ? "Review the server-calculated Enterprise charge, including applicable tax, before opening Razorpay checkout."
        : paymentMethod === "card" && isInternationalCard === false
        ? "Razorpay does not support general plan changes in place for this domestic card subscription."
        : "Razorpay does not support updating this saved payment method in place.",
    );
  }
  const [change] = isEnterpriseUpgrade
    ? await sql`
        UPDATE "PendingOrganizationSubscriptionRenewals"
        SET status = 'pending', expires_at = now() + interval '30 minutes',
            start_at = ${new Date(effectiveAt * 1000)}, currency = ${subscriptionCurrency},
            taxable_amount = ${target.taxable_amount}, tax_rate_bps = ${target.tax_rate_bps},
            tax_amount = ${target.tax_amount}, gross_amount = ${target.gross_price},
            tax_jurisdiction = ${target.tax_jurisdiction}, updated_at = now()
        WHERE id = ${enterpriseOffer.id}::uuid AND status = 'offered'
        RETURNING id
      `
    : await sql`
        INSERT INTO "PendingOrganizationSubscriptionRenewals" (
          organization_id, source_subscription_id, plan_id, quantity, start_at, currency,
          taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction
        ) VALUES (
          ${organizationId}, ${source.razorpay_subscription_id}, ${target.id}, 1,
          ${new Date(effectiveAt * 1000)}, ${subscriptionCurrency}, ${target.taxable_amount},
          ${target.tax_rate_bps}, ${target.tax_amount}, ${target.gross_price}, ${target.tax_jurisdiction}
        )
        RETURNING id
      `;
  if (!change) throw new ApiError(409, "This Enterprise offer is no longer available. Refresh Billing and contact the platform team.");

  try {
    let subscription = null;
    if (canTryInPlaceCardUpdate && !allowReplacement) {
      const scheduledChange = mode === "renewal";
      let updatedSubscription;
      try {
        updatedSubscription = await updateRazorpaySubscription(
          source.razorpay_subscription_id,
          {
            planId: razorpayPlanId,
            scheduleChangeAt: scheduledChange ? "cycle_end" : "now",
          },
        );
      } catch (updateError) {
        const providerReason = updateError instanceof Error
          ? updateError.message.trim().slice(0, 180)
          : "";
        // Razorpay uses a short-lived lock while another subscription action
        // is running. This is retryable and must not be mistaken for a
        // payment-method limitation that justifies replacing the mandate.
        if (/operation is in progress|another subscription operation/i.test(providerReason)) {
          throw new ApiError(409, "Razorpay is processing another change to this subscription. Wait a few seconds, refresh Billing, and try again.");
        }
        if (updateError?.isRazorpayRejection) {
          await sql`
            UPDATE "PendingOrganizationSubscriptionRenewals"
            SET status = 'failed', updated_at = now()
            WHERE id = ${change.id}::uuid AND status = 'pending'
          `;
          return replacementRequiredResponse(
            `Razorpay rejected the in-place update. Your current plan remains active.${providerReason ? ` Razorpay response: ${providerReason}` : ""}`,
          );
        }
        // A timeout can happen after Razorpay accepted the PATCH. Re-read the
        // subscription before reporting failure so we don't create a second
        // subscription or misreport a successful provider-side update.
        const latest = await fetchRazorpaySubscription(source.razorpay_subscription_id)
          .catch(() => null);
        if (!latest) {
          throw new ApiError(502, "Could not confirm the Razorpay plan update. Check Billing before retrying; Visit MI did not create a replacement subscription.");
        }
        let updateConfirmed = false;
        if (!scheduledChange && latest.plan_id === razorpayPlanId) {
          updatedSubscription = latest;
          updateConfirmed = true;
        } else if (scheduledChange) {
          const pendingUpdate = await fetchRazorpayScheduledSubscriptionChanges(
            source.razorpay_subscription_id,
          ).catch(() => null);
          const scheduledPlanId = pendingUpdate?.plan_id ?? pendingUpdate?.plan?.id ??
            pendingUpdate?.subscription?.plan_id ?? pendingUpdate?.entity?.plan_id;
          if (scheduledPlanId === razorpayPlanId) {
            updatedSubscription = { ...latest, has_scheduled_changes: true };
            updateConfirmed = true;
          }
        }
        if (!updateConfirmed) {
          throw new ApiError(502, "Razorpay did not confirm the update. Check Billing before retrying; no replacement subscription was created.");
        }
      }

      if (scheduledChange) {
        const pendingUpdate = await fetchRazorpayScheduledSubscriptionChanges(
          source.razorpay_subscription_id,
        );
        const scheduledPlanId = pendingUpdate?.plan_id ?? pendingUpdate?.plan?.id ??
          pendingUpdate?.subscription?.plan_id ?? pendingUpdate?.entity?.plan_id;
        const changeWasScheduled = updatedSubscription?.has_scheduled_changes === true ||
          scheduledPlanId === razorpayPlanId;
        if (!changeWasScheduled || (scheduledPlanId && scheduledPlanId !== razorpayPlanId)) {
          throw new ApiError(502, "Razorpay did not confirm the scheduled plan change.");
        }
        await sql`
          UPDATE "PendingOrganizationSubscriptionRenewals"
          SET status = 'completed', updated_at = now()
          WHERE id = ${change.id}::uuid AND status = 'pending'
        `;
        return {
          renewal_id: change.id,
          in_place: true,
          scheduled: true,
          plan_name: target.name,
          plan_price: Number(target.currency_price),
          currency: subscriptionCurrency,
          billing_interval: target.billing_interval,
          mode,
          proration_amount: 0,
          start_at: effectiveAt,
        };
      }

      const confirmedSubscription = updatedSubscription?.plan_id === razorpayPlanId
        ? updatedSubscription
        : await fetchRazorpaySubscription(source.razorpay_subscription_id);
      if (confirmedSubscription?.plan_id !== razorpayPlanId) {
        throw new ApiError(502, "Razorpay did not confirm the immediate plan update.");
      }
      await sql.begin(async (tx) => {
        await tx`
          UPDATE "OrganizationSubscriptions"
          SET plan_id = ${target.id}, razorpay_plan_id = ${razorpayPlanId},
              price = ${target.currency_price}, taxable_amount = ${target.taxable_amount},
              tax_rate_bps = ${target.tax_rate_bps}, tax_amount = ${target.tax_amount},
              gross_amount = ${target.gross_price}, tax_jurisdiction = ${target.tax_jurisdiction},
              status = ${confirmedSubscription.status ?? source.status},
              current_start = COALESCE(${confirmedSubscription.current_start ? new Date(Number(confirmedSubscription.current_start) * 1000) : null}, current_start),
              current_end = COALESCE(${confirmedSubscription.current_end ? new Date(Number(confirmedSubscription.current_end) * 1000) : null}, current_end),
              updated_at = now()
          WHERE organization_id = ${organizationId}
            AND razorpay_subscription_id = ${source.razorpay_subscription_id}
        `;
        await tx`
          UPDATE "Organizations" SET plan_id = ${target.id}, subscription_ends_on = NULL
          WHERE id = ${organizationId}
        `;
        await tx`
          UPDATE "PendingOrganizationSubscriptionRenewals"
          SET status = 'completed', updated_at = now()
          WHERE id = ${change.id}::uuid AND status = 'pending'
        `;
      });
      return {
        renewal_id: change.id,
        in_place: true,
        applied_now: true,
        plan_name: target.name,
        plan_price: Number(target.currency_price),
        currency: subscriptionCurrency,
        billing_interval: target.billing_interval,
        mode,
        proration_amount: proratedAmount / subunitMultiplier,
        start_at: effectiveAt,
      };
    }

    subscription = await createRazorpaySubscription({
      planId: razorpayPlanId,
      quantity: 1,
      billingInterval: target.billing_interval,
      startAtEpoch: effectiveAt,
      upfrontAmount: mode === "now" ? proratedAmount : 0,
      upfrontDescription: `${target.name} upgrade access through renewal (includes applicable tax)`,
      currency: subscriptionCurrency,
      expiresInSeconds: 30 * 60,
      notes: {
        visitmi_renewal_id: change.id,
        visitmi_upgrade_mode: mode,
        visitmi_proration_amount: String(proratedAmount),
      },
    });
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET razorpay_subscription_id = ${subscription.id}, updated_at = now()
      WHERE id = ${change.id}::uuid AND status = 'pending'
    `;
    return {
      renewal_id: change.id,
      subscription_id: subscription?.id ?? null,
      key_id: getRazorpayKeyId(),
      plan_name: target.name,
      plan_price: Number(target.currency_price),
      currency: subscriptionCurrency,
      billing_interval: target.billing_interval,
      mode,
      proration_amount: proratedAmount / subunitMultiplier,
      order_id: null,
      start_at: effectiveAt,
      prefill: {
        name: [source.first_name, source.last_name].filter(Boolean).join(" "),
        email: source.admin_email,
        contact: source.admin_phone,
      },
    };
  } catch (error) {
    if (isEnterpriseUpgrade && !subscription) {
      await sql`
        UPDATE "PendingOrganizationSubscriptionRenewals"
        SET status = 'offered', expires_at = 'infinity'::timestamptz,
            razorpay_subscription_id = NULL, razorpay_payment_id = NULL,
            razorpay_order_id = NULL, proration_payment_id = NULL, updated_at = now()
        WHERE id = ${change.id}::uuid AND status = 'pending'
      `;
    } else {
      await sql`
        UPDATE "PendingOrganizationSubscriptionRenewals"
        SET status = 'failed', updated_at = now()
        WHERE id = ${change.id}::uuid AND status = 'pending'
      `;
    }
    throw error;
  }
};

const cancelRazorpaySubscriptionAtCycleEnd = async (subscriptionId, operation = "cancel_subscription_at_cycle_end") => {
  const response = await cancelRazorpaySubscription(subscriptionId, { atCycleEnd: true, operation });
  // Razorpay's cancel endpoint does not consistently return or expose the
  // scheduled flag on subsequent GETs. A missing flag follows the successful
  // 2xx response contract; an explicit false is a contradictory response and
  // must not be stored locally as a successful cycle-end cancellation.
  if (response?.cancel_at_cycle_end === false) {
    const latest = await fetchRazorpaySubscription(subscriptionId).catch(() => null);
    if (latest?.cancel_at_cycle_end !== true) {
      throw new ApiError(502, "Razorpay did not confirm the scheduled cancellation. The existing subscription remains active; retry the plan change after checking Billing.");
    }
    return latest;
  }
  return response;
};

const scheduleSourceSubscriptionEnd = async (
  organizationId,
  sourceSubscriptionId,
  effectiveAt,
  { cancelImmediately = false } = {},
) => {
  const current = await fetchRazorpaySubscription(sourceSubscriptionId);
  const [localSource] = await sql`
    SELECT cancel_at_cycle_end
    FROM "OrganizationSubscriptions"
    WHERE organization_id = ${organizationId}
      AND razorpay_subscription_id = ${sourceSubscriptionId}
  `;
  const terminalStates = new Set(["cancelled", "completed", "expired", "halted"]);
  const cancellationAlreadyAccepted = current.cancel_at_cycle_end === true ||
    (current.cancel_at_cycle_end == null && localSource?.cancel_at_cycle_end === true);
  if (!cancellationAlreadyAccepted && !terminalStates.has(String(current.status).toLowerCase())) {
    if (cancelImmediately) {
      await cancelRazorpaySubscription(sourceSubscriptionId, { atCycleEnd: false });
    } else {
      try {
        await cancelRazorpaySubscriptionAtCycleEnd(sourceSubscriptionId, "end_source_subscription_at_cycle_end");
      } catch (error) {
        // Razorpay cannot schedule end-of-cycle cancellation before the first
        // billing cycle begins (for example, an authorized trial mandate). In
        // that state there is no current cycle to preserve, so cancel the old
        // subscription immediately while the replacement remains scheduled
        // for effectiveAt. This prevents the old mandate from charging too.
        const description = String(error?.providerDescription ?? error?.message ?? "").toLowerCase();
        if (!description.includes("no billing cycle is going on")) throw error;
        await cancelRazorpaySubscription(sourceSubscriptionId, { atCycleEnd: false });
      }
    }
  }
  await sql.begin(async (tx) => {
    await tx`
      UPDATE "OrganizationSubscriptions"
      SET cancel_at_cycle_end = true, updated_at = now()
      WHERE organization_id = ${organizationId}
        AND razorpay_subscription_id = ${sourceSubscriptionId}
    `;
    await tx`
      UPDATE "Organizations"
      SET subscription_ends_on = (to_timestamp(${effectiveAt}) AT TIME ZONE 'Asia/Kolkata')::date
      WHERE id = ${organizationId}
    `;
  });
};

const resolveCapturedProrationPayment = async ({ pending, expectedAmount, candidatePaymentId }) => {
  const orderId = pending.razorpay_order_id ??
    (pending.razorpay_payment_id?.startsWith("order_") ? pending.razorpay_payment_id : null);
  let paymentId = pending.proration_payment_id?.startsWith("pay_")
    ? pending.proration_payment_id
    : pending.razorpay_payment_id?.startsWith("pay_")
      ? pending.razorpay_payment_id
    : null;
  let verifiedUpfrontInvoice = null;
  const isExpectedUpfrontInvoice = (invoice, expectedPaymentId = null) => {
    const lineItems = Array.isArray(invoice?.line_items) ? invoice.line_items : [];
    return invoice?.status === "paid" &&
      invoice.subscription_id === pending.razorpay_subscription_id &&
      Number(invoice.amount_paid ?? invoice.amount ?? 0) === expectedAmount &&
      String(invoice.currency ?? pending.currency ?? "INR").toUpperCase() === String(pending.currency ?? "INR").toUpperCase() &&
      (!expectedPaymentId || invoice.payment_id === expectedPaymentId) &&
      lineItems.some((line) =>
        line.type === "addon" && Number(line.amount) * Number(line.quantity ?? 1) === expectedAmount
      );
  };

  // Subscription checkout returns the payment used for its upfront add-on.
  // Verify that payment directly first; invoice listing can lag behind the
  // checkout callback, even though the captured payment is already available.
  if (!paymentId && candidatePaymentId?.startsWith("pay_")) {
    const candidate = await fetchRazorpayPayment(candidatePaymentId).catch(() => null);
    const expectedCurrency = String(pending.currency ?? "INR").toUpperCase();
    if (candidate?.status === "captured" && Number(candidate.amount) === expectedAmount &&
        String(candidate.currency ?? expectedCurrency).toUpperCase() === expectedCurrency) {
      const invoice = candidate.invoice_id
        ? await fetchRazorpayInvoice(candidate.invoice_id).catch(() => null)
        : null;
      if (candidate.subscription_id === pending.razorpay_subscription_id ||
          isExpectedUpfrontInvoice(invoice, candidate.id)) {
      paymentId = candidate.id;
        verifiedUpfrontInvoice = invoice;
      }
    }
  }

  if (!paymentId && orderId) {
    const { items = [] } = await listRazorpayOrderPayments(orderId)
      .catch(() => ({ items: [] }));
    paymentId = items.find((item) =>
      item.status === "captured" && Number(item.amount) === expectedAmount
    )?.id ?? null;
  }

  // New upgrade checkouts attach the prorated charge as a subscription
  // upfront add-on instead of creating a separate Razorpay Order.
  if (!orderId && pending.razorpay_subscription_id) {
    const { items = [] } = await listRazorpaySubscriptionInvoices(pending.razorpay_subscription_id)
      .catch(() => ({ items: [] }));
    const upfrontInvoice = items.find((invoice) => isExpectedUpfrontInvoice(invoice));
    if (upfrontInvoice?.payment_id) {
      const upfrontPayment = await fetchRazorpayPayment(upfrontInvoice.payment_id).catch(() => null);
      if (upfrontPayment?.status === "captured" &&
          Number(upfrontPayment.amount) === expectedAmount &&
          String(upfrontPayment.currency ?? pending.currency ?? "INR").toUpperCase() === String(pending.currency ?? "INR").toUpperCase()) {
        paymentId = upfrontPayment.id;
        verifiedUpfrontInvoice = upfrontInvoice;
      }
    }
  }

  if (!paymentId) return null;
  const payment = await fetchRazorpayPayment(paymentId).catch(() => null);
  const expectedCurrency = String(pending.currency ?? "INR").toUpperCase();
  let orderCurrency = null;
  if (orderId) {
    const order = await fetchRazorpayOrder(orderId).catch(() => null);
    orderCurrency = order?.currency ?? null;
  }
  if (
    payment?.status !== "captured" ||
    Number(payment.amount) !== expectedAmount ||
    (orderId && payment.order_id !== orderId) ||
    (!orderId && pending.razorpay_subscription_id &&
      payment.subscription_id !== pending.razorpay_subscription_id &&
      !isExpectedUpfrontInvoice(verifiedUpfrontInvoice ?? (payment.invoice_id
        ? await fetchRazorpayInvoice(payment.invoice_id).catch(() => null)
        : null), payment.id)) ||
    (payment?.currency && payment.currency !== expectedCurrency) ||
    (orderCurrency && orderCurrency !== expectedCurrency)
  ) {
    return null;
  }

  // Persist the captured payment reference before the subscription webhook or
  // browser verification advances the pending record. This also repairs
  // attempts where the order ID was saved but the payment ID handoff was lost.
  if (pending.proration_payment_id !== paymentId) {
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET proration_payment_id = ${paymentId}, updated_at = now()
      WHERE id = ${pending.id}::uuid
        AND status = 'pending'
        AND (proration_payment_id IS NULL OR proration_payment_id = ${paymentId})
    `;
  }
  return { paymentId, payment };
};

const completeScheduledPlanChange = async ({ pending, paymentId }) => {
  const [source] = await sql`
    SELECT plan_id FROM "OrganizationSubscriptions"
    WHERE organization_id = ${pending.organization_id}
      AND razorpay_subscription_id = ${pending.source_subscription_id}
  `;
  if (!source) throw new ApiError(409, "The current subscription was not found for this plan change.");
  if (String(source.plan_id) === String(pending.plan_id)) {
    throw new ApiError(409, "This checkout is not a plan change.");
  }
  const effectiveAt = Math.floor(new Date(pending.start_at).getTime() / 1000);
  // Renewal plan changes take effect at cycle end. Do not cancel the active source
  // subscription prematurely so that if the scheduled change is cancelled later,
  // the source subscription continues renewing without interruption.
  if (pending.razorpay_subscription_id) {
    await sql`
      UPDATE "OrganizationSubscriptions"
      SET razorpay_payment_id = COALESCE(razorpay_payment_id, ${paymentId}), updated_at = now()
      WHERE organization_id = ${pending.organization_id}
        AND razorpay_subscription_id = ${pending.razorpay_subscription_id}
    `;
  }
  await sql`
    UPDATE "PendingOrganizationSubscriptionRenewals"
    SET status = 'completed', razorpay_payment_id = ${paymentId}, updated_at = now()
    WHERE id = ${pending.id}::uuid AND status = 'pending'
  `;
  if (pending.enterprise_offer_id) {
    await sql`
      UPDATE "EnterpriseOffers" SET status = 'converted', updated_at = now()
      WHERE id = ${pending.enterprise_offer_id}::uuid AND status = 'quoted'
    `;
  }
};

const completeImmediatePlanUpgrade = async ({ pending, paymentId }) => {
  const prorationPaymentId = pending.proration_payment_id ??
    (pending.razorpay_payment_id?.startsWith("pay_") ? pending.razorpay_payment_id : null);
  const subscription = await fetchRazorpaySubscription(pending.razorpay_subscription_id);
  const [plan] = await sql`
    SELECT COALESCE(tax_mapping.razorpay_plan_id, mapping.razorpay_plan_id,
                    plan.razorpay_plan_id) AS razorpay_plan_id,
           COALESCE(mapping.amount, tax_mapping.taxable_amount, plan.price) AS price
    FROM "Plans" plan
    LEFT JOIN "RazorpayPlanCurrencyMappings" mapping
      ON mapping.plan_id = plan.id AND mapping.currency = ${pending.currency ?? "INR"}
    LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
      ON tax_mapping.plan_id = plan.id AND tax_mapping.currency = ${pending.currency ?? "INR"}
      AND tax_mapping.tax_jurisdiction = COALESCE(${pending.tax_jurisdiction}, 'UNKNOWN')
      AND tax_mapping.tax_rate_bps = COALESCE(${pending.tax_rate_bps}, 0)
    WHERE plan.id = ${pending.plan_id}::uuid
  `;
  if (!plan?.razorpay_plan_id || !plan.price) {
    throw new ApiError(409, "The selected upgrade plan is missing its Razorpay currency configuration. Contact support before retrying.");
  }
  if (subscription.plan_id !== plan.razorpay_plan_id) {
    throw new ApiError(409, "The authorized subscription does not match the selected upgrade plan.");
  }
  const effectiveAt = Math.floor(new Date(pending.start_at).getTime() / 1000);
  const sourceSubscription = await fetchRazorpaySubscription(pending.source_subscription_id);
  const [sourceTrial] = await sql`
    SELECT plan.trial_days,
           EXISTS (
             SELECT 1
             FROM "PendingOrganizationSubscriptionRenewals" paid_change
             WHERE paid_change.organization_id = source_record.organization_id
               AND paid_change.razorpay_subscription_id = source_record.razorpay_subscription_id
               AND paid_change.status = 'completed'
               AND paid_change.proration_payment_id IS NOT NULL
               AND paid_change.start_at > now()
           ) AS has_paid_upgrade_for_current_period
    FROM "OrganizationSubscriptions" source_record
    JOIN "Plans" plan ON plan.id = source_record.plan_id
    WHERE source_record.organization_id = ${pending.organization_id}
      AND source_record.razorpay_subscription_id = ${pending.source_subscription_id}
  `;
  const cancelTrialSubscriptionImmediately = Number(sourceTrial?.trial_days ?? 0) > 0 &&
    Number(sourceSubscription?.start_at ?? 0) > Math.floor(Date.now() / 1000) &&
    isAuthenticatedTrialAuthorization({
      status: sourceSubscription?.status,
      currentStart: sourceSubscription?.current_start,
      currentEnd: sourceSubscription?.current_end,
      hasPaidProrationForCurrentPeriod: Boolean(sourceTrial?.has_paid_upgrade_for_current_period),
    });
  try {
    await scheduleSourceSubscriptionEnd(
      pending.organization_id,
      pending.source_subscription_id,
      effectiveAt,
      { cancelImmediately: cancelTrialSubscriptionImmediately },
    );
  } catch (error) {
    // The replacement has already been authorized. If the previous mandate
    // cannot be stopped, cancel the replacement and return any captured
    // upgrade payment so the organization cannot be charged twice.
    await cancelStaleAuthorizedSubscription({
      subscription,
      paymentId,
      operation: "cancel_upgrade_replacement_after_source_cancel_failure",
    });
    await refundCapturedProration(pending, "refund_upgrade_after_source_cancel_failure");
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'failed', updated_at = now()
      WHERE id = ${pending.id}::uuid AND status = 'pending'
    `;
    throw error;
  }
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO "OrganizationSubscriptions" (
        organization_id, plan_id, razorpay_plan_id, razorpay_subscription_id,
        razorpay_payment_id, quantity, status, start_at, current_start, current_end, currency,
        price, taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction
      ) VALUES (
        ${pending.organization_id}, ${pending.plan_id}, ${plan.razorpay_plan_id},
        ${subscription.id}, ${prorationPaymentId ?? paymentId}, ${pending.quantity}, ${subscription.status},
        ${subscription.start_at ? new Date(Number(subscription.start_at) * 1000) : new Date(pending.start_at)},
        ${subscription.current_start ? new Date(Number(subscription.current_start) * 1000) : null},
        ${subscription.current_end ? new Date(Number(subscription.current_end) * 1000) : null},
        ${pending.currency ?? "INR"}, ${plan.price},
        ${pending.taxable_amount ?? plan.price}, ${pending.tax_rate_bps ?? 0},
        ${pending.tax_amount ?? 0}, ${pending.gross_amount ?? plan.price},
        ${pending.tax_jurisdiction ?? "UNKNOWN"}
      ) ON CONFLICT (razorpay_subscription_id) DO NOTHING
    `;
    const authorizedTrialUpgrade = subscription.status === "authenticated" && effectiveAt > Math.floor(Date.now() / 1000);
    await tx`
      UPDATE "Organizations"
      SET plan_id = ${pending.plan_id},
          subscription_ends_on = CASE
            WHEN ${authorizedTrialUpgrade}
              THEN (to_timestamp(${effectiveAt}) AT TIME ZONE 'Asia/Kolkata')::date
            ELSE NULL
          END
      WHERE id = ${pending.organization_id}
    `;
    await tx`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'completed', razorpay_payment_id = ${paymentId}, updated_at = now()
      WHERE id = ${pending.id}::uuid AND status = 'pending'
    `;
    await tx`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'cancelled', updated_at = now()
      WHERE organization_id = ${pending.organization_id}
        AND id <> ${pending.id}::uuid
        AND (source_subscription_id = ${pending.source_subscription_id}
             OR razorpay_subscription_id = ${pending.source_subscription_id})
        AND status IN ('pending', 'completed')
    `;
    if (pending.enterprise_offer_id) {
      await tx`
        UPDATE "EnterpriseOffers" SET status = 'converted', updated_at = now()
        WHERE id = ${pending.enterprise_offer_id}::uuid AND status = 'quoted'
      `;
    }
  });
};

export const verifyOrganizationPlanUpgradePayment = async ({
  organizationId,
  renewalId,
  orderId,
  paymentId,
  signature,
}) => {
  const [pending] = await sql`
    SELECT id, organization_id, source_subscription_id, plan_id, start_at, currency,
           taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction,
           enterprise_offer_id, razorpay_subscription_id, razorpay_payment_id, razorpay_order_id,
           proration_payment_id, status
    FROM "PendingOrganizationSubscriptionRenewals"
    WHERE id = ${renewalId}::uuid AND organization_id = ${organizationId}
  `;
  if (!pending) throw new ApiError(404, "This upgrade checkout was not found.");
  const expectedOrderId = pending.razorpay_order_id ?? pending.razorpay_payment_id;
  if (pending.status !== "pending" || expectedOrderId !== orderId) {
    throw new ApiError(410, "This prorated checkout expired. Start the upgrade again from Billing.");
  }
  if (!verifyOrderCheckoutSignature({ orderId, paymentId, signature })) {
    throw new ApiError(400, "Razorpay could not verify the prorated upgrade payment.");
  }
  const [source] = await sql`
    SELECT plan_id FROM "OrganizationSubscriptions"
    WHERE organization_id = ${organizationId}
      AND razorpay_subscription_id = ${pending.source_subscription_id}
  `;
  const [plan] = await sql`SELECT name, price FROM "Plans" WHERE id = ${pending.plan_id}::uuid`;
  if (!source || String(source.plan_id) === String(pending.plan_id) || !plan) {
    throw new ApiError(409, "The selected upgrade no longer matches your current subscription.");
  }
  const payment = await fetchRazorpayPayment(paymentId);
  const order = await fetchRazorpayOrder(orderId);
  const expectedAmount = Math.round(Number(order?.amount ?? 0));
  const minimumSubunits = (pending.currency ?? "INR") === "JPY" ? 1 : 100;
  if (payment.order_id !== orderId || payment.status !== "captured" || expectedAmount < minimumSubunits || Number(payment.amount) !== expectedAmount ||
      (payment.currency && payment.currency !== (pending.currency ?? "INR")) || (order?.currency && order.currency !== (pending.currency ?? "INR"))) {
    throw new ApiError(409, "Razorpay has not captured the prorated upgrade payment.");
  }
  const [target] = await sql`
    SELECT plan.id, plan.name, COALESCE(mapping.amount, tax_mapping.taxable_amount, plan.price) AS currency_price,
           COALESCE(tax_mapping.razorpay_plan_id, mapping.razorpay_plan_id, plan.razorpay_plan_id) AS currency_razorpay_plan_id,
           tax_mapping.razorpay_plan_id AS tax_razorpay_plan_id,
           plan.billing_interval
    FROM "Plans" plan
    LEFT JOIN "RazorpayPlanCurrencyMappings" mapping
      ON mapping.plan_id = plan.id AND mapping.currency = ${pending.currency ?? "INR"}
    LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
      ON tax_mapping.plan_id = plan.id AND tax_mapping.currency = ${pending.currency ?? "INR"}
      AND tax_mapping.tax_jurisdiction = COALESCE(${pending.tax_jurisdiction}, 'UNKNOWN')
      AND tax_mapping.tax_rate_bps = COALESCE(${Number(pending.tax_rate_bps ?? 0)}, 0)
    WHERE plan.id = ${pending.plan_id}::uuid
  `;
  if (!target) throw new ApiError(409, "The selected plan is not configured for this billing currency.");
  if (Number(pending.tax_rate_bps ?? 0) > 0 && !target.tax_razorpay_plan_id) {
    throw new ApiError(409, "The GST-inclusive Razorpay plan is not configured for this upgrade. Contact support before continuing.");
  }
  const razorpayPlanId = target.currency_razorpay_plan_id;
  const effectiveAt = Math.floor(new Date(pending.start_at).getTime() / 1000);
  let targetSubscription = pending.razorpay_subscription_id
    ? await fetchRazorpaySubscription(pending.razorpay_subscription_id).catch(() => null)
    : null;
  if (!targetSubscription) {
    targetSubscription = await createRazorpaySubscription({
      planId: razorpayPlanId,
      quantity: 1,
      billingInterval: target.billing_interval,
      startAtEpoch: effectiveAt,
      expiresInSeconds: 30 * 60,
      notes: {
        visitmi_renewal_id: pending.id,
        visitmi_upgrade_mode: "now",
        visitmi_proration_amount: String(expectedAmount),
      },
    });
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET razorpay_subscription_id = ${targetSubscription.id},
          proration_payment_id = ${paymentId}, updated_at = now()
      WHERE id = ${pending.id}::uuid AND status = 'pending'
    `;
  } else if (pending.proration_payment_id !== paymentId) {
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET proration_payment_id = ${paymentId}, updated_at = now()
      WHERE id = ${pending.id}::uuid AND status = 'pending'
    `;
  }
  const [admin] = await sql`
    SELECT u.first_name, u.last_name, u.email, u.phone
    FROM "Organizations" o JOIN "Users" u ON u.id = o.org_admin_id
    WHERE o.id = ${organizationId}
  `;
  return {
    completed: false,
    subscription_id: targetSubscription.id,
    key_id: getRazorpayKeyId(),
    plan_name: plan.name,
    plan_price: Number(target.currency_price),
    currency: pending.currency ?? "INR",
    prorated_amount: expectedAmount / ((pending.currency ?? "INR") === "JPY" ? 1 : 100),
    effective_at: effectiveAt,
    prefill: {
      name: [admin?.first_name, admin?.last_name].filter(Boolean).join(" "),
      email: admin?.email ?? "",
      contact: admin?.phone ?? "",
    },
  };
};

export const abortOrganizationPlanUpgrade = async ({ organizationId, renewalId }) => {
  const [pending] = await sql`
    SELECT change.id, change.razorpay_subscription_id, change.razorpay_payment_id, change.razorpay_order_id,
           change.enterprise_offer_id,
           proration_payment_id, status, target.type AS target_type, target.is_public AS target_is_public
    FROM "PendingOrganizationSubscriptionRenewals" change
    JOIN "Plans" target ON target.id = change.plan_id
    WHERE change.id = ${renewalId}::uuid AND change.organization_id = ${organizationId}
  `;
  if (!pending) return { cancelled: true };
  if (pending.status === "completed") {
    throw new ApiError(409, "This plan change has already been confirmed.");
  }
  if (pending.status !== "pending") return { cancelled: true };
  if (pending.razorpay_subscription_id) {
    const targetSubscription = await fetchRazorpaySubscription(pending.razorpay_subscription_id);
    if (!["cancelled", "completed", "expired"].includes(targetSubscription.status)) {
      await cancelRazorpaySubscription(pending.razorpay_subscription_id, { atCycleEnd: false });
    }
  }
  const orderId = pending.razorpay_order_id ??
    (pending.razorpay_payment_id?.startsWith("order_") ? pending.razorpay_payment_id : null);
  let paymentId = pending.proration_payment_id ??
    (pending.razorpay_payment_id?.startsWith("pay_") ? pending.razorpay_payment_id : null);
  if (!paymentId && orderId) {
    const { items = [] } = await listRazorpayOrderPayments(orderId).catch(() => ({ items: [] }));
    paymentId = items.find((item) => item.status === "captured")?.id ?? null;
  }
  if (paymentId) {
    const payment = await fetchRazorpayPayment(paymentId).catch(() => null);
    if (payment?.status === "captured" && Number(payment.amount_refunded ?? 0) < Number(payment.amount ?? 0)) {
      await refundRazorpayPayment(paymentId);
    }
  }
  const isPrivateEnterpriseQuote =
    String(pending.target_type).toLowerCase() === "enterprise" &&
    pending.target_is_public === false &&
    pending.enterprise_offer_id != null;
  await sql`
    UPDATE "PendingOrganizationSubscriptionRenewals"
    SET status = CASE WHEN ${isPrivateEnterpriseQuote} THEN 'offered' ELSE 'failed' END,
        expires_at = CASE WHEN ${isPrivateEnterpriseQuote}
          THEN 'infinity'::timestamptz ELSE expires_at END,
        razorpay_subscription_id = CASE WHEN ${isPrivateEnterpriseQuote} THEN NULL ELSE razorpay_subscription_id END,
        razorpay_payment_id = CASE WHEN ${isPrivateEnterpriseQuote} THEN NULL ELSE razorpay_payment_id END,
        razorpay_order_id = CASE WHEN ${isPrivateEnterpriseQuote} THEN NULL ELSE razorpay_order_id END,
        proration_payment_id = CASE WHEN ${isPrivateEnterpriseQuote} THEN NULL ELSE proration_payment_id END,
        updated_at = now()
    WHERE id = ${renewalId}::uuid AND organization_id = ${organizationId} AND status = 'pending'
  `;
  return { cancelled: true };
};

export const verifyOrganizationSubscriptionRenewal = async ({
  organizationId,
  renewalId,
  paymentId,
  subscriptionId,
  signature,
}) => {
  const [pending] = await sql`
    SELECT id, organization_id, source_subscription_id, plan_id, quantity,
           taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction,
           start_at, currency, enterprise_offer_id, razorpay_subscription_id, razorpay_payment_id,
           razorpay_order_id, proration_payment_id, restores_renewal_id, status, expires_at
    FROM "PendingOrganizationSubscriptionRenewals"
    WHERE id = ${renewalId}::uuid AND organization_id = ${organizationId}
  `;
  if (!pending) throw new ApiError(404, "Renewal checkout was not found. Start renewal again.");
  if (pending.status === "completed") {
    const [currentPlan] = await sql`SELECT plan_id FROM "Organizations" WHERE id = ${organizationId}`;
    const [targetPlan] = await sql`
      SELECT plan.name, COALESCE(mapping.amount, tax_mapping.taxable_amount, plan.price) AS currency_price,
             plan.billing_interval
      FROM "Plans" plan
      LEFT JOIN "RazorpayPlanCurrencyMappings" mapping
        ON mapping.plan_id = plan.id AND mapping.currency = ${pending.currency ?? "INR"}
      LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
        ON tax_mapping.plan_id = plan.id AND tax_mapping.currency = ${pending.currency ?? "INR"}
        AND tax_mapping.tax_jurisdiction = COALESCE(${pending.tax_jurisdiction}, 'UNKNOWN')
        AND tax_mapping.tax_rate_bps = COALESCE(${pending.tax_rate_bps}, 0)
      WHERE plan.id = ${pending.plan_id}::uuid
    `;
    const scheduled = String(currentPlan?.plan_id) !== String(pending.plan_id);
    return {
      completed: true,
      scheduled,
      applied_now: !scheduled,
      restored_scheduled_plan_change: Boolean(pending.restores_renewal_id),
      plan_name: targetPlan?.name,
      plan_price: Number(targetPlan?.currency_price),
      currency: pending.currency ?? "INR",
      billing_interval: targetPlan?.billing_interval,
      effective_at: Math.floor(new Date(pending.start_at).getTime() / 1000),
    };
  }
  if (pending.razorpay_subscription_id !== subscriptionId ||
      !verifySubscriptionCheckoutSignature({ paymentId, subscriptionId, signature })) {
    throw new ApiError(400, "Razorpay could not verify this renewal authorization.");
  }

  const subscription = await fetchRazorpaySubscription(subscriptionId);
  if (pending.status !== "pending" || new Date(pending.expires_at).getTime() < Date.now()) {
    if (subscription.notes?.visitmi_renewal_id === pending.id) {
      await cancelStaleAuthorizedSubscription({
        subscription,
        paymentId,
        operation: "expired_renewal_checkout",
      });
      if (subscription.notes?.visitmi_upgrade_mode === "now") {
        await refundCapturedProration(pending, "expired_upgrade_proration_refund");
      }
    }
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = CASE WHEN status = 'pending' THEN 'expired' ELSE status END,
          updated_at = now()
      WHERE id = ${renewalId}::uuid AND organization_id = ${organizationId}
    `;
    throw new ApiError(410, "This renewal checkout expired. Start renewal again.");
  }
  if (subscription.notes?.visitmi_renewal_id !== pending.id ||
      !["authenticated", "active"].includes(subscription.status) ||
      Number(subscription.quantity ?? 1) !== Number(pending.quantity)) {
    throw new ApiError(409, "Razorpay has not authorized this renewal for the selected subscription.");
  }
  const [plan] = await sql`
    SELECT plan.id, plan.name, COALESCE(mapping.amount, plan.price) AS currency_price,
           COALESCE(tax_mapping.razorpay_plan_id, mapping.razorpay_plan_id, plan.razorpay_plan_id) AS razorpay_plan_id,
            plan.billing_interval, pending.taxable_amount, pending.tax_rate_bps, pending.tax_amount, pending.gross_amount, pending.tax_jurisdiction
    FROM "Plans" plan
    LEFT JOIN "RazorpayPlanCurrencyMappings" mapping
      ON mapping.plan_id = plan.id AND mapping.currency = ${pending.currency ?? "INR"}
    JOIN "PendingOrganizationSubscriptionRenewals" pending ON pending.plan_id = plan.id AND pending.id = ${pending.id}::uuid
    LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
      ON tax_mapping.plan_id = plan.id AND tax_mapping.currency = ${pending.currency ?? "INR"}
      AND tax_mapping.tax_jurisdiction = COALESCE(pending.tax_jurisdiction, 'UNKNOWN')
      AND tax_mapping.tax_rate_bps = COALESCE(pending.tax_rate_bps, 0)
    WHERE plan.id = ${pending.plan_id}::uuid
  `;
  if (!plan?.razorpay_plan_id || subscription.plan_id !== plan.razorpay_plan_id) {
    throw new ApiError(400, "The authorized subscription does not match the selected plan.");
  }
  const [source] = await sql`
    SELECT plan_id FROM "OrganizationSubscriptions"
    WHERE organization_id = ${organizationId}
      AND razorpay_subscription_id = ${pending.source_subscription_id}
  `;
  if (!source) throw new ApiError(409, "The current subscription for this change was not found.");
  if (pending.restores_renewal_id) {
    if (String(source.plan_id) !== String(pending.plan_id)) {
      throw new ApiError(409, "The current-plan renewal no longer matches the scheduled change.");
    }
    return completeRestoredSubscriptionRenewal({
      organizationId,
      renewalId: pending.id,
      paymentId,
    });
  }
  if (String(source.plan_id) !== String(pending.plan_id)) {
    const mode = subscription.notes?.visitmi_upgrade_mode;
    if (!["now", "renewal"].includes(mode)) {
      throw new ApiError(409, "The selected plan-change mode could not be verified.");
    }
    const effectiveAt = Math.floor(new Date(pending.start_at).getTime() / 1000);
    const prorationAmount = Math.max(0, Math.round(Number(subscription.notes?.visitmi_proration_amount ?? 0)));
    if (mode === "renewal") {
      await completeScheduledPlanChange({ pending, paymentId });
      return {
        completed: true,
        scheduled: true,
        plan_name: plan.name,
        plan_price: Number(plan.currency_price),
        currency: pending.currency ?? "INR",
        billing_interval: plan.billing_interval,
        effective_at: effectiveAt,
      };
    }
    if (prorationAmount < ((pending.currency ?? "INR") === "JPY" ? 1 : 100)) {
      await completeImmediatePlanUpgrade({ pending, paymentId });
      return {
        completed: true,
        applied_now: true,
        plan_name: plan.name,
        plan_price: Number(plan.currency_price),
        currency: pending.currency ?? "INR",
        billing_interval: plan.billing_interval,
        effective_at: effectiveAt,
        proration_amount: 0,
      };
    }
    const capturedProration = await resolveCapturedProrationPayment({
      pending,
      expectedAmount: prorationAmount,
      candidatePaymentId: paymentId,
    });
    if (!capturedProration) {
      throw new ApiError(409, "Visit MI could not confirm the prorated payment for this upgrade. Your current plan is unchanged. If your bank shows a debit, do not retry the upgrade yet; contact support so the payment can be checked.");
    }
    await completeImmediatePlanUpgrade({
      pending: { ...pending, razorpay_payment_id: capturedProration.paymentId },
      paymentId,
    });
    return {
      completed: true,
      applied_now: true,
      plan_name: plan.name,
      plan_price: Number(plan.currency_price),
      currency: pending.currency ?? "INR",
      billing_interval: plan.billing_interval,
      effective_at: effectiveAt,
      proration_amount: prorationAmount / ((pending.currency ?? "INR") === "JPY" ? 1 : 100),
    };
  }

  await sql.begin(async (tx) => {
    const [claimed] = await tx`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'completed', razorpay_payment_id = ${paymentId}, updated_at = now()
      WHERE id = ${pending.id}::uuid AND status = 'pending'
      RETURNING id
    `;
    if (!claimed) return;
    if (pending.source_subscription_id) {
      await tx`
        UPDATE "OrganizationSubscriptions"
        SET cancel_at_cycle_end = false, updated_at = now()
        WHERE organization_id = ${organizationId}
          AND razorpay_subscription_id = ${pending.source_subscription_id}
      `;
    }
    await tx`
      INSERT INTO "OrganizationSubscriptions" (
        organization_id, plan_id, razorpay_plan_id, razorpay_subscription_id,
        razorpay_payment_id, quantity, status, start_at, current_start, current_end, currency,
        price, taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction
      ) VALUES (
        ${organizationId}, ${pending.plan_id}, ${plan.razorpay_plan_id},
        ${subscription.id}, ${paymentId}, ${pending.quantity}, ${subscription.status},
        ${new Date(Number(subscription.start_at ?? Math.floor(new Date(pending.start_at).getTime() / 1000)) * 1000)},
        ${subscription.current_start ? new Date(Number(subscription.current_start) * 1000) : null},
        ${subscription.current_end ? new Date(Number(subscription.current_end) * 1000) : null},
        ${pending.currency ?? "INR"}, ${plan.currency_price}, ${plan.taxable_amount ?? plan.currency_price},
        ${plan.tax_rate_bps ?? 0}, ${plan.tax_amount ?? 0},
        ${plan.gross_amount ?? plan.currency_price}, ${plan.tax_jurisdiction ?? 'UNKNOWN'}
      )
    `;
    const startAtEpoch = Number(subscription.start_at ?? 0);
    const isFutureTrialStart =
      startAtEpoch > Math.floor(Date.now() / 1000) && !subscription.current_end;
    let renewalSubscriptionEndsOn = null;
    if (isFutureTrialStart) {
      const [calculatedEnd] = await tx`
        SELECT to_char(
          (to_timestamp(${startAtEpoch}) AT TIME ZONE 'Asia/Kolkata')::date - 1::int,
          'YYYY-MM-DD'
        ) AS access_end_date
      `;
      renewalSubscriptionEndsOn = calculatedEnd?.access_end_date ?? null;
    }
    await tx`
      UPDATE "Organizations"
      SET plan_id = ${pending.plan_id}, subscription_ends_on = ${renewalSubscriptionEndsOn}
      WHERE id = ${organizationId}
    `;
  });
  return { completed: true };
};

export const reconcileOrganizationPlanUpgrade = async ({ organizationId, renewalId }) => {
  const [pending] = await sql`
    SELECT id, organization_id, source_subscription_id, plan_id, quantity, start_at,
           expires_at, currency, taxable_amount, tax_rate_bps, tax_amount,
           gross_amount, tax_jurisdiction, enterprise_offer_id, razorpay_subscription_id,
           razorpay_payment_id, razorpay_order_id, proration_payment_id, status
    FROM "PendingOrganizationSubscriptionRenewals"
    WHERE id = ${renewalId}::uuid AND organization_id = ${organizationId}
  `;
  if (!pending) throw new ApiError(404, "This upgrade checkout was not found.");
  if (pending.status === "completed") {
    const [plan] = await sql`SELECT name FROM "Plans" WHERE id = ${pending.plan_id}::uuid`;
    const [organization] = await sql`SELECT plan_id FROM "Organizations" WHERE id = ${organizationId}`;
    const scheduled = String(organization?.plan_id) !== String(pending.plan_id);
    return { completed: true, scheduled, applied_now: !scheduled, plan_name: plan?.name };
  }
  if (pending.status !== "pending" || !pending.razorpay_subscription_id) {
    throw new ApiError(409, "This upgrade cannot be reconciled. Check Billing before starting another checkout.");
  }

  const subscription = await fetchRazorpaySubscription(pending.razorpay_subscription_id);
  const mode = subscription.notes?.visitmi_upgrade_mode;
  if (subscription.notes?.visitmi_renewal_id !== pending.id ||
      !["now", "renewal"].includes(mode) ||
      !["authenticated", "active"].includes(subscription.status) ||
      Number(subscription.quantity ?? 1) !== Number(pending.quantity)) {
    throw new ApiError(409, "Razorpay has not confirmed this upgrade authorization yet.");
  }
  const [plan] = await sql`
    SELECT plan.name, plan.billing_interval, COALESCE(mapping.amount, plan.price) AS plan_price,
           COALESCE(tax_mapping.razorpay_plan_id, mapping.razorpay_plan_id, plan.razorpay_plan_id) AS razorpay_plan_id
    FROM "Plans" plan
    LEFT JOIN "RazorpayPlanCurrencyMappings" mapping
      ON mapping.plan_id = plan.id AND mapping.currency = ${pending.currency ?? "INR"}
    LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
      ON tax_mapping.plan_id = plan.id AND tax_mapping.currency = ${pending.currency ?? "INR"}
      AND tax_mapping.tax_jurisdiction = COALESCE(${pending.tax_jurisdiction}, 'UNKNOWN')
      AND tax_mapping.tax_rate_bps = COALESCE(${Number(pending.tax_rate_bps ?? 0)}, 0)
    WHERE plan.id = ${pending.plan_id}::uuid
  `;
  if (!plan?.razorpay_plan_id || subscription.plan_id !== plan.razorpay_plan_id) {
    throw new ApiError(409, "The authorized subscription does not match the selected upgrade plan.");
  }
  if (mode === "renewal") {
    const paymentId = pending.razorpay_payment_id?.startsWith("pay_")
      ? pending.razorpay_payment_id
      : null;
    await completeScheduledPlanChange({ pending, paymentId });
    return {
      completed: true,
      scheduled: true,
      plan_name: plan.name,
      plan_price: Number(plan.plan_price),
      effective_at: Math.floor(new Date(pending.start_at).getTime() / 1000),
    };
  }
  const expectedAmount = Math.max(0, Math.round(Number(subscription.notes?.visitmi_proration_amount ?? 0)));
  if (expectedAmount < ((pending.currency ?? "INR") === "JPY" ? 1 : 100)) {
    await completeImmediatePlanUpgrade({ pending, paymentId: null });
    return {
      completed: true,
      applied_now: true,
      plan_name: plan.name,
      plan_price: Number(plan.plan_price),
      effective_at: Math.floor(new Date(pending.start_at).getTime() / 1000),
      proration_amount: 0,
    };
  }
  const capturedProration = await resolveCapturedProrationPayment({
    pending,
    expectedAmount,
    candidatePaymentId: pending.proration_payment_id ?? pending.razorpay_payment_id,
  });
  if (!capturedProration ||
      (capturedProration.payment.created_at && pending.expires_at &&
        Number(capturedProration.payment.created_at) * 1000 > new Date(pending.expires_at).getTime())) {
    throw new ApiError(409, "Razorpay has not confirmed a captured prorated upgrade payment for this checkout.");
  }
  const [source] = await sql`
    SELECT plan_id FROM "OrganizationSubscriptions"
    WHERE organization_id = ${organizationId}
      AND razorpay_subscription_id = ${pending.source_subscription_id}
  `;
  if (!source || String(source.plan_id) === String(pending.plan_id)) {
    throw new ApiError(409, "The current subscription no longer matches this upgrade.");
  }
  await completeImmediatePlanUpgrade({
    pending: { ...pending, proration_payment_id: capturedProration.paymentId },
    paymentId: capturedProration.paymentId,
  });
  return {
    completed: true,
    applied_now: true,
    plan_name: plan.name,
    currency: pending.currency ?? "INR",
    billing_interval: plan.billing_interval,
    effective_at: Math.floor(new Date(pending.start_at).getTime() / 1000),
    proration_amount: expectedAmount / ((pending.currency ?? "INR") === "JPY" ? 1 : 100),
  };
};

export const getOrganizationBillingService = async (organizationId) => {
  const records = await sql`
    SELECT os.plan_id, os.razorpay_subscription_id,
           COALESCE(os.razorpay_payment_id, pending.razorpay_payment_id) AS razorpay_payment_id,
           os.status,
           os.cancel_at_cycle_end, os.current_start, os.current_end,
           os.updated_at AS subscription_updated_at,
           os.currency,
           os.quantity, os.created_at AS subscription_created_at, os.price AS base_price,
           os.taxable_amount, os.tax_rate_bps, os.tax_amount, os.gross_amount, os.tax_jurisdiction,
           p.name AS plan_name, COALESCE(currency_mapping.amount, p.price) AS plan_price,
           p.billing_interval,
           o.name AS organization_name, o.email AS billing_email,
           o.phone::text AS billing_phone,
           u.first_name AS admin_first_name, u.last_name AS admin_last_name
    FROM "OrganizationSubscriptions" os
    LEFT JOIN "PendingOrganizationSignups" pending
      ON pending.razorpay_subscription_id = os.razorpay_subscription_id
    JOIN "Plans" p ON p.id = os.plan_id
    LEFT JOIN "RazorpayPlanCurrencyMappings" currency_mapping
      ON currency_mapping.plan_id = p.id
      AND currency_mapping.currency = os.currency
    JOIN "Organizations" o ON o.id = os.organization_id
    LEFT JOIN "Users" u ON u.id = o.org_admin_id
    WHERE os.organization_id = ${organizationId}
    ORDER BY
      (os.plan_id = o.plan_id) DESC,
      (os.cancel_at_cycle_end = false) DESC,
      (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
      (COALESCE(os.start_at, os.created_at) <= now()) DESC,
      os.created_at DESC
    LIMIT 12
  `;
  const record = records[0];

  if (!record) {
    return { subscription: null, payment_method: null, latest_payment: null, scheduled_plan_change: null, transactions: [] };
  }

  const [subscription, invoiceCollections] = await Promise.all([
    fetchRazorpaySubscription(record.razorpay_subscription_id),
    Promise.all(records.map((subscriptionRecord) =>
      listRazorpaySubscriptionInvoices(subscriptionRecord.razorpay_subscription_id)
        .catch(() => ({ items: [] })),
    )),
  ]);
  const latestInvoiceCollection = invoiceCollections[0] ?? { items: [] };
  const billingCurrency = normalizeRazorpayCurrency(record.currency ?? "INR");
  const allInvoiceItems = records.flatMap((subscriptionRecord, index) => {
    const items = Array.isArray(invoiceCollections[index]?.items) ? invoiceCollections[index].items : [];
    return items.map((invoice) => ({
      ...invoice,
      visitmi_plan_name: subscriptionRecord.plan_name,
      visitmi_subscription_id: subscriptionRecord.razorpay_subscription_id,
    }));
  });
  let contractedPrice = Number(record.plan_price);
  if (subscription?.plan_id) {
    try {
      const providerPlan = await fetchRazorpayPlan(subscription.plan_id);
      const amountInSubunits = Number(providerPlan?.item?.amount);
      const multiplier = billingCurrency === "JPY" ? 1 : 100;
      if (providerPlan?.item?.currency === billingCurrency && Number.isFinite(amountInSubunits) && amountInSubunits >= 0) {
        contractedPrice = amountInSubunits / multiplier;
      }
    } catch {
      // Billing history should remain available if Razorpay's plan lookup is unavailable.
    }
  }

  let paymentMethod = null;
  let latestPayment = null;
  // Trial subscriptions do not always have an invoice yet. Keep the checkout
  // authorization visible by resolving its payment reference from either the
  // subscription row or its pending-signup record.
  const paymentId = record.razorpay_payment_id ||
    [...(Array.isArray(latestInvoiceCollection?.items) ? latestInvoiceCollection.items : [])]
      .sort((a, b) => Number(b.issued_at ?? b.created_at ?? 0) - Number(a.issued_at ?? a.created_at ?? 0))
      .find((invoice) => invoice.payment_id)?.payment_id || null;
  if (paymentId) {
    try {
      const payment = await fetchRazorpayPayment(paymentId);
      let card = payment?.card ?? null;
      if (payment?.method === "card") {
        if (!card) {
          try {
            card = await fetchRazorpayPaymentCard(paymentId);
          } catch {
            // Payment responses often include masked card data directly.
          }
        }
      }
      paymentMethod = {
        method: payment?.method ?? subscription?.payment_method ?? null,
        status: payment?.status ?? null,
        card: card ? {
          last4: card.last4 ?? null,
          network: card.network ?? null,
          type: card.type ?? null,
          issuer: card.issuer ?? null,
          name: card.name ?? null,
          expiry_month: card.expiry_month ?? null,
          expiry_year: card.expiry_year ?? null,
        } : null,
        upi_vpa: payment?.vpa
          ? `${String(payment.vpa).split("@")[0].slice(0, 1)}••••@${String(payment.vpa).split("@")[1] ?? ""}`
          : null,
        bank: payment?.bank ?? null,
        wallet: payment?.wallet ?? null,
      };
      latestPayment = {
        id: payment.id,
        status: payment.status ?? null,
        currency: payment.currency ?? "INR",
        amount: Number(payment.amount ?? 0),
        amount_refunded: Number(payment.amount_refunded ?? 0),
        refund_status: payment.refund_status ?? null,
        created_at: Number(payment.created_at ?? 0),
      };
    } catch {
      // Preserve the authorization reference when Razorpay no longer returns
      // its payment resource (for example, a refunded trial authorization).
      latestPayment = {
        id: paymentId,
        status: null,
        currency: billingCurrency,
        amount: null,
        amount_refunded: null,
        refund_status: null,
        created_at: 0,
        details_available: false,
      };
      paymentMethod = {
        method: subscription?.payment_method ?? null,
        status: null,
        card: null,
        upi_vpa: null,
        bank: null,
        wallet: null,
      };
    }
  } else if (subscription?.payment_method) {
    paymentMethod = {
      method: subscription.payment_method,
      status: null,
      card: null,
      upi_vpa: null,
      bank: null,
      wallet: null,
    };
  }

  const invoices = allInvoiceItems;
  const [scheduledPlanChange] = await sql`
    SELECT change.id, target.name AS plan_name, COALESCE(target_mapping.amount, target.price) AS plan_price,
           change.taxable_amount, change.tax_rate_bps, change.tax_amount, change.gross_amount,
           target.billing_interval, change.start_at, source_plan.name AS source_plan_name,
           true AS can_cancel,
           (change.razorpay_subscription_id IS NOT NULL AND change.razorpay_subscription_id <> change.source_subscription_id) AS requires_current_plan_reauthorization,
           (change.razorpay_subscription_id IS NOT NULL AND change.razorpay_subscription_id <> change.source_subscription_id AND lower(source_plan.type) = 'basic') AS requires_basic_reauthorization
    FROM "PendingOrganizationSubscriptionRenewals" change
    JOIN "Plans" target ON target.id = change.plan_id
    LEFT JOIN "RazorpayPlanCurrencyMappings" target_mapping
      ON target_mapping.plan_id = target.id AND target_mapping.currency = change.currency
    JOIN "Organizations" organization ON organization.id = change.organization_id
    JOIN "OrganizationSubscriptions" source
      ON source.organization_id = change.organization_id
     AND source.razorpay_subscription_id = change.source_subscription_id
    JOIN "Plans" source_plan ON source_plan.id = source.plan_id
    WHERE change.organization_id = ${organizationId}
      AND change.status = 'completed'
      AND change.start_at > now()
      AND organization.plan_id <> change.plan_id
      AND source.plan_id = organization.plan_id
      AND change.source_subscription_id = ${record.razorpay_subscription_id}
    ORDER BY change.created_at DESC LIMIT 1
  `;
  const [cancelledScheduledPlanChange] = await sql`
    SELECT (
      ${Boolean(record.cancel_at_cycle_end)} AND EXISTS (
        SELECT 1
        FROM "PendingOrganizationSubscriptionRenewals" change
        WHERE change.organization_id = ${organizationId}
          AND change.source_subscription_id = ${record.razorpay_subscription_id}
          AND change.plan_id <> ${record.plan_id}::uuid
          AND change.status = 'cancelled'
          AND change.razorpay_subscription_id IS NOT NULL
          AND change.start_at > now()
          AND change.updated_at > ${record.subscription_updated_at}
          AND NOT EXISTS (
            SELECT 1
            FROM "PendingOrganizationSubscriptionRenewals" basic_renewal
            WHERE basic_renewal.organization_id = change.organization_id
              AND basic_renewal.source_subscription_id = change.source_subscription_id
              AND basic_renewal.plan_id = ${record.plan_id}::uuid
              AND basic_renewal.status = 'completed'
              AND basic_renewal.start_at > now()
              AND basic_renewal.created_at > change.updated_at
          )
      )
    ) AS requires_current_plan_reauthorization,
    (
      ${Boolean(record.cancel_at_cycle_end)} AND EXISTS (
        SELECT 1
        FROM "PendingOrganizationSubscriptionRenewals" change
        JOIN "Plans" source_plan ON source_plan.id = ${record.plan_id}::uuid
        JOIN "Plans" target_plan ON target_plan.id = change.plan_id
        WHERE change.organization_id = ${organizationId}
          AND change.source_subscription_id = ${record.razorpay_subscription_id}
          AND change.plan_id <> ${record.plan_id}::uuid
          AND change.status = 'cancelled'
          AND change.razorpay_subscription_id IS NOT NULL
          AND lower(source_plan.type) = 'basic'
          AND lower(target_plan.type) = 'business'
          AND change.start_at > now()
          AND change.updated_at > ${record.subscription_updated_at}
          AND NOT EXISTS (
            SELECT 1
            FROM "PendingOrganizationSubscriptionRenewals" basic_renewal
            WHERE basic_renewal.organization_id = change.organization_id
              AND basic_renewal.source_subscription_id = change.source_subscription_id
              AND basic_renewal.plan_id = ${record.plan_id}::uuid
              AND basic_renewal.status = 'completed'
              AND basic_renewal.start_at > now()
              AND basic_renewal.created_at > change.updated_at
          )
      )
    ) AS requires_basic_reauthorization
  `;
  const [enterpriseUpgradeOffer] = await sql`
    SELECT change.id, change.status AS offer_status, target.id AS plan_id, target.name AS plan_name,
           COALESCE(offer_mapping.amount, target.price) AS plan_price,
           target.billing_interval, change.start_at, change.currency,
           target.no_of_users AS users, target.no_of_admins AS admins,
           target.no_of_visitors AS visitors, target.storage_gb, target.features
    FROM "PendingOrganizationSubscriptionRenewals" change
    JOIN "Plans" target ON target.id = change.plan_id
    LEFT JOIN "EnterpriseOffers" enterprise_offer ON enterprise_offer.id = change.enterprise_offer_id
    LEFT JOIN "RazorpayPlanCurrencyMappings" offer_mapping
      ON offer_mapping.plan_id = target.id AND offer_mapping.currency = change.currency
    WHERE change.organization_id = ${organizationId}
      AND change.source_subscription_id = ${record.razorpay_subscription_id}
      AND change.status IN ('offered', 'pending')
      AND (change.enterprise_offer_id IS NULL OR enterprise_offer.status = 'quoted')
      AND lower(target.type) = 'enterprise'
      AND target.is_public IS FALSE
      AND change.start_at > now()
    ORDER BY change.created_at DESC LIMIT 1
  `;
  const [scheduledRenewal] = await sql`
    SELECT change.id, change.start_at, change.razorpay_subscription_id
    FROM "PendingOrganizationSubscriptionRenewals" change
    WHERE change.organization_id = ${organizationId}
      AND change.source_subscription_id = ${record.razorpay_subscription_id}
      AND change.plan_id = ${record.plan_id}::uuid
      AND change.status = 'completed'
      AND change.start_at > now()
    ORDER BY change.created_at DESC LIMIT 1
  `;
  const chargeTaxByPaymentId = new Map();
  const prorationTaxByPaymentId = new Map();
  const invoicePaymentIds = [...new Set([
    ...invoices.map((invoice) => invoice.payment_id),
    latestPayment?.id,
  ].filter(Boolean))];
  if (invoicePaymentIds.length > 0) {
    const [chargeRows, prorationRows] = await Promise.all([
      sql`
        SELECT razorpay_payment_id, currency, tax_jurisdiction, tax_rate_bps,
               taxable_amount, tax_amount, gross_amount, tax_collected
        FROM "OrganizationSubscriptionCharges"
        WHERE organization_id = ${organizationId}
          AND razorpay_payment_id = ANY(${invoicePaymentIds})
      `,
      sql`
        SELECT proration_payment_id, currency, tax_jurisdiction, tax_rate_bps,
               taxable_amount, tax_amount, gross_amount
        FROM "PendingOrganizationSubscriptionRenewals"
        WHERE organization_id = ${organizationId}
          AND proration_payment_id = ANY(${invoicePaymentIds})
      `,
    ]);
    for (const row of chargeRows) chargeTaxByPaymentId.set(row.razorpay_payment_id, row);
    for (const row of prorationRows) prorationTaxByPaymentId.set(row.proration_payment_id, row);
  }
  const getStoredPaymentTax = (paymentId, total, currency, status = "paid") => {
    const scale = currency === "JPY" ? 1 : 100;
    const chargeSnap = paymentId ? chargeTaxByPaymentId.get(paymentId) : null;
    const chargeMatches = Boolean(
      chargeSnap && currency === chargeSnap.currency &&
      Number.isFinite(Number(chargeSnap.gross_amount)) &&
      Number(total) === Math.round(Number(chargeSnap.gross_amount) * scale),
    );
    if (chargeMatches) {
      return {
        taxable_amount: Math.round(Number(chargeSnap.taxable_amount) * scale),
        tax_rate_bps: Number(chargeSnap.tax_rate_bps ?? 0),
        tax_amount: Math.round(Number(chargeSnap.tax_amount ?? 0) * scale),
        tax_jurisdiction: chargeSnap.tax_jurisdiction ?? "UNKNOWN",
        tax_collected: Boolean(chargeSnap.tax_collected || Number(chargeSnap.tax_amount) > 0),
      };
    }
    const prorationSnap = paymentId ? prorationTaxByPaymentId.get(paymentId) : null;
    const prorationMatches = Boolean(
      prorationSnap && currency === prorationSnap.currency &&
      Number.isFinite(Number(prorationSnap.gross_amount)) &&
      Number(total) === Math.round(Number(prorationSnap.gross_amount) * scale),
    );
    if (prorationMatches) {
      const taxAmount = Math.round(Number(prorationSnap.tax_amount ?? 0) * scale);
      return {
        taxable_amount: Math.round(Number(prorationSnap.taxable_amount) * scale),
        tax_rate_bps: Number(prorationSnap.tax_rate_bps ?? 0),
        tax_amount: taxAmount,
        tax_jurisdiction: prorationSnap.tax_jurisdiction ?? "UNKNOWN",
        tax_collected: status === "paid" && taxAmount > 0,
      };
    }
    return {
      taxable_amount: Number(total),
      tax_rate_bps: 0,
      tax_amount: 0,
      tax_jurisdiction: "UNKNOWN",
      tax_collected: false,
    };
  };
  const transactions = invoices.map((invoice) => {
    const currency = invoice.currency ?? billingCurrency;
    const invoiceTotal = Number(invoice.amount ?? 0);
    const tax = getStoredPaymentTax(invoice.payment_id, invoiceTotal, currency, invoice.status);

    return {
    id: invoice.id,
    invoice_number: invoice.invoice_number ?? invoice.id,
    status: invoice.status,
    currency,
    amount: invoiceTotal,
    amount_paid: Number(invoice.amount_paid ?? 0),
    ...tax,
    issued_at: Number(invoice.issued_at ?? invoice.date ?? invoice.created_at ?? 0),
    paid_at: invoice.paid_at == null ? null : Number(invoice.paid_at),
    payment_id: invoice.payment_id ?? null,
    short_url: invoice.short_url ?? null,
    description: invoice.description ?? invoice.visitmi_plan_name ?? null,
  }; });
  if (
    subscription?.notes?.visitmi_upgrade_mode === "now" &&
    Number(subscription.notes.visitmi_proration_amount ?? 0) >= 100 &&
    latestPayment?.status === "captured" &&
    !transactions.some((transaction) => transaction.payment_id === latestPayment.id)
  ) {
    const upgradeTax = getStoredPaymentTax(
      latestPayment.id,
      latestPayment.amount ?? 0,
      latestPayment.currency ?? billingCurrency,
      latestPayment.status === "captured" ? "paid" : "unpaid",
    );
    transactions.push({
      id: latestPayment.id,
      invoice_number: latestPayment.id,
      status: "paid",
      currency: latestPayment.currency,
      amount: latestPayment.amount ?? 0,
      amount_paid: latestPayment.amount ?? 0,
      issued_at: latestPayment.created_at,
      paid_at: latestPayment.created_at,
      payment_id: latestPayment.id,
      short_url: null,
      description: "Pro-rated plan upgrade payment",
      ...upgradeTax,
    });
  }

  return {
    subscription: {
      id: scheduledRenewal?.razorpay_subscription_id || record.razorpay_subscription_id,
      status: scheduledRenewal ? (subscription?.status === "cancelled" ? "authenticated" : (subscription?.status ?? record.status)) : (subscription?.status ?? record.status),
      cancel_at_cycle_end: scheduledRenewal ? false : Boolean(record.cancel_at_cycle_end || subscription?.cancel_at_cycle_end),
      start_at: (scheduledRenewal && !subscription?.start_at)
        ? Math.floor(new Date(scheduledRenewal.start_at).getTime() / 1000)
        : (subscription?.start_at ?? null),
      current_start: subscription?.current_start ?? record.current_start,
      current_end: subscription?.current_end ?? record.current_end,
      charge_at: subscription?.charge_at ?? null,
      quantity: Number(subscription?.quantity ?? record.quantity ?? 1),
      plan_name: record.plan_name,
      plan_price: contractedPrice,
      base_price: Number(record.base_price ?? record.plan_price),
      taxable_amount: Number(record.taxable_amount ?? record.base_price ?? record.plan_price),
      tax_rate_bps: Number(record.tax_rate_bps ?? 0),
      tax_amount: Number(record.tax_amount ?? 0),
      gross_amount: Number(record.gross_amount ?? contractedPrice),
      tax_jurisdiction: record.tax_jurisdiction ?? "UNKNOWN",
      currency: billingCurrency,
      billing_interval: record.billing_interval,
      // This row is inserted only after checkout authorization is verified.
      activated_at: Math.floor(new Date(record.subscription_created_at).getTime() / 1000),
      created_at: Number(subscription?.created_at ?? Math.floor(new Date(record.subscription_created_at).getTime() / 1000)),
      customer: {
        name: [record.admin_first_name, record.admin_last_name].filter(Boolean).join(" ") || record.organization_name,
        email: record.billing_email,
        phone: record.billing_phone,
      },
    },
    payment_method: paymentMethod,
    latest_payment: latestPayment,
    scheduled_plan_change: scheduledPlanChange ? {
      id: scheduledPlanChange.id,
      plan_name: scheduledPlanChange.plan_name,
      plan_price: Number(scheduledPlanChange.plan_price),
      taxable_amount: Number(scheduledPlanChange.taxable_amount ?? scheduledPlanChange.plan_price),
      tax_rate_bps: Number(scheduledPlanChange.tax_rate_bps ?? 0),
      tax_amount: Number(scheduledPlanChange.tax_amount ?? 0),
      gross_amount: Number(scheduledPlanChange.gross_amount ?? scheduledPlanChange.plan_price),
      billing_interval: scheduledPlanChange.billing_interval,
      effective_at: Math.floor(new Date(scheduledPlanChange.start_at).getTime() / 1000),
      can_cancel: Boolean(scheduledPlanChange.can_cancel),
      requires_basic_reauthorization: Boolean(scheduledPlanChange.requires_basic_reauthorization),
      requires_current_plan_reauthorization: Boolean(scheduledPlanChange.requires_current_plan_reauthorization),
      source_plan_name: scheduledPlanChange.source_plan_name,
    } : null,
    enterprise_upgrade_offer: enterpriseUpgradeOffer ? {
      id: enterpriseUpgradeOffer.id,
      status: enterpriseUpgradeOffer.offer_status,
      plan_id: enterpriseUpgradeOffer.plan_id,
      plan_name: enterpriseUpgradeOffer.plan_name,
      plan_price: Number(enterpriseUpgradeOffer.plan_price),
      billing_interval: enterpriseUpgradeOffer.billing_interval,
      effective_at: Math.floor(new Date(enterpriseUpgradeOffer.start_at).getTime() / 1000),
      currency: enterpriseUpgradeOffer.currency ?? billingCurrency,
      users: enterpriseUpgradeOffer.users == null ? null : Number(enterpriseUpgradeOffer.users),
      admins: enterpriseUpgradeOffer.admins == null ? null : Number(enterpriseUpgradeOffer.admins),
      visitors: enterpriseUpgradeOffer.visitors == null ? null : Number(enterpriseUpgradeOffer.visitors),
      storage_gb: enterpriseUpgradeOffer.storage_gb == null ? null : Number(enterpriseUpgradeOffer.storage_gb),
      features: enterpriseUpgradeOffer.features ?? null,
    } : null,
    cancelled_scheduled_plan_change_requires_basic_reauthorization:
      Boolean(cancelledScheduledPlanChange?.requires_basic_reauthorization),
    cancelled_scheduled_plan_change_requires_current_plan_reauthorization:
      Boolean(cancelledScheduledPlanChange?.requires_current_plan_reauthorization),
    transactions,
    razorpay_key_id: getRazorpayKeyId(),
  };
};

export const cancelOrganizationScheduledPlanChange = async (organizationId) => {
  const [change] = await sql`
    SELECT change.id, change.source_subscription_id, change.razorpay_subscription_id,
           change.razorpay_payment_id, change.start_at, change.plan_id, target.name AS plan_name,
           target.type AS target_plan_type, source.plan_id AS source_plan_id,
           source_plan.type AS source_plan_type,
           source_plan.name AS source_plan_name, source_plan.trial_days AS source_trial_days,
           source.cancel_at_cycle_end AS source_cancel_at_cycle_end,
           source.start_at AS source_start_at, source.current_start AS source_current_start,
           source.current_end AS source_current_end,
           COALESCE(target_tax_mapping.razorpay_plan_id, target_mapping.razorpay_plan_id,
                    target.razorpay_plan_id) AS target_razorpay_plan_id
    FROM "PendingOrganizationSubscriptionRenewals" change
    JOIN "Organizations" organization ON organization.id = change.organization_id
    JOIN "OrganizationSubscriptions" source
      ON source.organization_id = change.organization_id
     AND source.razorpay_subscription_id = change.source_subscription_id
    JOIN "Plans" source_plan ON source_plan.id = source.plan_id
    JOIN "Plans" target ON target.id = change.plan_id
    LEFT JOIN "RazorpayPlanCurrencyMappings" target_mapping
      ON target_mapping.plan_id = target.id AND target_mapping.currency = change.currency
    LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" target_tax_mapping
      ON target_tax_mapping.plan_id = target.id
     AND target_tax_mapping.currency = change.currency
     AND target_tax_mapping.tax_jurisdiction = COALESCE(change.tax_jurisdiction, 'UNKNOWN')
     AND target_tax_mapping.tax_rate_bps = COALESCE(change.tax_rate_bps, 0)
    WHERE change.organization_id = ${organizationId}
      AND change.status = 'completed'
      AND organization.plan_id <> change.plan_id
      AND source.plan_id = organization.plan_id
    ORDER BY change.created_at DESC
    LIMIT 1
  `;
  if (!change) {
    // A client may retry after Razorpay cancellation and the database update
    // succeeded but the HTTP response was lost. Treat the latest cancelled
    // future replacement as the same completed operation, scoped to the
    // organization's currently entitled source subscription.
    const [alreadyCancelled] = await sql`
      SELECT change.id, change.start_at, target.name AS plan_name,
             source_plan.name AS source_plan_name,
             (source.cancel_at_cycle_end AND change.razorpay_subscription_id IS NOT NULL
               AND change.razorpay_subscription_id <> change.source_subscription_id) AS requires_current_plan_reauthorization
      FROM "PendingOrganizationSubscriptionRenewals" change
      JOIN "Organizations" organization ON organization.id = change.organization_id
      JOIN "OrganizationSubscriptions" source
        ON source.organization_id = change.organization_id
       AND source.razorpay_subscription_id = change.source_subscription_id
      JOIN "Plans" source_plan ON source_plan.id = source.plan_id
      JOIN "Plans" target ON target.id = change.plan_id
      WHERE change.organization_id = ${organizationId}
        AND change.status = 'cancelled'
        AND change.start_at > now()
        AND organization.plan_id = source.plan_id
      ORDER BY change.updated_at DESC
      LIMIT 1
    `;
    if (!alreadyCancelled) throw new ApiError(404, "There is no future plan change to cancel.");
    return {
      cancelled: true,
      already_cancelled: true,
      plan_name: alreadyCancelled.plan_name,
      current_plan_name: alreadyCancelled.source_plan_name,
      requires_current_plan_reauthorization: Boolean(alreadyCancelled.requires_current_plan_reauthorization),
      effective_at: Math.floor(new Date(alreadyCancelled.start_at).getTime() / 1000),
    };
  }
  const current = await fetchRazorpaySubscription(change.source_subscription_id);
  if (["cancelled", "completed", "expired"].includes(current.status) &&
      change.razorpay_subscription_id === change.source_subscription_id) {
    throw new ApiError(409, "The current subscription has already ended. Choose a plan from Billing instead.");
  }
  if (current.plan_id === change.target_razorpay_plan_id &&
      change.razorpay_subscription_id === change.source_subscription_id) {
    await reconcileOrganizationPlanUpgrade({ organizationId, renewalId: change.id });
    return {
      cancelled: false,
      already_activated: true,
      plan_name: change.plan_name,
      current_plan_name: change.plan_name,
      effective_at: Math.floor(new Date(change.start_at).getTime() / 1000),
    };
  }

  const replacementId = change.razorpay_subscription_id && change.razorpay_subscription_id !== change.source_subscription_id
    ? change.razorpay_subscription_id
    : null;
  if (replacementId) {
    let replacement = await fetchRazorpaySubscription(replacementId).catch(() => null);
    if (!replacement) throw new ApiError(502, "Could not confirm the scheduled replacement in Razorpay. Refresh Billing before retrying.");
    const replacementStatus = String(replacement.status ?? "").toLowerCase();
    const providerHasStarted = Boolean(replacement.current_start || Number(replacement.paid_count ?? 0) > 0 ||
      replacementStatus === "completed");
    if (providerHasStarted) {
      await reconcileOrganizationPlanUpgrade({ organizationId, renewalId: change.id });
      return {
        cancelled: false,
        already_activated: true,
        plan_name: change.plan_name,
        current_plan_name: change.plan_name,
        effective_at: Math.floor(new Date(change.start_at).getTime() / 1000),
      };
    }
    if (replacement.charge_at && Number(replacement.charge_at) <= Math.floor(Date.now() / 1000)) {
      return {
        cancelled: false,
        provider_state_uncertain: true,
        plan_name: change.plan_name,
        current_plan_name: change.source_plan_name,
        effective_at: Math.floor(new Date(change.start_at).getTime() / 1000),
      };
    }
    if (replacementStatus === "active") {
      return {
        cancelled: false,
        provider_state_uncertain: true,
        plan_name: change.plan_name,
        current_plan_name: change.source_plan_name,
        effective_at: Math.floor(new Date(change.start_at).getTime() / 1000),
      };
    }
    if (!["cancelled", "expired"].includes(replacementStatus)) {
      try {
        const cancelledReplacement = await cancelRazorpaySubscription(replacementId, { atCycleEnd: false });
        replacement = cancelledReplacement?.status
          ? cancelledReplacement
          : await fetchRazorpaySubscription(replacementId);
      } catch {
        replacement = await fetchRazorpaySubscription(replacementId).catch(() => null);
        if (!replacement || !["cancelled", "expired"].includes(String(replacement.status).toLowerCase())) {
          const latestStatus = String(replacement?.status ?? "").toLowerCase();
          const latestHasStarted = Boolean(replacement?.current_start || Number(replacement?.paid_count ?? 0) > 0 ||
            latestStatus === "completed");
          if (latestHasStarted) {
            await reconcileOrganizationPlanUpgrade({ organizationId, renewalId: change.id });
            return {
              cancelled: false,
              already_activated: true,
              plan_name: change.plan_name,
              current_plan_name: change.plan_name,
              effective_at: Math.floor(new Date(change.start_at).getTime() / 1000),
            };
          }
          throw new ApiError(502, "Razorpay has not confirmed cancellation yet. Refresh Billing before retrying.");
        }
      }
      if (!["cancelled", "expired"].includes(String(replacement?.status).toLowerCase())) {
        const latestHasStarted = Boolean(replacement?.current_start || Number(replacement?.paid_count ?? 0) > 0 ||
          String(replacement?.status ?? "").toLowerCase() === "completed");
        if (latestHasStarted) {
          await reconcileOrganizationPlanUpgrade({ organizationId, renewalId: change.id });
          return {
            cancelled: false,
            already_activated: true,
            plan_name: change.plan_name,
            current_plan_name: change.plan_name,
            effective_at: Math.floor(new Date(change.start_at).getTime() / 1000),
          };
        }
        throw new ApiError(502, "Razorpay has not confirmed cancellation yet. Refresh Billing before retrying.");
      }
    }
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'cancelled', updated_at = now()
      WHERE id = ${change.id}::uuid AND organization_id = ${organizationId} AND status = 'completed'
    `;
    return {
      cancelled: true,
      already_cancelled: false,
      plan_name: change.plan_name,
      requires_current_plan_reauthorization: Boolean(current.cancel_at_cycle_end || change.source_cancel_at_cycle_end),
      current_plan_name: change.source_plan_name,
      effective_at: Math.floor(new Date(change.start_at).getTime() / 1000),
    };
  }

  const pending = await fetchRazorpayScheduledSubscriptionChanges(change.source_subscription_id)
    .catch((error) => {
      if (current.has_scheduled_changes === false && current.plan_id !== change.target_razorpay_plan_id) {
        return null;
      }
      throw error;
    });
  const pendingPlanId = pending?.plan_id ?? pending?.plan?.id ??
    pending?.subscription?.plan_id ?? pending?.entity?.plan_id;
  if (!pending && current.has_scheduled_changes === false && current.plan_id !== change.target_razorpay_plan_id) {
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET status = 'cancelled', updated_at = now()
      WHERE id = ${change.id}::uuid AND status = 'completed'
    `;
    return { cancelled: true, plan_name: change.plan_name, requires_current_plan_reauthorization: false };
  }
  if (pendingPlanId !== change.target_razorpay_plan_id) {
    throw new ApiError(409, "Razorpay no longer has this plan change scheduled. Refresh Billing before making another change.");
  }

  const cancelled = await cancelRazorpayScheduledSubscriptionChanges(change.source_subscription_id);
  if (cancelled?.has_scheduled_changes !== false) {
    const latest = await fetchRazorpaySubscription(change.source_subscription_id);
    if (latest.plan_id === change.target_razorpay_plan_id || latest.has_scheduled_changes) {
      throw new ApiError(502, "Razorpay did not confirm cancellation of the scheduled plan change. Refresh Billing before retrying.");
    }
  }

  await sql`
    UPDATE "PendingOrganizationSubscriptionRenewals"
    SET status = 'cancelled', updated_at = now()
    WHERE id = ${change.id}::uuid AND status = 'completed'
  `;
  return { cancelled: true, plan_name: change.plan_name, requires_current_plan_reauthorization: false };
};

export const verifyOrganizationPaymentMethodUpdate = async ({
  organizationId,
  paymentId,
  subscriptionId,
  signature,
}) => {
  const [record] = await sql`
    SELECT razorpay_subscription_id
    FROM "OrganizationSubscriptions"
    WHERE organization_id = ${organizationId}
      AND razorpay_subscription_id = ${subscriptionId}
    LIMIT 1
  `;
  if (!record || record.razorpay_subscription_id !== subscriptionId) {
    throw new ApiError(403, "This subscription is not linked to your organization.");
  }
  if (!verifySubscriptionCheckoutSignature({ paymentId, subscriptionId, signature })) {
    throw new ApiError(400, "Razorpay could not verify the payment method update.");
  }
  const payment = await fetchRazorpayPayment(paymentId);
  if (payment?.subscription_id && payment.subscription_id !== subscriptionId) {
    throw new ApiError(400, "The payment method update belongs to another subscription.");
  }
  await sql`
    UPDATE "OrganizationSubscriptions"
    SET razorpay_payment_id = ${paymentId}, updated_at = now()
    WHERE organization_id = ${organizationId}
      AND razorpay_subscription_id = ${subscriptionId}
  `;
  return { success: true };
};

const cancelStaleAuthorizedSubscription = async ({ subscription, paymentId, operation }) => {
  if (subscription?.notes?.visitmi_signup_id) return;
  if (["authenticated", "active"].includes(subscription?.status)) {
    const latest = await fetchRazorpaySubscription(subscription.id);
    if (["authenticated", "active"].includes(latest.status)) {
      try {
        await cancelRazorpaySubscription(subscription.id, { atCycleEnd: false, operation });
      } catch (error) {
        // Authorization webhooks can arrive more than once or out of order.
        // If Razorpay closed the subscription between our read and cancel,
        // accept that terminal state instead of retrying a doomed cancellation.
        const afterCancel = await fetchRazorpaySubscription(subscription.id).catch(() => null);
        if (!afterCancel || !["cancelled", "completed", "expired"].includes(afterCancel.status)) {
          throw error;
        }
      }
    }
  }
  if (!paymentId) return;
  const payment = await fetchRazorpayPayment(paymentId);
  if (payment?.status !== "captured") return;
  const remainingAmount = Number(payment.amount ?? 0) - Number(payment.amount_refunded ?? 0);
  if (remainingAmount <= 0) return;
  try {
    await refundRazorpayPayment(paymentId, remainingAmount);
  } catch (error) {
    const latestPayment = await fetchRazorpayPayment(paymentId).catch(() => null);
    if (Number(latestPayment?.amount_refunded ?? 0) >= Number(latestPayment?.amount ?? 0)) return;
    logSafeError("late_razorpay_subscription_refund_failed", error, { operation });
    throw error;
  }
};

const refundCapturedPaymentIfNeeded = async (paymentId, operation) => {
  if (!paymentId) return;
  const payment = await fetchRazorpayPayment(paymentId);
  if (payment?.status !== "captured") return;
  const remainingAmount = Number(payment.amount ?? 0) - Number(payment.amount_refunded ?? 0);
  if (remainingAmount <= 0) return;
  try {
    await refundRazorpayPayment(paymentId, remainingAmount);
  } catch (error) {
    const latest = await fetchRazorpayPayment(paymentId).catch(() => null);
    if (Number(latest?.amount_refunded ?? 0) >= Number(latest?.amount ?? 0)) return;
    logSafeError("late_razorpay_subscription_refund_failed", error, { operation });
    throw error;
  }
};

const refundCapturedProration = async (pending, operation) => {
  const orderId = pending.razorpay_order_id ??
    (pending.razorpay_payment_id?.startsWith("order_") ? pending.razorpay_payment_id : null);
  const paymentIds = new Set([
    pending.proration_payment_id,
    pending.razorpay_payment_id?.startsWith("pay_") ? pending.razorpay_payment_id : null,
  ].filter((id) => typeof id === "string" && id.startsWith("pay_")));
  if (orderId) {
    const { items = [] } = await listRazorpayOrderPayments(orderId);
    for (const item of items) {
      if (item.status === "captured" && item.id) paymentIds.add(item.id);
    }
  } else if (pending.razorpay_subscription_id) {
    const subscription = await fetchRazorpaySubscription(pending.razorpay_subscription_id).catch(() => null);
    const expectedAmount = Math.round(Number(subscription?.notes?.visitmi_proration_amount ?? 0));
    if (expectedAmount > 0) {
      const { items = [] } = await listRazorpaySubscriptionInvoices(pending.razorpay_subscription_id)
        .catch(() => ({ items: [] }));
      for (const invoice of items) {
        const hasExpectedAddon = Array.isArray(invoice.line_items) && invoice.line_items.some((line) =>
          line.type === "addon" && Number(line.amount) * Number(line.quantity ?? 1) === expectedAmount
        );
        if (hasExpectedAddon && invoice.status === "paid" && invoice.payment_id) paymentIds.add(invoice.payment_id);
      }
    }
  }
  for (const paymentId of paymentIds) {
    await refundCapturedPaymentIfNeeded(paymentId, operation);
  }
};

export const handleRazorpaySubscriptionWebhook = async (rawBody, signature) => {
  if (!verifyRazorpayWebhookSignature(rawBody, signature))
    throw new ApiError(400, "Invalid Razorpay webhook signature.");
  const event = JSON.parse(rawBody.toString("utf8"));
  const subscription = event?.payload?.subscription?.entity;
  if (!subscription?.id) return { received: true };

  // Claim event ids before any state changes so concurrent Razorpay retries
  // cannot finalize the same subscription or plan change twice. If processing
  // fails, release the claim so Razorpay's retry can safely process it again.
  if (event.id) {
    const [claimed] = await sql`
      INSERT INTO "RazorpayWebhookEvents" (event_id, event_name, subscription_id)
      VALUES (${event.id}, ${String(event.event ?? "unknown")}, ${subscription.id})
      ON CONFLICT (event_id) DO NOTHING
      RETURNING event_id
    `;
    if (!claimed) {
      const isSignupAuthorization =
        ["subscription.authenticated", "subscription.activated"].includes(event.event) &&
        typeof subscription.notes?.visitmi_signup_id === "string";
      if (!isSignupAuthorization) return { received: true, duplicate: true };
      const [signup] = await sql`
        SELECT status FROM "PendingOrganizationSignups"
        WHERE id = ${subscription.notes.visitmi_signup_id}::uuid
      `;
      // Retry signed authorization events until signup commits. The finalizer
      // locks this row and returns the existing organization on later retries.
      if (!signup || signup.status === "completed") {
        return { received: true, duplicate: true };
      }
    }
  }

  const eventCreatedAt = Number(event.created_at);
  const authorizationAt = Number.isFinite(eventCreatedAt) && eventCreatedAt > 0
    ? eventCreatedAt * 1000
    : Date.now();

  try {
  if (
    ["subscription.authenticated", "subscription.activated"].includes(
      event.event,
    ) &&
    subscription.notes?.visitmi_signup_id
  ) {
    const paymentId = event?.payload?.payment?.entity?.id ?? null;
    const signupId = subscription.notes.visitmi_signup_id;
    const [pendingSignup] = await sql`
      SELECT id, status, expires_at, razorpay_subscription_id
      FROM "PendingOrganizationSignups" WHERE id = ${signupId}::uuid
    `;
    if (!pendingSignup) {
      // Razorpay credentials can be shared by local, staging and production
      // deployments that use separate databases. This deployment must not
      // cancel a subscription it cannot prove it owns.
      logSafeError(
        "razorpay_webhook_signup_record_missing",
        new Error("Signup record is not present in this database."),
        { operation: "signup_authorization" },
      );
    } else if (pendingSignup.status === "completed") {
      await finalizePendingSignup({ signupId, subscription, paymentId, authorizedAt: authorizationAt });
    } else {
      const subscriptionMatches = pendingSignup.razorpay_subscription_id === subscription.id;
      const recoverableFailedSignup = pendingSignup.status === "failed" &&
        subscriptionMatches;
      if (
        (pendingSignup.status !== "pending" && !recoverableFailedSignup && pendingSignup.status !== "expired") ||
        !subscriptionMatches
      ) {
        const staleReason = !subscriptionMatches ? "subscription_mismatch" : `status_${pendingSignup.status}`;
        logSafeError(
          "razorpay_webhook_signup_authorization_stale",
          new Error("Signup authorization no longer matches a pending signup."),
          { operation: "signup_authorization", providerState: staleReason },
        );
        // Preserve provider state for reconciliation. Signup cleanup must
        // never cancel a subscription that may just have been authorized.
      } else {
        const latest = await fetchRazorpaySubscription(subscription.id);
        if (isTerminalRazorpaySubscriptionStatus(latest.status)) {
          logSafeError("razorpay_signup_authorization_superseded", new Error("Provider subscription is terminal."), {
            operation: "signup_authorization",
            providerState: latest.status,
          });
        } else {
          await finalizePendingSignup({
            signupId,
            subscription: ["authenticated", "active"].includes(latest.status) ? latest : subscription,
            paymentId,
            authorizedAt: authorizationAt,
          });
        }
      }
    }
  }

  if (
    ["subscription.authenticated", "subscription.activated", "subscription.charged"].includes(event.event) &&
    subscription.notes?.visitmi_subscription_start_id
  ) {
    const startId = subscription.notes.visitmi_subscription_start_id;
    const paymentId = event?.payload?.payment?.entity?.id ?? null;
    const [pendingStart] = await sql`
      SELECT id, status, expires_at, razorpay_subscription_id
      FROM "PendingOrganizationSubscriptionStarts" WHERE id = ${startId}::uuid
    `;
    if (!pendingStart) {
      logSafeError(
        "razorpay_webhook_subscription_start_record_missing",
        new Error("Subscription start record is not present in this database."),
        { operation: "organization_subscription_start" },
      );
    } else if (pendingStart.status === "completed") {
      await finalizeOrganizationSubscriptionStart({ startId, subscription, paymentId, authorizedAt: authorizationAt });
    } else if (
      pendingStart.status !== "pending" ||
      new Date(pendingStart.expires_at).getTime() <= authorizationAt ||
      pendingStart.razorpay_subscription_id !== subscription.id
    ) {
      await cancelStaleAuthorizedSubscription({ subscription, paymentId, operation: "late_organization_start_authorization" });
      if (pendingStart.razorpay_subscription_id === subscription.id) {
        await sql`
          UPDATE "PendingOrganizationSubscriptionStarts"
          SET status = CASE WHEN status = 'pending' THEN 'expired' ELSE status END,
              updated_at = now()
          WHERE id = ${startId}::uuid
        `;
      }
    } else {
      await finalizeOrganizationSubscriptionStart({ startId, subscription, paymentId, authorizedAt: authorizationAt });
    }
  }

  // A scheduled in-place plan change keeps the same Razorpay subscription.
  // Apply the target tier only after Razorpay reports both the target plan and
  // a provider billing period that has started at the scheduled boundary. Do
  // not compare that boundary to the app/database wall clock: provider and
  // local clocks can differ at renewal.
  if (
    ["subscription.updated", "subscription.activated", "subscription.charged"].includes(event.event) &&
    subscription.plan_id
  ) {
    const [scheduledChange] = await sql`
      SELECT change.id, change.organization_id, change.plan_id, change.start_at,
             COALESCE(tax_plan.razorpay_plan_id, currency_plan.razorpay_plan_id,
                      target.razorpay_plan_id) AS razorpay_plan_id
      FROM "PendingOrganizationSubscriptionRenewals" change
      JOIN "Plans" target ON target.id = change.plan_id
      LEFT JOIN "RazorpayPlanCurrencyMappings" currency_plan
        ON currency_plan.plan_id = target.id AND currency_plan.currency = change.currency
      LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_plan
        ON tax_plan.plan_id = target.id AND tax_plan.currency = change.currency
        AND tax_plan.tax_jurisdiction = COALESCE(change.tax_jurisdiction, 'UNKNOWN')
        AND tax_plan.tax_rate_bps = COALESCE(change.tax_rate_bps, 0)
      JOIN "Organizations" organization ON organization.id = change.organization_id
      WHERE change.source_subscription_id = ${subscription.id}
        AND change.status = 'completed'
        AND COALESCE(tax_plan.razorpay_plan_id, currency_plan.razorpay_plan_id,
                     target.razorpay_plan_id) = ${subscription.plan_id}
        AND organization.plan_id <> change.plan_id
      ORDER BY change.created_at DESC
      LIMIT 1
    `;
    const providerPeriodStart = Number(subscription.current_start);
    const effectiveBoundary = scheduledChange ? new Date(scheduledChange.start_at).getTime() : NaN;
    const providerConfirmsEffectivePeriod = Number.isSafeInteger(providerPeriodStart) && providerPeriodStart > 0 &&
      Number.isFinite(effectiveBoundary) && providerPeriodStart * 1000 >= effectiveBoundary - 1000;
    if (scheduledChange && providerConfirmsEffectivePeriod) {
      await sql.begin(async (tx) => {
        await tx`
          UPDATE "OrganizationSubscriptions"
          SET plan_id = ${scheduledChange.plan_id},
              razorpay_plan_id = ${subscription.plan_id},
              status = ${subscription.status ?? "active"},
              current_start = COALESCE(${subscription.current_start ? new Date(Number(subscription.current_start) * 1000) : null}, current_start),
              current_end = COALESCE(${subscription.current_end ? new Date(Number(subscription.current_end) * 1000) : null}, current_end),
              updated_at = now()
          WHERE organization_id = ${scheduledChange.organization_id}
            AND razorpay_subscription_id = ${subscription.id}
        `;
        await tx`
          UPDATE "Organizations"
          SET plan_id = ${scheduledChange.plan_id}, subscription_ends_on = NULL
          WHERE id = ${scheduledChange.organization_id}
        `;
      });
    }
  }

  let renewalFinalizationAllowed = true;
  if (
    ["subscription.authenticated", "subscription.activated", "subscription.charged"].includes(event.event) &&
    subscription.notes?.visitmi_renewal_id
  ) {
    const [pendingRenewal] = await sql`
      SELECT id, organization_id, source_subscription_id, plan_id, currency,
             taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction,
             start_at, status, expires_at, razorpay_subscription_id, razorpay_order_id,
             proration_payment_id, razorpay_payment_id
      FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${subscription.notes.visitmi_renewal_id}::uuid
    `;
    if (pendingRenewal) {
      const [alreadyRecorded] = await sql`
        SELECT id FROM "OrganizationSubscriptions"
        WHERE razorpay_subscription_id = ${subscription.id}
        LIMIT 1
      `;
      const isScheduledPlanActivation = pendingRenewal.status === "completed" &&
        subscription.notes?.visitmi_upgrade_mode === "renewal";
      const isExpiredAttempt = !isScheduledPlanActivation && (
        pendingRenewal.status !== "pending" ||
        new Date(pendingRenewal.expires_at).getTime() <= authorizationAt
      );
      if (isExpiredAttempt && !alreadyRecorded) {
        renewalFinalizationAllowed = false;
        await cancelStaleAuthorizedSubscription({
          subscription,
          paymentId: event?.payload?.payment?.entity?.id ?? null,
          operation: "late_renewal_authorization",
        });
        if (subscription.notes?.visitmi_upgrade_mode === "now") {
          await refundCapturedProration(pendingRenewal, "late_upgrade_proration_refund");
        }
        await sql`
          UPDATE "PendingOrganizationSubscriptionRenewals"
          SET status = CASE WHEN status = 'pending' THEN 'expired' ELSE status END,
              updated_at = now()
          WHERE id = ${pendingRenewal.id}::uuid
        `;
      }
    } else {
      renewalFinalizationAllowed = false;
      logSafeError(
        "razorpay_webhook_renewal_record_missing",
        new Error("Subscription renewal record is not present in this database."),
        { operation: "organization_subscription_renewal" },
      );
    }
  }

  if (
    ["subscription.authenticated", "subscription.activated", "subscription.charged"].includes(event.event) &&
    subscription.notes?.visitmi_renewal_id &&
    renewalFinalizationAllowed
  ) {
    const [pendingChange] = await sql`
      SELECT id, organization_id, source_subscription_id, plan_id, quantity, enterprise_offer_id,
              currency, start_at, status, taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction,
             razorpay_subscription_id, razorpay_payment_id, razorpay_order_id, proration_payment_id,
             restores_renewal_id
      FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${subscription.notes.visitmi_renewal_id}::uuid
    `;
    if (pendingChange) {
      if (pendingChange.restores_renewal_id) {
        await completeRestoredSubscriptionRenewal({
          organizationId: pendingChange.organization_id,
          renewalId: pendingChange.id,
          paymentId: event?.payload?.payment?.entity?.id ?? pendingChange.razorpay_payment_id,
        });
      } else {
      const [source] = await sql`
        SELECT plan_id FROM "OrganizationSubscriptions"
        WHERE organization_id = ${pendingChange.organization_id}
          AND razorpay_subscription_id = ${pendingChange.source_subscription_id}
      `;
      const mode = subscription.notes?.visitmi_upgrade_mode;
      const isPlanChange = source && String(source.plan_id) !== String(pendingChange.plan_id);
      const expectedProrationAmount = Math.max(0, Math.round(Number(subscription.notes?.visitmi_proration_amount ?? 0)));
      const minSubunits = (pendingChange.currency ?? "INR") === "JPY" ? 1 : 100;
      const capturedProration = mode === "now" && expectedProrationAmount >= minSubunits
        ? await resolveCapturedProrationPayment({
          pending: {
            ...pendingChange,
            razorpay_payment_id: event?.payload?.payment?.entity?.id ?? pendingChange.razorpay_payment_id,
          },
          expectedAmount: expectedProrationAmount,
        })
        : null;
      const isVerifiedProration = mode !== "now" || expectedProrationAmount < minSubunits || Boolean(capturedProration);
      const eventPaymentId = event?.payload?.payment?.entity?.id ?? null;
      const insertAuthorizedSubscription = async (tx, { applyPlanChange }) => {
        await tx`
          INSERT INTO "OrganizationSubscriptions" (
            organization_id, plan_id, razorpay_plan_id, razorpay_subscription_id,
            razorpay_payment_id, quantity, status, start_at, current_start, current_end, currency,
            price, taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction
          )
          SELECT ${pendingChange.organization_id}, plan.id, COALESCE(tax_mapping.razorpay_plan_id, currency_plan.razorpay_plan_id, plan.razorpay_plan_id),
                 ${subscription.id}, ${eventPaymentId}, ${pendingChange.quantity}, ${subscription.status},
                 ${new Date(Number(subscription.start_at ?? Math.floor(new Date(pendingChange.start_at).getTime() / 1000)) * 1000)},
                 ${subscription.current_start ? new Date(Number(subscription.current_start) * 1000) : null},
                 ${subscription.current_end ? new Date(Number(subscription.current_end) * 1000) : null},
                  ${pendingChange.currency ?? "INR"}, COALESCE(currency_plan.amount, tax_mapping.taxable_amount, plan.price),
                  COALESCE(${pendingChange.taxable_amount}::numeric, currency_plan.amount, tax_mapping.taxable_amount, plan.price),
                  COALESCE(${pendingChange.tax_rate_bps}::integer, 0),
                  COALESCE(${pendingChange.tax_amount}::numeric, 0),
                  COALESCE(${pendingChange.gross_amount}::numeric, currency_plan.amount),
                  COALESCE(${pendingChange.tax_jurisdiction}, 'UNKNOWN')
          FROM "Plans" plan
          LEFT JOIN "RazorpayPlanCurrencyMappings" currency_plan
            ON currency_plan.plan_id = plan.id AND currency_plan.currency = ${pendingChange.currency ?? "INR"}
          LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
            ON tax_mapping.plan_id = plan.id AND tax_mapping.currency = ${pendingChange.currency ?? "INR"}
            AND tax_mapping.tax_jurisdiction = COALESCE(${pendingChange.tax_jurisdiction}, 'UNKNOWN')
            AND tax_mapping.tax_rate_bps = COALESCE(${pendingChange.tax_rate_bps}, 0)
          WHERE plan.id = ${pendingChange.plan_id}::uuid
          ON CONFLICT (razorpay_subscription_id) DO NOTHING
        `;
        if (applyPlanChange) {
          await tx`
            UPDATE "Organizations" SET plan_id = ${pendingChange.plan_id}, subscription_ends_on = NULL
            WHERE id = ${pendingChange.organization_id}
          `;
        }
        await tx`
          UPDATE "PendingOrganizationSubscriptionRenewals"
          SET status = 'completed',
              razorpay_payment_id = COALESCE(${eventPaymentId}, razorpay_payment_id),
              proration_payment_id = COALESCE(${capturedProration?.paymentId ?? null}, proration_payment_id),
              updated_at = now()
          WHERE id = ${pendingChange.id}::uuid AND status = 'pending'
        `;
        if (pendingChange.enterprise_offer_id && ["now", "renewal"].includes(mode)) {
          await tx`
            UPDATE "EnterpriseOffers" SET status = 'converted', updated_at = now()
            WHERE id = ${pendingChange.enterprise_offer_id}::uuid AND status = 'quoted'
          `;
        }
      };

      if (isPlanChange && isVerifiedProration) {
        const effectiveAt = Math.floor(new Date(pendingChange.start_at).getTime() / 1000);
        if (pendingChange.source_subscription_id && (mode === "now" || mode === "renewal")) {
          try {
            await scheduleSourceSubscriptionEnd(
              pendingChange.organization_id,
              pendingChange.source_subscription_id,
              effectiveAt,
            );
          } catch (error) {
            // The replacement mandate already exists at this point. If the
            // source mandate could not be stopped, cancel the replacement and
            // refund any captured upfront payment before releasing the event
            // for a provider retry. The original plan remains the sole active
            // subscription unless cleanup itself is interrupted.
            await cancelStaleAuthorizedSubscription({
              subscription,
              paymentId: eventPaymentId,
              operation: "cancel_replacement_after_source_cancel_failure",
            });
            if (mode === "now") {
              await refundCapturedProration(pendingChange, "refund_upgrade_after_source_cancel_failure");
            }
            await sql`
              UPDATE "PendingOrganizationSubscriptionRenewals"
              SET status = 'failed', updated_at = now()
              WHERE id = ${pendingChange.id}::uuid AND status = 'pending'
            `;
            throw error;
          }
        }
        if (event.event === "subscription.authenticated" && mode === "renewal") {
          await sql.begin((tx) => insertAuthorizedSubscription(tx, { applyPlanChange: false }));
        } else if (event.event !== "subscription.authenticated" || mode === "now") {
          if (mode === "renewal" && pendingChange.source_subscription_id) {
            // Renewal cycle has arrived and charged: cancel the old source subscription now
            await cancelRazorpaySubscription(pendingChange.source_subscription_id, { atCycleEnd: false })
              .catch(() => null);
          }
          await sql.begin((tx) => insertAuthorizedSubscription(tx, { applyPlanChange: true }));
        }
      } else if (!isPlanChange && !mode && ["subscription.authenticated", "subscription.activated"].includes(event.event)) {
        await sql.begin(async (tx) => {
          if (pendingChange.source_subscription_id) {
            await tx`
              UPDATE "OrganizationSubscriptions"
              SET cancel_at_cycle_end = false, updated_at = now()
              WHERE organization_id = ${pendingChange.organization_id}
                AND razorpay_subscription_id = ${pendingChange.source_subscription_id}
            `;
          }
          await insertAuthorizedSubscription(tx, { applyPlanChange: false });
        });
      }
      }
    }
  }

  const {
    status,
    currentStart,
    currentEnd,
    cancelAtCycleEnd,
    eventAt,
  } = normalizeRazorpaySubscriptionEvent(event, subscription);
  const updatedSubscription = await sql.begin(async (tx) => {
    const [record] = await tx`
      UPDATE "OrganizationSubscriptions"
      SET status = ${status},
          current_start = COALESCE(${currentStart}, current_start),
          current_end = COALESCE(${currentEnd}, current_end),
          cancel_at_cycle_end = COALESCE(${cancelAtCycleEnd}, cancel_at_cycle_end),
          last_event_at = ${eventAt},
          razorpay_payment_id = COALESCE(${event?.payload?.payment?.entity?.id ?? null}, razorpay_payment_id),
          updated_at = now()
      WHERE razorpay_subscription_id = ${subscription.id}
        AND (last_event_at IS NULL OR last_event_at <= ${eventAt})
      RETURNING organization_id, cancel_at_cycle_end, current_end
    `;
    if (!record) return null;
    if (event.event === "subscription.charged") {
      const payment = event?.payload?.payment?.entity;
      const amountSubunits = Number(payment?.amount);
      if (Number.isFinite(amountSubunits) && amountSubunits > 0) {
        const scale = String(payment?.currency ?? "INR") === "JPY" ? 1 : 100;
        const amountCharged = amountSubunits / scale;
        const [taxSnapshot] = await tx`
          SELECT currency, tax_jurisdiction, tax_rate_bps, taxable_amount, tax_amount, gross_amount
          FROM "OrganizationSubscriptions" WHERE razorpay_subscription_id = ${subscription.id}
        `;
        if (taxSnapshot) {
          const expectedMinor = toRazorpaySubunits(taxSnapshot.gross_amount, taxSnapshot.currency);
          await tx`
            INSERT INTO "OrganizationSubscriptionCharges" (
              razorpay_event_id, razorpay_payment_id, razorpay_subscription_id, organization_id, currency,
              tax_jurisdiction, tax_rate_bps, taxable_amount, tax_amount, gross_amount,
              amount_charged, tax_collected, charged_at
            ) VALUES (
              ${event.id ?? `${subscription.id}:${payment?.id ?? eventAt.toISOString()}`}, ${payment?.id ?? null},
              ${subscription.id}, ${record.organization_id}, ${taxSnapshot.currency}, ${taxSnapshot.tax_jurisdiction},
              ${taxSnapshot.tax_rate_bps}, ${taxSnapshot.taxable_amount}, ${taxSnapshot.tax_amount}, ${taxSnapshot.gross_amount},
              ${amountCharged}, ${(payment?.currency ?? taxSnapshot.currency) === taxSnapshot.currency && amountSubunits === expectedMinor && Number(taxSnapshot.tax_amount) > 0}, ${eventAt}
            ) ON CONFLICT DO NOTHING
          `;
        }
      }
    }
    if (currentEnd) {
      await tx`UPDATE "Organizations" SET subscription_ends_on = (${currentEnd}::timestamptz AT TIME ZONE 'Asia/Kolkata')::date WHERE id = ${record.organization_id}`;
    } else if (
      isTerminalRazorpaySubscriptionStatus(status) &&
      record.cancel_at_cycle_end &&
      record.current_end
    ) {
      await tx`
        UPDATE "Organizations"
        SET subscription_ends_on = ((${record.current_end}::timestamptz AT TIME ZONE 'Asia/Kolkata')::date)
        WHERE id = ${record.organization_id}
      `;
    } else if (status === "pending") {
      // 3-day grace period for payment retries before paywall locks kiosks
      await tx`
        UPDATE "Organizations"
        SET subscription_ends_on = GREATEST(COALESCE(subscription_ends_on, CURRENT_DATE), CURRENT_DATE + 3)
        WHERE id = ${record.organization_id}
      `;
    } else if (isTerminalRazorpaySubscriptionStatus(status)) {
      await tx`
        UPDATE "Organizations"
        SET subscription_ends_on = CURRENT_DATE - 1
        WHERE id = ${record.organization_id}
      `;
    }
    return record;
  });
  const emailType = {
    "subscription.activated": subscription.notes?.visitmi_subscription_start_id ? "subscription_activated" : null,
    "subscription.charged": "payment_success",
    "subscription.pending": "payment_action_required",
    "subscription.halted": "subscription_halted",
    "subscription.cancelled": "subscription_cancelled",
    "subscription.completed": "subscription_ended",
    "subscription.expired": "subscription_ended",
    "subscription.resumed": "subscription_resumed",
  }[event.event];
  if (updatedSubscription && emailType) {
    const boundary = updatedSubscription.current_end ?? (
      subscription.current_end ? new Date(Number(subscription.current_end) * 1000) : null
    );
    const endsOn = boundary
      ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(boundary)
      : null;
    await enqueueSubscriptionEmail({
      dedupeKey: `razorpay:${event.id ?? `${subscription.id}:${event.event}:${eventAt.toISOString()}`}`,
      organizationId: updatedSubscription.organization_id,
      emailType,
      metadata: { endsOn },
    });
  }
  return { received: true };
  } catch (error) {
    if (event.id) {
      await sql`DELETE FROM "RazorpayWebhookEvents" WHERE event_id = ${event.id}`
        .catch(() => undefined);
    }
    throw error;
  }
};
