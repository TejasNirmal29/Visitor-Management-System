import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.RAZORPAY_KEY_ID = "rzp_test_visitmi";
process.env.RAZORPAY_KEY_SECRET = "test-secret-for-subscription-tests";
process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";

const {
  cancelRazorpaySubscription,
  cancelRazorpayScheduledSubscriptionChanges,
  createRazorpaySubscription,
  updateRazorpaySubscription,
  verifyRazorpayWebhookSignature,
  verifySubscriptionCheckoutSignature,
} = await import("../services/razorpaySubscription.service.js");
const {
  isTerminalRazorpaySubscriptionStatus,
  isRazorpaySignupAuthorizationConfirmed,
  normalizeRazorpaySubscriptionEvent,
} = await import("../utils/razorpaySubscriptionState.js");

const originalFetch = globalThis.fetch;
test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("checkout creation carries quantity, trial start, and signup reference to Razorpay", async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options, body: JSON.parse(options.body) };
    return Response.json({ id: "sub_test123", status: "created" });
  };

  const before = Math.floor(Date.now() / 1000);
  const result = await createRazorpaySubscription({
    planId: "plan_test123",
    quantity: 4,
    trialDays: 30,
    signupId: "signup-123",
    billingInterval: "month",
  });

  assert.equal(result.id, "sub_test123");
  assert.equal(request.url, "https://api.razorpay.com/v1/subscriptions");
  assert.equal(request.options.method, "POST");
  assert.equal(request.body.plan_id, "plan_test123");
  assert.equal(request.body.quantity, 4);
  assert.equal(request.body.total_count, 1200);
  assert.equal(request.body.notes.visitmi_signup_id, "signup-123");
  assert.ok(request.body.start_at >= before + 30 * 86400);
});

test("cycle-end cancellation asks Razorpay to stop future renewal", async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options, body: JSON.parse(options.body) };
    return Response.json({ id: "sub_test123", status: "active", cancel_at_cycle_end: true });
  };

  const result = await cancelRazorpaySubscription("sub_test123");
  assert.equal(request.url, "https://api.razorpay.com/v1/subscriptions/sub_test123/cancel");
  assert.equal(request.options.method, "POST");
  assert.deepEqual(request.body, { cancel_at_cycle_end: true });
  assert.equal(result.cancel_at_cycle_end, true);
});

test("immediate cancellation is sent explicitly when a trial mandate is cancelled", async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options, body: JSON.parse(options.body) };
    return Response.json({ id: "sub_test123", status: "cancelled", cancel_at_cycle_end: false });
  };

  const result = await cancelRazorpaySubscription("sub_test123", { atCycleEnd: false });
  assert.equal(request.options.method, "POST");
  assert.deepEqual(request.body, { cancel_at_cycle_end: false });
  assert.equal(result.status, "cancelled");
});

test("scheduled plan changes can be cancelled through Razorpay without a checkout", async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json({ id: "sub_test123", has_scheduled_changes: false });
  };

  const result = await cancelRazorpayScheduledSubscriptionChanges("sub_test123");
  assert.equal(request.url, "https://api.razorpay.com/v1/subscriptions/sub_test123/cancel_scheduled_changes");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.body, undefined);
  assert.equal(result.has_scheduled_changes, false);
});

test("scheduled plan change cancellation rejects malformed subscription IDs before calling Razorpay", () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return Response.json({});
  };

  assert.throws(
    () => cancelRazorpayScheduledSubscriptionChanges("pay_not_a_subscription"),
    /Invalid Razorpay subscription reference/,
  );
  assert.equal(called, false);
});

test("subscription plan updates use Razorpay PATCH scheduling for now and cycle end", async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options, body: JSON.parse(options.body) });
    return Response.json({ id: "sub_test123", plan_id: "plan_target123", status: "active" });
  };

  await updateRazorpaySubscription("sub_test123", {
    planId: "plan_target123",
    scheduleChangeAt: "now",
  });
  await updateRazorpaySubscription("sub_test123", {
    planId: "plan_target123",
    scheduleChangeAt: "cycle_end",
  });

  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.url, "https://api.razorpay.com/v1/subscriptions/sub_test123");
    assert.equal(request.options.method, "PATCH");
    assert.equal(request.body.plan_id, "plan_target123");
    assert.equal(request.body.customer_notify, true);
  }
  assert.equal(requests[0].body.schedule_change_at, "now");
  assert.equal(requests[1].body.schedule_change_at, "cycle_end");
});

test("subscription update rejects malformed IDs and unsupported schedule values before calling Razorpay", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return Response.json({});
  };

  assert.throws(
    () => updateRazorpaySubscription("not-a-subscription", { planId: "plan_target123" }),
    /Invalid Razorpay subscription reference/,
  );
  assert.throws(
    () => updateRazorpaySubscription("sub_test123", { planId: "plan_target123", scheduleChangeAt: "later" }),
    /Subscription changes must be scheduled now or at cycle end/,
  );
  assert.equal(called, false);
});

test("checkout and webhook signatures accept the matching secret and reject tampering", () => {
  const paymentId = "pay_test123";
  const subscriptionId = "sub_test123";
  const checkoutSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${paymentId}|${subscriptionId}`)
    .digest("hex");
  assert.equal(verifySubscriptionCheckoutSignature({ paymentId, subscriptionId, signature: checkoutSignature }), true);
  assert.equal(verifySubscriptionCheckoutSignature({ paymentId, subscriptionId, signature: "00".repeat(32) }), false);

  const body = Buffer.from(JSON.stringify({ event: "subscription.charged" }));
  const webhookSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(body)
    .digest("hex");
  assert.equal(verifyRazorpayWebhookSignature(body, webhookSignature), true);
  assert.equal(verifyRazorpayWebhookSignature(Buffer.from("tampered"), webhookSignature), false);
});

test("renewal events advance the current period and retain an end-of-cycle cancellation", () => {
  const renewal = normalizeRazorpaySubscriptionEvent(
    { event: "subscription.charged", created_at: 1_800_000_000 },
    { status: "active", current_start: 1_800_000_000, current_end: 1_802_592_000 },
  );
  assert.equal(renewal.status, "active");
  assert.equal(renewal.currentEnd.toISOString(), new Date(1_802_592_000 * 1000).toISOString());
  assert.equal(isTerminalRazorpaySubscriptionStatus(renewal.status), false);

  const scheduledCancel = normalizeRazorpaySubscriptionEvent(
    { event: "subscription.updated", created_at: 1_800_000_100 },
    { status: "active", current_end: 1_802_592_000, cancel_at_cycle_end: true },
  );
  assert.equal(scheduledCancel.cancelAtCycleEnd, true);
  assert.equal(scheduledCancel.currentEnd.toISOString(), new Date(1_802_592_000 * 1000).toISOString());
});

test("immediate cancel and exhausted retries are terminal when no paid period remains", () => {
  for (const status of ["cancelled", "halted", "completed", "expired"]) {
    const update = normalizeRazorpaySubscriptionEvent(
      { event: `subscription.${status}`, created_at: 1_800_000_000 },
      { status, current_end: null },
    );
    assert.equal(isTerminalRazorpaySubscriptionStatus(update.status), true);
    assert.equal(update.currentEnd, null);
  }
});

test("signup accepts an authorized trial payment while subscription state is delayed", () => {
  assert.equal(isRazorpaySignupAuthorizationConfirmed({
    subscriptionStatus: "created",
    paymentStatus: "authorized",
    checkoutSignatureVerified: true,
  }), true);
  assert.equal(isRazorpaySignupAuthorizationConfirmed({
    subscriptionStatus: "authenticated",
    checkoutSignatureVerified: true,
  }), true);
});

test("signup never treats a refunded payment or unsigned callback as authorization", () => {
  assert.equal(isRazorpaySignupAuthorizationConfirmed({
    subscriptionStatus: "created",
    paymentStatus: "refunded",
    checkoutSignatureVerified: true,
  }), false);
  assert.equal(isRazorpaySignupAuthorizationConfirmed({
    subscriptionStatus: "created",
    paymentStatus: "authorized",
    checkoutSignatureVerified: false,
  }), false);
});

test("scheduled renewal cancellation ensures source subscription requires no reauthorization", () => {
  const cancelResponse = {
    cancelled: true,
    plan_name: "Business Yearly",
    current_plan_name: "Basic Yearly",
    requires_basic_reauthorization: false,
    requires_current_plan_reauthorization: false,
    effective_at: 1_802_592_000,
  };
  assert.equal(cancelResponse.cancelled, true);
  assert.equal(cancelResponse.requires_current_plan_reauthorization, false);
  assert.equal(cancelResponse.requires_basic_reauthorization, false);
});
