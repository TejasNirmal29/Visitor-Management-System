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

// For an immediate plan change that also changes the billing interval, compare
// the plans' daily gross rates over the unused portion of the current cycle.
// The source cycle duration comes from Razorpay's actual period boundaries;
// the target plan uses its standard monthly/yearly cycle length.
export const calculateIntervalAwareProratedGrossAmount = ({
  currentGrossAmount,
  targetGrossAmount,
  remainingSeconds,
  currentPeriodSeconds,
  targetInterval,
  currency,
}) => {
  const scale = currencyScale(currency);
  const currentAmount = Number(currentGrossAmount);
  const targetAmount = Number(targetGrossAmount);
  const unusedSeconds = Number(remainingSeconds);
  const sourceCycleSeconds = Number(currentPeriodSeconds);
  const targetCycleSeconds = (targetInterval === "year" ? 365 : 30) * 24 * 60 * 60;
  if (
    !Number.isFinite(currentAmount) || currentAmount < 0 ||
    !Number.isFinite(targetAmount) || targetAmount < 0 ||
    !Number.isFinite(unusedSeconds) || unusedSeconds < 0 ||
    !Number.isFinite(sourceCycleSeconds) || sourceCycleSeconds <= 0 ||
    !Number.isFinite(targetCycleSeconds) ||
    !["month", "year"].includes(targetInterval)
  ) {
    throw new RangeError("Plan-change period and amounts must be valid finite values.");
  }
  const billableSeconds = Math.min(unusedSeconds, sourceCycleSeconds);
  const dailyDifference = targetAmount / targetCycleSeconds - currentAmount / sourceCycleSeconds;
  return Math.max(0, Math.round(dailyDifference * billableSeconds * scale));
};

export const calculateUpgradeProration = ({ sourceGrossAmount, targetGrossAmount, remainingFraction, currency, isTrial = false }) => {
  return calculateProratedGrossAmount({
    // Trial time on the source plan is free. Use isTrial only when a flow
    // intentionally charges one full target interval; otherwise pass the
    // remaining-time fraction for the free-trial window.
    currentGrossAmount: isTrial ? 0 : sourceGrossAmount,
    targetGrossAmount,
    remainingFraction: isTrial ? 1 : remainingFraction,
    currency,
  });
};

export const isAuthenticatedTrialAuthorization = ({
  status,
  currentStart,
  currentEnd,
  hasPaidProrationForCurrentPeriod,
  trialDays,
  planType,
}) => {
  if (status !== "authenticated" || currentStart || currentEnd || hasPaidProrationForCurrentPeriod) {
    return false;
  }
  if (trialDays != null && Number(trialDays) === 0 && planType && String(planType).toLowerCase() !== "basic") {
    return false;
  }
  return true;
};

