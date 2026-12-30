import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { auditService } from "./audit.service.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";
import escapeHtml from "../utils/escapeHtml.js";
import { buildBrandedEmail, emailButton, emailDetailsTable } from "../utils/emailTemplate.js";
import { logSafeError } from "../utils/safeLogger.js";
import { assertPasswordPolicy } from "../utils/passwordPolicy.js";
import { generatePasswordResetToken, issueEmailOtp } from "./emailOtp.service.js";
import { createOrReuseRazorpayPlan, createRazorpayPlan, fetchRazorpayPlan } from "./razorpayPlan.service.js";
import { fetchRazorpaySubscription, cancelRazorpaySubscription } from "./razorpaySubscription.service.js";
import { SUPPORTED_RAZORPAY_CURRENCIES, toRazorpaySubunits } from "./razorpayCurrency.js";

const FOREIGN_RAZORPAY_CURRENCIES = SUPPORTED_RAZORPAY_CURRENCIES.filter((currency) => currency !== "INR");

const currencyTierForPlan = (type, billingInterval) =>
  `${String(type).trim().toLowerCase()}_${billingInterval === "year" ? "yearly" : "monthly"}`;

const validateCurrencyPrices = (currencyPrices) => {
  if (currencyPrices == null) return {};
  if (typeof currencyPrices !== "object" || Array.isArray(currencyPrices)) {
    throw new ApiError(400, "Currency prices must be an object keyed by supported currency codes.");
  }
  const unsupported = Object.keys(currencyPrices).filter((currency) => !FOREIGN_RAZORPAY_CURRENCIES.includes(currency));
  if (unsupported.length) throw new ApiError(400, `Unsupported plan currency: ${unsupported.join(", ")}.`);
  for (const [currency, amount] of Object.entries(currencyPrices)) {
    if (amount == null || amount === "") continue;
    toRazorpaySubunits(amount, currency);
  }
  return currencyPrices;
};

const createCurrencyPlans = async ({ currencyPrices, type, name, billing_interval, description, currentPlanId, forceNew = false }) => {
  const prices = validateCurrencyPrices(currencyPrices);
  const currentMappings = currentPlanId
    ? await sql`SELECT currency, amount, razorpay_plan_id FROM "RazorpayPlanCurrencyMappings" WHERE plan_id = ${currentPlanId}::uuid AND currency <> 'INR'`
    : [];
  const mappingsByCurrency = new Map(currentMappings.map((mapping) => [mapping.currency, mapping]));
  const result = [];

  for (const currency of FOREIGN_RAZORPAY_CURRENCIES) {
    const value = prices[currency];
    if (value == null || value === "") continue;
    const amount = Number(value);
    const current = mappingsByCurrency.get(currency);
    if (!forceNew && current && Number(current.amount) === amount) {
      result.push({ currency, amount, razorpay_plan_id: current.razorpay_plan_id });
      continue;
    }
    const providerPlan = await createRazorpayPlan({
      name: `${name} (${currency})`,
      type,
      price: amount,
      billing_interval,
      description,
      currency,
    });
    result.push({ currency, amount, razorpay_plan_id: providerPlan.id });
  }
  return result;
};

const replaceForeignCurrencyPlanMappings = async (tx, planId, mappings) => {
  await tx`DELETE FROM "RazorpayPlanCurrencyMappings" WHERE plan_id = ${planId}::uuid AND currency <> 'INR'`;
  for (const mapping of mappings) {
    await tx`
      INSERT INTO "RazorpayPlanCurrencyMappings" (plan_id, currency, amount, razorpay_plan_id)
      VALUES (${planId}::uuid, ${mapping.currency}, ${mapping.amount}, ${mapping.razorpay_plan_id})
    `;
  }
};

const replaceInrCurrencyPlanMapping = async (tx, planId, amount, razorpayPlanId) => {
  if (!razorpayPlanId) return;
  await tx`DELETE FROM "RazorpayPlanCurrencyMappings" WHERE plan_id = ${planId}::uuid AND currency = 'INR'`;
  await tx`
    INSERT INTO "RazorpayPlanCurrencyMappings" (plan_id, currency, amount, razorpay_plan_id)
    VALUES (${planId}::uuid, 'INR', ${amount}, ${razorpayPlanId})
  `;
};


const addOrganizationService = async (data, paidSubscription = null) => {
  const {
    name,
    slug,
    phone,
    email,
    gstin,
    address,
    city,
    state,
    country,
    pincode,
    planId,
    subscriptionEndsOn,
    admin_first_name,
    admin_last_name,
    admin_email,
    admin_phone,
    admin_password,
    admin_password_hash,
    admin_address,
    admin_city,
    admin_state,
    admin_country,
    admin_pincode,
  } = data;
  if (admin_password) assertPasswordPolicy(admin_password);

  const normalizedSlug = String(slug ?? "").trim().toLowerCase();
  const normalizedAdminEmail = String(admin_email ?? "").trim().toLowerCase();
  const result = await sql.begin(async (tx) => {

    if (paidSubscription?.signupId) {
      const [pendingSignup] = await tx`
        SELECT id, status, plan_id, organization_id, razorpay_subscription_id FROM "PendingOrganizationSignups"
        WHERE id = ${paidSubscription.signupId}::uuid
        FOR UPDATE
      `;
      if (pendingSignup?.status === "completed" && pendingSignup.organization_id) {
        const [existing] = await tx`
          SELECT o.*, u.id AS admin_id, u.first_name AS admin_first_name,
                 u.last_name AS admin_last_name, u.email AS admin_email,
                 u.phone AS admin_phone, u.role AS admin_role
          FROM "Organizations" o JOIN "Users" u ON u.id = o.org_admin_id
          WHERE o.id = ${pendingSignup.organization_id}
        `;
        if (existing) return {
          organization: existing,
          org_admin: {
            id: existing.admin_id,
            first_name: existing.admin_first_name,
            last_name: existing.admin_last_name,
            email: existing.admin_email,
            phone: existing.admin_phone,
            role: existing.admin_role,
            organization_id: existing.id,
          },
          alreadyCompleted: true,
        };
      }
      const recoverableSignupFailure = pendingSignup?.status === "failed" &&
        pendingSignup.razorpay_subscription_id === paidSubscription.subscriptionId;
      const recoverableExpiredSignup = pendingSignup?.status === "expired" &&
        pendingSignup.razorpay_subscription_id === paidSubscription.subscriptionId;
      if (!pendingSignup ||
          (pendingSignup.status !== "pending" && !recoverableSignupFailure && !recoverableExpiredSignup) ||
          pendingSignup.plan_id !== planId) {
        throw new ApiError(409, "This signup checkout is no longer pending.");
      }
    }

    const [activePlan] = await tx`
      SELECT id, name, description, price, billing_interval,
             no_of_admins, no_of_branches, trial_days
      FROM "Plans" WHERE id = ${planId} AND is_active = true
    `;
    if (!activePlan) throw new ApiError(400, "Select an active subscription plan");
    if (activePlan.no_of_admins != null && activePlan.no_of_admins < 1) {
      throw new ApiError(400, "The selected plan must allow at least one organization admin");
    }
    if (activePlan.no_of_branches != null && activePlan.no_of_branches < 1) {
      throw new ApiError(400, "The selected plan must allow at least one branch");
    }
    // A manually provisioned organization without an actual Razorpay
    // subscription must be routed to Billing immediately, except when its
    // selected package explicitly grants a trial, or is a ₹0 custom/sponsored plan.
    const subscriptionEnd = paidSubscription?.signupId
      ? subscriptionEndsOn ?? null
      : subscriptionEndsOn ?? (
          Number(activePlan.price) === 0
            ? (await tx`SELECT (CURRENT_DATE + interval '365 days')::date AS end_date`)[0].end_date
            : Number(activePlan.trial_days) > 0
              ? (await tx`SELECT (CURRENT_DATE + ${Number(activePlan.trial_days)}::int)::date AS end_date`)[0].end_date
              : (await tx`SELECT (CURRENT_DATE - 1)::date AS end_date`)[0].end_date
        );

    const [existingOrganization] = await tx`
      SELECT id FROM "Organizations"
      WHERE LOWER(BTRIM(slug)) = ${normalizedSlug}
      LIMIT 1
    `;
    if (existingOrganization) throw new ApiError(409, "This organization slug is already in use");

    const existingEmail = await tx `
      SELECT id FROM "Users"
       WHERE LOWER(email) = ${normalizedAdminEmail} LIMIT 1
       
    `
    if (existingEmail.length > 0) { 
      throw new ApiError(409, "Email already exists"); 
    } 
    const password = admin_password || crypto.randomBytes(32).toString("hex");
    const hashedPassword = admin_password_hash || await bcrypt.hash(password, 10);
    const [org_admin] = await tx`
      INSERT INTO "Users" (
        first_name,
        last_name,
        email,
        phone,
        password,
        role,
        address,
        city,
        state,
        country,
        pincode
      )
      VALUES (
        ${admin_first_name},
        ${admin_last_name},
        ${normalizedAdminEmail},
        ${admin_phone},
        ${hashedPassword},
        'admin',
        ${admin_address ?? null},
        ${admin_city ?? null},
        ${admin_state ?? null},
        ${admin_country ?? null},
        ${admin_pincode ?? null}
      )
      ON CONFLICT DO NOTHING
      RETURNING
        id,
        first_name,
        last_name,
        email,
        phone,
        role
    `;
    if (!org_admin) throw new ApiError(409, "This email is already registered");

    // Create Organization
    const [organization] = await tx`
      INSERT INTO "Organizations" (
        name,
        phone,
        email,
        gstin,
        address,
        city,
        state,
        country,
        pincode,
        plan_id,
        org_admin_id,
        slug,
        subscription_ends_on
      )
      VALUES (
        ${name},
        ${phone},
        ${email},
        ${gstin ?? null},
        ${address ?? null},
        ${city ?? null},
        ${state ?? null},
        ${country ?? null},
        ${pincode ?? null},
        ${planId},
        ${org_admin.id},
        ${normalizedSlug},
        ${subscriptionEnd}
      )
      RETURNING *;
    `;

    // IMPORTANT: use tx, not sql
    await tx`
      INSERT INTO "Departments" (
        name,
        organization_id
      )
      VALUES
        ('HR', ${organization.id}),
        ('Admin', ${organization.id}),
        ('Sales', ${organization.id}),
        ('Marketing', ${organization.id}),
        ('IT', ${organization.id}),
        ('Purchase / Procurement', ${organization.id}),
        ('Services', ${organization.id}),
        ('Logistics', ${organization.id}),
        ('Accounts', ${organization.id});
    `;

    // Update admin with organization_id
    const [updatedAdmin] = await tx`
      UPDATE "Users"
      SET organization_id = ${organization.id}
      WHERE id = ${org_admin.id}
      RETURNING
        id,
        first_name,
        last_name,
        email,
        phone,
        role,
        organization_id
    `;

    if (paidSubscription) {
      const currentEnd = paidSubscription.currentEnd
        ? new Date(Number(paidSubscription.currentEnd) * 1000)
        : null;
      await tx`
        INSERT INTO "OrganizationSubscriptions" (
          organization_id, plan_id, razorpay_plan_id,
          razorpay_subscription_id, razorpay_payment_id, quantity, currency,
          status, start_at, current_start, current_end, price,
          taxable_amount, tax_rate_bps, tax_amount, gross_amount, tax_jurisdiction
        ) VALUES (
          ${organization.id}, ${planId}, ${paidSubscription.razorpayPlanId},
          ${paidSubscription.subscriptionId}, ${paidSubscription.paymentId},
          ${paidSubscription.quantity}, ${paidSubscription.currency ?? "INR"}, ${paidSubscription.status},
          ${paidSubscription.startAt ? new Date(Number(paidSubscription.startAt) * 1000) : null},
          ${paidSubscription.currentStart ? new Date(Number(paidSubscription.currentStart) * 1000) : null},
          ${currentEnd}, ${paidSubscription.amount ?? 0},
          ${paidSubscription.taxableAmount ?? paidSubscription.amount ?? 0},
          ${paidSubscription.taxRateBps ?? 0}, ${paidSubscription.taxAmount ?? 0},
          ${paidSubscription.grossAmount ?? paidSubscription.amount ?? 0},
          ${paidSubscription.taxJurisdiction ?? "UNKNOWN"}
        )
      `;
      await tx`
        UPDATE "PendingOrganizationSignups"
        SET status = 'completed', organization_id = ${organization.id},
            razorpay_payment_id = ${paidSubscription.paymentId}, updated_at = now()
        WHERE id = ${paidSubscription.signupId}::uuid
          AND status IN ('pending', 'failed', 'expired')
          AND razorpay_subscription_id = ${paidSubscription.subscriptionId}
      `;
    }

    return {
      organization,
      org_admin: updatedAdmin,
      subscriptionPlan: activePlan,
      alreadyCompleted: false,
    };
  });

// Transaction has now committed successfully

  const welcomeMessage = paidSubscription
    ? "Your organization account is ready. Sign in with the password you created during signup."
    : "Use Forgot password on the sign-in page to set a secure password.";
  if (!result.alreadyCompleted) {
    const plan = result.subscriptionPlan;
    const billingUnit = plan?.billing_interval === "year" ? "year" : "month";
    const formatCurrency = (amount, currency = paidSubscription?.currency ?? "INR") => new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
    const formatEmailDate = (value) => {
      if (!value) return "";
      const raw = String(value);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? new Date(`${raw}T12:00:00+05:30`)
        : new Date(value);
      return Number.isNaN(date.getTime())
        ? ""
        : new Intl.DateTimeFormat("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Kolkata",
          }).format(date);
    };
    const trialDays = Number(plan?.trial_days ?? 0);
    const billingDate = formatEmailDate(paidSubscription?.startAt
      ? new Date(Number(paidSubscription.startAt) * 1000)
      : paidSubscription?.currentEnd
        ? new Date(Number(paidSubscription.currentEnd) * 1000)
        : null);
    const trialEndDate = formatEmailDate(result.organization.subscription_ends_on);
    const isSubscriptionSignup = Boolean(paidSubscription && plan);
    const subscriptionRows = isSubscriptionSignup ? [
      ["Organization", result.organization.name],
      ["Plan", plan.name],
      ["Billing", "One organization subscription"],
      ["Price", `${formatCurrency(paidSubscription.amount)} / ${billingUnit}`],
      ...(trialDays > 0 ? [["Free trial", `${trialDays} days · ends ${trialEndDate}`]] : []),
      [trialDays > 0 ? "First billing date" : "Next billing date", billingDate],
      ["Account email", normalizedAdminEmail],
    ] : [
      ["Organization", result.organization.name],
      ["Admin name", `${admin_first_name} ${admin_last_name}`],
      ["Account email", normalizedAdminEmail],
    ];
    const subscriptionIntro = isSubscriptionSignup
      ? trialDays > 0
        ? `Your <strong>${escapeHtml(plan.name)}</strong> plan and organization admin account are ready. Your ${trialDays}-day trial is active; recurring billing is scheduled to begin on <strong>${escapeHtml(billingDate || trialEndDate)}</strong>. Your payment method was authorized securely by Razorpay.`
        : `Your <strong>${escapeHtml(plan.name)}</strong> subscription and organization admin account are ready. Your payment method was authorized securely by Razorpay.`
      : `Your organization admin account for <strong>${escapeHtml(result.organization.name)}</strong> has been created. ${escapeHtml(welcomeMessage)}`;
    const plainSubscriptionIntro = isSubscriptionSignup
      ? trialDays > 0
        ? `Your ${plan.name} plan and organization admin account are ready. Your ${trialDays}-day trial is active; recurring billing is scheduled to begin on ${billingDate || trialEndDate}. Your payment method was authorized securely by Razorpay.`
        : `Your ${plan.name} subscription and organization admin account are ready. Your payment method was authorized securely by Razorpay.`
      : `Your organization admin account for ${result.organization.name} has been created. ${welcomeMessage}`;
    const emailTitle = isSubscriptionSignup ? "Your Visit MI subscription is ready" : `Welcome, ${admin_first_name}`;
    const emailSubject = isSubscriptionSignup
      ? `Your Visit MI ${plan.name} plan is ready`
      : "Welcome to Visit MI | Account created";
    await sendEmail({
      to: normalizedAdminEmail,
      subject: emailSubject,
      text: `${plainSubscriptionIntro}\n\n${welcomeMessage}\n\nSign in: ${getPublicAppUrl()}`,
      html: buildBrandedEmail({
        title: emailTitle,
        preheader: isSubscriptionSignup
          ? `${plan.name} plan setup is complete for ${result.organization.name}.`
          : `Your ${result.organization.name} organization admin account is ready.`,
        content: `<p style="margin:0 0 22px;font-size:15px;line-height:1.65;color:#51464a;">${subscriptionIntro}</p><div style="margin:0 0 22px;padding:18px 20px;border:1px solid #eadde1;border-radius:12px;background:#fbf7f8;"><div style="margin:0 0 10px;color:#6f142b;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;">${isSubscriptionSignup ? "Subscription summary" : "Account details"}</div>${emailDetailsTable(subscriptionRows)}</div><p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#51464a;">${escapeHtml(welcomeMessage)}</p><div style="margin-top:24px;">${emailButton(getPublicAppUrl(), "Sign in to Visit MI")}</div>`,
      }),
    }).then((delivery) => {
      if (!delivery?.success) {
        logSafeError("organization_welcome_email_failed", new Error("Email delivery returned unsuccessful"), { operation: "send_welcome_email" });
      }
    }).catch((error) => {
      logSafeError("organization_welcome_email_failed", error, { operation: "send_welcome_email" });
    });
  }

  return result;
};

const addOrgAdminService = async (data) => {
  const { first_name, last_name, phone, organization_id } = data;
  const email = String(data.email ?? "").trim().toLowerCase();
  const temporaryHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);

  const admin = await sql.begin(async (tx) => {
    const [lockedOrganization] = await tx`
      SELECT id FROM "Organizations"
      WHERE id = ${organization_id} AND is_active = true
      FOR UPDATE
    `;
    if (!lockedOrganization) throw new ApiError(404, "Organization not found");

    const [organization] = await tx`
      SELECT p.no_of_admins, p.is_active AS plan_is_active
      FROM "Organizations" o JOIN "Plans" p ON p.id = o.plan_id
      WHERE o.id = ${organization_id}
    `;
    if (!organization || !organization.plan_is_active) throw new ApiError(403, "Organization plan is unavailable");

    const [quota] = await tx`
      SELECT COUNT(*)::int AS used
      FROM "Users" u
      WHERE u.organization_id = ${organization_id} AND u.is_active = true
        AND u.role = 'admin'
    `;
    if (organization.no_of_admins != null && quota.used >= organization.no_of_admins) {
      throw new ApiError(403, `Admin limit reached. This plan allows ${organization.no_of_admins} organization admins.`);
    }
    const [createdAdmin] = await tx`
      INSERT INTO "Users" (first_name, last_name, email, phone, password, role, organization_id)
      VALUES (${first_name}, ${last_name}, ${email}, ${phone}, ${temporaryHash}, 'admin', ${organization_id})
      ON CONFLICT DO NOTHING
      RETURNING id, first_name, last_name, email, phone, role, organization_id
    `;
    if (!createdAdmin) throw new ApiError(409, "This email is already registered");
    await tx`
      UPDATE "Organizations"
      SET org_admin_id = ${createdAdmin.id}
      WHERE id = ${organization_id}
        AND (org_admin_id IS NULL OR NOT EXISTS (
          SELECT 1 FROM "Users" current_admin
          WHERE current_admin.id = "Organizations".org_admin_id
            AND current_admin.organization_id = "Organizations".id
            AND current_admin.role = 'admin'
            AND current_admin.is_active = true
        ))
    `;
    return createdAdmin;
  });

  try {
    const publicAppUrl = getPublicAppUrl();
    let setupLink = `${publicAppUrl}/forget-password?email=${encodeURIComponent(email)}`;
    try {
      const inviteToken = generatePasswordResetToken();
      await issueEmailOtp(email, inviteToken, organization_id, "password_reset_link", 48 * 60 * 60);
      const setupUrl = new URL("/forget-password", publicAppUrl);
      setupUrl.searchParams.set("token", inviteToken);
      setupUrl.searchParams.set("email", email);
      setupLink = setupUrl.toString();
    } catch (tokenErr) {
      logSafeError("admin_invite_token_failed", tokenErr);
    }

    await sendEmail({
      to: email,
      subject: "You've been invited as an Organization Admin on Visit MI",
      text: `Welcome ${first_name}. Your organization admin account has been created.\n\nSet up your secure password and access your admin portal: ${setupLink}`,
      html: buildBrandedEmail({
        title: `Welcome, ${first_name}`,
        preheader: "Your organization admin account is ready to set up.",
        content: `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(first_name)}</strong>, your organization administrator account has been created on Visit MI.</p>${emailDetailsTable([["Name", `${first_name} ${last_name}`], ["Email", email], ["Role", "Organization Admin"]])}<p style="margin:16px 0;font-size:14px;line-height:1.5;color:#475569;">Click the button below to set up your password and access the administration portal.</p><div style="margin-top:24px;">${emailButton(setupLink, "Set Up Password & Access Portal")}</div>`,
      }),
    });
  } catch (error) {
    logSafeError("admin_welcome_email_failed", error, { operation: "send_welcome_email" });
  }

  return admin;
};

const addPlanService = async (data) => {
  const {
    name,
    type,
    no_of_admins,
    support,
    description,
    no_users,
    no_of_branches,
    no_visitors,
    storage,
    price,
    list_price,
    billing_interval,
    trial_days,
    features,
    is_public,
    currency_prices,
    connect_to_razorpay,
    razorpay_plan_id,
  } = data;

  if (typeof type !== "string" || !/^[a-z][a-z0-9_-]{1,49}$/.test(type.trim().toLowerCase())) {
    throw new ApiError(400, "Plan type must be a valid lowercase identifier between 2 and 50 characters");
  }

  const normalizedType = type.trim().toLowerCase();
  const interval = billing_interval ?? "month";
  const tier = currencyTierForPlan(normalizedType, interval);
  const isPublicPlan = is_public ?? true;
  if (isPublicPlan) {
    const [duplicateTier] = await sql`
      SELECT id FROM "Plans"
      WHERE lower(type) = ${normalizedType} AND billing_interval = ${interval}
        AND is_public IS TRUE AND is_active IS TRUE
      LIMIT 1
    `;
    if (duplicateTier) throw new ApiError(409, `An active public ${tier} plan already exists. Edit it to change its public pricing; private custom packages can be created separately.`);
  }

  const shouldConnectRazorpay = connect_to_razorpay !== false && (Number(price) > 0);
  let razorpayPlan = null;
  let currencyPlanMappings = [];

  if (shouldConnectRazorpay) {
    const requestedRazorpayPlanId = typeof razorpay_plan_id === "string" ? razorpay_plan_id.trim() : null;
    if (requestedRazorpayPlanId) {
      const linkedPlan = await fetchRazorpayPlan(requestedRazorpayPlanId);
      const linkedAmount = Number(linkedPlan?.item?.amount);
      const expectedAmount = Math.round(Number(price) * 100);
      const expectedPeriod = interval === "year" ? "yearly" : "monthly";
      if (linkedAmount !== expectedAmount || linkedPlan?.period !== expectedPeriod || Number(linkedPlan?.interval ?? 1) !== 1) {
        throw new ApiError(400, "The linked Razorpay plan must match this plan’s price and billing interval.");
      }
      razorpayPlan = linkedPlan;
    } else {
      const razorpayPlanDetails = {
        name,
        type: normalizedType,
        price,
        billing_interval: interval,
        description,
      };
      // Private organization offers need their own local catalog row and their
      // own provider plan ID. Reusing by amount/interval can select another
      // Enterprise offer's Razorpay plan, violating Plans.razorpay_plan_id's
      // unique index and rolling back the local offer transaction.
      razorpayPlan = isPublicPlan
        ? await createOrReuseRazorpayPlan(razorpayPlanDetails)
        : await createRazorpayPlan(razorpayPlanDetails);
    }

    currencyPlanMappings = await createCurrencyPlans({
      currencyPrices: currency_prices,
      type: normalizedType,
      name,
      billing_interval: interval,
      description,
    });
  }

  let plan;
  try {
    [plan] = await sql.begin(async (tx) => {
      const [createdPlan] = await tx`
        INSERT INTO "Plans" (
          name, type, no_of_users, no_of_branches, no_of_visitors, storage_gb,
          features, price, list_price, billing_interval, trial_days, razorpay_plan_id,
          is_public, no_of_admins, description, support
        )
        VALUES (
          ${name}, ${normalizedType}, ${no_users}, ${no_of_branches ?? null},
          ${no_visitors}, ${storage}, ${tx.json(features ?? {})}, ${price ?? null},
          ${list_price ?? null}, ${interval}, ${trial_days ?? 0}, ${razorpayPlan ? razorpayPlan.id : null},
          ${is_public ?? true}, ${no_of_admins ?? null}, ${description ?? null}, ${support ?? null}
        )
        RETURNING *
      `;
      if (razorpayPlan) {
        await replaceInrCurrencyPlanMapping(tx, createdPlan.id, price, razorpayPlan.id);
        await replaceForeignCurrencyPlanMappings(tx, createdPlan.id, currencyPlanMappings);
      }
      return [createdPlan];
    });
  } catch (error) {
    logSafeError("local_plan_save_after_razorpay_create_failed", error, {
      operation: "save_plan_after_razorpay_create",
      razorpayPlanId: razorpayPlan ? razorpayPlan.id : null,
    });
    throw new ApiError(500, "Visit MI could not save the local plan. Contact support before retrying.");
  }

  return plan;
};
const getAllPlansService = async ({
  page = 1,
  limit = 10,
  search = "",
  is_active = null,
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 500));
  const offset = (safePage - 1) * safeLimit;
  const trimmedSearch = String(search ?? "").trim();
  const searchPattern = trimmedSearch ? `%${trimmedSearch}%` : null;

  const plans = await sql`
    WITH ranked_plans AS (
      SELECT
        p.*,
        ROW_NUMBER() OVER (
          PARTITION BY lower(p.type), p.billing_interval, p.is_public
          ORDER BY
            (EXISTS (SELECT 1 FROM "Organizations" o WHERE o.plan_id = p.id)) DESC,
            (EXISTS (SELECT 1 FROM "OrganizationSubscriptions" s WHERE s.plan_id = p.id)) DESC,
            (p.razorpay_plan_id IS NOT NULL) DESC,
            (p.is_active IS TRUE) DESC,
            (p.id IN (
              'a1b2c3d4-e5f6-7890-abcd-ef1234567890'::uuid,
              '298cca35-bfbb-4e3f-8024-d1367f8b0937'::uuid,
              'b2c3d4e5-f6a7-8901-bcde-f12345678901'::uuid
            )) DESC,
            p.created_at ASC,
            p.id ASC
        ) AS rank
      FROM "Plans" p
      WHERE
        (${searchPattern}::text IS NULL OR p.name ILIKE ${searchPattern})
        AND NOT EXISTS (SELECT 1 FROM "EnterpriseOffers" offer WHERE offer.plan_id = p.id AND offer.status <> 'converted')
        AND (
          ${is_active}::boolean IS NULL
          OR COALESCE(p.is_active, true) = ${is_active}
        )
    )
    SELECT
      p.id,
      p.name,
      p.type,
      p.no_of_users,
      p.no_of_branches,
      p.no_of_admins,
      p.no_of_visitors,
      p.storage_gb,
      p.features,
      p.description,
      p.support,
      p.price,
      p.list_price,
      p.billing_interval,
      p.trial_days,
      p.razorpay_plan_id,
      p.is_public,
      p.is_active,
      p.created_at,
      COALESCE(
        (
          SELECT mapping.razorpay_plan_id
          FROM "RazorpayPlanCurrencyMappings" mapping
          WHERE mapping.plan_id = p.id AND mapping.currency = 'INR'
            AND mapping.amount = p.price
        ),
        CASE WHEN NOT EXISTS (
          SELECT 1 FROM "RazorpayPlanCurrencyMappings" mapping
          WHERE mapping.plan_id = p.id AND mapping.currency = 'INR'
        ) THEN p.razorpay_plan_id END
      ) AS inr_razorpay_plan_id,
      EXISTS (
        SELECT 1
        FROM "RazorpayPlanCurrencyMappings" mapping
        WHERE mapping.plan_id = p.id AND mapping.currency = 'INR'
          AND mapping.amount <> p.price
      ) AS inr_mapping_price_mismatch,
      COALESCE((
        SELECT jsonb_object_agg(mapping.currency, mapping.amount)
        FROM "RazorpayPlanCurrencyMappings" mapping
        WHERE mapping.plan_id = p.id
      ), '{}'::jsonb) AS currency_prices,
      COUNT(o.id)::INT AS assigned_org_count
    FROM ranked_plans p
    LEFT JOIN "Organizations" o
      ON o.plan_id = p.id
    WHERE p.rank = 1
    GROUP BY
      p.id, p.name, p.type, p.no_of_users, p.no_of_branches, p.no_of_admins,
      p.no_of_visitors, p.storage_gb, p.features, p.description, p.support,
      p.price, p.list_price, p.billing_interval, p.trial_days, p.razorpay_plan_id,
      p.is_public, p.is_active, p.created_at
    ORDER BY
      CASE lower(p.type)
        WHEN 'basic' THEN 1
        WHEN 'business' THEN 2
        WHEN 'enterprise' THEN 3
        WHEN 'customise' THEN 4
        ELSE 5
      END ASC,
      CASE p.billing_interval
        WHEN 'month' THEN 1
        WHEN 'year' THEN 2
        ELSE 3
      END ASC,
      p.created_at ASC
    LIMIT ${safeLimit}
    OFFSET ${offset};
  `;

  const [{ total }] = await sql`
    WITH ranked_plans AS (
      SELECT
        p.id,
        ROW_NUMBER() OVER (
          PARTITION BY lower(p.type), p.billing_interval, p.is_public
          ORDER BY
            (EXISTS (SELECT 1 FROM "Organizations" o WHERE o.plan_id = p.id)) DESC,
            (EXISTS (SELECT 1 FROM "OrganizationSubscriptions" s WHERE s.plan_id = p.id)) DESC,
            (p.razorpay_plan_id IS NOT NULL) DESC,
            (p.is_active IS TRUE) DESC,
            (p.id IN (
              'a1b2c3d4-e5f6-7890-abcd-ef1234567890'::uuid,
              '298cca35-bfbb-4e3f-8024-d1367f8b0937'::uuid,
              'b2c3d4e5-f6a7-8901-bcde-f12345678901'::uuid
            )) DESC,
            p.created_at ASC,
            p.id ASC
        ) AS rank
      FROM "Plans" p
      WHERE
        (${searchPattern}::text IS NULL OR p.name ILIKE ${searchPattern})
        AND NOT EXISTS (SELECT 1 FROM "EnterpriseOffers" offer WHERE offer.plan_id = p.id AND offer.status <> 'converted')
        AND (
          ${is_active}::boolean IS NULL
          OR COALESCE(p.is_active, true) = ${is_active}
        )
    )
    SELECT COUNT(*)::int AS total
    FROM ranked_plans
    WHERE rank = 1;
  `;

  return {
    data: plans,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      total_pages: Math.max(1, Math.ceil(total / safeLimit) || 1),
    },
  };
};

const editPlanService = async (data, id) => {
  const {
    name,
    type,
    no_users,
    no_of_branches,
    no_visitors,
    storage,
    price,
    list_price,
    billing_interval,
    trial_days,
    features,
    is_public,
    is_active,
    no_of_admins,
    description,
    support,
    razorpay_plan_id,
    currency_prices,
    connect_to_razorpay,
  } = data;

  const [existingPlan] = await sql`
    SELECT id, name, type, price, billing_interval, description, razorpay_plan_id, is_public, is_active
    FROM "Plans"
    WHERE id = ${id}
    LIMIT 1
  `;
  if (!existingPlan) throw new ApiError(404, "Plan not found");

  const updateData = {};

  if (name !== undefined) updateData.name = name;
  if (type !== undefined) {
    if (typeof type !== "string" || !/^[a-z][a-z0-9_-]{1,49}$/.test(type.trim().toLowerCase())) {
      throw new ApiError(400, "Plan type must be a valid lowercase identifier between 2 and 50 characters");
    }
    updateData.type = type.trim().toLowerCase();
  }
  if (no_users !== undefined) updateData.no_of_users = no_users;
  if (no_of_branches !== undefined) updateData.no_of_branches = no_of_branches;
  if (no_visitors !== undefined) updateData.no_of_visitors = no_visitors;
  if (storage !== undefined) updateData.storage_gb = storage;
  if (price !== undefined) updateData.price = price;
  if (list_price !== undefined) updateData.list_price = list_price;
  if (billing_interval !== undefined) updateData.billing_interval = billing_interval;
  if (trial_days !== undefined) updateData.trial_days = trial_days;
  // Use the same explicit JSON parameter handling as plan creation so the
  // feature object is always serialized as a JSON value for the jsonb column.
  if (features !== undefined) updateData.features = sql.json(features ?? {});
  if (is_public !== undefined) updateData.is_public = is_public;
  if (is_active !== undefined) {
    if (is_active === false) {
      const [activeSubscribers] = await sql`
        SELECT COUNT(*)::int AS count
        FROM "OrganizationSubscriptions" os
        WHERE os.plan_id = ${id}
          AND os.status IN ('authenticated', 'active')
          AND (os.current_end IS NULL OR os.current_end > now())
      `;
      if (activeSubscribers && activeSubscribers.count > 0) {
        throw new ApiError(409, `Cannot deactivate this plan because ${activeSubscribers.count} organization(s) currently have an active subscription under it.`);
      }
    }
    updateData.is_active = is_active;
  }
  if (no_of_admins !== undefined) updateData.no_of_admins = no_of_admins;
  if (support !== undefined) updateData.support = support;
  if (description !== undefined) updateData.description = description;
  const requestedRazorpayPlanId = String(razorpay_plan_id ?? "").trim();
  const nextName = name ?? existingPlan.name;
  const nextType = String(type ?? existingPlan.type).trim().toLowerCase();
  const nextPrice = price ?? existingPlan.price;
  const nextInterval = billing_interval ?? existingPlan.billing_interval ?? "month";
  const nextDescription = description ?? existingPlan.description;
  const nextTier = currencyTierForPlan(nextType, nextInterval);
  const nextIsPublic = is_public ?? existingPlan.is_public;
  if (nextIsPublic && (nextType !== String(existingPlan.type).toLowerCase() || nextInterval !== (existingPlan.billing_interval ?? "month") || !existingPlan.is_public)) {
    const [duplicateTier] = await sql`
      SELECT id FROM "Plans"
      WHERE lower(type) = ${nextType} AND billing_interval = ${nextInterval} AND id <> ${id}
        AND is_public IS TRUE AND is_active IS TRUE
      LIMIT 1
    `;
    if (duplicateTier) throw new ApiError(409, `An active public ${nextTier} plan already exists. Private custom packages can use the same tier.`);
  }
  const billingDefinitionChanged =
    String(nextName) !== String(existingPlan.name) ||
    Number(nextPrice) !== Number(existingPlan.price) ||
    nextInterval !== (existingPlan.billing_interval ?? "month");

  const shouldConnectRazorpay = connect_to_razorpay === undefined
    ? Boolean((requestedRazorpayPlanId || existingPlan.razorpay_plan_id) && Number(nextPrice) > 0)
    : Boolean(connect_to_razorpay && Number(nextPrice) > 0);

  const explicitlySelectedDifferentProviderPlan =
    requestedRazorpayPlanId && requestedRazorpayPlanId !== existingPlan.razorpay_plan_id;

  if (!shouldConnectRazorpay) {
    updateData.razorpay_plan_id = null;
  } else if (explicitlySelectedDifferentProviderPlan) {
    const linkedPlan = await fetchRazorpayPlan(requestedRazorpayPlanId);
    const linkedAmount = Number(linkedPlan?.item?.amount);
    const expectedAmount = Math.round(Number(nextPrice) * 100);
    const expectedPeriod = nextInterval === "year" ? "yearly" : "monthly";
    if (linkedAmount !== expectedAmount || linkedPlan?.period !== expectedPeriod || Number(linkedPlan?.interval ?? 1) !== 1) {
      throw new ApiError(400, "The linked Razorpay plan must match this plan’s price and billing interval.");
    }
    updateData.razorpay_plan_id = requestedRazorpayPlanId;
  } else if (!existingPlan.razorpay_plan_id || billingDefinitionChanged) {
    // Razorpay plan definitions are immutable. When this catalog plan is new
    // or its price/interval/name changes, create a provider plan for future
    // subscriptions and leave already-created subscriptions on their old ID.
    const razorpayPlan = await createOrReuseRazorpayPlan({
      name: nextName,
      type: nextType,
      price: nextPrice,
      billing_interval: nextInterval,
      description: nextDescription,
    });
    updateData.razorpay_plan_id = razorpayPlan.id;
  }

  const currencyPlanMappings = (!shouldConnectRazorpay || currency_prices === undefined)
    ? null
    : await createCurrencyPlans({
        currencyPrices: currency_prices,
        type: nextType,
        name: nextName,
        billing_interval: nextInterval,
        description: nextDescription,
        currentPlanId: id,
        forceNew: nextName !== existingPlan.name || nextType !== String(existingPlan.type).toLowerCase() || nextInterval !== (existingPlan.billing_interval ?? "month"),
      });

  const [plan] = await sql.begin(async (tx) => {
    const [updatedPlan] = await tx`
      UPDATE "Plans"
      SET ${tx(updateData)}
      WHERE id = ${id}
      RETURNING *
    `;
    const finalRazorpayPlanId = updateData.razorpay_plan_id !== undefined ? updateData.razorpay_plan_id : existingPlan.razorpay_plan_id;
    if (shouldConnectRazorpay && finalRazorpayPlanId) {
      await replaceInrCurrencyPlanMapping(
        tx,
        id,
        nextPrice,
        finalRazorpayPlanId,
      );
      if (currencyPlanMappings !== null) {
        await replaceForeignCurrencyPlanMappings(tx, id, currencyPlanMappings);
      }
    } else {
      await tx`
        DELETE FROM "RazorpayPlanCurrencyMappings"
        WHERE plan_id = ${id}
      `;
    }
    return [updatedPlan];
  });

  if (!plan) {
    throw new ApiError(404,"Plan not found");
  }

  return plan;
};

const getPlanByIdService = async (id) => {
  const [plan] = await sql`
    SELECT
      p.*,
      COALESCE(
        (
          SELECT mapping.razorpay_plan_id
          FROM "RazorpayPlanCurrencyMappings" mapping
          WHERE mapping.plan_id = p.id AND mapping.currency = 'INR'
            AND mapping.amount = p.price
        ),
        CASE WHEN NOT EXISTS (
          SELECT 1 FROM "RazorpayPlanCurrencyMappings" mapping
          WHERE mapping.plan_id = p.id AND mapping.currency = 'INR'
        ) THEN p.razorpay_plan_id END
      ) AS inr_razorpay_plan_id,
      EXISTS (
        SELECT 1
        FROM "RazorpayPlanCurrencyMappings" mapping
        WHERE mapping.plan_id = p.id AND mapping.currency = 'INR'
          AND mapping.amount <> p.price
      ) AS inr_mapping_price_mismatch,
      COUNT(o.id)::INT AS assigned_org_count,
      COALESCE((
        SELECT jsonb_object_agg(mapping.currency, mapping.amount)
        FROM "RazorpayPlanCurrencyMappings" mapping
        WHERE mapping.plan_id = p.id
      ), '{}'::jsonb) AS currency_prices,
      COALESCE((
        SELECT jsonb_object_agg(mapping.currency, mapping.razorpay_plan_id)
        FROM "RazorpayPlanCurrencyMappings" mapping
        WHERE mapping.plan_id = p.id
      ), '{}'::jsonb) AS currency_plan_ids
    FROM "Plans" p
    LEFT JOIN "Organizations" o
      ON o.plan_id = p.id
    WHERE p.id = ${id}
    GROUP BY p.id
    LIMIT 1;
  `;

  if (!plan) {
    throw new ApiError(404, "Plan not found");
  }

  return plan;
};

const createEnterpriseOfferService = async (organizationId, planData) => {
  const [organization] = await sql`
    SELECT organization.id, organization.name, lower(current_plan.type) AS plan_type
    FROM "Organizations" organization
    JOIN "Plans" current_plan ON current_plan.id = organization.plan_id
    WHERE organization.id = ${organizationId}::uuid
  `;
  if (!organization) throw new ApiError(404, "Organization not found");
  if (!["basic", "business"].includes(organization.plan_type)) {
    throw new ApiError(409, "Enterprise offers can only be created for organizations on Basic or Business.");
  }
  const [existingOffer] = await sql`
    SELECT id FROM "EnterpriseOffers"
    WHERE organization_id = ${organizationId}::uuid AND status IN ('draft', 'quoted')
    LIMIT 1
  `;
  if (existingOffer) throw new ApiError(409, "This organization already has an open Enterprise offer. Edit or close it before creating another.");

  const plan = await addPlanService({
    ...planData,
    type: "enterprise",
    is_public: false,
    trial_days: 0,
  });
  try {
    const [offer] = await sql`
      INSERT INTO "EnterpriseOffers" (organization_id, plan_id, status)
      VALUES (${organizationId}::uuid, ${plan.id}::uuid, 'draft')
      RETURNING id, organization_id, plan_id, status, created_at, updated_at
    `;
    return { ...offer, organization_name: organization.name, plan };
  } catch (error) {
    if (error?.code === "23505") throw new ApiError(409, "This organization already has an open Enterprise offer.");
    throw error;
  }
};

const getEnterpriseOfferByIdService = async (id) => {
  const [offer] = await sql`
    SELECT offer.id, offer.organization_id, offer.plan_id, offer.status,
           offer.created_at, offer.updated_at, organization.name AS organization_name
    FROM "EnterpriseOffers" offer
    JOIN "Organizations" organization ON organization.id = offer.organization_id
    WHERE offer.id = ${id}::uuid
  `;
  if (!offer) throw new ApiError(404, "Enterprise offer not found");
  return { ...offer, plan: await getPlanByIdService(offer.plan_id) };
};

const listEnterpriseOffersService = async ({ page = 1, limit = 10, search = "" } = {}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 100));
  const trimmedSearch = String(search ?? "").trim();
  const searchPattern = trimmedSearch ? `%${trimmedSearch}%` : null;
  const offers = await sql`
    SELECT offer.id, offer.organization_id, organization.name AS organization_name,
           offer.plan_id, plan.name AS plan_name, plan.price AS plan_price,
           plan.billing_interval, offer.status, offer.created_at, offer.updated_at
    FROM "EnterpriseOffers" offer
    JOIN "Organizations" organization ON organization.id = offer.organization_id
    JOIN "Plans" plan ON plan.id = offer.plan_id
    WHERE ${searchPattern}::text IS NULL OR organization.name ILIKE ${searchPattern}
      OR plan.name ILIKE ${searchPattern} OR offer.status ILIKE ${searchPattern}
    ORDER BY offer.updated_at DESC, offer.created_at DESC
    LIMIT ${safeLimit} OFFSET ${(safePage - 1) * safeLimit}
  `;
  const [{ total }] = await sql`
    SELECT COUNT(*)::int AS total
    FROM "EnterpriseOffers" offer
    JOIN "Organizations" organization ON organization.id = offer.organization_id
    JOIN "Plans" plan ON plan.id = offer.plan_id
    WHERE ${searchPattern}::text IS NULL OR organization.name ILIKE ${searchPattern}
      OR plan.name ILIKE ${searchPattern} OR offer.status ILIKE ${searchPattern}
  `;
  return {
    offers,
    pagination: { page: safePage, limit: safeLimit, total, total_pages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
};

const setEnterpriseOfferStatusService = async (id, status) => {
  if (!["draft", "quoted", "closed", "cancelled"].includes(status)) {
    throw new ApiError(400, "Choose draft, quoted, closed, or cancelled for the offer status.");
  }
  const [offer] = await sql`
    SELECT offer.id, offer.organization_id, offer.plan_id, offer.status AS current_status,
           lower(current_plan.type) AS current_plan_type
    FROM "EnterpriseOffers" offer
    JOIN "Organizations" organization ON organization.id = offer.organization_id
    JOIN "Plans" current_plan ON current_plan.id = organization.plan_id
    WHERE offer.id = ${id}::uuid
  `;
  if (!offer) throw new ApiError(404, "Enterprise offer not found");
  if (offer.current_status === "converted") throw new ApiError(409, "This Enterprise offer has already been accepted by the organization.");
  const [checkout] = await sql`
    SELECT id, status FROM "PendingOrganizationSubscriptionRenewals"
    WHERE enterprise_offer_id = ${id}::uuid AND status IN ('pending', 'completed')
    ORDER BY created_at DESC LIMIT 1
  `;
  if (checkout?.status === "pending") throw new ApiError(409, "The organization has started checkout. Wait for it to finish before changing this offer.");
  if (checkout?.status === "completed") throw new ApiError(409, "This Enterprise offer has already been accepted by the organization.");

  let quotedRenewal = null;
  if (status === "quoted") {
    const existingPlanChanges = await sql`
      SELECT id, status, razorpay_subscription_id
      FROM "PendingOrganizationSubscriptionRenewals"
      WHERE organization_id = ${offer.organization_id}::uuid
        AND (status = 'pending' OR (status = 'completed' AND start_at > now()
          AND plan_id <> (SELECT plan_id FROM "Organizations" WHERE id = ${offer.organization_id}::uuid)))
      ORDER BY created_at DESC
    `;
    let hasBlockingPlanChange = false;
    for (const change of existingPlanChanges) {
      if (change.status === "completed" && change.razorpay_subscription_id) {
        const replacement = await fetchRazorpaySubscription(change.razorpay_subscription_id)
          .catch(() => null);
        if (replacement && ["cancelled", "completed", "expired"].includes(replacement.status)) {
          await sql`
            UPDATE "PendingOrganizationSubscriptionRenewals"
            SET status = 'cancelled', updated_at = now()
            WHERE id = ${change.id}::uuid AND status = 'completed'
          `;
          continue;
        }
      }
      hasBlockingPlanChange = true;
      break;
    }
    if (hasBlockingPlanChange) {
      throw new ApiError(409, "This organization already has a plan change or checkout in progress. Resolve it before quoting another Enterprise offer.");
    }
    if (!["basic", "business"].includes(offer.current_plan_type)) {
      throw new ApiError(409, "The organization must be on Basic or Business to receive an Enterprise offer.");
    }
    const [source] = await sql`
      SELECT subscription.razorpay_subscription_id, subscription.currency,
             COALESCE(subscription.current_end, subscription.start_at, organization.subscription_ends_on::timestamptz) AS effective_at
      FROM "Organizations" organization
      JOIN "OrganizationSubscriptions" subscription
        ON subscription.organization_id = organization.id AND subscription.plan_id = organization.plan_id
      WHERE organization.id = ${offer.organization_id}::uuid
        AND subscription.status IN ('authenticated', 'active')
        AND (subscription.current_end > now() OR
             (subscription.current_end IS NULL AND
              (subscription.start_at > now() OR organization.subscription_ends_on >= CURRENT_DATE)))
      ORDER BY subscription.created_at DESC LIMIT 1
    `;
    if (!source?.razorpay_subscription_id || !source.effective_at || new Date(source.effective_at).getTime() <= Date.now()) {
      throw new ApiError(409, "The organization needs an active Basic or Business subscription before this offer can be quoted.");
    }
    const currency = String(source.currency ?? "INR").toUpperCase();
    const [targetPlan] = await sql`
      SELECT plan.id, plan.is_public, plan.is_active,
             COALESCE(mapping.razorpay_plan_id, plan.razorpay_plan_id) AS razorpay_plan_id
      FROM "Plans" plan
      LEFT JOIN "RazorpayPlanCurrencyMappings" mapping
        ON mapping.plan_id = plan.id AND mapping.currency = ${currency}
      WHERE plan.id = ${offer.plan_id}::uuid AND lower(plan.type) = 'enterprise'
    `;
    if (!targetPlan || targetPlan.is_public || !targetPlan.is_active || !targetPlan.razorpay_plan_id) {
      throw new ApiError(409, `The Enterprise offer has no active Razorpay plan configured for ${currency}.`);
    }
    quotedRenewal = {
      sourceSubscriptionId: source.razorpay_subscription_id,
      effectiveAt: new Date(source.effective_at),
      currency,
    };
  }

  return sql.begin(async (tx) => {
    if (status === "quoted") {
      await tx`
        UPDATE "PendingOrganizationSubscriptionRenewals"
        SET status = 'cancelled', updated_at = now()
        WHERE organization_id = ${offer.organization_id}::uuid AND status = 'offered'
      `;
      await tx`
        INSERT INTO "PendingOrganizationSubscriptionRenewals" (
          organization_id, source_subscription_id, plan_id, quantity, start_at,
          currency, status, expires_at, enterprise_offer_id
        ) VALUES (
          ${offer.organization_id}::uuid, ${quotedRenewal.sourceSubscriptionId},
          ${offer.plan_id}::uuid, 1, ${quotedRenewal.effectiveAt}, ${quotedRenewal.currency},
          'offered', 'infinity'::timestamptz, ${id}::uuid
        )
      `;
    } else {
      await tx`
        UPDATE "PendingOrganizationSubscriptionRenewals"
        SET status = 'cancelled', updated_at = now()
        WHERE enterprise_offer_id = ${id}::uuid AND status = 'offered'
      `;
    }
    const [updated] = await tx`
      UPDATE "EnterpriseOffers" SET status = ${status}, updated_at = now()
      WHERE id = ${id}::uuid
      RETURNING id, organization_id, plan_id, status, created_at, updated_at
    `;
    return updated;
  });
};

const editEnterpriseOfferPlanService = async (id, planData) => {
  const [offer] = await sql`
    SELECT id, plan_id, status FROM "EnterpriseOffers" WHERE id = ${id}::uuid
  `;
  if (!offer) throw new ApiError(404, "Enterprise offer not found");
  if (["converted", "cancelled", "closed"].includes(offer.status)) {
    throw new ApiError(409, "Only an open Enterprise offer can be edited.");
  }
  if (offer.status === "quoted") {
    const [quotedCurrency] = await sql`
      SELECT currency FROM "PendingOrganizationSubscriptionRenewals"
      WHERE enterprise_offer_id = ${id}::uuid AND status = 'offered'
      ORDER BY created_at DESC LIMIT 1
    `;
    const currency = String(quotedCurrency?.currency ?? "INR").toUpperCase();
    const currencyPrice = currency === "INR" ? planData.price : planData.currency_prices?.[currency];
    if (currencyPrice == null || currencyPrice === "") {
      throw new ApiError(409, `This offer must retain a ${currency} price for the organization's current subscription currency.`);
    }
  }
  const [checkout] = await sql`
    SELECT id FROM "PendingOrganizationSubscriptionRenewals"
    WHERE enterprise_offer_id = ${id}::uuid AND status = 'pending'
    LIMIT 1
  `;
  if (checkout) throw new ApiError(409, "The organization has started checkout. Wait for it to finish before editing this offer.");
  const plan = await editPlanService({
    ...planData,
    type: "enterprise",
    is_public: false,
    trial_days: 0,
  }, offer.plan_id);
  return { ...(await getEnterpriseOfferByIdService(id)), plan };
};

// const getOrganizationByIdService = async (id) => {
//   const [organization] = await sql`
//     SELECT
//       id,
//       name,
//       slug,
//       phone,
//       email,
//       gstin,
//       address,
//       city,
//       state,
//       country,
//       pincode,
//       plan_id,
//       is_active,
//       created_at,
//       updated_at
//     FROM "Organizations"
//     WHERE id = ${id}
//     LIMIT 1;
//   `;

//   if (!organization) {
//     throw new ApiError(404, "Organization not found");
//   }

//   return organization;
// };

const updateOrganizationService = async (data, id) => {
  const {
    name,
    phone,
    email,
    gstin,
    address,
    city,
    state,
    country,
    pincode,
    planId,
    subscriptionEndsOn,
    is_active,
  } = data;

  const updateData = {};

  if (name !== undefined) updateData.name = name;
  if (phone !== undefined) updateData.phone = phone;
  if (email !== undefined) updateData.email = email;
  if (gstin !== undefined) updateData.gstin = gstin;
  if (address !== undefined) updateData.address = address;
  if (city !== undefined) updateData.city = city;
  if (state !== undefined) updateData.state = state;
  if (country !== undefined) updateData.country = country;
  if (pincode !== undefined) updateData.pincode = pincode;
  if (planId !== undefined) updateData.plan_id = planId;
  if (subscriptionEndsOn !== undefined) updateData.subscription_ends_on = subscriptionEndsOn || null;
  if (is_active !== undefined) updateData.is_active = is_active;

  if (Object.keys(updateData).length === 0) {
    throw new ApiError(400, "No organization fields were provided");
  }

  if (planId !== undefined) {
    const [currentOrganization] = await sql`
      SELECT o.plan_id, o.subscription_ends_on,
        (o.subscription_ends_on >= CURRENT_DATE) AS has_unexpired_manual_period,
        active_subscription.razorpay_subscription_id AS active_subscription_id,
        active_subscription.currency AS active_subscription_currency,
        active_subscription.current_end AS active_subscription_current_end,
        active_subscription.start_at AS active_subscription_start_at,
        active_subscription.status AS active_subscription_status,
        EXISTS (
          SELECT 1
          FROM "OrganizationSubscriptions" os
          WHERE os.organization_id = o.id
            AND os.status IN ('authenticated', 'active')
            AND (
              os.current_end >= now()
              OR (os.current_end IS NULL AND (o.subscription_ends_on IS NULL OR o.subscription_ends_on >= CURRENT_DATE))
            )
        ) AS has_current_provider_period
      FROM "Organizations" o
      LEFT JOIN LATERAL (
        SELECT os.razorpay_subscription_id, os.currency, os.current_end, os.start_at, os.status
        FROM "OrganizationSubscriptions" os
        WHERE os.organization_id = o.id
          AND os.status IN ('authenticated', 'active')
          AND (
            os.current_end >= now()
            OR (os.current_end IS NULL AND (o.subscription_ends_on IS NULL OR o.subscription_ends_on >= CURRENT_DATE))
          )
        ORDER BY
          (os.plan_id = o.plan_id) DESC,
          (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
          (COALESCE(os.start_at, os.created_at) <= now()) DESC,
          os.created_at DESC
        LIMIT 1
      ) active_subscription ON TRUE
      WHERE o.id = ${id}
    `;
    if (!currentOrganization) throw new ApiError(404, "Organization not found");

    const changesPlan = String(planId) !== String(currentOrganization.plan_id);
    const [activePlan] = await sql`
      SELECT id, type, is_public, price, trial_days, razorpay_plan_id
      FROM "Plans"
      WHERE id = ${planId} AND is_active = true
    `;
    if (!activePlan) throw new ApiError(400, "Select an active subscription plan");

    const isForceOverride = Boolean(data.force_plan_override ?? data.forceOverride);

    if (changesPlan && String(activePlan.type).toLowerCase() === "enterprise" && activePlan.is_public === false && !isForceOverride) {
      throw new ApiError(409, "Create a separate Enterprise offer from the organization page instead of changing its assigned plan.");
    }
    if (changesPlan && (currentOrganization.has_unexpired_manual_period || currentOrganization.has_current_provider_period) && !isForceOverride) {
      const currentEnd = currentOrganization.subscription_ends_on
        ? String(currentOrganization.subscription_ends_on).slice(0, 10)
        : null;
      const endDetail = currentEnd ? ` through ${currentEnd}` : " through its current billing period";
      throw new ApiError(
        409,
        `This organization’s current plan is still active${endDetail}. Assign a different package after it expires.`,
      );
    }

    if (changesPlan && activePlan.is_public === true && Number(activePlan.price) > 0 && subscriptionEndsOn === undefined) {
      let hasRazorpayMapping = Boolean(activePlan.razorpay_plan_id);
      if (!hasRazorpayMapping) {
        const [mapping] = await sql`
          SELECT 1 AS ok FROM "RazorpayPlanCurrencyMappings" WHERE plan_id = ${activePlan.id} LIMIT 1
        `;
        hasRazorpayMapping = Boolean(mapping?.ok);
      }
      if (!hasRazorpayMapping) {
        throw new ApiError(400, "Link a Razorpay plan ID to this paid plan before assigning it to an organization.");
      }
    }

    if (changesPlan && isForceOverride) {
      if (currentOrganization.active_subscription_id) {
        try {
          await cancelRazorpaySubscription(currentOrganization.active_subscription_id, { atCycleEnd: false });
        } catch (rzpErr) {
          logSafeError("force_plan_override_rzp_cancel_failed", rzpErr);
        }
      }
      await sql`
        UPDATE "OrganizationSubscriptions"
        SET status = 'cancelled',
            cancel_at_cycle_end = true,
            current_end = LEAST(COALESCE(current_end, now()), now() - interval '1 day'),
            updated_at = NOW()
        WHERE organization_id = ${id}
          AND (status IN ('authenticated', 'active', 'pending', 'halted') OR current_end > now())
      `;
      if (subscriptionEndsOn === undefined) {
        if (Number(activePlan.price) === 0) {
          updateData.subscription_ends_on = (await sql`SELECT (CURRENT_DATE + interval '365 days')::date AS end_date`)[0].end_date;
        } else if (Number(activePlan.trial_days) > 0) {
          updateData.subscription_ends_on = (await sql`SELECT (CURRENT_DATE + ${Number(activePlan.trial_days)}::int)::date AS end_date`)[0].end_date;
        } else {
          updateData.subscription_ends_on = null;
        }
      }
    }
  }

  const [organization] = Object.keys(updateData).length > 0
    ? await sql`
        UPDATE "Organizations"
        SET ${sql(updateData)}, updated_at = NOW()
        WHERE id = ${id}
        RETURNING *;
      `
    : await sql`SELECT * FROM "Organizations" WHERE id = ${id}`;

  if (!organization) {
    throw new ApiError(404, "Organization not found");
  }

  return organization;
};

const updateSuperAdminService = async (data, id, actor) => {
  const {
    first_name,
    last_name,
    email,
    phone,
    organization_id,
    birth_date,
    is_active,
  } = data;
  const normalizedEmail = email == null ? email : String(email).trim().toLowerCase();

  const updateData = {};

  if (first_name !== undefined) updateData.first_name = first_name;
  if (last_name !== undefined) updateData.last_name = last_name;
  if (email !== undefined) updateData.email = normalizedEmail;
  if (phone !== undefined) updateData.phone = phone;
  if (organization_id !== undefined)
    updateData.organization_id = organization_id;
  if (birth_date !== undefined) updateData.birth_date = birth_date || null;
  if (is_active !== undefined) updateData.is_active = is_active;

  if (Object.keys(updateData).length === 0) {
    throw new ApiError(400, "No valid fields provided to update");
  }

  return sql.begin(async (tx) => {
    const [currentAdmin] = await tx`
      SELECT id, organization_id, is_active
      FROM "Users"
      WHERE id = ${id} AND role = 'super_admin'
      FOR UPDATE
    `;
    if (!currentAdmin) throw new ApiError(404, "Admin not found");

    if (is_active === false && actor?.id === id) {
      throw new ApiError(400, "You cannot deactivate your own account");
    }

    if (email) {
      const [existing] = await tx`
        SELECT id FROM "Users"
        WHERE LOWER(email) = ${normalizedEmail} AND id <> ${id}
        LIMIT 1
      `;
      if (existing) throw new ApiError(409, "Email already exists");
    }

    if (phone !== undefined && phone !== null) {
      const [existingPhone] = await tx`
        SELECT id FROM "Users"
        WHERE phone::text = ${String(phone)} AND id <> ${id}
        LIMIT 1
      `;
      if (existingPhone) throw new ApiError(409, "Phone number already exists");
    }

    const destinationOrganizationId = organization_id ?? currentAdmin.organization_id;
    const becomesActive = is_active ?? currentAdmin.is_active;
    const movesOrganization = destinationOrganizationId !== currentAdmin.organization_id;
    const needsDestinationSeat = Boolean(destinationOrganizationId && becomesActive &&
      (movesOrganization || !currentAdmin.is_active));
    const organizationIdsToLock = [...new Set(
      [currentAdmin.organization_id, destinationOrganizationId].filter(Boolean),
    )].sort();
    for (const organizationId of organizationIdsToLock) {
      await tx`
        SELECT id FROM "Organizations"
        WHERE id = ${organizationId}
        FOR UPDATE
      `;
    }

    if (needsDestinationSeat) {
      const [destination] = await tx`
        SELECT p.no_of_admins, p.is_active AS plan_is_active, o.is_active AS organization_is_active
        FROM "Organizations" o JOIN "Plans" p ON p.id = o.plan_id
        WHERE o.id = ${destinationOrganizationId}
      `;
      if (!destination || !destination.organization_is_active || !destination.plan_is_active) {
        throw new ApiError(403, "Destination organization or plan is unavailable");
      }
      const [quota] = await tx`
        SELECT COUNT(*)::int AS used FROM "Users" u
        WHERE u.organization_id = ${destinationOrganizationId}
          AND u.is_active = true AND u.id <> ${id}
          AND u.role = 'admin'
      `;
      if (destination.no_of_admins != null && quota.used >= destination.no_of_admins) {
        throw new ApiError(403, "Destination organization has reached its admin limit");
      }
    }

    const [admin] = await tx`
      UPDATE "Users"
      SET ${sql(updateData)}
      WHERE id = ${id} AND role = 'super_admin'
      RETURNING id, first_name, last_name, email, phone, role, organization_id,
                birth_date, is_active, created_at, last_login
    `;
    if (!admin) throw new ApiError(404, "Admin not found");

    if (is_active === false) {
      await tx`UPDATE "Users" SET session_version = session_version + 1 WHERE id = ${id} AND role = 'super_admin'`;
    }

    if (currentAdmin.organization_id &&
        (movesOrganization || !becomesActive)) {
      await tx`
        UPDATE "Organizations" o
        SET org_admin_id = (
          SELECT u.id FROM "Users" u
          WHERE u.organization_id = o.id AND u.role = 'admin'
            AND u.is_active = true AND u.id <> ${id}
          ORDER BY u.created_at, u.id
          LIMIT 1
        )
        WHERE o.id = ${currentAdmin.organization_id} AND o.org_admin_id = ${id}
      `;
    }

    if (destinationOrganizationId && becomesActive) {
      await tx`
        UPDATE "Organizations" o
        SET org_admin_id = ${id}
        WHERE o.id = ${destinationOrganizationId}
          AND (o.org_admin_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM "Users" u
            WHERE u.id = o.org_admin_id AND u.organization_id = o.id
              AND u.role = 'admin' AND u.is_active = true
          ))
      `;
    }
    return admin;
  });
};

const deleteOrgAdminService = async (id, sign_user, ip) => {
  const admin = await sql.begin(async (tx) => {
    const [currentAdmin] = await tx`
      SELECT id, organization_id FROM "Users"
      WHERE id = ${id} AND role = 'admin'
      FOR UPDATE
    `;
    if (!currentAdmin) return null;

    if (currentAdmin.organization_id) {
      await tx`
        SELECT id FROM "Organizations"
        WHERE id = ${currentAdmin.organization_id}
        FOR UPDATE
      `;
    }
    const [deactivatedAdmin] = await tx`
      UPDATE "Users"
      SET is_active = false, session_version = session_version + 1
      WHERE id = ${id} AND role = 'admin'
      RETURNING id, first_name, last_name, email, phone, role, organization_id,
                is_active, created_at, last_login
    `;
    if (currentAdmin.organization_id) {
      await tx`
        UPDATE "Organizations" o
        SET org_admin_id = (
          SELECT u.id FROM "Users" u
          WHERE u.organization_id = o.id AND u.role = 'admin'
            AND u.is_active = true AND u.id <> ${id}
          ORDER BY u.created_at, u.id
          LIMIT 1
        )
        WHERE o.id = ${currentAdmin.organization_id} AND o.org_admin_id = ${id}
      `;
    }
    return deactivatedAdmin ?? null;
  });

  if (!admin) {
    return null;
  }

  const audit_data = {
    ip,
    action: "delete_employee",
    audit_record: {
      updated_by: {
        ...sign_user,
      },
      ...admin,
      message: "Admin deleted successfully",
    },
  };

  await auditService(
    audit_data,
    sign_user.organization_id,
  );

  return admin;
};

const getAllOrgAdminService = async ({
  page = 1,
  limit = 10,
  search = "",
}) => {
  const offset = (page - 1) * limit;

  const searchTerm = `%${search}%`;

  const admins = await sql`
    SELECT
      u.id,
      u.first_name,
      u.last_name,
      u.email,
      u.phone,
      u.created_at,

      o.id AS organization_id,
      o.name AS organization_name,

      p.name AS plan_name

    FROM "Users" u
    LEFT JOIN "Organizations" o
      ON u.organization_id = o.id
    LEFT JOIN "Plans" p
      ON o.plan_id = p.id

    WHERE
      u.role = 'admin'
      AND u.is_active = true
      AND (
        ${search} = ''
        OR u.first_name ILIKE ${searchTerm}
        OR u.last_name ILIKE ${searchTerm}
        OR u.email ILIKE ${searchTerm}
        OR u.phone::text ILIKE ${searchTerm}
        OR o.name ILIKE ${searchTerm}
      )

    ORDER BY u.created_at DESC
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  const [{ count }] = await sql`
    SELECT COUNT(*)::int AS count
    FROM "Users" u
    LEFT JOIN "Organizations" o
      ON u.organization_id = o.id
    WHERE
      u.role = 'admin'
      AND u.is_active = true
      AND (
        ${search} = ''
        OR u.first_name ILIKE ${searchTerm}
        OR u.last_name ILIKE ${searchTerm}
        OR u.email ILIKE ${searchTerm}
        OR u.phone::text ILIKE ${searchTerm}
        OR o.name ILIKE ${searchTerm}
      );
  `;

  return {
    admins,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
};

const getAllOrganizationsService = async ({
  page = 1,
  limit = 10,
  search = "",
  is_active,
  plan_type,
}) => {
  const offset = (page - 1) * limit;

  const organizations = await sql`
    SELECT
      o.id,
      o.name,
      o.slug,
      o.email,
      o.phone,
      o.city,
      o.state,
      o.country,
      o.is_active,
      o.created_at,
      o.storage_used,

      p.id AS plan_id,
      p.name AS plan_name,
      p.type AS plan_type,
      p.no_of_users,
      p.no_of_branches,
      p.no_of_visitors,
      p.no_of_admins,
      p.storage_gb,
      p.price,
      p.features,
      p.type,

      COUNT(DISTINCT v.id) FILTER (
        WHERE (v.email IS NOT NULL OR v.user_id IS NOT NULL)
          AND v.created_at >= COALESCE(
            (SELECT GREATEST(date_trunc('month', CURRENT_DATE), os.current_start)
             FROM "OrganizationSubscriptions" os
             WHERE os.organization_id = o.id AND os.status = 'active'
             ORDER BY os.created_at DESC LIMIT 1),
            date_trunc('month', CURRENT_DATE)
          )
      )::INT AS total_visitors,
      COUNT(DISTINCT u.id) FILTER (WHERE u.is_active = true AND u.role = 'admin')::INT AS total_admins,
      COUNT(DISTINCT u.id) FILTER (
        WHERE u.role IN ('user', 'employee', 'receptionist') AND u.is_active = true
      )::INT AS total_users,
      COUNT(DISTINCT b.id) FILTER (WHERE b.is_active IS TRUE)::INT AS total_branches

    FROM "Organizations" o

    LEFT JOIN "Plans" p
      ON p.id = o.plan_id

    LEFT JOIN "Users" u
      ON u.organization_id = o.id

    LEFT JOIN "Visitors" v
      ON v.organization_id = o.id

    LEFT JOIN "Branches" b
      ON b.organization_id = o.id

    WHERE
      (
        ${search} = ''
        OR o.name ILIKE ${`%${search}%`}
        OR o.slug ILIKE ${`%${search}%`}
        OR o.city ILIKE ${`%${search}%`}
        OR o.phone ILIKE ${`%${search}%`}
      )
      AND (${is_active}::BOOLEAN IS NULL OR o.is_active = ${is_active})
      AND (${plan_type}::TEXT IS NULL OR lower(p.type) = lower(${plan_type}))

    GROUP BY
      o.id,
      p.id,
      p.name

    ORDER BY o.created_at DESC
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  const [{ total }] = await sql`
    SELECT COUNT(*)::INT AS total
    FROM "Organizations" o
    WHERE
      (
        ${search} = ''
        OR o.name ILIKE ${`%${search}%`}
        OR o.slug ILIKE ${`%${search}%`}
        OR o.city ILIKE ${`%${search}%`}
        OR o.phone ILIKE ${`%${search}%`}
      )
      AND (${is_active}::BOOLEAN IS NULL OR o.is_active = ${is_active})
      AND (
        ${plan_type}::TEXT IS NULL
        OR EXISTS (
          SELECT 1 FROM "Plans" p
          WHERE p.id = o.plan_id AND lower(p.type) = lower(${plan_type})
        )
      );
  `;

  return {
    organizations,
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit),
    },
  };
};

const getOrganizationsService = async (id) => {
  const [organization] = await sql`
    SELECT
      o.*,
      COALESCE(
        (SELECT
           CASE
             WHEN os.status = 'authenticated' AND o.subscription_ends_on >= CURRENT_DATE THEN 'active'
             ELSE os.status
           END
         FROM "OrganizationSubscriptions" os
         WHERE os.organization_id = o.id
         ORDER BY
           (os.plan_id = o.plan_id) DESC,
           (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
           (COALESCE(os.start_at, os.created_at) <= now()) DESC,
           os.created_at DESC
         LIMIT 1),
        CASE
          WHEN o.subscription_ends_on >= CURRENT_DATE
               AND p.is_public IS TRUE
               AND COALESCE(p.price, 0) > 0
               AND EXISTS (
                 SELECT 1 FROM "PendingOrganizationSignups" trial_signup
                 WHERE trial_signup.organization_id = o.id
                   AND trial_signup.plan_id = o.plan_id
                   AND trial_signup.status = 'completed'
                   AND (
                     trial_signup.details @> '{"is_free_trial": true}'::jsonb
                     OR COALESCE(trial_signup.details->>'trial_days_for_checkout', '0') ~ '^[1-9][0-9]*$'
                   )
               )
               AND NOT EXISTS (
                 SELECT 1 FROM "OrganizationSubscriptions" active_subscription
                 WHERE active_subscription.organization_id = o.id
                   AND active_subscription.status IN ('active', 'authenticated')
               ) THEN 'trial'
          WHEN o.subscription_ends_on >= CURRENT_DATE THEN 'active'
          WHEN o.subscription_ends_on < CURRENT_DATE THEN 'expired'
          ELSE NULL
        END
      ) AS subscription_status,
      (SELECT os.current_end FROM "OrganizationSubscriptions" os
       WHERE os.organization_id = o.id
       ORDER BY
         (os.plan_id = o.plan_id) DESC,
         (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
         (COALESCE(os.start_at, os.created_at) <= now()) DESC,
         os.created_at DESC
       LIMIT 1) AS subscription_current_end,
      (SELECT CASE
         WHEN EXISTS (
           SELECT 1 FROM "PendingOrganizationSubscriptionRenewals" r
           WHERE r.organization_id = o.id
             AND r.source_subscription_id = os.razorpay_subscription_id
             AND r.plan_id = o.plan_id
             AND r.status = 'completed'
             AND r.start_at > now()
         ) THEN false
         ELSE os.cancel_at_cycle_end
       END
       FROM "OrganizationSubscriptions" os
       WHERE os.organization_id = o.id
       ORDER BY
         (os.plan_id = o.plan_id) DESC,
         (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
         (COALESCE(os.start_at, os.created_at) <= now()) DESC,
         os.created_at DESC
       LIMIT 1) AS subscription_cancel_at_cycle_end,
      (SELECT os.quantity FROM "OrganizationSubscriptions" os
       WHERE os.organization_id = o.id
       ORDER BY
         (os.plan_id = o.plan_id) DESC,
         (os.status = 'active' AND (os.current_end IS NULL OR os.current_end > now())) DESC,
         (COALESCE(os.start_at, os.created_at) <= now()) DESC,
         os.created_at DESC
       LIMIT 1) AS subscription_quantity,

      p.name AS plan_name,
      p.type AS plan_type,
      p.is_public AS plan_is_public,
      p.price AS plan_price,
      p.billing_interval,
      p.trial_days,
      p.razorpay_plan_id AS plan_razorpay_plan_id,
      p.no_of_users,
      p.no_of_branches,
      p.no_of_admins,
      p.no_of_visitors,
      p.storage_gb,
      p.features,
      p.support,

      COUNT(DISTINCT u.id) FILTER (WHERE u.is_active = true AND u.role = 'admin')::INT AS total_admins,
      COUNT(DISTINCT u.id) FILTER (
        WHERE u.role IN ('user', 'employee', 'receptionist') AND u.is_active = true
      )::INT AS total_users,
      COUNT(DISTINCT v.id) FILTER (
        WHERE (v.email IS NOT NULL OR v.user_id IS NOT NULL)
          AND v.created_at >= date_trunc('month', CURRENT_DATE)
      )::INT AS total_visitors,
      COUNT(DISTINCT b.id) FILTER (WHERE b.is_active IS TRUE)::INT AS total_branches

    FROM "Organizations" o

    LEFT JOIN "Plans" p
      ON p.id = o.plan_id

    LEFT JOIN "Users" u
      ON u.organization_id = o.id

    LEFT JOIN "Visitors" v
      ON v.organization_id = o.id

    LEFT JOIN "Branches" b
      ON b.organization_id = o.id

    WHERE o.id = ${id}

    GROUP BY
      o.id,
      p.id;
  `;

  if (!organization) return null;

  let primary_admin = null;
  if (organization.org_admin_id) {
    //
    const [admin] = await sql`
      SELECT
        id,
        first_name,
        last_name,
        email,
        phone::text AS phone
      FROM "Users"
      WHERE id = ${organization.org_admin_id}
    `;
    primary_admin = admin ?? null;
  }

  const usersPercentage =
    organization.no_of_users > 0
      ? Math.min(
          100,
          Math.round(
            (organization.total_users / organization.no_of_users) * 100
          )
        )
      : 0;

  const adminsPercentage =
    organization.no_of_admins > 0
      ? Math.min(
          100,
          Math.round(
            (organization.total_admins / organization.no_of_admins) * 100
          )
        )
      : 0;

  const branchesPercentage = organization.no_of_branches > 0
    ? Math.min(100, Math.round((organization.total_branches / organization.no_of_branches) * 100))
    : 0;

  const visitorsPercentage =
    organization.no_of_visitors > 0
      ? Math.min(
          100,
          Math.round(
            (organization.total_visitors / organization.no_of_visitors) * 100
          )
        )
      : 0;

  const storageUsedBytes = Number(organization.storage_used || 0);
  const storagePercentage =
    organization.storage_gb > 0
      ? Math.min(
          100,
          Math.round(
            (storageUsedBytes / (organization.storage_gb * 1073741824)) * 100
          )
        )
      : 0;
  const links = [
    `${getPublicAppUrl()}/visitor-check-in/${organization.slug}`,
  ];

  if (organization.features?.pre_schedule_check_in) {
    links.push(`${getPublicAppUrl()}/employee/${organization.slug}`);
  }
  return {
    ...organization,
    primary_admin,
    links,
    usage: {
      users: {
        used: organization.total_users,
        limit: organization.no_of_users,
        percentage: usersPercentage,
      },
      admins: {
        used: organization.total_admins,
        limit: organization.no_of_admins,
        percentage: adminsPercentage,
      },
      branches: {
        used: organization.total_branches,
        limit: organization.no_of_branches,
        percentage: branchesPercentage,
      },
      visitors: {
        used: organization.total_visitors,
        limit: organization.no_of_visitors,
        percentage: visitorsPercentage,
      },
      storage: {
        used: organization.storage_used,
        used_bytes: storageUsedBytes,
        used_mb: Math.round((storageUsedBytes / (1024 * 1024)) * 100) / 100,
        used_gb: Math.round((storageUsedBytes / 1073741824) * 100) / 100,
        limit: organization.storage_gb,
        percentage: storagePercentage,
      },
    },
  };
};

export const getAllSuperAdminsService = async ({
  page = 1,
  limit = 10,
  search = "",
  is_active,
}) => {
  const offset = (page - 1) * limit;
  const trimmedSearch = String(search ?? "").trim();

  const superAdmins = await sql`
    SELECT
      id,
      first_name,
      last_name,
      email,
      phone,
      birth_date,
      profile_image,
      is_active,
      is_verified,
      created_at,
      last_login,
      role
    FROM "Users"
    WHERE role = 'super_admin'
      AND (
        ${trimmedSearch} = ''
        OR first_name ILIKE ${`%${trimmedSearch}%`}
        OR last_name ILIKE ${`%${trimmedSearch}%`}
        OR email ILIKE ${`%${trimmedSearch}%`}
        OR phone::text ILIKE ${`%${trimmedSearch}%`}
      )
      AND (${is_active}::BOOLEAN IS NULL OR is_active = ${is_active})
    ORDER BY created_at DESC
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  const [{ total }] = await sql`
    SELECT COUNT(*)::INT AS total
    FROM "Users"
    WHERE role = 'super_admin'
      AND (
        ${trimmedSearch} = ''
        OR first_name ILIKE ${`%${trimmedSearch}%`}
        OR last_name ILIKE ${`%${trimmedSearch}%`}
        OR email ILIKE ${`%${trimmedSearch}%`}
        OR phone::text ILIKE ${`%${trimmedSearch}%`}
      )
      AND (${is_active}::BOOLEAN IS NULL OR is_active = ${is_active});
  `;

  return {
    super_admins: superAdmins,
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit) || 1),
    },
  };
};

export const getSuperAdminByIdService = async (id) => {
  const [admin] = await sql`
    SELECT id, first_name, last_name, email, phone, birth_date, profile_image,
           is_active, is_verified, created_at, last_login, role
    FROM "Users"
    WHERE id = ${id} AND role = 'super_admin'
    LIMIT 1
  `;
  return admin ?? null;
};

export const getPlatformOverviewService = async () => {
  const [summary] = await sql`
    SELECT
      (SELECT COUNT(*)::int FROM "Organizations") AS total_organizations,
      (SELECT COUNT(*)::int FROM "Organizations" WHERE is_active = true) AS active_organizations,
      (SELECT COUNT(*)::int FROM "Organizations" WHERE is_active = false) AS suspended_organizations,
      (SELECT COUNT(DISTINCT o.plan_id)::int
       FROM "Organizations" o
       JOIN "Plans" p ON p.id = o.plan_id
       WHERE o.is_active = true AND p.is_active = true) AS plans_in_use
  `;

  const nearLimitOrganizations = await sql`
    SELECT
      o.id,
      o.name,
      COUNT(DISTINCT u.id) FILTER (
        WHERE u.is_active = true AND u.role IN ('user', 'employee', 'receptionist')
      )::int AS users_used,
      p.no_of_users AS user_limit,
      ROUND(
        100.0 * COUNT(DISTINCT u.id) FILTER (
          WHERE u.is_active = true AND u.role IN ('user', 'employee', 'receptionist')
        ) / NULLIF(p.no_of_users, 0)
      )::int AS usage_percentage
    FROM "Organizations" o
    JOIN "Plans" p ON p.id = o.plan_id
    LEFT JOIN "Users" u ON u.organization_id = o.id
    WHERE o.is_active = true AND p.is_active = true AND p.no_of_users > 0
    GROUP BY o.id, p.no_of_users
    HAVING 100.0 * COUNT(DISTINCT u.id) FILTER (
      WHERE u.is_active = true AND u.role IN ('user', 'employee', 'receptionist')
    ) >= p.no_of_users * 80
    ORDER BY usage_percentage DESC, o.name ASC
    LIMIT 10
  `;

  return { ...summary, near_limit_organizations: nearLimitOrganizations };
};

const getAllFeedbackSubmissionsService = async ({
  page = 1,
  limit = 10,
  search = "",
  feedback_type,
  rating,
  status,
  organization_id,
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;
  const trimmedSearch = String(search ?? "").trim();
  const validTypes = ["idea", "issue", "general"];
  const filterType = validTypes.includes(feedback_type) ? feedback_type : null;
  const parsedRating =
    Number.isInteger(Number(rating)) && Number(rating) >= 1 && Number(rating) <= 5
      ? Number(rating)
      : null;
  const validStatuses = ["new", "in_review", "resolved"];
  const filterStatus = validStatuses.includes(status) ? status : null;
  const filterOrgId = organization_id ? String(organization_id).trim() : null;

  const feedback = await sql`
    SELECT
      f.id,
      f.feedback_type,
      f.rating,
      f.subject,
      f.details,
      f.status,
      f.created_at,
      f.user_id,
      u.first_name AS user_first_name,
      u.last_name AS user_last_name,
      u.email AS user_email,
      u.phone AS user_phone,
      f.organization_id,
      o.name AS organization_name,
      o.slug AS organization_slug
    FROM "FeedbackSubmissions" f
    LEFT JOIN "Users" u ON u.id = f.user_id
    LEFT JOIN "Organizations" o ON o.id = f.organization_id
    WHERE
      (
        ${trimmedSearch} = ''
        OR f.subject ILIKE ${`%${trimmedSearch}%`}
        OR f.details ILIKE ${`%${trimmedSearch}%`}
        OR u.first_name ILIKE ${`%${trimmedSearch}%`}
        OR u.last_name ILIKE ${`%${trimmedSearch}%`}
        OR u.email ILIKE ${`%${trimmedSearch}%`}
        OR u.phone::text ILIKE ${`%${trimmedSearch}%`}
        OR o.name ILIKE ${`%${trimmedSearch}%`}
      )
      AND (${filterType}::TEXT IS NULL OR f.feedback_type = ${filterType})
      AND (${parsedRating}::SMALLINT IS NULL OR f.rating = ${parsedRating})
      AND (${filterStatus}::TEXT IS NULL OR f.status = ${filterStatus})
      AND (${filterOrgId}::UUID IS NULL OR f.organization_id = ${filterOrgId}::UUID)
    ORDER BY f.created_at DESC
    LIMIT ${safeLimit}
    OFFSET ${offset};
  `;

  const [{ total }] = await sql`
    SELECT COUNT(*)::INT AS total
    FROM "FeedbackSubmissions" f
    LEFT JOIN "Users" u ON u.id = f.user_id
    LEFT JOIN "Organizations" o ON o.id = f.organization_id
    WHERE
      (
        ${trimmedSearch} = ''
        OR f.subject ILIKE ${`%${trimmedSearch}%`}
        OR f.details ILIKE ${`%${trimmedSearch}%`}
        OR u.first_name ILIKE ${`%${trimmedSearch}%`}
        OR u.last_name ILIKE ${`%${trimmedSearch}%`}
        OR u.email ILIKE ${`%${trimmedSearch}%`}
        OR u.phone::text ILIKE ${`%${trimmedSearch}%`}
        OR o.name ILIKE ${`%${trimmedSearch}%`}
      )
      AND (${filterType}::TEXT IS NULL OR f.feedback_type = ${filterType})
      AND (${parsedRating}::SMALLINT IS NULL OR f.rating = ${parsedRating})
      AND (${filterStatus}::TEXT IS NULL OR f.status = ${filterStatus})
      AND (${filterOrgId}::UUID IS NULL OR f.organization_id = ${filterOrgId}::UUID);
  `;

  return {
    feedback,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      total_pages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

const updateFeedbackStatusService = async (id, status) => {
  const validStatuses = ["new", "in_review", "resolved"];
  if (!validStatuses.includes(status)) {
    throw new ApiError(400, "Invalid status. Allowed: new, in_review, resolved");
  }

  const [updated] = await sql`
    UPDATE "FeedbackSubmissions"
    SET status = ${status}
    WHERE id = ${id}::UUID
    RETURNING id, status, feedback_type, subject, created_at;
  `;

  if (!updated) {
    throw new ApiError(404, "Feedback submission not found");
  }

  return updated;
};

export{
  addOrganizationService,
  addPlanService,
  createEnterpriseOfferService,
  listEnterpriseOffersService,
  getEnterpriseOfferByIdService,
  setEnterpriseOfferStatusService,
  editEnterpriseOfferPlanService,
  getAllPlansService,
  getPlanByIdService,
  editPlanService,
  // getOrganizationByIdService,
  updateOrganizationService,
  updateSuperAdminService,
  addOrgAdminService,
  getAllOrgAdminService,
  getAllOrganizationsService,
  getOrganizationsService,
  deleteOrgAdminService,
  getAllFeedbackSubmissionsService,
  updateFeedbackStatusService

}
