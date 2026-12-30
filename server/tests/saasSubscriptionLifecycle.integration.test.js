import test, { describe, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import sql from "../db/database.js";
import {
  startOrganizationTrial,
  startOrganizationSubscription,
  verifyOrganizationSubscriptionStart,
  startOrganizationPlanUpgrade,
  verifyOrganizationPlanUpgradePayment,
  cancelOrganizationScheduledPlanChange,
  cancelOrganizationSubscription,
  startOrganizationSubscriptionRenewal,
  verifyOrganizationSubscriptionRenewal,
  getOrganizationBillingService,
  handleRazorpaySubscriptionWebhook,
} from "../services/saasSignup.service.js";
import {
  addOrganizationService,
  updateOrganizationService,
  getOrganizationsService,
} from "../services/superAdmin.service.js";
import { loginUserService, getMeService } from "../services/auth.service.js";

// Ensure Razorpay test keys are present for signature verification
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_visitmi";
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "test-secret-for-subscription-tests";
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "test-webhook-secret";

describe("SaaS & Razorpay Subscription Lifecycle - Full Integration Suite", () => {
  const originalFetch = globalThis.fetch;
  const createdOrgIds = new Set();
  const createdUserIds = new Set();
  const createdPlanIds = new Set();

  let basicMonthlyPlan;
  let businessMonthlyPlan;
  let enterpriseMonthlyPlan;
  let basicYearlyPlan;

  // Intercept and mock all Razorpay HTTP requests
  let mockRazorpaySubscriptions = new Map();
  let mockRazorpayOrders = new Map();
  let mockRazorpayPayments = new Map();
  let mockRazorpayPlans = new Map();
  let mockRazorpayInvoices = new Map();
  let failNextCancelForSubscriptionId = null;
  let cancelAtCycleEndModeBySubscriptionId = new Map();
  let subscriptionCancelRequests = [];

  before(async () => {
    // Sanitize any invalid legacy plan IDs from prior runs
    await sql`UPDATE "Plans" SET razorpay_plan_id = NULL WHERE razorpay_plan_id LIKE 'plan_rzp_%'`;
    await sql`DELETE FROM "RazorpayPlanCurrencyMappings" WHERE razorpay_plan_id LIKE 'plan_rzp_%'`;
    await sql`DELETE FROM "RazorpaySubscriptionTaxPlanMappings" WHERE razorpay_plan_id LIKE 'plan_rzp_%'`;

    // Lookup canonical plans
    const plans = await sql`
      SELECT id, name, type, price, billing_interval, trial_days, is_public, razorpay_plan_id
      FROM "Plans"
      WHERE is_active IS TRUE
    `;

    basicMonthlyPlan = plans.find((p) => p.type.toLowerCase() === "basic" && p.billing_interval === "month" && p.is_public);
    businessMonthlyPlan = plans.find((p) => p.type.toLowerCase() === "business" && p.billing_interval === "month" && p.is_public);
    enterpriseMonthlyPlan = plans.find((p) => p.type.toLowerCase() === "enterprise" && p.billing_interval === "month" && p.is_public);
    basicYearlyPlan = plans.find((p) => p.type.toLowerCase() === "basic" && p.billing_interval === "year" && p.is_public);

    assert.ok(basicMonthlyPlan, "Basic Monthly plan must exist");
    assert.ok(businessMonthlyPlan, "Business Monthly plan must exist");
    assert.ok(enterpriseMonthlyPlan, "Enterprise Monthly plan must exist");
    assert.ok(basicYearlyPlan, "Basic Yearly plan must exist");
  });

  after(async () => {
    globalThis.fetch = originalFetch;

    // Clean up created test organizations, users, and plans
    for (const orgId of createdOrgIds) {
      await sql`DELETE FROM "RazorpayWebhookEvents" WHERE subscription_id IN (SELECT razorpay_subscription_id FROM "OrganizationSubscriptions" WHERE organization_id = ${orgId})`.catch(() => {});
      await sql`DELETE FROM "OrganizationSubscriptionCharges" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "PendingOrganizationSubscriptionRenewals" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "PendingOrganizationSubscriptionStarts" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "PendingOrganizationSignups" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "OrganizationSubscriptions" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "Appointments" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "Visitors" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "RecoveryOtps" WHERE user_id IN (SELECT id FROM "Users" WHERE organization_id = ${orgId})`.catch(() => {});
      await sql`DELETE FROM "AuthSessions" WHERE user_id IN (SELECT id FROM "Users" WHERE organization_id = ${orgId})`.catch(() => {});
      await sql`DELETE FROM "Gates" WHERE branch_id IN (SELECT id FROM "Branches" WHERE organization_id = ${orgId})`.catch(() => {});
      await sql`DELETE FROM "BranchMemberships" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "Branches" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "Departments" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "Users" WHERE organization_id = ${orgId}`.catch(() => {});
      await sql`DELETE FROM "Organizations" WHERE id = ${orgId}`.catch(() => {});
    }

    for (const planId of createdPlanIds) {
      await sql`DELETE FROM "RazorpaySubscriptionTaxPlanMappings" WHERE plan_id = ${planId}::uuid`.catch(() => {});
      await sql`DELETE FROM "RazorpayPlanCurrencyMappings" WHERE plan_id = ${planId}::uuid`.catch(() => {});
      await sql`DELETE FROM "Plans" WHERE id = ${planId}::uuid`.catch(() => {});
    }

    await sql.end({ timeout: 5 }).catch(() => {});
  });

  beforeEach(() => {
    mockRazorpaySubscriptions.clear();
    mockRazorpayOrders.clear();
    mockRazorpayPayments.clear();
    mockRazorpayInvoices.clear();
    failNextCancelForSubscriptionId = null;
    cancelAtCycleEndModeBySubscriptionId.clear();
    subscriptionCancelRequests = [];

    globalThis.fetch = async (url, options = {}) => {
      const urlStr = String(url);
      const method = options.method || "GET";
      const body = options.body ? JSON.parse(options.body) : {};

      // 1. Create Razorpay Subscription: POST /v1/subscriptions
      if (urlStr === "https://api.razorpay.com/v1/subscriptions" && method === "POST") {
        const id = `sub_${Date.now()}${crypto.randomBytes(3).toString("hex")}`;
        const sub = {
          id,
          entity: "subscription",
          plan_id: body.plan_id,
          status: "created",
          current_start: null,
          current_end: null,
          start_at: body.start_at || Math.floor(Date.now() / 1000),
          charge_at: body.start_at || Math.floor(Date.now() / 1000),
          total_count: body.total_count || 1200,
          paid_count: 0,
          remaining_count: 1200,
          customer_notify: body.customer_notify ?? true,
          notes: body.notes || {},
          quantity: body.quantity || 1,
          cancel_at_cycle_end: false,
        };
        mockRazorpaySubscriptions.set(id, sub);
        return Response.json(sub);
      }

      // 2. Fetch Razorpay Subscription: GET /v1/subscriptions/:id
      const subMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/subscriptions\/([a-zA-Z0-9_]+)$/);
      if (subMatch && method === "GET") {
        const subId = subMatch[1];
        const existing = mockRazorpaySubscriptions.get(subId) || { id: subId };
        if (!existing.plan_id) {
          const [pendingStart] = await sql`
            SELECT COALESCE(tax_mapping.razorpay_plan_id, mapping.razorpay_plan_id) AS razorpay_plan_id
            FROM "PendingOrganizationSubscriptionStarts" pending
            JOIN "Plans" billing_plan ON billing_plan.id = pending.plan_id
            LEFT JOIN "RazorpayPlanCurrencyMappings" mapping
              ON mapping.plan_id = billing_plan.id AND mapping.currency = pending.currency
            LEFT JOIN "RazorpaySubscriptionTaxPlanMappings" tax_mapping
              ON tax_mapping.plan_id = billing_plan.id AND tax_mapping.currency = pending.currency
              AND tax_mapping.tax_jurisdiction = COALESCE(pending.tax_jurisdiction, 'UNKNOWN')
              AND tax_mapping.tax_rate_bps = COALESCE(pending.tax_rate_bps, 0)
            WHERE pending.razorpay_subscription_id = ${subId}
          `;
          if (pendingStart?.razorpay_plan_id) {
            existing.plan_id = pendingStart.razorpay_plan_id;
          }
        }
        return Response.json({
          id: subId,
          entity: "subscription",
          status: "active",
          quantity: 1,
          current_start: Math.floor(Date.now() / 1000),
          current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
          cancel_at_cycle_end: false,
          notes: {},
          ...existing,
        });
      }

      // 2b. Update Razorpay Subscription: PATCH /v1/subscriptions/:id
      const patchSubMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/subscriptions\/([a-zA-Z0-9_]+)$/);
      if (patchSubMatch && method === "PATCH") {
        const subId = patchSubMatch[1];
        const existing = mockRazorpaySubscriptions.get(subId) || { id: subId };
        if (body.schedule_change_at === "now") {
          existing.plan_id = body.plan_id;
        } else if (body.schedule_change_at === "cycle_end") {
          existing.has_scheduled_changes = true;
          existing.scheduled_plan_id = body.plan_id;
        }
        mockRazorpaySubscriptions.set(subId, existing);
        return Response.json(existing);
      }

      // 2c. Fetch Scheduled Changes: GET /v1/subscriptions/:id/retrieve_scheduled_changes
      const schedChangesMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/subscriptions\/([a-zA-Z0-9_]+)\/retrieve_scheduled_changes$/);
      if (schedChangesMatch && method === "GET") {
        const subId = schedChangesMatch[1];
        const existing = mockRazorpaySubscriptions.get(subId) || { id: subId };
        return Response.json({
          plan_id: existing.scheduled_plan_id || existing.plan_id,
          entity: "subscription",
        });
      }

      // 3. Cancel Razorpay Subscription: POST /v1/subscriptions/:id/cancel
      const cancelMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/subscriptions\/([a-zA-Z0-9_]+)\/cancel$/);
      if (cancelMatch && method === "POST") {
        const subId = cancelMatch[1];
        if (failNextCancelForSubscriptionId === subId) {
          failNextCancelForSubscriptionId = null;
          return Response.json({ error: { description: "Injected provider interruption" } }, { status: 503 });
        }
        const existing = mockRazorpaySubscriptions.get(subId) || { id: subId };
        const atCycleEnd = body.cancel_at_cycle_end !== false;
        subscriptionCancelRequests.push({ id: subId, body });
        const cycleEndMode = cancelAtCycleEndModeBySubscriptionId.get(subId);
        if (atCycleEnd && cycleEndMode === "reject") {
          existing.cancel_at_cycle_end = false;
          mockRazorpaySubscriptions.set(subId, existing);
          return Response.json(existing);
        }
        existing.cancel_at_cycle_end = atCycleEnd;
        existing.status = atCycleEnd ? "active" : "cancelled";
        if (atCycleEnd && cycleEndMode === "omit") delete existing.cancel_at_cycle_end;
        mockRazorpaySubscriptions.set(subId, existing);
        return Response.json(existing);
      }

      const invoiceListMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/invoices\?subscription_id=([^&]+)(?:&|$)/);
      if (invoiceListMatch && method === "GET") {
        const subscriptionId = decodeURIComponent(invoiceListMatch[1]);
        return Response.json({ items: mockRazorpayInvoices.get(subscriptionId) ?? [] });
      }

      // 4. Cancel Scheduled Changes: POST /v1/subscriptions/:id/cancel_scheduled_changes
      const cancelSchedMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/subscriptions\/([a-zA-Z0-9_]+)\/cancel_scheduled_changes$/);
      if (cancelSchedMatch && method === "POST") {
        const subId = cancelSchedMatch[1];
        const existing = mockRazorpaySubscriptions.get(subId) || { id: subId };
        existing.has_scheduled_changes = false;
        mockRazorpaySubscriptions.set(subId, existing);
        return Response.json(existing);
      }

      // 5. Create Razorpay Order: POST /v1/orders
      if (urlStr === "https://api.razorpay.com/v1/orders" && method === "POST") {
        const id = `order_${Date.now()}${crypto.randomBytes(3).toString("hex")}`;
        const order = {
          id,
          entity: "order",
          amount: body.amount,
          amount_paid: 0,
          amount_due: body.amount,
          currency: body.currency || "INR",
          receipt: body.receipt,
          status: "created",
          notes: body.notes || {},
        };
        mockRazorpayOrders.set(id, order);
        return Response.json(order);
      }

      // 6. Fetch Razorpay Order: GET /v1/orders/:id
      const orderMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/orders\/([a-zA-Z0-9_]+)$/);
      if (orderMatch && method === "GET") {
        const orderId = orderMatch[1];
        const order = mockRazorpayOrders.get(orderId) || {
          id: orderId,
          amount: 150000,
          currency: "INR",
          status: "paid",
        };
        return Response.json(order);
      }

      // 7. Fetch Razorpay Payment: GET /v1/payments/:id
      const paymentMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/payments\/([a-zA-Z0-9_]+)$/);
      if (paymentMatch && method === "GET") {
        const paymentId = paymentMatch[1];
        const payment = mockRazorpayPayments.get(paymentId) || {
          id: paymentId,
          entity: "payment",
          amount: 150000,
          currency: "INR",
          status: "captured",
          order_id: "order_mock",
          method: "card",
        };
        return Response.json(payment);
      }

      // 8. Plans API: GET /v1/plans?... (catalog search), POST /v1/plans, GET /v1/plans/:id
      if (urlStr.startsWith("https://api.razorpay.com/v1/plans") && method === "GET" && urlStr.includes("?")) {
        return Response.json({
          entity: "collection",
          count: mockRazorpayPlans.size,
          items: Array.from(mockRazorpayPlans.values()),
        });
      }

      if (urlStr === "https://api.razorpay.com/v1/plans" && method === "POST") {
        const id = `plan_${Date.now()}${crypto.randomBytes(3).toString("hex")}`;
        const planObj = {
          id,
          entity: "plan",
          interval: body.interval || 1,
          period: body.period || "monthly",
          item: {
            name: body.item?.name || "Visit MI Plan",
            amount: Number(body.item?.amount || 0),
            currency: body.item?.currency || "INR",
            description: body.item?.description || "",
          },
        };
        mockRazorpayPlans.set(id, planObj);
        return Response.json(planObj);
      }

      const planMatch = urlStr.match(/https:\/\/api\.razorpay\.com\/v1\/plans\/([a-zA-Z0-9_]+)$/);
      if (planMatch && method === "GET") {
        const planId = planMatch[1];
        if (mockRazorpayPlans.has(planId)) {
          return Response.json(mockRazorpayPlans.get(planId));
        }

        // Query database to reflect exact expected amount
        let planAmount = 249900;
        let planPeriod = "monthly";
        const [taxRow] = await sql`SELECT gross_amount, currency FROM "RazorpaySubscriptionTaxPlanMappings" WHERE razorpay_plan_id = ${planId}`;
        if (taxRow) {
          planAmount = Math.round(Number(taxRow.gross_amount) * 100);
        } else {
          const [currRow] = await sql`SELECT amount, currency FROM "RazorpayPlanCurrencyMappings" WHERE razorpay_plan_id = ${planId}`;
          if (currRow) {
            planAmount = Math.round(Number(currRow.amount) * 100);
          } else {
            const [pRow] = await sql`SELECT price, billing_interval FROM "Plans" WHERE razorpay_plan_id = ${planId}`;
            if (pRow) {
              planAmount = Math.round(Number(pRow.price) * 100);
              planPeriod = pRow.billing_interval === "year" ? "yearly" : "monthly";
            }
          }
        }
        const planObj = {
          id: planId,
          entity: "plan",
          item: {
            amount: planAmount,
            currency: "INR",
          },
          period: planPeriod,
        };
        mockRazorpayPlans.set(planId, planObj);
        return Response.json(planObj);
      }

      // 9. Payment Refund: POST /v1/payments/:id/refund
      if (urlStr.includes("/refund") && method === "POST") {
        return Response.json({ id: `rfnd_${Date.now()}`, status: "processed" });
      }

      // Default fallback
      return Response.json({ success: true });
    };
  });

  const signSubscriptionCheckout = (paymentId, subscriptionId) => {
    return crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${paymentId}|${subscriptionId}`)
      .digest("hex");
  };

  const signOrderCheckout = (orderId, paymentId) => {
    return crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
  };

  const signWebhookPayload = (payloadBuffer) => {
    return crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(payloadBuffer)
      .digest("hex");
  };

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 1 & 2: Self-Serve Trial Signup and First-Login Tracking
  // ───────────────────────────────────────────────────────────────────────────
  test("1. Self-serve trial signup assigns 30-day Basic plan with zero Razorpay commitment", async () => {
    const timestamp = Date.now();
    const slug = `trial-org-${timestamp}`;
    const email = `admin.${timestamp}@trial.example`;
    const password = "ValidPassword123!";

    const result = await startOrganizationTrial({
      name: `Trial Org ${timestamp}`,
      slug,
      email: `contact.${timestamp}@trial.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Trial",
      admin_last_name: "Admin",
      admin_email: email,
      admin_phone: "9876543210",
      admin_password: password,
    });

    assert.ok(result.organization_id);
    createdOrgIds.add(result.organization_id);
    const [user1] = await sql`SELECT id FROM "Users" WHERE email = ${email}`;
    if (user1?.id) createdUserIds.add(user1.id);

    // Verify Organization record in DB
    const [org] = await sql`
      SELECT o.id, o.plan_id, o.subscription_ends_on, p.type AS plan_type,
             (o.subscription_ends_on >= CURRENT_DATE + 28) AS has_30_days
      FROM "Organizations" o
      JOIN "Plans" p ON p.id = o.plan_id
      WHERE o.id = ${result.organization_id}
    `;
    assert.equal(org.plan_type.toLowerCase(), "basic");
    assert.equal(org.has_30_days, true, "Trial should grant ~30 days access");

    // Verify OrganizationSubscriptions table is EMPTY (no credit card commitment)
    const [sub] = await sql`
      SELECT id FROM "OrganizationSubscriptions"
      WHERE organization_id = ${result.organization_id}
    `;
    assert.equal(sub, undefined, "No Razorpay subscription should exist during pure trial");
  });

  test("2. First-login tracking transitions correctly from true to false on successive logins", async () => {
    const timestamp = Date.now();
    const email = `firstlogin.${timestamp}@test.example`;
    const password = "ValidPassword123!";

    const created = await startOrganizationTrial({
      name: `FirstLogin Org ${timestamp}`,
      slug: `firstlogin-${timestamp}`,
      email: `contact.${timestamp}@fl.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "First",
      admin_last_name: "User",
      admin_email: email,
      admin_phone: "9876543210",
      admin_password: password,
    });
    createdOrgIds.add(created.organization_id);
    const [user2] = await sql`SELECT id, last_login FROM "Users" WHERE email = ${email}`;
    assert.ok(user2?.id);
    createdUserIds.add(user2.id);

    // Initial state: last_login is null
    assert.equal(user2.last_login, null);

    // 1st login
    const login1 = await loginUserService(email, password, "127.0.0.1");
    assert.equal(login1.is_first_login, true, "First login should report is_first_login = true");
    assert.equal(login1.is_trial, true, "a self-service signup trial remains clearly identified as a trial");
    assert.ok(login1.trial_days_remaining > 0);

    // 2nd login
    const login2 = await loginUserService(email, password, "127.0.0.1");
    assert.equal(login2.is_first_login, false, "Subsequent login should report is_first_login = false");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 3: Start Subscription from Trial (Upgrade to Business Monthly)
  // ───────────────────────────────────────────────────────────────────────────
  test("3. Start subscription from trial creates Razorpay recurring mandate and activates plan", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `Upgrade Org ${timestamp}`,
      slug: `upgrade-org-${timestamp}`,
      email: `contact.${timestamp}@upg.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Upgrade",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@upg.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    // Call startOrganizationSubscription for Business Monthly
    const checkout = await startOrganizationSubscription(
      trial.organization_id,
      businessMonthlyPlan.id,
      "INR"
    );

    assert.ok(checkout.start_id);
    assert.ok(checkout.subscription_id);
    assert.equal(checkout.plan_id, businessMonthlyPlan.id);
    assert.equal(checkout.currency, "INR");
    assert.ok(checkout.gross_amount > 0);

    // Simulate successful customer authorization callback with signed response
    const paymentId = `pay_${Date.now()}`;
    const signature = signSubscriptionCheckout(paymentId, checkout.subscription_id);

    // Mock subscription becoming active in Razorpay
    mockRazorpaySubscriptions.set(checkout.subscription_id, {
      ...mockRazorpaySubscriptions.get(checkout.subscription_id),
      id: checkout.subscription_id,
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });

    const verifyResult = await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId,
      subscriptionId: checkout.subscription_id,
      signature,
    });
    assert.equal(verifyResult.completed, true);

    // Verify Organization is updated to Business Monthly with active status and NULL expiry (auto-renewing)
    const [org] = await sql`
      SELECT o.plan_id, o.subscription_ends_on, p.name AS plan_name
      FROM "Organizations" o
      JOIN "Plans" p ON p.id = o.plan_id
      WHERE o.id = ${trial.organization_id}
    `;
    assert.equal(org.plan_id, businessMonthlyPlan.id);
    assert.equal(org.subscription_ends_on, null, "Auto-renewing subscription sets subscription_ends_on to NULL");

    // Verify OrganizationSubscriptions record is created
    const [sub] = await sql`
      SELECT status, razorpay_subscription_id, currency, plan_id
      FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id}
    `;
    assert.equal(sub.status, "active");
    assert.equal(sub.plan_id, businessMonthlyPlan.id);
    assert.equal(sub.razorpay_subscription_id, checkout.subscription_id);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 4: Basic Yearly Activation with Annual Discount
  // ───────────────────────────────────────────────────────────────────────────
  test("4. Basic Yearly activation calculates annual discount and configures yearly interval", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `Yearly Org ${timestamp}`,
      slug: `yearly-org-${timestamp}`,
      email: `contact.${timestamp}@yr.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Yearly",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@yr.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    const checkout = await startOrganizationSubscription(
      trial.organization_id,
      basicYearlyPlan.id,
      "INR"
    );

    assert.equal(checkout.billing_interval, "year");
    assert.equal(checkout.plan_name, "Basic");

    const paymentId = `pay_yr_${Date.now()}`;
    const signature = signSubscriptionCheckout(paymentId, checkout.subscription_id);

    mockRazorpaySubscriptions.set(checkout.subscription_id, {
      ...mockRazorpaySubscriptions.get(checkout.subscription_id),
      id: checkout.subscription_id,
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: Math.floor(Date.now() / 1000) + 365 * 86400,
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });

    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId,
      subscriptionId: checkout.subscription_id,
      signature,
    });

    const [org] = await sql`SELECT plan_id FROM "Organizations" WHERE id = ${trial.organization_id}`;
    assert.equal(org.plan_id, basicYearlyPlan.id);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 5: Immediate Plan Upgrade with Proration (Business ➔ Enterprise)
  // ───────────────────────────────────────────────────────────────────────────
  test("5. Immediate mid-cycle upgrade computes proration and switches plan immediately upon payment", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `Prorate Org ${timestamp}`,
      slug: `prorate-org-${timestamp}`,
      email: `contact.${timestamp}@prorate.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Prorate",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@prorate.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    // Activate Business Monthly first
    const checkout = await startOrganizationSubscription(trial.organization_id, businessMonthlyPlan.id, "INR");
    const subId = checkout.subscription_id;
    const paymentId = `pay_init_${Date.now()}`;
    mockRazorpaySubscriptions.set(subId, {
      ...mockRazorpaySubscriptions.get(subId),
      id: subId,
      status: "active",
      current_start: Math.floor(Date.now() / 1000) - 10 * 86400, // 10 days in
      current_end: Math.floor(Date.now() / 1000) + 20 * 86400,   // 20 days left
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });
    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId,
      subscriptionId: subId,
      signature: signSubscriptionCheckout(paymentId, subId),
    });

    // Request immediate upgrade to Enterprise Monthly
    const upgradeCheckout = await startOrganizationPlanUpgrade(
      trial.organization_id,
      enterpriseMonthlyPlan.id,
      "now"
    );

    assert.equal(upgradeCheckout.mode, "now");
    assert.ok(upgradeCheckout.renewal_id);
    assert.equal(upgradeCheckout.in_place, true);
    assert.equal(upgradeCheckout.applied_now, true);

    // Verify Organization is immediately moved to Enterprise
    const [org] = await sql`SELECT plan_id FROM "Organizations" WHERE id = ${trial.organization_id}`;
    assert.equal(org.plan_id, enterpriseMonthlyPlan.id);

    // Verify Subscription record is updated with new plan
    const [sub] = await sql`
      SELECT plan_id FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id}
    `;
    assert.equal(sub.plan_id, enterpriseMonthlyPlan.id);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 6 & 7: Scheduled Plan Upgrade at Renewal & Cancellation of Schedule
  // ───────────────────────────────────────────────────────────────────────────
  test("6. Scheduled plan upgrade queues change for renewal date without altering current plan", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `Sched Org ${timestamp}`,
      slug: `sched-org-${timestamp}`,
      email: `contact.${timestamp}@sched.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Sched",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@sched.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    const checkout = await startOrganizationSubscription(trial.organization_id, businessMonthlyPlan.id, "INR");
    const subId = checkout.subscription_id;
    const paymentId = `pay_sched_${Date.now()}`;
    const renewalEpoch = Math.floor(Date.now() / 1000) + 25 * 86400;
    mockRazorpaySubscriptions.set(subId, {
      ...mockRazorpaySubscriptions.get(subId),
      id: subId,
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: renewalEpoch,
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });
    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId,
      subscriptionId: subId,
      signature: signSubscriptionCheckout(paymentId, subId),
    });

    // Request scheduled upgrade to Enterprise Monthly at renewal
    const schedUpgrade = await startOrganizationPlanUpgrade(
      trial.organization_id,
      enterpriseMonthlyPlan.id,
      "renewal",
      { allowReplacement: true },
    );

    assert.equal(schedUpgrade.mode, "renewal");
    assert.equal(schedUpgrade.proration_amount, 0, "No upfront charge for scheduled upgrade");
    assert.ok(schedUpgrade.subscription_id, "replacement upgrade subscription is created");
    const upgradeProviderSubscription = mockRazorpaySubscriptions.get(schedUpgrade.subscription_id);
    upgradeProviderSubscription.status = "authenticated";
    mockRazorpaySubscriptions.set(schedUpgrade.subscription_id, upgradeProviderSubscription);
    const upgradePaymentId = `pay_sched_upgrade_${timestamp}`;
    const upgradeEvent = Buffer.from(JSON.stringify({
      id: `evt_sched_upgrade_${timestamp}`,
      event: "subscription.authenticated",
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        subscription: { entity: upgradeProviderSubscription },
        payment: { entity: { id: upgradePaymentId } },
      },
    }));
    cancelAtCycleEndModeBySubscriptionId.set(subId, "omit");
    await handleRazorpaySubscriptionWebhook(upgradeEvent, signWebhookPayload(upgradeEvent));
    assert.equal(
      subscriptionCancelRequests.some((request) => request.id === subId && request.body.cancel_at_cycle_end === true),
      true,
      "the source subscription must receive a cycle-end cancellation request before the replacement is finalized",
    );

    // Current plan in DB must STILL be Business Monthly!
    const [org] = await sql`SELECT plan_id FROM "Organizations" WHERE id = ${trial.organization_id}`;
    assert.equal(org.plan_id, businessMonthlyPlan.id);

    // Pending renewal record should be completed and queued
    const [pendingChange] = await sql`
      SELECT id, status, plan_id, razorpay_subscription_id FROM "PendingOrganizationSubscriptionRenewals"
      WHERE organization_id = ${trial.organization_id} AND status = 'completed'
        AND plan_id = ${enterpriseMonthlyPlan.id}
    `;
    assert.ok(pendingChange);
    assert.equal(pendingChange.plan_id, enterpriseMonthlyPlan.id);

    const billingBeforeRestore = await getOrganizationBillingService(trial.organization_id);
    assert.equal(
      billingBeforeRestore.scheduled_plan_change.id,
      pendingChange.id,
      "billing details expose the scheduled change ID needed by self-service restoration",
    );

    // Authorize a current-plan replacement. Repeated starts reuse the same
    // checkout, and interruption while cancelling the upgrade remains resumable.
    const restoreCheckout = await startOrganizationSubscriptionRenewal(trial.organization_id, {
      restoreScheduledPlanChangeId: pendingChange.id,
    });
    assert.ok(restoreCheckout.subscription_id);
    assert.equal(restoreCheckout.start_at, renewalEpoch);
    const repeatedRestoreCheckout = await startOrganizationSubscriptionRenewal(trial.organization_id, {
      restoreScheduledPlanChangeId: pendingChange.id,
    });
    assert.equal(repeatedRestoreCheckout.renewal_id, restoreCheckout.renewal_id);
    assert.equal(repeatedRestoreCheckout.subscription_id, restoreCheckout.subscription_id);

    const restoredProviderSubscription = mockRazorpaySubscriptions.get(restoreCheckout.subscription_id);
    restoredProviderSubscription.status = "authenticated";
    mockRazorpaySubscriptions.set(restoreCheckout.subscription_id, restoredProviderSubscription);
    const restorePaymentId = `pay_restore_${timestamp}`;
    const restoreWebhook = Buffer.from(JSON.stringify({
      id: `evt_restore_${timestamp}`,
      event: "subscription.authenticated",
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        subscription: { entity: restoredProviderSubscription },
        payment: { entity: { id: restorePaymentId } },
      },
    }));
    failNextCancelForSubscriptionId = schedUpgrade.subscription_id;
    await assert.rejects(
      handleRazorpaySubscriptionWebhook(restoreWebhook, signWebhookPayload(restoreWebhook)),
      /Injected provider interruption/,
    );
    const [stillPendingRestore] = await sql`
      SELECT status, restores_renewal_id FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${restoreCheckout.renewal_id}::uuid
    `;
    assert.equal(stillPendingRestore.status, "pending", "failed provider cancellation keeps restoration retryable");
    assert.equal(stillPendingRestore.restores_renewal_id, pendingChange.id);
    assert.equal(mockRazorpaySubscriptions.get(schedUpgrade.subscription_id).status, "authenticated");

    const restored = await handleRazorpaySubscriptionWebhook(restoreWebhook, signWebhookPayload(restoreWebhook));
    assert.equal(restored.received, true);
    assert.equal(mockRazorpaySubscriptions.get(schedUpgrade.subscription_id).status, "cancelled");
    const duplicateRestoreWebhook = await handleRazorpaySubscriptionWebhook(restoreWebhook, signWebhookPayload(restoreWebhook));
    assert.equal(duplicateRestoreWebhook.duplicate, true, "a repeated provider event is ignored");
    const callbackResult = await verifyOrganizationSubscriptionRenewal({
      organizationId: trial.organization_id,
      renewalId: restoreCheckout.renewal_id,
      paymentId: restorePaymentId,
      subscriptionId: restoreCheckout.subscription_id,
      signature: signSubscriptionCheckout(restorePaymentId, restoreCheckout.subscription_id),
    });
    assert.equal(callbackResult.restored_scheduled_plan_change, true, "a repeated checkout callback returns the completed result");

    const repeatedCompletedRestore = await startOrganizationSubscriptionRenewal(trial.organization_id, {
      restoreScheduledPlanChangeId: pendingChange.id,
    });
    assert.equal(repeatedCompletedRestore.completed, true);
    assert.equal(repeatedCompletedRestore.renewal_id, restoreCheckout.renewal_id);
    const [restorationRecord] = await sql`
      SELECT status, restores_renewal_id FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${restoreCheckout.renewal_id}::uuid
    `;
    const [cancelledChangeRecord] = await sql`
      SELECT status FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${pendingChange.id}::uuid
    `;
    const [restoredSubRow] = await sql`
      SELECT plan_id, cancel_at_cycle_end FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id}
        AND razorpay_subscription_id = ${restoreCheckout.subscription_id}
    `;
    assert.equal(restorationRecord.status, "completed");
    assert.equal(restorationRecord.restores_renewal_id, pendingChange.id);
    assert.equal(cancelledChangeRecord.status, "cancelled");
    assert.equal(restoredSubRow.plan_id, businessMonthlyPlan.id);
    assert.equal(restoredSubRow.cancel_at_cycle_end, false);

    const [cancelledRecord] = await sql`
      SELECT status FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${pendingChange.id}::uuid
    `;
    assert.equal(cancelledRecord.status, "cancelled");

    // Current plan remains Business Monthly
    const [orgAfterCancel] = await sql`SELECT plan_id FROM "Organizations" WHERE id = ${trial.organization_id}`;
    assert.equal(orgAfterCancel.plan_id, businessMonthlyPlan.id);

    // Re-schedule. Razorpay may report the target plan when it accepts a
    // cycle-end change, but the old entitlement must remain until its provider
    // billing period actually starts. Then simulate the renewal event while
    // the local clock is still a few minutes before the saved boundary.
    const [currentRestoredSubscription] = await sql`
      SELECT razorpay_subscription_id FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id}
        AND plan_id = ${businessMonthlyPlan.id}
        AND cancel_at_cycle_end = false
      ORDER BY created_at DESC LIMIT 1
    `;
    assert.ok(currentRestoredSubscription?.razorpay_subscription_id);
    const restoredSourceId = currentRestoredSubscription.razorpay_subscription_id;
    const sourceNowActive = mockRazorpaySubscriptions.get(restoredSourceId);
    sourceNowActive.status = "active";
    sourceNowActive.current_start = Math.floor(Date.now() / 1000) - 86400;
    sourceNowActive.current_end = renewalEpoch;
    mockRazorpaySubscriptions.set(restoredSourceId, sourceNowActive);
    await sql`
      UPDATE "OrganizationSubscriptions"
      SET status = 'active', current_start = ${new Date((renewalEpoch - 86400) * 1000)},
          current_end = ${new Date(renewalEpoch * 1000)}
      WHERE organization_id = ${trial.organization_id}
        AND razorpay_subscription_id = ${restoredSourceId}
    `;
    const clockBoundarySchedule = await startOrganizationPlanUpgrade(
      trial.organization_id,
      enterpriseMonthlyPlan.id,
      "renewal",
    );
    assert.equal(clockBoundarySchedule.mode, "renewal");
    assert.equal(clockBoundarySchedule.in_place, true,
      "an active card subscription can schedule a plan change in place");
    const [clockBoundaryChange] = await sql`
      SELECT id FROM "PendingOrganizationSubscriptionRenewals"
      WHERE organization_id = ${trial.organization_id}
        AND source_subscription_id = ${restoredSourceId} AND status = 'completed'
      ORDER BY created_at DESC LIMIT 1
    `;
    assert.ok(clockBoundaryChange);
    const effectiveEpoch = Math.floor((Date.now() + 5 * 60 * 1000) / 1000);
    await sql`
      UPDATE "PendingOrganizationSubscriptionRenewals"
      SET start_at = ${new Date(effectiveEpoch * 1000)}
      WHERE id = ${clockBoundaryChange.id}::uuid
    `;
    const providerSubscription = mockRazorpaySubscriptions.get(restoredSourceId);
    const targetProviderPlanId = providerSubscription?.scheduled_plan_id;
    assert.ok(targetProviderPlanId, "Razorpay accepted the cycle-end plan change");

    const earlyPlanEvent = Buffer.from(JSON.stringify({
      id: `evt_plan_change_early_${timestamp}`,
      event: "subscription.updated",
      created_at: Math.floor(Date.now() / 1000),
      payload: { subscription: { entity: {
        id: restoredSourceId,
        plan_id: targetProviderPlanId,
        status: "active",
        quantity: 1,
        current_start: Math.floor(Date.now() / 1000) - 86400,
        current_end: renewalEpoch,
        cancel_at_cycle_end: false,
        notes: { visitmi_subscription_start_id: checkout.start_id },
      } } },
    }));
    await handleRazorpaySubscriptionWebhook(earlyPlanEvent, signWebhookPayload(earlyPlanEvent));
    const [orgBeforeProviderBoundary] = await sql`SELECT plan_id FROM "Organizations" WHERE id = ${trial.organization_id}`;
    assert.equal(orgBeforeProviderBoundary.plan_id, businessMonthlyPlan.id,
      "a target plan reported before the new provider billing period starts does not grant the target tier early");

    providerSubscription.plan_id = targetProviderPlanId;
    providerSubscription.has_scheduled_changes = false;
    providerSubscription.current_start = effectiveEpoch;
    const scheduledPlanEvent = Buffer.from(JSON.stringify({
      id: `evt_plan_change_${timestamp}`,
      event: "subscription.updated",
      created_at: Math.floor(Date.now() / 1000),
      payload: { subscription: { entity: {
        id: restoredSourceId,
        plan_id: targetProviderPlanId,
        status: "active",
        quantity: 1,
        current_start: effectiveEpoch,
        current_end: renewalEpoch,
        cancel_at_cycle_end: false,
        notes: { visitmi_subscription_start_id: checkout.start_id },
      } } },
    }));
    await handleRazorpaySubscriptionWebhook(scheduledPlanEvent, signWebhookPayload(scheduledPlanEvent));
    const [orgAfterProviderSwitch] = await sql`SELECT plan_id FROM "Organizations" WHERE id = ${trial.organization_id}`;
    assert.equal(orgAfterProviderSwitch.plan_id, enterpriseMonthlyPlan.id,
      "Razorpay's target plan and effective cycle start apply target entitlements even though local now() is earlier");
  });

  test("Cancelling a replacement upgrade is direct, retryable, preserves paid access, and leaves renewal opt-in", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `Direct Cancel Org ${timestamp}`,
      slug: `direct-cancel-${timestamp}`,
      email: `contact.${timestamp}@direct-cancel.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Direct",
      admin_last_name: "Cancel",
      admin_email: `admin.${timestamp}@direct-cancel.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    const checkout = await startOrganizationSubscription(trial.organization_id, businessMonthlyPlan.id, "INR");
    const sourceId = checkout.subscription_id;
    const renewalEpoch = Math.floor(Date.now() / 1000) + 25 * 86400;
    const source = mockRazorpaySubscriptions.get(sourceId);
    Object.assign(source, {
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: renewalEpoch,
      charge_at: renewalEpoch,
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });
    mockRazorpaySubscriptions.set(sourceId, source);
    const startPaymentId = `pay_direct_cancel_start_${timestamp}`;
    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId: startPaymentId,
      subscriptionId: sourceId,
      signature: signSubscriptionCheckout(startPaymentId, sourceId),
    });

    const scheduled = await startOrganizationPlanUpgrade(
      trial.organization_id,
      enterpriseMonthlyPlan.id,
      "renewal",
      { allowReplacement: true },
    );
    const replacement = mockRazorpaySubscriptions.get(scheduled.subscription_id);
    replacement.status = "authenticated";
    mockRazorpaySubscriptions.set(scheduled.subscription_id, replacement);
    const upgradeEvent = Buffer.from(JSON.stringify({
      id: `evt_direct_cancel_upgrade_${timestamp}`,
      event: "subscription.authenticated",
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        subscription: { entity: replacement },
        payment: { entity: { id: `pay_direct_cancel_upgrade_${timestamp}` } },
      },
    }));
    await handleRazorpaySubscriptionWebhook(upgradeEvent, signWebhookPayload(upgradeEvent));

    const [paidThroughBefore] = await sql`
      SELECT plan_id, subscription_ends_on FROM "Organizations" WHERE id = ${trial.organization_id}
    `;
    assert.equal(paidThroughBefore.plan_id, businessMonthlyPlan.id);
    assert.ok(paidThroughBefore.subscription_ends_on, "the current paid-through date is retained");
    const [currentSourceBefore] = await sql`
      SELECT cancel_at_cycle_end, current_end FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id} AND razorpay_subscription_id = ${sourceId}
    `;
    assert.equal(currentSourceBefore.cancel_at_cycle_end, true);

    // Provider failure must leave the schedule visible and safe to retry.
    failNextCancelForSubscriptionId = scheduled.subscription_id;
    await assert.rejects(
      cancelOrganizationScheduledPlanChange(trial.organization_id),
      /Razorpay has not confirmed cancellation yet/,
    );
    const [changeAfterTimeout] = await sql`
      SELECT status FROM "PendingOrganizationSubscriptionRenewals" WHERE id = ${scheduled.renewal_id}::uuid
    `;
    assert.equal(changeAfterTimeout.status, "completed");
    assert.equal(mockRazorpaySubscriptions.get(scheduled.subscription_id).status, "authenticated");

    // A charge or cycle start that wins the race is never cancelled.
    replacement.paid_count = 1;
    replacement.current_start = Math.floor(Date.now() / 1000);
    mockRazorpaySubscriptions.set(scheduled.subscription_id, replacement);
    const reconciled = await cancelOrganizationScheduledPlanChange(trial.organization_id);
    assert.equal(reconciled.cancelled, false);
    assert.equal(reconciled.already_activated, true);
    assert.equal(
      subscriptionCancelRequests.some((request) => request.id === scheduled.subscription_id),
      false,
      "an already-started replacement is left untouched for provider reconciliation",
    );
    replacement.paid_count = 0;
    replacement.current_start = null;
    replacement.charge_at = Math.floor(Date.now() / 1000) - 1;
    mockRazorpaySubscriptions.set(scheduled.subscription_id, replacement);
    const boundaryState = await cancelOrganizationScheduledPlanChange(trial.organization_id);
    assert.equal(boundaryState.cancelled, false);
    assert.equal(boundaryState.provider_state_uncertain, true,
      "a due charge boundary is left pending until Razorpay confirms the resulting state");
    replacement.charge_at = renewalEpoch;
    mockRazorpaySubscriptions.set(scheduled.subscription_id, replacement);

    const result = await cancelOrganizationScheduledPlanChange(trial.organization_id);
    assert.equal(result.cancelled, true);
    assert.equal(result.requires_current_plan_reauthorization, true);
    assert.equal(result.current_plan_name, businessMonthlyPlan.name);
    assert.equal(result.effective_at, renewalEpoch);
    assert.equal(mockRazorpaySubscriptions.get(scheduled.subscription_id).status, "cancelled");
    assert.equal(
      subscriptionCancelRequests.some((request) => request.id === scheduled.subscription_id && request.body.cancel_at_cycle_end === false),
      true,
      "Razorpay receives an immediate cancellation for the upcoming replacement",
    );
    const [cancelledChange] = await sql`
      SELECT status FROM "PendingOrganizationSubscriptionRenewals" WHERE id = ${scheduled.renewal_id}::uuid
    `;
    assert.equal(cancelledChange.status, "cancelled");
    const [paidThroughAfter] = await sql`
      SELECT plan_id, subscription_ends_on FROM "Organizations" WHERE id = ${trial.organization_id}
    `;
    assert.equal(paidThroughAfter.plan_id, paidThroughBefore.plan_id);
    assert.equal(String(paidThroughAfter.subscription_ends_on), String(paidThroughBefore.subscription_ends_on));
    const [currentSourceAfter] = await sql`
      SELECT cancel_at_cycle_end, current_end FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id} AND razorpay_subscription_id = ${sourceId}
    `;
    assert.equal(currentSourceAfter.cancel_at_cycle_end, true);
    assert.equal(String(currentSourceAfter.current_end), String(currentSourceBefore.current_end));

    const repeated = await cancelOrganizationScheduledPlanChange(trial.organization_id);
    assert.equal(repeated.cancelled, true);
    assert.equal(repeated.already_cancelled, true, "lost responses can be retried idempotently");
    const billing = await getOrganizationBillingService(trial.organization_id);
    assert.equal(billing.scheduled_plan_change, null);
    assert.equal(billing.cancelled_scheduled_plan_change_requires_current_plan_reauthorization, true);

    // Renewal checkout is still available, but is created only by this
    // explicit post-cancellation request and is not a restoration checkout.
    const renewal = await startOrganizationSubscriptionRenewal(trial.organization_id);
    assert.ok(renewal.subscription_id);
    assert.equal(renewal.start_at, renewalEpoch);
    const [renewalRow] = await sql`
      SELECT restores_renewal_id, status FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${renewal.renewal_id}::uuid
    `;
    assert.equal(renewalRow.restores_renewal_id, null);
    assert.equal(renewalRow.status, "pending");

    const other = await startOrganizationTrial({
      name: `Other Direct Cancel Org ${timestamp}`,
      slug: `other-direct-cancel-${timestamp}`,
      email: `other.${timestamp}@direct-cancel.example`,
      phone: "9876543211",
      country: "India",
      admin_first_name: "Other",
      admin_last_name: "Admin",
      admin_email: `other-admin.${timestamp}@direct-cancel.example`,
      admin_phone: "9876543211",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(other.organization_id);
    await assert.rejects(
      cancelOrganizationScheduledPlanChange(other.organization_id),
      /There is no future plan change to cancel/,
    );
  });

  test("Cancelling an in-place scheduled plan change keeps the current mandate renewing", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `In Place Cancel Org ${timestamp}`,
      slug: `in-place-cancel-${timestamp}`,
      email: `contact.${timestamp}@in-place-cancel.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "In Place",
      admin_last_name: "Cancel",
      admin_email: `admin.${timestamp}@in-place-cancel.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    const checkout = await startOrganizationSubscription(trial.organization_id, businessMonthlyPlan.id, "INR");
    const sourceId = checkout.subscription_id;
    const source = mockRazorpaySubscriptions.get(sourceId);
    Object.assign(source, {
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: Math.floor(Date.now() / 1000) + 25 * 86400,
      charge_at: Math.floor(Date.now() / 1000) + 25 * 86400,
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });
    mockRazorpaySubscriptions.set(sourceId, source);
    const paymentId = `pay_in_place_cancel_${timestamp}`;
    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId,
      subscriptionId: sourceId,
      signature: signSubscriptionCheckout(paymentId, sourceId),
    });

    const scheduled = await startOrganizationPlanUpgrade(trial.organization_id, enterpriseMonthlyPlan.id, "renewal");
    assert.equal(scheduled.in_place, true);
    const result = await cancelOrganizationScheduledPlanChange(trial.organization_id);
    assert.equal(result.cancelled, true);
    assert.equal(result.requires_current_plan_reauthorization, false);
    const repeated = await cancelOrganizationScheduledPlanChange(trial.organization_id);
    assert.equal(repeated.cancelled, true);
    assert.equal(repeated.already_cancelled, true);
    assert.equal(repeated.requires_current_plan_reauthorization, false);
    assert.equal(mockRazorpaySubscriptions.get(sourceId).has_scheduled_changes, false);
    assert.equal(mockRazorpaySubscriptions.get(sourceId).cancel_at_cycle_end, false);
    assert.equal(
      subscriptionCancelRequests.some((request) => request.id === sourceId && request.body.cancel_at_cycle_end === false),
      false,
      "cancelling an in-place change does not cancel the current subscription mandate",
    );
    const [sourceRow] = await sql`
      SELECT cancel_at_cycle_end FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id} AND razorpay_subscription_id = ${sourceId}
    `;
    assert.equal(sourceRow.cancel_at_cycle_end, false);
    await assert.rejects(
      startOrganizationSubscriptionRenewal(trial.organization_id),
      /not scheduled to end/,
      "there is no unnecessary renewal checkout when the original mandate remains active",
    );
  });

  test("A failed source cancellation cancels the replacement mandate and prevents overlapping charges", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `No Overlap Org ${timestamp}`,
      slug: `no-overlap-${timestamp}`,
      email: `contact.${timestamp}@no-overlap.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "No",
      admin_last_name: "Overlap",
      admin_email: `admin.${timestamp}@no-overlap.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    const checkout = await startOrganizationSubscription(trial.organization_id, businessMonthlyPlan.id, "INR");
    const sourceId = checkout.subscription_id;
    const source = mockRazorpaySubscriptions.get(sourceId);
    source.status = "active";
    source.current_start = Math.floor(Date.now() / 1000);
    source.current_end = Math.floor(Date.now() / 1000) + 30 * 86400;
    source.notes = { visitmi_subscription_start_id: checkout.start_id };
    mockRazorpaySubscriptions.set(sourceId, source);
    const sourcePaymentId = `pay_no_overlap_source_${timestamp}`;
    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId: sourcePaymentId,
      subscriptionId: sourceId,
      signature: signSubscriptionCheckout(sourcePaymentId, sourceId),
    });

    const change = await startOrganizationPlanUpgrade(
      trial.organization_id,
      enterpriseMonthlyPlan.id,
      "renewal",
      { allowReplacement: true },
    );
    const replacement = mockRazorpaySubscriptions.get(change.subscription_id);
    replacement.status = "authenticated";
    mockRazorpaySubscriptions.set(change.subscription_id, replacement);
    const authorizationPaymentId = `pay_no_overlap_upgrade_${timestamp}`;
    const event = Buffer.from(JSON.stringify({
      id: `evt_no_overlap_${timestamp}`,
      event: "subscription.authenticated",
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        subscription: { entity: replacement },
        payment: { entity: { id: authorizationPaymentId } },
      },
    }));

    failNextCancelForSubscriptionId = sourceId;
    await assert.rejects(
      handleRazorpaySubscriptionWebhook(event, signWebhookPayload(event)),
      /Injected provider interruption/,
    );

    assert.equal(mockRazorpaySubscriptions.get(sourceId).status, "active", "the original subscription remains authoritative");
    assert.equal(mockRazorpaySubscriptions.get(change.subscription_id).status, "cancelled", "the replacement cannot charge if source cancellation failed");
    const [pendingChange] = await sql`
      SELECT status FROM "PendingOrganizationSubscriptionRenewals"
      WHERE id = ${change.renewal_id}::uuid
    `;
    assert.equal(pendingChange.status, "failed");
    const [replacementRecord] = await sql`
      SELECT id FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id}
        AND razorpay_subscription_id = ${change.subscription_id}
    `;
    assert.equal(replacementRecord, undefined, "a failed source cancellation must not finalize a second subscription row");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 8 & 9: Cancel Active Subscription & Renew / Revoke Cancellation
  // ───────────────────────────────────────────────────────────────────────────
  test("8 & 9. Cancelling active subscription retains access until cycle end, and renewal revokes cancellation", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `Cancel Org ${timestamp}`,
      slug: `cancel-org-${timestamp}`,
      email: `contact.${timestamp}@cancel.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Cancel",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@cancel.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    const checkout = await startOrganizationSubscription(trial.organization_id, businessMonthlyPlan.id, "INR");
    const subId = checkout.subscription_id;
    const paymentId = `pay_cnc_${Date.now()}`;
    const cycleEndEpoch = Math.floor(Date.now() / 1000) + 15 * 86400;
    mockRazorpaySubscriptions.set(subId, {
      ...mockRazorpaySubscriptions.get(subId),
      id: subId,
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: cycleEndEpoch,
      cancel_at_cycle_end: false,
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });
    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId,
      subscriptionId: subId,
      signature: signSubscriptionCheckout(paymentId, subId),
    });

    // Razorpay may omit this flag from a successful cycle-end cancellation
    // response. An explicit false is contradictory and must not be accepted.
    cancelAtCycleEndModeBySubscriptionId.set(subId, "reject");
    await assert.rejects(
      cancelOrganizationSubscription(trial.organization_id),
      /Razorpay did not confirm the scheduled cancellation/,
    );
    const [notCancelledLocally] = await sql`
      SELECT cancel_at_cycle_end FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id}
        AND razorpay_subscription_id = ${subId}
    `;
    assert.equal(notCancelledLocally.cancel_at_cycle_end, false, "a contradictory provider response must not be stored as cancelled");

    // Retry with the provider's successful response shape, which omits the
    // flag from both response and subsequent GET.
    cancelAtCycleEndModeBySubscriptionId.set(subId, "omit");
    const cancelResult = await cancelOrganizationSubscription(trial.organization_id);
    assert.equal(cancelResult.cancel_at_cycle_end, true);
    assert.equal(subscriptionCancelRequests.at(-1)?.body.cancel_at_cycle_end, true);

    const [subRecord] = await sql`
      SELECT cancel_at_cycle_end, status FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id}
    `;
    assert.equal(subRecord.cancel_at_cycle_end, true);
    assert.equal(subRecord.status, "active", "Status remains active during cycle end grace");

    // 9. Renew / Revoke Cancellation
    const renewResult = await startOrganizationSubscriptionRenewal(trial.organization_id);
    assert.ok(renewResult.renewal_id);
    assert.ok(renewResult.subscription_id);

    // Mock authorized renewal subscription in Razorpay
    mockRazorpaySubscriptions.set(renewResult.subscription_id, {
      ...mockRazorpaySubscriptions.get(renewResult.subscription_id),
      id: renewResult.subscription_id,
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
      notes: { visitmi_renewal_id: renewResult.renewal_id },
    });

    const renewPaymentId = `pay_rnw_${Date.now()}`;
    const renewVerify = await verifyOrganizationSubscriptionRenewal({
      organizationId: trial.organization_id,
      renewalId: renewResult.renewal_id,
      paymentId: renewPaymentId,
      subscriptionId: renewResult.subscription_id,
      signature: signSubscriptionCheckout(renewPaymentId, renewResult.subscription_id),
    });
    assert.equal(renewVerify.completed, true);

    const [subRenewed] = await sql`
      SELECT cancel_at_cycle_end, status FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id} AND razorpay_subscription_id = ${renewResult.subscription_id}
    `;
    assert.equal(subRenewed.cancel_at_cycle_end, false, "Auto-renewal should be restored");
    assert.equal(subRenewed.status, "active");

    const [sourceAfterRenew] = await sql`
      SELECT cancel_at_cycle_end, status FROM "OrganizationSubscriptions"
      WHERE organization_id = ${trial.organization_id} AND razorpay_subscription_id = ${subId}
    `;
    assert.equal(sourceAfterRenew.cancel_at_cycle_end, false, "Source subscription cancellation should be cleared");

    const orgDetails = await getOrganizationsService(trial.organization_id);
    assert.equal(orgDetails.subscription_cancel_at_cycle_end, false, "Organization should not show cancellation after renewal");

    const billingDetails = await getOrganizationBillingService(trial.organization_id);
    assert.equal(billingDetails.subscription.cancel_at_cycle_end, false, "Billing service should not show cancellation after renewal");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 10: Super Admin Creates Organization with ₹0 Custom Plan
  // ───────────────────────────────────────────────────────────────────────────
  test("10. Platform admin provisioning with ₹0 plan defaults to 1 year ahead and active status", async () => {
    const timestamp = Date.now();
    // Create temporary ₹0 plan
    const [zeroPlan] = await sql`
      INSERT INTO "Plans" (
        name, type, price, billing_interval, trial_days, is_public, is_active, features
      ) VALUES (
        'Zero Sponsor Plan', 'custom-zero', '0.00', 'month', 0, false, true, '{"walk_in_check_in": true}'::jsonb
      ) RETURNING id
    `;
    createdPlanIds.add(zeroPlan.id);

    const created = await addOrganizationService({
      name: `Zero Org ${timestamp}`,
      slug: `zero-org-${timestamp}`,
      phone: "9876543210",
      email: `zero.${timestamp}@test.org`,
      planId: zeroPlan.id,
      admin_first_name: "Zero",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@zero.org`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(created.organization.id);

    const [orgRecord] = await sql`
      SELECT subscription_ends_on, (subscription_ends_on >= CURRENT_DATE + 300) AS is_one_year_ahead
      FROM "Organizations" WHERE id = ${created.organization.id}
    `;
    assert.equal(orgRecord.is_one_year_ahead, true, "₹0 custom plan must grant 1 year access");

    const orgDetails = await getOrganizationsService(created.organization.id);
    assert.equal(orgDetails.subscription_status, "active");

    const [adminDetails] = await getMeService(created.org_admin.id);
    assert.equal(adminDetails.is_trial, false);
    assert.equal(adminDetails.billing_only, false);
  });

  test("Platform-assigned paid plan with trial metadata is not presented as a self-service trial", async () => {
    const timestamp = Date.now();
    const originalTrialDays = Number(businessMonthlyPlan.trial_days ?? 0);
    await sql`UPDATE "Plans" SET trial_days = 30 WHERE id = ${businessMonthlyPlan.id}::uuid`;
    try {
      const created = await addOrganizationService({
        name: `Platform Assigned ${timestamp}`,
        slug: `platform-assigned-${timestamp}`,
        phone: "9876543210",
        email: `platform-assigned.${timestamp}@test.org`,
        planId: businessMonthlyPlan.id,
        admin_first_name: "Platform",
        admin_last_name: "Assigned",
        admin_email: `admin.${timestamp}@platform-assigned.test`,
        admin_phone: "9876543210",
        admin_password: "ValidPassword123!",
      });
      createdOrgIds.add(created.organization.id);
      if (created.org_admin?.id) createdUserIds.add(created.org_admin.id);

      const orgDetails = await getOrganizationsService(created.organization.id);
      const [adminDetails] = await getMeService(created.org_admin.id);
      assert.equal(orgDetails.subscription_status, "active");
      assert.equal(adminDetails.is_trial, false);
      assert.equal(adminDetails.trial_days_remaining, null);
      assert.equal(adminDetails.billing_only, false, "platform-granted access remains usable");
    } finally {
      await sql`UPDATE "Plans" SET trial_days = ${originalTrialDays} WHERE id = ${businessMonthlyPlan.id}::uuid`;
    }
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 11 & 12: Super Admin Paid Plan (Unpaid) & Org Admin Subscribes
  // ───────────────────────────────────────────────────────────────────────────
  test("11 & 12. Super admin creates unpaid org in billing_only mode, org admin subscribes to assigned plan and unlocks", async () => {
    const timestamp = Date.now();
    // Create temporary paid custom plan without trial
    const [customPaidPlan] = await sql`
      INSERT INTO "Plans" (
        name, type, price, billing_interval, trial_days, is_public, is_active, features
      ) VALUES (
        'Direct Bill Plan', 'custom-paid', '2999.00', 'month', 0, false, true, '{"walk_in_check_in": true}'::jsonb
      ) RETURNING id
    `;
    createdPlanIds.add(customPaidPlan.id);

    // 11. Super admin provisions organization without offline payment
    const created = await addOrganizationService({
      name: `Unpaid Org ${timestamp}`,
      slug: `unpaid-org-${timestamp}`,
      phone: "9876543210",
      email: `unpaid.${timestamp}@test.org`,
      planId: customPaidPlan.id,
      admin_first_name: "Unpaid",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@unpaid.org`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(created.organization.id);

    // Verify organization is locked in billing_only mode
    const [orgRecord] = await sql`
      SELECT subscription_ends_on, (subscription_ends_on < CURRENT_DATE) AS is_expired
      FROM "Organizations" WHERE id = ${created.organization.id}
    `;
    assert.equal(orgRecord.is_expired, true, "Unpaid provisioned org should have expired subscription_ends_on");

    const [adminDetails] = await getMeService(created.org_admin.id);
    assert.equal(adminDetails.billing_only, true, "Admin must be locked in billing_only mode");

    // 12. Org Admin subscribes to the assigned plan
    const checkout = await startOrganizationSubscription(
      created.organization.id,
      customPaidPlan.id,
      "INR"
    );
    assert.ok(checkout.subscription_id);

    const paymentId = `pay_unlock_${Date.now()}`;
    mockRazorpaySubscriptions.set(checkout.subscription_id, {
      ...mockRazorpaySubscriptions.get(checkout.subscription_id),
      id: checkout.subscription_id,
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });

    await verifyOrganizationSubscriptionStart({
      organizationId: created.organization.id,
      startId: checkout.start_id,
      paymentId,
      subscriptionId: checkout.subscription_id,
      signature: signSubscriptionCheckout(paymentId, checkout.subscription_id),
    });

    // Verify unlocked
    const [unlockedOrg] = await sql`SELECT subscription_ends_on FROM "Organizations" WHERE id = ${created.organization.id}`;
    assert.equal(unlockedOrg.subscription_ends_on, null, "Active subscription clears subscription_ends_on");

    const [unlockedAdmin] = await getMeService(created.org_admin.id);
    assert.equal(unlockedAdmin.billing_only, false, "Admin is unlocked from billing_only mode");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 13: Pre-Flight Quota Guardrail Blocks Over-Quota Plan Selection
  // ───────────────────────────────────────────────────────────────────────────
  test("13. Pre-flight quota guardrail blocks organization from switching to plan with lower limits than current usage", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `Quota Org ${timestamp}`,
      slug: `quota-org-${timestamp}`,
      email: `contact.${timestamp}@quota.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Quota",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@quota.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    // Create 6 active staff users in this organization (Basic allows at most 5 users)
    for (let i = 1; i <= 6; i++) {
      const [u] = await sql`
        INSERT INTO "Users" (id, email, password, first_name, last_name, role, organization_id, is_active)
        VALUES (${crypto.randomUUID()}, ${`staff${i}.${timestamp}@quota.example`}, 'hash', 'Staff', ${String(i)}, 'user', ${trial.organization_id}, true)
        RETURNING id
      `;
      createdUserIds.add(u.id);
    }

    // Attempting to start Basic should fail pre-flight quota check because 6 staff > 5 limit
    await assert.rejects(
      async () => {
        await startOrganizationSubscription(trial.organization_id, basicMonthlyPlan.id, "INR");
      },
      (err) => {
        assert.equal(err?.statusCode, 400);
        assert.ok(Array.isArray(err?.violations));
        assert.ok(err.violations.some((v) => v.resource === "users" && v.current === 6 && v.limit === 5));
        return true;
      }
    );
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 14: Webhook Grace Period & Terminal Lockdown
  // ───────────────────────────────────────────────────────────────────────────
  test("14. Webhook subscription.pending grants 3-day grace period, and subscription.halted locks access", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `Webhook Org ${timestamp}`,
      slug: `webhook-org-${timestamp}`,
      email: `contact.${timestamp}@wh.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "Webhook",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@wh.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    const checkout = await startOrganizationSubscription(trial.organization_id, businessMonthlyPlan.id, "INR");
    const subId = checkout.subscription_id;
    mockRazorpaySubscriptions.set(subId, {
      ...mockRazorpaySubscriptions.get(subId),
      id: subId,
      status: "active",
      current_start: Math.floor(Date.now() / 1000),
      current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
      notes: { visitmi_subscription_start_id: checkout.start_id },
    });
    const paymentId = `pay_wh_${Date.now()}`;
    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId,
      subscriptionId: subId,
      signature: signSubscriptionCheckout(paymentId, subId),
    });

    // 1. Simulate subscription.pending (payment retry / dunning grace period)
    const pendingEvent = {
      id: `evt_pending_${Date.now()}`,
      event: "subscription.pending",
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        subscription: {
          entity: {
            id: subId,
            status: "pending",
          },
        },
      },
    };
    const pendingPayload = Buffer.from(JSON.stringify(pendingEvent), "utf8");
    const pendingSig = signWebhookPayload(pendingPayload);
    await handleRazorpaySubscriptionWebhook(pendingPayload, pendingSig);

    // Verify 3-day grace period is granted
    const [graceOrg] = await sql`
      SELECT (subscription_ends_on >= CURRENT_DATE + 2) AS has_grace_period
      FROM "Organizations" WHERE id = ${trial.organization_id}
    `;
    assert.equal(graceOrg.has_grace_period, true, "Pending webhook must grant grace period");

    // 2. Simulate subscription.halted (exhausted retries / terminal paywall)
    const haltedEvent = {
      id: `evt_halted_${Date.now()}`,
      event: "subscription.halted",
      created_at: Math.floor(Date.now() / 1000) + 10,
      payload: {
        subscription: {
          entity: {
            id: subId,
            status: "halted",
          },
        },
      },
    };
    const haltedPayload = Buffer.from(JSON.stringify(haltedEvent), "utf8");
    const haltedSig = signWebhookPayload(haltedPayload);
    await handleRazorpaySubscriptionWebhook(haltedPayload, haltedSig);

    // Verify terminal lockdown
    const [lockedOrg] = await sql`
      SELECT (subscription_ends_on < CURRENT_DATE) AS is_locked
      FROM "Organizations" WHERE id = ${trial.organization_id}
    `;
    assert.equal(lockedOrg.is_locked, true, "Halted webhook must lock access");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SCENARIO 15: Super Admin Force Plan Override
  // ───────────────────────────────────────────────────────────────────────────
  test("15. Super admin force_plan_override allows bypassing active period to change plans", async () => {
    const timestamp = Date.now();
    const [planA] = await sql`
      INSERT INTO "Plans" (name, type, price, billing_interval, trial_days, is_public, is_active, features)
      VALUES ('Override Plan A', 'custom-a', '1000.00', 'month', 0, false, true, '{}'::jsonb) RETURNING id
    `;
    const [planB] = await sql`
      INSERT INTO "Plans" (name, type, price, billing_interval, trial_days, is_public, is_active, features)
      VALUES ('Override Plan B', 'custom-b', '2000.00', 'month', 0, false, true, '{}'::jsonb) RETURNING id
    `;
    createdPlanIds.add(planA.id);
    createdPlanIds.add(planB.id);

    const created = await addOrganizationService({
      name: `Override Org ${timestamp}`,
      slug: `override-org-${timestamp}`,
      phone: "9876543210",
      email: `override.${timestamp}@test.org`,
      planId: planA.id,
      subscriptionEndsOn: new Date(Date.now() + 30 * 86400 * 1000).toISOString().split("T")[0],
      admin_first_name: "Override",
      admin_last_name: "Admin",
      admin_email: `admin.${timestamp}@override.org`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(created.organization.id);

    // Attempting normal update should fail with 409 because current period is active
    await assert.rejects(
      async () => {
        await updateOrganizationService({ planId: planB.id }, created.organization.id);
      },
      (err) => err?.statusCode === 409
    );

    // With force_plan_override: true, update succeeds
    const updated = await updateOrganizationService(
      { planId: planB.id, force_plan_override: true },
      created.organization.id
    );
    assert.equal(updated.plan_id, planB.id);
  });

  test("Billing history keeps per-payment GST snapshots after the active plan changes", async () => {
    const timestamp = Date.now();
    const trial = await startOrganizationTrial({
      name: `GST History Org ${timestamp}`,
      slug: `gst-history-${timestamp}`,
      email: `contact.${timestamp}@gst-history.example`,
      phone: "9876543210",
      country: "India",
      admin_first_name: "GST",
      admin_last_name: "History",
      admin_email: `admin.${timestamp}@gst-history.example`,
      admin_phone: "9876543210",
      admin_password: "ValidPassword123!",
    });
    createdOrgIds.add(trial.organization_id);

    const checkout = await startOrganizationSubscription(trial.organization_id, businessMonthlyPlan.id, "INR");
    const subscriptionId = checkout.subscription_id;
    const authorizationPaymentId = `pay_gst_auth_${timestamp}`;
    const providerSubscription = mockRazorpaySubscriptions.get(subscriptionId);
    providerSubscription.status = "active";
    providerSubscription.current_start = Math.floor(Date.now() / 1000);
    providerSubscription.current_end = Math.floor(Date.now() / 1000) + 30 * 86400;
    providerSubscription.notes = { visitmi_subscription_start_id: checkout.start_id };
    mockRazorpaySubscriptions.set(subscriptionId, providerSubscription);
    await verifyOrganizationSubscriptionStart({
      organizationId: trial.organization_id,
      startId: checkout.start_id,
      paymentId: authorizationPaymentId,
      subscriptionId,
      signature: signSubscriptionCheckout(authorizationPaymentId, subscriptionId),
    });

    const recurringPaymentId = `pay_gst_recurring_${timestamp}`;
    const recurringTax = {
      taxable: Number(checkout.taxable_amount),
      tax: Number(checkout.tax_amount),
      gross: Number(checkout.gross_amount),
    };
    await sql`
      INSERT INTO "OrganizationSubscriptionCharges" (
        razorpay_event_id, razorpay_payment_id, razorpay_subscription_id, organization_id, currency,
        tax_jurisdiction, tax_rate_bps, taxable_amount, tax_amount, gross_amount,
        amount_charged, tax_collected, charged_at
      ) VALUES (
        ${`evt_gst_${timestamp}`}, ${recurringPaymentId}, ${subscriptionId}, ${trial.organization_id}, 'INR',
        ${checkout.tax_jurisdiction}, ${checkout.tax_rate_bps}, ${recurringTax.taxable}, ${recurringTax.tax},
        ${recurringTax.gross}, ${recurringTax.gross}, true, now() - interval '30 days'
      )
    `;

    const prorationPaymentId = `pay_gst_proration_${timestamp}`;
    const prorationTax = { taxable: 2500, tax: 450, gross: 2950 };
    await sql`
      INSERT INTO "PendingOrganizationSubscriptionRenewals" (
        organization_id, source_subscription_id, plan_id, quantity, start_at,
        proration_payment_id, status, currency, taxable_amount, tax_rate_bps,
        tax_amount, gross_amount, tax_jurisdiction
      ) VALUES (
        ${trial.organization_id}, ${subscriptionId}, ${enterpriseMonthlyPlan.id}, 1,
        now() + interval '30 days', ${prorationPaymentId}, 'completed', 'INR',
        ${prorationTax.taxable}, 1800, ${prorationTax.tax}, ${prorationTax.gross}, 'IN_GST'
      )
    `;

    const scale = 100;
    mockRazorpayInvoices.set(subscriptionId, [
      {
        id: `inv_recurring_${timestamp}`,
        subscription_id: subscriptionId,
        payment_id: recurringPaymentId,
        invoice_number: `INV-R-${timestamp}`,
        status: "paid",
        currency: "INR",
        amount: Math.round(recurringTax.gross * scale),
        amount_paid: Math.round(recurringTax.gross * scale),
        issued_at: Math.floor(Date.now() / 1000) - 86400,
        paid_at: Math.floor(Date.now() / 1000) - 86400,
      },
      {
        id: `inv_proration_${timestamp}`,
        subscription_id: subscriptionId,
        payment_id: prorationPaymentId,
        invoice_number: `INV-P-${timestamp}`,
        status: "paid",
        currency: "INR",
        amount: Math.round(prorationTax.gross * scale),
        amount_paid: Math.round(prorationTax.gross * scale),
        issued_at: Math.floor(Date.now() / 1000),
        paid_at: Math.floor(Date.now() / 1000),
      },
    ]);

    // Simulate a later plan change overwriting the current subscription tax
    // snapshot. Historical invoice rows must use their payment-level records.
    await sql`
      UPDATE "OrganizationSubscriptions"
      SET plan_id = ${enterpriseMonthlyPlan.id},
          price = ${Number(enterpriseMonthlyPlan.price)},
          taxable_amount = ${Number(enterpriseMonthlyPlan.price)},
          tax_rate_bps = 1800,
          tax_amount = ${Math.round(Number(enterpriseMonthlyPlan.price) * 18) / 100},
          gross_amount = ${Math.round(Number(enterpriseMonthlyPlan.price) * 118) / 100},
          tax_jurisdiction = 'IN_GST'
      WHERE organization_id = ${trial.organization_id}
        AND razorpay_subscription_id = ${subscriptionId}
    `;
    await sql`UPDATE "Organizations" SET plan_id = ${enterpriseMonthlyPlan.id} WHERE id = ${trial.organization_id}`;

    const billing = await getOrganizationBillingService(trial.organization_id);
    const recurringInvoice = billing.transactions.find((item) => item.payment_id === recurringPaymentId);
    const prorationInvoice = billing.transactions.find((item) => item.payment_id === prorationPaymentId);
    assert.equal(recurringInvoice?.taxable_amount, Math.round(recurringTax.taxable * scale));
    assert.equal(recurringInvoice?.tax_amount, Math.round(recurringTax.tax * scale));
    assert.equal(recurringInvoice?.tax_rate_bps, Number(checkout.tax_rate_bps));
    assert.equal(recurringInvoice?.tax_collected, true);
    assert.equal(prorationInvoice?.taxable_amount, prorationTax.taxable * scale);
    assert.equal(prorationInvoice?.tax_amount, prorationTax.tax * scale);
    assert.equal(prorationInvoice?.tax_rate_bps, 1800);
    assert.equal(prorationInvoice?.tax_collected, true);
  });
});
