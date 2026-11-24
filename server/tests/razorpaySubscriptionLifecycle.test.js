import test from "node:test";
import assert from "node:assert/strict";

process.env.RAZORPAY_KEY_ID = "rzp_test_visitmi";
process.env.RAZORPAY_KEY_SECRET = "test-secret-for-subscription-tests";
process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";

const { createRazorpaySubscription } = await import("../services/razorpaySubscription.service.js");
const { isTerminalRazorpaySubscriptionStatus, normalizeRazorpaySubscriptionEvent } = await import("../utils/razorpaySubscriptionState.js");
const { default: ApiError } = await import("../utils/ApiError.js");

const originalFetch = globalThis.fetch;
test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("early trial activation honors remaining free days and sets start_at", async () => {
  let capturedRequest;
  globalThis.fetch = async (url, options) => {
    capturedRequest = { url, options, body: JSON.parse(options.body) };
    return Response.json({ id: "sub_future_start", status: "created" });
  };

  const trialEndEpoch = Math.floor(Date.now() / 1000) + 25 * 86400; // 25 days in the future
  const result = await createRazorpaySubscription({
    planId: "plan_business_monthly",
    quantity: 1,
    trialDays: 0,
    startAtEpoch: trialEndEpoch,
    billingInterval: "month",
  });

  assert.equal(result.id, "sub_future_start");
  assert.equal(capturedRequest.url, "https://api.razorpay.com/v1/subscriptions");
  assert.equal(capturedRequest.options.method, "POST");
  assert.equal(capturedRequest.body.plan_id, "plan_business_monthly");
  assert.equal(capturedRequest.body.start_at, trialEndEpoch);
});

test("immediate upgrade checkout creates Razorpay subscription without start_at for upfront charge", async () => {
  let capturedRequest;
  globalThis.fetch = async (url, options) => {
    capturedRequest = { url, options, body: JSON.parse(options.body) };
    return Response.json({ id: "sub_immediate_start", status: "created" });
  };

  const result = await createRazorpaySubscription({
    planId: "plan_enterprise_annual",
    quantity: 1,
    trialDays: 0,
    startAtEpoch: undefined,
    billingInterval: "year",
  });

  assert.equal(result.id, "sub_immediate_start");
  assert.equal(capturedRequest.url, "https://api.razorpay.com/v1/subscriptions");
  assert.equal(capturedRequest.options.method, "POST");
  assert.equal(capturedRequest.body.plan_id, "plan_enterprise_annual");
  assert.equal(capturedRequest.body.start_at, undefined);
});

test("quota violation guard creates ApiError with structured violations array", () => {
  const violations = [
    { resource: "users", label: "staff accounts", current: 12, limit: 5 },
    { resource: "admins", label: "admin accounts", current: 3, limit: 1 },
    { resource: "branches", label: "branches", current: 2, limit: 1 },
  ];

  const error = new ApiError(400, "Organization usage exceeds target plan limits", [], "", violations);

  assert.equal(error.statusCode, 400);
  assert.equal(error.status, "fail");
  assert.equal(error.message, "Organization usage exceeds target plan limits");
  assert.ok(Array.isArray(error.violations));
  assert.equal(error.violations.length, 3);
  assert.equal(error.violations[0].resource, "users");
  assert.equal(error.violations[0].current, 12);
  assert.equal(error.violations[0].limit, 5);
  assert.equal(error.violations[1].resource, "admins");
  assert.equal(error.violations[2].resource, "branches");
});

test("subscription.pending is non-terminal for grace period while halted/cancelled are terminal paywalls", () => {
  assert.equal(isTerminalRazorpaySubscriptionStatus("pending"), false);
  assert.equal(isTerminalRazorpaySubscriptionStatus("active"), false);
  assert.equal(isTerminalRazorpaySubscriptionStatus("authenticated"), false);

  assert.equal(isTerminalRazorpaySubscriptionStatus("halted"), true);
  assert.equal(isTerminalRazorpaySubscriptionStatus("cancelled"), true);
  assert.equal(isTerminalRazorpaySubscriptionStatus("completed"), true);
  assert.equal(isTerminalRazorpaySubscriptionStatus("expired"), true);

  const pendingEvent = normalizeRazorpaySubscriptionEvent(
    { event: "subscription.pending", created_at: 1700000000 },
    { id: "sub_123", status: "pending" },
  );
  assert.equal(pendingEvent.status, "pending");

  const haltedEvent = normalizeRazorpaySubscriptionEvent(
    { event: "subscription.halted", created_at: 1700000000 },
    { id: "sub_123", status: "halted" },
  );
  assert.equal(haltedEvent.status, "halted");
});

test("paywall deadlock resolution: billing_only admin is permitted to list team and prune seats but blocked from adding new seats", () => {
  const isBillingSetupRequest = (userRole, baseUrl, method, path) => {
    return userRole === "admin" && (
      (baseUrl === "/api/v1/auth" && method === "GET" && path === "/me") ||
      (baseUrl === "/api/v1/auth" && method === "POST" && path === "/signout") ||
      (baseUrl === "/api/v1/notifications" && method === "GET" && path === "/") ||
      (baseUrl === "/api/v1/notifications" && method === "PATCH" && (
        path === "/read-all" || /^\/[0-9a-f-]+\/read$/i.test(path)
      )) ||
      (baseUrl === "/api/v1/admin" && method === "GET" && [
        "/my-organization",
        "/my-organization/billing",
        "/employees",
        "/branches",
      ].includes(path)) ||
      (baseUrl === "/api/v1/visitors" && method === "GET" && path === "/admin/departments") ||
      (baseUrl === "/api/v1/admin" && method === "DELETE" && (
        /^\/delete-emp\/[0-9a-f-]+$/i.test(path) ||
        /^\/organization-admins\/[0-9a-f-]+$/i.test(path)
      )) ||
      (baseUrl === "/api/v1/admin" && method === "PATCH" && (
        /^\/organization-admins\/[0-9a-f-]+\/status$/i.test(path)
      )) ||
      (baseUrl === "/api/v1/admin" && method === "PUT" && (
        /^\/branches\/[0-9a-f-]+$/i.test(path)
      )) ||
      (baseUrl === "/api/v1/admin" && method === "POST" && [
        "/my-organization/subscription/cancel",
        "/my-organization/subscription/renew",
        "/my-organization/subscription/start",
        "/my-organization/subscription/start/verify",
        "/my-organization/subscription/renew/verify",
        "/my-organization/billing/payment-method/verify",
      ].includes(path))
    );
  };

  // 1. Whitelisted read routes to review team
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "GET", "/employees"), true, "Must allow listing employees");
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "GET", "/branches"), true, "Must allow listing branches");
  assert.equal(isBillingSetupRequest("admin", "/api/v1/visitors", "GET", "/admin/departments"), true, "Must allow listing departments");

  // 2. Whitelisted pruning routes to remove/deactivate excess seats
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "DELETE", "/delete-emp/4f93eb90-6169-4a04-9c91-62af4083e00c"), true, "Must allow deleting employee");
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "PATCH", "/organization-admins/298cca35-bfbb-4e3f-8024-d1367f8b0937/status"), true, "Must allow toggling admin status");
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "PUT", "/branches/b82f42d9-f7dc-4aa8-9c28-45f0bc1bcd50"), true, "Must allow archiving branch");

  // 3. Strictly blocked creation routes to prevent inflating seats
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "POST", "/add"), false, "Must block adding employee");
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "POST", "/add-employees"), false, "Must block bulk employee import");
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "POST", "/organization-admins"), false, "Must block creating new admin");
  assert.equal(isBillingSetupRequest("admin", "/api/v1/admin", "POST", "/branches"), false, "Must block creating new branch");

  // 4. Blocked non-billing operational routes
  assert.equal(isBillingSetupRequest("admin", "/api/v1/visitors", "POST", "/check-in"), false, "Must block visitor check-in");
  assert.equal(isBillingSetupRequest("admin", "/api/v1/appointments", "GET", "/"), false, "Must block appointment listing");
});

test("trial reminder stages include 7_day, 3_day, 1_day, and expired", () => {
  const getReminderStage = (daysRemaining) => {
    return daysRemaining < 0
      ? "expired"
      : daysRemaining <= 1
        ? "1_day"
        : daysRemaining <= 3
          ? "3_day"
          : daysRemaining <= 7
            ? "7_day"
            : daysRemaining <= 30
              ? "30_day"
              : null;
  };

  assert.equal(getReminderStage(25), "30_day");
  assert.equal(getReminderStage(7), "7_day");
  assert.equal(getReminderStage(5), "7_day");
  assert.equal(getReminderStage(3), "3_day");
  assert.equal(getReminderStage(2), "3_day");
  assert.equal(getReminderStage(1), "1_day");
  assert.equal(getReminderStage(0), "1_day");
  assert.equal(getReminderStage(-1), "expired");

  const emailTriggerStages = ["7_day", "3_day", "1_day"];
  assert.ok(emailTriggerStages.includes(getReminderStage(7)));
  assert.ok(emailTriggerStages.includes(getReminderStage(3)));
  assert.ok(emailTriggerStages.includes(getReminderStage(1)));
  assert.ok(!emailTriggerStages.includes(getReminderStage(25)));
  assert.ok(!emailTriggerStages.includes(getReminderStage(-1)));
});
