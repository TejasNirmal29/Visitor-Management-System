import { normalizeRazorpayCurrency } from "./razorpayCurrency.js";

export const INDIA_GST_RATE_BPS = 1800;

const currencyScale = (currency) => normalizeRazorpayCurrency(currency) === "JPY" ? 1 : 100;

export const normalizeTaxCountry = (country) => {
  const normalized = String(country ?? "").trim().toUpperCase();
  if (["IN", "INDIA", "IND"].includes(normalized)) return "IN";
  return /^[A-Z]{2}$/.test(normalized) ? normalized : /^[A-Z0-9][A-Z0-9 .-]{0,15}$/.test(normalized) ? normalized : "UNKNOWN";
};

export const calculateSubscriptionTax = ({ baseAmount, currency, country }) => {
  const scale = currencyScale(currency);
  const baseMinor = Math.round(Number(baseAmount) * scale);
  if (!Number.isSafeInteger(baseMinor) || baseMinor <= 0) {
    throw new RangeError("Subscription base amount must be a positive currency amount.");
  }
  const jurisdiction = normalizeTaxCountry(country);
  const taxRateBps = jurisdiction === "IN" ? INDIA_GST_RATE_BPS : 0;
  const taxMinor = Math.round((baseMinor * taxRateBps) / 10_000);
  return {
    taxableAmount: baseMinor / scale,
    taxRateBps,
    taxAmount: taxMinor / scale,
    grossAmount: (baseMinor + taxMinor) / scale,
    taxJurisdiction: jurisdiction,
  };
};

export const calculateProratedGrossAmount = ({ currentGrossAmount, targetGrossAmount, remainingFraction, currency }) => {
  const scale = currencyScale(currency);
  const amountMinor = Math.round((Number(targetGrossAmount) - Number(currentGrossAmount)) *
    Math.max(0, Math.min(1, Number(remainingFraction))) * scale);
  return Math.max(0, amountMinor);
};

export const calculateUpgradeProration = ({ sourceGrossAmount, targetGrossAmount, remainingFraction, currency, isTrial = false }) => {
  if (isTrial) return 0;
  return calculateProratedGrossAmount({
    currentGrossAmount: sourceGrossAmount,
    targetGrossAmount,
    remainingFraction,
    currency,
  });
};

