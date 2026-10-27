import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.RAZORPAY_KEY_ID = "rzp_test_visitmi";
process.env.RAZORPAY_KEY_SECRET = "test-secret-for-subscription-tests";
process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";

const {
  cancelRazorpaySubscription,
  createRazorpaySubscription,
  verifyRazorpayWebhookSignature,
  verifySubscriptionCheckoutSignature,
} = await import("../services/razorpaySubscription.service.js");
const {
  isTerminalRazorpaySubscriptionStatus,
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
