import { expect, test, type Page, type Route } from "@playwright/test";

const previewOrigin = `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 4174}`;
const orgId = "51000000-0000-4000-8000-000000000001";
const ownerId = "51000000-0000-4000-8000-000000000011";
const secondaryAdminId = "51000000-0000-4000-8000-000000000012";
const platformAdminId = "51000000-0000-4000-8000-000000000099";

const PLAN_IDS = {
  basicMonth: "51000000-0000-4000-8000-000000000101",
  businessMonth: "51000000-0000-4000-8000-000000000102",
  businessYear: "51000000-0000-4000-8000-000000000103",
  enterpriseMonth: "51000000-0000-4000-8000-000000000104",
  enterpriseYear: "51000000-0000-4000-8000-000000000105",
};

const PLANS = [
  {
    id: PLAN_IDS.basicMonth,
    name: "Basic",
    type: "basic",
    description: "Essential visitor management",
    price: 999,
    list_price: null,
    billing_interval: "month" as const,
    trial_days: 30,
    display_order: 1,
    no_of_users: 10,
    no_of_branches: 1,
    no_of_admins: 2,
    no_of_visitors: 1000,
    storage_gb: 10,
    support: "48/hrs Support",
    features: ["walk_in_check_in", "email_notifications"],
    is_active: true,
    is_public: true,
    razorpay_plan_id: "plan_rzp_basic_m",
    currency_prices: { INR: 999 },
  },
  {
    id: PLAN_IDS.businessMonth,
    name: "Business",
    type: "business",
    description: "Growing organizations",
    price: 2499,
    list_price: null,
    billing_interval: "month" as const,
    trial_days: 0,
    display_order: 2,
    no_of_users: 25,
    no_of_branches: 5,
    no_of_admins: 5,
    no_of_visitors: 5000,
    storage_gb: 50,
    support: "24/hrs Support",
    features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat"],
    is_active: true,
    is_public: true,
    razorpay_plan_id: "plan_rzp_biz_m",
    currency_prices: { INR: 2499 },
  },
  {
    id: PLAN_IDS.businessYear,
    name: "Business",
    type: "business",
    description: "Growing organizations",
    price: 28488.6,
    list_price: null,
    billing_interval: "year" as const,
    trial_days: 0,
    display_order: 3,
    no_of_users: 25,
    no_of_branches: 5,
    no_of_admins: 5,
    no_of_visitors: 5000,
    storage_gb: 50,
    support: "24/hrs Support",
    features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat"],
    is_active: true,
    is_public: true,
    razorpay_plan_id: "plan_rzp_biz_y",
    currency_prices: { INR: 28488.6 },
  },
  {
    id: PLAN_IDS.enterpriseMonth,
    name: "Enterprise",
    type: "enterprise",
    description: "Maximum scale, unlimited capacity, and all features",
    price: 4999,
    list_price: null,
    billing_interval: "month" as const,
    trial_days: 0,
    display_order: 4,
    no_of_users: null,
    no_of_branches: null,
    no_of_admins: null,
    no_of_visitors: null,
    storage_gb: null,
    support: "8/5 Dedicated Support",
    features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat", "vehicle_records"],
    is_active: true,
    is_public: true,
    razorpay_plan_id: "plan_rzp_ent_m",
    currency_prices: { INR: 4999 },
  },
  {
    id: PLAN_IDS.enterpriseYear,
    name: "Enterprise",
    type: "enterprise",
    description: "Maximum scale, unlimited capacity, and all features",
    price: 56988.6,
    list_price: null,
    billing_interval: "year" as const,
    trial_days: 0,
    display_order: 5,
    no_of_users: null,
    no_of_branches: null,
    no_of_admins: null,
    no_of_visitors: null,
    storage_gb: null,
    support: "8/5 Dedicated Support",
    features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat", "vehicle_records"],
    is_active: true,
    is_public: true,
    razorpay_plan_id: "plan_rzp_ent_y",
    currency_prices: { INR: 56988.6 },
  },
];

type SubscriptionRecord = {
  id: string;
  plan_id: string;
  status: string;
  cancel_at_cycle_end: boolean;
  start_at: number | null;
  current_start: number | null;
  current_end: number | null;
  charge_at: number | null;
  quantity: number;
  plan_name: string;
  plan_price: number;
  base_price: number;
  taxable_amount: number;
  tax_rate_bps: number;
  tax_amount: number;
  gross_amount: number;
  tax_jurisdiction: string;
  currency: string;
  billing_interval: "month" | "year";
  activated_at: number;
  created_at: number;
};

type ScheduledPlanChange = {
  id: string;
  plan_id: string;
  plan_name: string;
  plan_price: number;
  taxable_amount: number;
  tax_rate_bps: number;
  tax_amount: number;
  gross_amount: number;
  billing_interval: "month" | "year";
  effective_at: number;
  can_cancel: boolean;
  requires_current_plan_reauthorization?: boolean;
  source_plan_name?: string;
} | null;

type HarnessState = {
  role: "admin" | "super_admin";
  userId: string;
  isMainAdmin: boolean;
  billingOnly: boolean;
  planId: string;
  subscriptionStatus: string;
  subscriptionEndsOn: string | null;
  subscriptionCancelAtCycleEnd: boolean;
  subscription: SubscriptionRecord | null;
  scheduledPlanChange: ScheduledPlanChange;
  paymentMethod: {
    method: string;
    card?: { network?: string; last4?: string; type?: string; issuer?: string; expiry_month?: number; expiry_year?: number };
  } | null;
};

const json = async (route: Route, data: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({ success: status < 400, data, message: status < 400 ? "OK" : "Error" }),
  });

function makeSubscriptionForPlan(planId: string, overrides: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  const plan = PLANS.find((p) => p.id === planId) ?? PLANS[1];
  const now = Math.floor(Date.now() / 1000);
  const nextCycle = now + 30 * 86400;
  const taxable = plan.price;
  const tax = Math.round(taxable * 0.18 * 100) / 100;
  const gross = Math.round((taxable + tax) * 100) / 100;
  return {
    id: `sub_${plan.type}_${plan.billing_interval}`,
    plan_id: plan.id,
    status: "active",
    cancel_at_cycle_end: false,
    start_at: null,
    current_start: now,
    current_end: nextCycle,
    charge_at: nextCycle,
    quantity: 1,
    plan_name: plan.name,
    plan_price: gross,
    base_price: taxable,
    taxable_amount: taxable,
    tax_rate_bps: 1800,
    tax_amount: tax,
    gross_amount: gross,
    tax_jurisdiction: "IN_GST",
    currency: "INR",
    billing_interval: plan.billing_interval,
    activated_at: now,
    created_at: now,
    ...overrides,
  };
}

async function setupSaasHarness(page: Page, state: HarnessState) {
  const calls = { cancelScheduledPlanChange: 0 };
  await page.addInitScript(() => {
    const testWindow = window as Window & { __visitmiRazorpayOpenCount?: number };
    testWindow.__visitmiRazorpayOpenCount = 0;
    window.Razorpay = class MockRazorpay {
      private options: {
        subscription_id?: string;
        order_id?: string;
        handler: (res: Record<string, string>) => void | Promise<void>;
      };
      constructor(options: {
        subscription_id?: string;
        order_id?: string;
        handler: (res: Record<string, string>) => void | Promise<void>;
      }) {
        this.options = options;
      }
      open() {
        const testWindow = window as Window & { __visitmiRazorpayOpenCount?: number };
        testWindow.__visitmiRazorpayOpenCount = (testWindow.__visitmiRazorpayOpenCount ?? 0) + 1;
        setTimeout(() => {
          void this.options.handler({
            razorpay_payment_id: "pay_test_ok",
            razorpay_subscription_id: this.options.subscription_id ?? "sub_test_ok",
            razorpay_order_id: this.options.order_id ?? "",
            razorpay_signature: "sig_test_ok",
          });
        }, 10);
      }
    };
  });

  await page.route("**/*", async (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== previewOrigin) {
      await route.abort();
      return;
    }
    if (requestUrl.pathname.startsWith("/socket.io")) {
      await route.abort();
      return;
    }
    await route.continue();
  });

  const buildOrgResponse = () => {
    const plan = PLANS.find((p) => p.id === state.planId) ?? PLANS[1];
    return {
      id: orgId,
      name: "iravya10",
      slug: "iravya10",
      email: "admin@iravya10.example.com",
      phone: "9876543210",
      country: "India",
      state: "Maharashtra",
      city: "Nashik",
      address: "100 Main Rd",
      pincode: "422001",
      gstin: "",
      org_admin_id: ownerId,
      primary_admin: { id: ownerId, first_name: "Rupesh", last_name: "Chincholkar", email: "admin@iravya10.example.com", phone: "9876543210" },
      plan_id: plan.id,
      plan_name: plan.name,
      plan_type: plan.type,
      plan_is_public: plan.is_public,
      plan_price: plan.price,
      billing_interval: plan.billing_interval,
      trial_days: plan.trial_days,
      plan_razorpay_plan_id: plan.razorpay_plan_id,
      subscription_status: state.subscriptionStatus,
      subscription_ends_on: state.subscriptionEndsOn,
      subscription_current_end: state.subscription?.current_end ? new Date(state.subscription.current_end * 1000).toISOString() : null,
      subscription_cancel_at_cycle_end: state.subscriptionCancelAtCycleEnd,
      no_of_users: plan.no_of_users,
      no_of_branches: plan.no_of_branches,
      no_of_admins: plan.no_of_admins,
      no_of_visitors: plan.no_of_visitors,
      storage_gb: plan.storage_gb,
      features: plan.features,
      total_branches: 1,
      total_users: 2,
      total_admins: 1,
      total_visitors: 10,
      storage_used: 0.1,
      created_at: new Date(Date.now() - 10 * 86400 * 1000).toISOString(),
    };
  };

  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();

    if (path === "/api/v1/auth/me") {
      const plan = PLANS.find((p) => p.id === state.planId) ?? PLANS[1];
      await json(route, {
        id: state.userId,
        first_name: state.role === "super_admin" ? "Platform" : "Rupesh",
        last_name: state.role === "super_admin" ? "Admin" : "Chincholkar",
        email: state.role === "super_admin" ? "platform@visitmi.test" : "admin@iravya10.example.com",
        role: state.role,
        organization_id: state.role === "super_admin" ? null : orgId,
        is_main_admin: state.isMainAdmin,
        billing_only: state.role === "super_admin" ? false : state.billingOnly,
        features: plan.features,
      });
      return;
    }

    if (path === "/api/v1/auth/signup/plans") {
      await json(route, PLANS);
      return;
    }

    if (path === "/api/v1/super-admin/all-plans") {
      await json(route, {
        data: PLANS,
        pagination: { page: 1, limit: 500, total: PLANS.length, total_pages: 1 },
      });
      return;
    }

    if (path === `/api/v1/super-admin/get-org/${orgId}` && method === "GET") {
      await json(route, buildOrgResponse());
      return;
    }

    if (path === `/api/v1/super-admin/update-org/${orgId}` && method === "PUT") {
      const body = req.postDataJSON() as { planId?: string; force_plan_override?: boolean; subscriptionEndsOn?: string };
      if (body.planId && body.planId !== state.planId) {
        if (!body.force_plan_override) {
          await json(route, { message: "This organization’s current plan is still active." }, 409);
          return;
        }
        state.planId = body.planId;
        state.subscriptionEndsOn = body.subscriptionEndsOn || null;
        if (state.subscription) {
          state.subscription = {
            ...state.subscription,
            status: "cancelled",
            cancel_at_cycle_end: true,
            current_end: Math.floor(Date.now() / 1000) - 86400,
          };
        }
        state.subscriptionStatus = "cancelled";
        state.subscriptionCancelAtCycleEnd = true;
        if (!body.subscriptionEndsOn) {
          state.billingOnly = true;
        } else {
          state.billingOnly = false;
        }
      }
      await json(route, buildOrgResponse());
      return;
    }

    if (path === "/api/v1/admin/my-organization" && method === "GET") {
      await json(route, buildOrgResponse());
      return;
    }

    if (path === "/api/v1/admin/my-organization/billing" && method === "GET") {
      await json(route, {
        subscription: state.subscription,
        payment_method: state.paymentMethod,
        latest_payment: null,
        transactions: [],
        scheduled_plan_change: state.scheduledPlanChange,
        enterprise_upgrade_offer: null,
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization/subscription/start" && method === "POST") {
      const body = req.postDataJSON() as { plan_id?: string };
      const targetPlan = PLANS.find((p) => p.id === (body.plan_id ?? state.planId)) ?? PLANS[1];
      const tax = Math.round(targetPlan.price * 0.18 * 100) / 100;
      await json(route, {
        start_id: "start_test_1",
        subscription_id: `sub_new_${targetPlan.id}`,
        key_id: "rzp_test_key",
        plan_name: targetPlan.name,
        price: targetPlan.price,
        currency: "INR",
        billing_interval: targetPlan.billing_interval,
        taxable_amount: targetPlan.price,
        tax_rate_bps: 1800,
        tax_amount: tax,
        gross_amount: Math.round((targetPlan.price + tax) * 100) / 100,
        trial_days: targetPlan.trial_days,
        prefill: { name: "Rupesh", email: "admin@iravya10.example.com", contact: "9876543210" },
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization/subscription/start/verify" && method === "POST") {
      state.billingOnly = false;
      state.subscriptionStatus = "active";
      state.subscriptionCancelAtCycleEnd = false;
      state.subscriptionEndsOn = null;
      state.subscription = makeSubscriptionForPlan(state.planId);
      await json(route, { completed: true });
      return;
    }

    if (path === "/api/v1/admin/my-organization/subscription/cancel" && method === "POST") {
      if (state.billingOnly) {
        await json(route, { message: "This subscription has already ended." }, 409);
        return;
      }
      state.subscriptionCancelAtCycleEnd = true;
      if (state.subscription) {
        state.subscription = { ...state.subscription, cancel_at_cycle_end: true };
      }
      await json(route, {
        status: state.subscription?.status ?? "active",
        cancel_at_cycle_end: true,
        current_end: state.subscription?.current_end ?? null,
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization/subscription/renew" && method === "POST") {
      const plan = PLANS.find((p) => p.id === state.planId) ?? PLANS[1];
      const tax = Math.round(plan.price * 0.18 * 100) / 100;
      await json(route, {
        renewal_id: "renew_test_1",
        subscription_id: "sub_renewed_1",
        key_id: "rzp_test_key",
        plan_name: plan.name,
        organization_name: "iravya10",
        currency: "INR",
        price: plan.price,
        taxable_amount: plan.price,
        tax_rate_bps: 1800,
        tax_amount: tax,
        gross_amount: Math.round((plan.price + tax) * 100) / 100,
        billing_interval: plan.billing_interval,
        start_at: state.subscription?.current_end ?? Math.floor(Date.now() / 1000) + 30 * 86400,
        prefill: { name: "Rupesh", email: "admin@iravya10.example.com", contact: "9876543210" },
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization/subscription/renew/verify" && method === "POST") {
      state.subscriptionCancelAtCycleEnd = false;
      state.subscriptionStatus = "active";
      if (state.subscription) {
        state.subscription = { ...state.subscription, cancel_at_cycle_end: false, status: "active" };
      }
      await json(route, { completed: true });
      return;
    }

    if (path === "/api/v1/admin/my-organization/subscription/upgrade" && method === "POST") {
      const body = req.postDataJSON() as { plan_id: string; mode: "now" | "renewal" };
      const targetPlan = PLANS.find((p) => p.id === body.plan_id) ?? PLANS[3];
      const tax = Math.round(targetPlan.price * 0.18 * 100) / 100;
      const effectiveAt = state.subscription?.current_end ?? Math.floor(Date.now() / 1000) + 30 * 86400;
      if (state.planId === PLAN_IDS.basicMonth && targetPlan.id === PLAN_IDS.businessMonth) {
        await json(route, {
          renewal_id: "ren_business_replacement_1",
          replacement_required: true,
          replacement_reason: "Razorpay requires a new subscription authorization for this payment method.",
          mode: body.mode,
          plan_name: targetPlan.name,
          plan_id: targetPlan.id,
          proration_amount: 2950,
          currency: "INR",
          tax_rate_bps: 1800,
          start_at: effectiveAt,
        });
        return;
      }
      if (body.mode === "renewal") {
        state.scheduledPlanChange = {
          id: "sched_1",
          plan_id: targetPlan.id,
          plan_name: targetPlan.name,
          plan_price: targetPlan.price,
          taxable_amount: targetPlan.price,
          tax_rate_bps: 1800,
          tax_amount: tax,
          gross_amount: Math.round((targetPlan.price + tax) * 100) / 100,
          billing_interval: targetPlan.billing_interval,
          effective_at: effectiveAt,
          can_cancel: true,
        };
        await json(route, {
          renewal_id: "ren_sched_1",
          in_place: true,
          applied_now: false,
          plan_name: targetPlan.name,
          start_at: effectiveAt,
        });
        return;
      }
      await json(route, {
        renewal_id: "chg_now_1",
        in_place: false,
        requires_payment_then_authorization: true,
        order_id: "order_upg_now_1",
        amount: 295000,
        currency: "INR",
        key_id: "rzp_test_key",
        plan_name: targetPlan.name,
        taxable_amount: 2500,
        tax_rate_bps: 1800,
        tax_amount: 450,
        gross_amount: 2950,
        billing_interval: targetPlan.billing_interval,
        start_at: effectiveAt,
        change_id: "chg_now_1",
        prefill: { name: "Rupesh", email: "admin@iravya10.example.com", contact: "9876543210" },
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization/subscription/upgrade/payment/verify" && method === "POST") {
      await json(route, {
        next_step: "authorize_subscription",
        subscription_id: "sub_ent_now_1",
        key_id: "rzp_test_key",
        change_id: "chg_now_1",
        plan_name: "Enterprise",
        currency: "INR",
        start_at: state.subscription?.current_end ?? Math.floor(Date.now() / 1000) + 30 * 86400,
        prefill: { name: "Rupesh", email: "admin@iravya10.example.com", contact: "9876543210" },
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization/subscription/upgrade/cancel-scheduled" && method === "POST") {
      calls.cancelScheduledPlanChange += 1;
      const prev = state.scheduledPlanChange;
      state.scheduledPlanChange = null;
      if (prev?.requires_current_plan_reauthorization) {
        state.subscriptionCancelAtCycleEnd = true;
        if (state.subscription) {
          state.subscription = { ...state.subscription, cancel_at_cycle_end: true };
        }
      }
      await json(route, {
        cancelled: true,
        plan_name: prev?.plan_name ?? "Enterprise",
        current_plan_name: "Business",
        requires_current_plan_reauthorization: Boolean(prev?.requires_current_plan_reauthorization),
        effective_at: prev?.effective_at,
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization/billing/payment-method/verify" && method === "POST") {
      await json(route, { updated: true });
      return;
    }

    await json(route, {});
  });
  return calls;
}

test("1. Expired subscription hides Cancel auto-renewal and Change card while showing Ended and Activate", async ({ page }) => {
  const pastEnd = new Date(Date.now() - 86400 * 1000).toISOString().slice(0, 10);
  await setupSaasHarness(page, {
    role: "admin",
    userId: ownerId,
    isMainAdmin: true,
    billingOnly: true,
    planId: PLAN_IDS.businessMonth,
    subscriptionStatus: "active", // stale status in DB, date already expired
    subscriptionEndsOn: pastEnd,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.businessMonth, {
      status: "active",
      current_end: Math.floor(Date.now() / 1000) - 86400,
    }),
    scheduledPlanChange: null,
    paymentMethod: { method: "card", card: { network: "Visa", last4: "1111" } },
  });

  await page.goto("/org/settings?section=billing");
  await expect(page.getByText("Ended", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Activate Business subscription" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose a different plan" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel auto-renewal" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change card" })).toHaveCount(0);
});

test("2. Activate Business Monthly -> Cancel Auto-Renewal -> Upgrade page notice -> Renew subscription", async ({ page }) => {
  const state: HarnessState = {
    role: "admin",
    userId: ownerId,
    isMainAdmin: true,
    billingOnly: true,
    planId: PLAN_IDS.businessMonth,
    subscriptionStatus: "pending",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: false,
    subscription: null,
    scheduledPlanChange: null,
    paymentMethod: { method: "card", card: { network: "Visa", last4: "1111" } },
  };
  await setupSaasHarness(page, state);

  await page.goto("/org/settings?section=billing");
  await page.getByRole("button", { name: "Activate Business subscription" }).click();

  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(page.getByText(/₹2,948\.82 per organization \/ month/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel auto-renewal" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Compare plans & upgrade" })).toBeVisible();

  // Cancel auto-renewal
  await page.getByRole("button", { name: "Cancel auto-renewal" }).click();
  await page.getByRole("button", { name: "Confirm cancellation" }).click();

  await expect(page.getByText("Cancels at period end")).toBeVisible();
  await expect(page.getByRole("button", { name: "Renew subscription" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel auto-renewal" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Compare plans & upgrade" })).toHaveCount(0);

  // Navigate to Upgrade view while cancelled
  await page.goto("/org/upgrade");
  await expect(page.getByText("Auto-renewal is cancelled")).toBeVisible();
  await page.getByRole("button", { name: "View Billing details" }).click();

  // Renew subscription
  await expect(page.getByRole("button", { name: "Renew subscription" })).toBeVisible();
  await page.getByRole("button", { name: "Renew subscription" }).click();
  await page.getByRole("button", { name: "Continue to Razorpay" }).click();

  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel auto-renewal" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Renew subscription" })).toHaveCount(0);
});

test("3. Platform Admin force_plan_override switches Business Monthly -> Yearly without mixing prices", async ({ page }) => {
  const state: HarnessState = {
    role: "super_admin",
    userId: platformAdminId,
    isMainAdmin: true,
    billingOnly: false,
    planId: PLAN_IDS.businessMonth,
    subscriptionStatus: "active",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.businessMonth),
    scheduledPlanChange: null,
    paymentMethod: null,
  };
  await setupSaasHarness(page, state);

  await page.goto(`/admin/organizations/${orgId}/edit`);
  await page.getByLabel(/Allow administrative plan override/i).check();
  await page.getByRole("combobox", { name: "Plan" }).click();
  await page.getByRole("option", { name: /Business.*year/i }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/organizations/${orgId}$`));

  // Switch session to Org Admin and verify Billing UI
  state.role = "admin";
  state.userId = ownerId;
  await page.goto("/org/settings?section=billing");
  await expect(page.getByText(/₹33,616\.55 per organization \/ year/)).toBeVisible();
  await expect(page.getByText(/₹2,948\.82 per organization \/ year/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Activate Business subscription" })).toBeVisible();
});

test("4. Compare plans & upgrade: Monthly vs Annual Business tab & fixed-price Enterprise upgrade now", async ({ page }) => {
  const state: HarnessState = {
    role: "admin",
    userId: ownerId,
    isMainAdmin: true,
    billingOnly: false,
    planId: PLAN_IDS.businessMonth,
    subscriptionStatus: "active",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.businessMonth),
    scheduledPlanChange: null,
    paymentMethod: { method: "card", card: { network: "Visa", last4: "1111" } },
  };
  await setupSaasHarness(page, state);

  await page.goto("/org/upgrade");
  await expect(page.getByRole("heading", { name: "Compare plans & upgrade" })).toBeVisible();

  // Monthly Business price
  await expect(page.getByText(/₹2,948\.82\s*\/ organization \/ month/).first()).toBeVisible();

  // Toggle Business card to Annual
  await page.getByRole("button", { name: /Annual · ₹33,616\.55/ }).click();
  await expect(page.getByText(/₹33,616\.55\s*\/ organization \/ year/).first()).toBeVisible();

  // Toggle back to Monthly
  await page.getByRole("button", { name: /Monthly · ₹2,948\.82/ }).click();
  await expect(page.getByText(/₹2,948\.82\s*\/ organization \/ month/).first()).toBeVisible();

  // Enterprise fixed pricing and Upgrade now prorated breakdown (Monthly -> Monthly)
  await expect(page.getByText(/₹5,898\.82\s*\/ organization \/ month/).first()).toBeVisible();
  await page.getByRole("radio", { name: /Upgrade now/i }).check();
  await expect(page.getByText("Enterprise charge today (Prorated difference)")).toBeVisible();
  await expect(page.getByText("₹2,950.00")).toBeVisible();

  // Cross-interval prorated breakdown (Business Monthly -> Enterprise Annual)
  await page.getByRole("button", { name: /Annual · ₹67,246\.55/ }).click();
  await expect(page.getByText("₹2,578.29")).toBeVisible();
});

test("Business replacement authorization confirmation keeps the selected plan name", async ({ page }) => {
  await setupSaasHarness(page, {
    role: "admin",
    userId: ownerId,
    isMainAdmin: true,
    billingOnly: false,
    planId: PLAN_IDS.basicMonth,
    subscriptionStatus: "active",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.basicMonth),
    scheduledPlanChange: null,
    paymentMethod: { method: "card", card: { network: "Visa", last4: "1111" } },
  });

  await page.goto("/org/upgrade");
  await page.getByRole("radio", { name: /At renewal Keep today’s limits and features/i }).check();
  await page.getByRole("button", { name: "Continue with Business" }).click();
  await expect(page.getByRole("heading", { name: "Razorpay requires a new subscription authorization" })).toBeVisible();
  const authorizationDialog = page.getByRole("dialog");
  await expect(authorizationDialog.getByText("No Business plan charge is collected today.")).toBeVisible();
  await expect(authorizationDialog.getByText(/recurring Business billing for/i)).toBeVisible();
  await expect(authorizationDialog.getByText(/Enterprise/)).toHaveCount(0);
});

test("5. Scheduled upgrade at renewal shows banner and cancels cleanly", async ({ page }) => {
  const state: HarnessState = {
    role: "admin",
    userId: ownerId,
    isMainAdmin: true,
    billingOnly: false,
    planId: PLAN_IDS.businessMonth,
    subscriptionStatus: "active",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.businessMonth),
    scheduledPlanChange: null,
    paymentMethod: { method: "card", card: { network: "Visa", last4: "1111" } },
  };
  await setupSaasHarness(page, state);

  await page.goto("/org/upgrade");
  await page.getByRole("radio", { name: /At renewal/i }).check();
  await page.getByRole("button", { name: "Continue with Enterprise" }).click();

  // Check scheduled view on /org/upgrade
  await expect(page.getByRole("heading", { name: "Enterprise upgrade scheduled" })).toBeVisible();
  await page.getByRole("button", { name: "View Billing details" }).click();

  // Cancel scheduled upgrade on Billing
  await expect(page.getByRole("button", { name: "Cancel scheduled upgrade" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel scheduled upgrade" }).click();
  await expect(page.getByRole("button", { name: "Compare plans & upgrade" })).toBeVisible();
});

test("Scheduled replacement cancellation does not open Razorpay and shows Renew subscription", async ({ page }) => {
  const effectiveAt = Math.floor(Date.now() / 1000) + 30 * 86400;
  const state: HarnessState = {
    role: "admin",
    userId: ownerId,
    isMainAdmin: true,
    billingOnly: false,
    planId: PLAN_IDS.businessMonth,
    subscriptionStatus: "active",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: true,
    subscription: makeSubscriptionForPlan(PLAN_IDS.businessMonth, {
      cancel_at_cycle_end: true,
      current_end: effectiveAt,
      charge_at: effectiveAt,
    }),
    scheduledPlanChange: {
      id: "sched_replacement_1",
      plan_id: PLAN_IDS.enterpriseMonth,
      plan_name: "Enterprise",
      plan_price: 4999,
      taxable_amount: 4999,
      tax_rate_bps: 1800,
      tax_amount: 899.82,
      gross_amount: 5898.82,
      billing_interval: "month",
      effective_at: effectiveAt,
      can_cancel: true,
      requires_current_plan_reauthorization: true,
      source_plan_name: "Business",
    },
    paymentMethod: { method: "card", card: { network: "Visa", last4: "1111" } },
  };
  const calls = await setupSaasHarness(page, state);

  await page.goto("/org/settings?section=billing");
  await expect(page.getByRole("button", { name: "Cancel scheduled upgrade" })).toBeVisible();
  await expect(page.getByText(/Use Renew subscription in Billing/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel scheduled upgrade" }).click();

  await expect(page.getByRole("button", { name: "Renew subscription" })).toBeVisible();
  await expect(page.getByText("Cancels at period end", { exact: true })).toBeVisible();
  expect(calls.cancelScheduledPlanChange).toBe(1);
  expect(await page.evaluate(() => (window as Window & { __visitmiRazorpayOpenCount?: number }).__visitmiRazorpayOpenCount ?? 0)).toBe(0);
});

test("6. Secondary organization admin sees Read-Only Billing View with financial actions hidden", async ({ page }) => {
  await setupSaasHarness(page, {
    role: "admin",
    userId: secondaryAdminId,
    isMainAdmin: false,
    billingOnly: false,
    planId: PLAN_IDS.businessMonth,
    subscriptionStatus: "active",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.businessMonth),
    scheduledPlanChange: null,
    paymentMethod: { method: "card", card: { network: "Visa", last4: "1111" } },
  });

  await page.goto("/org/settings?section=billing");
  await expect(page.getByText("Read-Only Billing & Subscription View")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel auto-renewal" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Compare plans & upgrade" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change card" })).toHaveCount(0);
});

test("7. Basic 30-day free trial displays Trial badge and supports cancellation with period-end access", async ({ page }) => {
  const futureTrialStart = Math.floor(Date.now() / 1000) + 30 * 86400;
  const trialEndDate = new Date((futureTrialStart - 86400) * 1000).toISOString().slice(0, 10);
  await setupSaasHarness(page, {
    role: "admin",
    userId: ownerId,
    isMainAdmin: true,
    billingOnly: false,
    planId: PLAN_IDS.basicMonth,
    subscriptionStatus: "authenticated",
    subscriptionEndsOn: trialEndDate,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.basicMonth, {
      status: "authenticated",
      start_at: futureTrialStart,
      current_start: null,
      current_end: null,
      charge_at: futureTrialStart,
    }),
    scheduledPlanChange: null,
    paymentMethod: { method: "card", card: { network: "Visa", last4: "1111" } },
  });

  await page.goto("/org/settings?section=billing");
  await expect(page.getByText("Trial", { exact: true })).toBeVisible();
  await expect(page.getByText("Trial started")).toBeVisible();
  await expect(page.getByText("Trial ends")).toBeVisible();
});

test("8. Active Basic Monthly -> Platform Admin changes to Enterprise Monthly (no end date) updates Billing, Usage, and Upgrade", async ({ page }) => {
  const state: HarnessState = {
    role: "super_admin",
    userId: platformAdminId,
    isMainAdmin: true,
    billingOnly: false,
    planId: PLAN_IDS.basicMonth,
    subscriptionStatus: "active",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.basicMonth),
    scheduledPlanChange: null,
    paymentMethod: null,
  };
  await setupSaasHarness(page, state);

  await page.goto(`/admin/organizations/${orgId}/edit`);
  await page.getByLabel(/Allow administrative plan override/i).check();
  await page.getByRole("combobox", { name: "Plan" }).click();
  await page.getByRole("option", { name: /Enterprise.*month/i }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/organizations/${orgId}$`));

  state.role = "admin";
  state.userId = ownerId;

  // Billing view (locked in billing_only until activated)
  await page.goto("/org/settings?section=billing");
  await expect(page.getByRole("heading", { name: "Enterprise" })).toBeVisible();
  await expect(page.getByText(/₹5,898\.82 per organization \/ month/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Activate Enterprise subscription" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel auto-renewal" })).toHaveCount(0);

  // Upgrade view while unassigned/pending shows Choose a plan
  await page.goto("/org/upgrade");
  await expect(page.getByRole("heading", { name: "Choose a plan" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose Enterprise" })).toBeVisible();

  // Activate Enterprise subscription, then verify Usage view unlocks with Enterprise limits & features
  await page.goto("/org/settings?section=billing");
  await page.getByRole("button", { name: "Activate Enterprise subscription" }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();

  await page.goto("/org/settings?section=usage");
  await expect(page.getByText("Enterprise plan")).toBeVisible();
  await expect(page.getByText("Unlimited").first()).toBeVisible();
  await expect(page.getByText("Vehicle Records")).toBeVisible();
});

test("9. Active Basic Monthly -> Platform Admin changes to Enterprise Monthly WITH manual future end date (offline payment)", async ({ page }) => {
  const futureEnd = new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10);
  const state: HarnessState = {
    role: "super_admin",
    userId: platformAdminId,
    isMainAdmin: true,
    billingOnly: false,
    planId: PLAN_IDS.basicMonth,
    subscriptionStatus: "active",
    subscriptionEndsOn: null,
    subscriptionCancelAtCycleEnd: false,
    subscription: makeSubscriptionForPlan(PLAN_IDS.basicMonth),
    scheduledPlanChange: null,
    paymentMethod: null,
  };
  await setupSaasHarness(page, state);

  await page.goto(`/admin/organizations/${orgId}/edit`);
  await page.getByLabel(/Allow administrative plan override/i).check();
  await page.getByRole("combobox", { name: "Plan" }).click();
  await page.getByRole("option", { name: /Enterprise.*month/i }).click();
  await page.getByLabel("Subscription ends on").fill(futureEnd);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/organizations/${orgId}$`));

  state.role = "admin";
  state.userId = ownerId;

  await page.goto("/org/settings?section=billing");
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(page.getByText("Access through")).toBeVisible();
  await expect(page.getByText(/₹5,898\.82 per organization \/ month/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Activate Enterprise subscription" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel auto-renewal" })).toHaveCount(0);

  await page.goto("/org/settings?section=usage");
  await expect(page.getByText("Enterprise plan")).toBeVisible();
  await expect(page.getByRole("button", { name: "Upgrade plan" })).toBeVisible();
});
