import crypto from "node:crypto";
import ApiError from "../utils/ApiError.js";
import { logSafeError } from "../utils/safeLogger.js";

const API_BASE = "https://api.razorpay.com/v1";

const credentials = () => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new ApiError(503, "Razorpay is not configured on the server.");
  }
  return { keyId, keySecret };
};

const requestRazorpay = async (path, { method = "GET", body } = {}) => {
  const { keyId, keySecret } = credentials();
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    logSafeError("razorpay_subscription_request_failed", error, { operation: method });
    throw new ApiError(502, "Could not connect to Razorpay. Please try again.");
  }

  let result;
  try { result = await response.json(); } catch { result = null; }
  if (!response.ok) {
    const providerMessage = String(result?.error?.description ?? "").trim().slice(0, 180);
    logSafeError("razorpay_subscription_api_rejected", new Error(`HTTP ${response.status}: ${providerMessage}`), { operation: method });
    throw new ApiError(502, providerMessage || "Razorpay could not process the subscription request.");
  }
  return result;
};

export const createRazorpaySubscription = async ({ planId, quantity, trialDays, signupId, billingInterval }) => {
  const now = Math.floor(Date.now() / 1000);
  // Razorpay subscriptions are bounded by total_count; 100 years is the
  // provider's maximum supported duration.
  const totalCount = billingInterval === "year" ? 100 : 1200;
  const startAt = Number(trialDays) > 0 ? now + Number(trialDays) * 24 * 60 * 60 : undefined;
  const subscription = await requestRazorpay("/subscriptions", {
    method: "POST",
    body: {
      plan_id: planId,
      quantity,
      total_count: totalCount,
      customer_notify: true,
      expire_by: now + 24 * 60 * 60,
      ...(startAt ? { start_at: startAt } : {}),
      notes: { visitmi_signup_id: signupId },
    },
  });

  if (typeof subscription?.id !== "string" || !subscription.id.startsWith("sub_")) {
    throw new ApiError(502, "Razorpay returned an invalid subscription response.");
  }
  return subscription;
};

export const fetchRazorpaySubscription = (subscriptionId) =>
  requestRazorpay(`/subscriptions/${encodeURIComponent(subscriptionId)}`);

export const getRazorpayKeyId = () => credentials().keyId;

export const verifySubscriptionCheckoutSignature = ({ paymentId, subscriptionId, signature }) => {
  const { keySecret } = credentials();
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${paymentId}|${subscriptionId}`)
    .digest();
  let received;
  try { received = Buffer.from(signature, "hex"); } catch { return false; }
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
};

export const verifyRazorpayWebhookSignature = (rawBody, signature) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) throw new ApiError(503, "Razorpay webhook secret is not configured.");
  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest();
  let received;
  try { received = Buffer.from(signature ?? "", "hex"); } catch { return false; }
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
};
