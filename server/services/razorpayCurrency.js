import ApiError from "../utils/ApiError.js";

export const SUPPORTED_RAZORPAY_CURRENCIES = Object.freeze([
  "INR",
  "EUR",
  "USD",
  "JPY",
  "GBP",
]);

export const normalizeRazorpayCurrency = (value) => {
  const currency = typeof value === "string" ? value.trim().toUpperCase() : "";
  return SUPPORTED_RAZORPAY_CURRENCIES.includes(currency) ? currency : "USD";
};

export const toRazorpaySubunits = (amount, currency) => {
  const normalizedCurrency = normalizeRazorpayCurrency(currency);
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) {
    throw new ApiError(400, "Plan price must be a positive amount.");
  }

  const multiplier = normalizedCurrency === "JPY" ? 1 : 100;
  const scaled = value * multiplier;
  const subunits = Math.round(scaled);
  const minimumSubunits = normalizedCurrency === "JPY" ? 1 : 100;
  if (!Number.isSafeInteger(subunits) || subunits < minimumSubunits || subunits > 4_294_967_295) {
    throw new ApiError(400, "Plan price is outside Razorpay’s supported amount range.");
  }
  if (Math.abs(scaled - subunits) > 0.000001) {
    throw new ApiError(
      400,
      normalizedCurrency === "JPY"
        ? "JPY plan prices must be whole yen amounts."
        : "Plan price can have at most two decimal places.",
    );
  }
  return subunits;
};
