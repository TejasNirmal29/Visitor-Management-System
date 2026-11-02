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

const requestRazorpay = async (path, { method = "GET", body, operation = method } = {}) => {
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
    logSafeError("razorpay_subscription_request_failed", error, {
      operation,
    });
    throw new ApiError(502, "Could not connect to Razorpay. Please try again.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    result = null;
  }
  if (!response.ok) {
    const providerMessage = String(result?.error?.description ?? "")
      .trim()
      .slice(0, 180);
    const providerCode = String(result?.error?.code ?? "")
      .trim()
      .slice(0, 40);
    const providerReason = String(result?.error?.reason ?? "").trim().slice(0, 40);
    const providerStep = String(result?.error?.step ?? "").trim().slice(0, 40);
    const apiEndpoint = path
      .split("?")[0]
      .replace(/\/(?:sub|pay|order|plan)_[A-Za-z0-9]+/g, "/:id")
      .slice(0, 100);
    const providerError = new ApiError(
      response.status >= 400 && response.status < 500 ? 422 : 502,
      providerMessage || "Razorpay could not process the subscription request.",
    );
    providerError.isRazorpayRejection = true;
    providerError.providerStatus = response.status;
    providerError.providerCode = providerCode;
    logSafeError(
      "razorpay_subscription_api_rejected",
      Object.assign(new Error(providerMessage), { code: providerCode }),
      {
        operation,
        statusCode: response.status,
        providerCode,
        providerReason,
        providerStep,
        providerDescription: providerMessage,
        apiEndpoint,
      },
    );
    throw providerError;
  }
  return result;
};

export const createRazorpaySubscription = async ({
  planId,
  quantity,
  trialDays,
  signupId,
  startAtEpoch,
  notes = {},
  billingInterval,
  upfrontAmount,
  upfrontDescription = "One-time upfront charge",
  currency = "INR",
  expiresInSeconds = 24 * 60 * 60,
}) => {
  const now = Math.floor(Date.now() / 1000);
  const checkoutLifetime = Math.max(60, Math.min(Number(expiresInSeconds) || 24 * 60 * 60, 24 * 60 * 60));
  // Razorpay subscriptions are bounded by total_count; 100 years is the
  // provider's maximum supported duration.
  const totalCount = billingInterval === "year" ? 100 : 1200;
  const startAt = Number.isInteger(Number(startAtEpoch)) && Number(startAtEpoch) > now
    ? Number(startAtEpoch)
    : Number(trialDays) > 0 ? now + Number(trialDays) * 24 * 60 * 60 : undefined;
  const subscription = await requestRazorpay("/subscriptions", {
    method: "POST",
    body: {
      plan_id: planId,
      quantity,
      total_count: totalCount,
      customer_notify: true,
      expire_by: now + checkoutLifetime,
      ...(startAt ? { start_at: startAt } : {}),
      ...(Number.isSafeInteger(Number(upfrontAmount)) && Number(upfrontAmount) > 0
        ? { addons: [{ item: { name: upfrontDescription, amount: Number(upfrontAmount), currency } }] }
        : {}),
      notes: {
        ...(signupId ? { visitmi_signup_id: signupId } : {}),
        ...notes,
      },
    },
  });

  if (
    typeof subscription?.id !== "string" ||
    !subscription.id.startsWith("sub_")
  ) {
    throw new ApiError(
      502,
      "Razorpay returned an invalid subscription response.",
    );
  }
  return subscription;
};

export const fetchRazorpaySubscription = (subscriptionId) =>
  requestRazorpay(`/subscriptions/${encodeURIComponent(subscriptionId)}`);

export const updateRazorpaySubscription = (subscriptionId, {
  planId,
  scheduleChangeAt = "now",
  customerNotify = true,
}) => {
  if (typeof subscriptionId !== "string" || !/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) {
    throw new ApiError(400, "Invalid Razorpay subscription reference.");
  }
  if (typeof planId !== "string" || !/^plan_[A-Za-z0-9]+$/.test(planId)) {
    throw new ApiError(400, "Invalid Razorpay plan reference.");
  }
  if (!["now", "cycle_end"].includes(scheduleChangeAt)) {
    throw new ApiError(400, "Subscription changes must be scheduled now or at cycle end.");
  }
  return requestRazorpay(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "PATCH",
    body: {
      plan_id: planId,
      schedule_change_at: scheduleChangeAt,
      customer_notify: Boolean(customerNotify),
    },
  });
};

export const fetchRazorpayScheduledSubscriptionChanges = (subscriptionId) =>
  requestRazorpay(`/subscriptions/${encodeURIComponent(subscriptionId)}/retrieve_scheduled_changes`);

export const cancelRazorpayScheduledSubscriptionChanges = (subscriptionId) => {
  if (typeof subscriptionId !== "string" || !/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) {
    throw new ApiError(400, "Invalid Razorpay subscription reference.");
  }
  return requestRazorpay(`/subscriptions/${encodeURIComponent(subscriptionId)}/cancel_scheduled_changes`, {
    method: "POST",
  });
};

export const fetchRazorpayPayment = (paymentId) =>
  requestRazorpay(`/payments/${encodeURIComponent(paymentId)}`);

export const fetchRazorpayInvoice = (invoiceId) =>
  requestRazorpay(`/invoices/${encodeURIComponent(invoiceId)}`);

export const fetchRazorpayOrder = (orderId) =>
  requestRazorpay(`/orders/${encodeURIComponent(orderId)}`);

export const listRazorpayOrderPayments = (orderId) =>
  requestRazorpay(`/orders/${encodeURIComponent(orderId)}/payments`);

export const refundRazorpayPayment = (paymentId, amount) =>
  requestRazorpay(`/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: "POST",
    body: amount ? { amount } : {},
  });

export const createRazorpayOrder = ({ amount, currency = "INR", receipt, notes = {} }) =>
  requestRazorpay("/orders", {
    method: "POST",
    body: {
      amount,
      currency,
      receipt,
      notes,
    },
  });

export const fetchRazorpayPaymentCard = (paymentId) =>
  requestRazorpay(`/payments/${encodeURIComponent(paymentId)}/card`);

export const listRazorpaySubscriptionInvoices = (subscriptionId) =>
  requestRazorpay(`/invoices?subscription_id=${encodeURIComponent(subscriptionId)}&count=100`);

export const cancelRazorpaySubscription = (
  subscriptionId,
  { atCycleEnd = true, operation = "cancel_subscription" } = {},
) => requestRazorpay(`/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
  method: "POST",
  operation,
  body: { cancel_at_cycle_end: Boolean(atCycleEnd) },
});

export const getRazorpayKeyId = () => credentials().keyId;

export const verifySubscriptionCheckoutSignature = ({
  paymentId,
  subscriptionId,
  signature,
}) => {
  const { keySecret } = credentials();
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${paymentId}|${subscriptionId}`)
    .digest();
  let received;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
};

export const verifyOrderCheckoutSignature = ({ orderId, paymentId, signature }) => {
  const { keySecret } = credentials();
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest();
  let received;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
};

export const verifyRazorpayWebhookSignature = (rawBody, signature) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret)
    throw new ApiError(503, "Razorpay webhook secret is not configured.");
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest();
  let received;
  try {
    received = Buffer.from(signature ?? "", "hex");
  } catch {
    return false;
  }
  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
};
