import ApiError from "../utils/ApiError.js";
import { logSafeError } from "../utils/safeLogger.js";
import { normalizeRazorpayCurrency, toRazorpaySubunits } from "./razorpayCurrency.js";

const RAZORPAY_PLANS_URL = "https://api.razorpay.com/v1/plans";

export const createRazorpayPlan = async ({ name, type, price, billing_interval, description, currency = "INR" }) => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new ApiError(503, "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server.");
  }

  if (!["month", "year"].includes(billing_interval)) {
    throw new ApiError(400, "Billing interval must be monthly or yearly for Razorpay.");
  }

  const normalizedCurrency = normalizeRazorpayCurrency(currency);
  const amount = toRazorpaySubunits(price, normalizedCurrency);
  const payload = {
    period: billing_interval === "year" ? "yearly" : "monthly",
    interval: 1,
    item: {
      name: String(name).trim(),
      amount,
      currency: normalizedCurrency,
      ...(description ? { description: String(description).trim().slice(0, 255) } : {}),
    },
    notes: {
      platform_plan_type: String(type).trim().toLowerCase().slice(0, 50),
    },
  };

  let response;
  try {
    response = await fetch(RAZORPAY_PLANS_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    logSafeError("razorpay_plan_request_failed", error, { operation: "create_plan" });
    throw new ApiError(502, "Could not connect to Razorpay to create the billing plan. Please try again.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    result = null;
  }

  if (!response.ok || typeof result?.id !== "string" || !result.id.startsWith("plan_")) {
    const descriptionFromProvider = String(result?.error?.description || result?.message || "").trim().slice(0, 240);
    logSafeError("razorpay_plan_creation_rejected", new Error(`HTTP ${response.status}: ${descriptionFromProvider || "invalid provider response"}`), { operation: "create_plan" });
    throw new ApiError(502, descriptionFromProvider
      ? `Razorpay could not create the billing plan: ${descriptionFromProvider}`
      : "Razorpay could not create the billing plan. Check the server keys and plan price, then try again.");
  }

  return result;
};

export const createOrReuseRazorpayPlan = async (planDetails) => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new ApiError(503, "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server.");
  }
  if (!["month", "year"].includes(planDetails.billing_interval)) {
    throw new ApiError(400, "Billing interval must be monthly or yearly for Razorpay.");
  }
  const currency = normalizeRazorpayCurrency(planDetails.currency ?? "INR");
  const expectedAmount = toRazorpaySubunits(planDetails.price, currency);
  const expectedPeriod = planDetails.billing_interval === "year" ? "yearly" : "monthly";
  const auth = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
  const existingPlans = [];

  try {
    for (let skip = 0; skip < 500; skip += 100) {
      const response = await fetch(`${RAZORPAY_PLANS_URL}?count=100&skip=${skip}`, {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(12_000),
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result?.items)) {
        throw new Error("Razorpay plan catalog could not be read");
      }
      existingPlans.push(...result.items);
      if (result.items.length < 100) break;
    }
  } catch (error) {
    logSafeError("razorpay_plan_catalog_lookup_failed", error, { operation: "reuse_plan" });
    throw new ApiError(502, "Could not check existing Razorpay billing plans. Please try again.");
  }

  const reusable = existingPlans.find((candidate) =>
    Number(candidate?.item?.amount) === expectedAmount &&
    candidate?.item?.currency === currency &&
    candidate?.period === expectedPeriod &&
    Number(candidate?.interval ?? 1) === 1 &&
    typeof candidate?.id === "string" && candidate.id.startsWith("plan_"),
  );
  return reusable ?? createRazorpayPlan({ ...planDetails, currency });
};

export const fetchRazorpayPlan = async (planId) => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) throw new ApiError(503, "Razorpay is not configured on the server.");
  let response;
  try {
    response = await fetch(`${RAZORPAY_PLANS_URL}/${encodeURIComponent(planId)}`, {
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    logSafeError("razorpay_plan_lookup_failed", error, { operation: "fetch_plan" });
    throw new ApiError(502, "Could not connect to Razorpay to check the existing plan.");
  }
  let result;
  try { result = await response.json(); } catch { result = null; }
  if (!response.ok || result?.id !== planId) {
    const providerMessage = String(result?.error?.description ?? "").trim().slice(0, 180);
    throw new ApiError(400, providerMessage || "That Razorpay plan ID was not found in the configured Razorpay account.");
  }
  return result;
};
