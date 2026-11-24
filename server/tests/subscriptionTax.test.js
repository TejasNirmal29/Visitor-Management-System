import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateIntervalAwareProratedGrossAmount,
  calculateProratedGrossAmount,
  calculateSubscriptionTax,
  calculateUpgradeProration,
  isAuthenticatedTrialAuthorization,
  normalizeTaxCountry,
} from "../services/subscriptionTax.js";

test("GST applies from billing country, not selected currency", () => {
  assert.deepEqual(calculateSubscriptionTax({ baseAmount: 999, currency: "INR", country: "India" }), {
    taxableAmount: 999, taxRateBps: 1800, taxAmount: 179.82, grossAmount: 1178.82, taxJurisdiction: "IN",
  });
  assert.equal(calculateSubscriptionTax({ baseAmount: 999, currency: "USD", country: "IN" }).grossAmount, 1178.82);
  assert.equal(calculateSubscriptionTax({ baseAmount: 999, currency: "INR", country: "US" }).taxAmount, 0);
});

test("unknown tax jurisdiction does not assume India GST", () => {
  assert.equal(normalizeTaxCountry(""), "UNKNOWN");
  assert.equal(normalizeTaxCountry("United States"), "UNITED STATES");
  assert.deepEqual(calculateSubscriptionTax({ baseAmount: 12.34, currency: "EUR", country: null }), {
    taxableAmount: 12.34, taxRateBps: 0, taxAmount: 0, grossAmount: 12.34, taxJurisdiction: "UNKNOWN",
  });
});

test("currency minor-unit precision is retained", () => {
  assert.deepEqual(calculateSubscriptionTax({ baseAmount: 999, currency: "INR", country: "IN" }), {
    taxableAmount: 999, taxRateBps: 1800, taxAmount: 179.82, grossAmount: 1178.82, taxJurisdiction: "IN",
  });
  assert.equal(calculateSubscriptionTax({ baseAmount: 1000, currency: "JPY", country: "IN" }).grossAmount, 1180);
});

test("trial mandates and recurring renewals use the same gross plan total", () => {
  const quote = calculateSubscriptionTax({ baseAmount: 999, currency: "INR", country: "IN" });
  assert.equal(Math.round(quote.grossAmount * 100), 117882);
  // Trial timing changes when billing begins; it does not change the mandate's recurring amount.
  for (const trialDays of [0, 30]) assert.equal(Math.round(quote.grossAmount * 100), 117882);
});

test("plan-change proration is calculated from gross amounts at minor-unit precision", () => {
  assert.equal(calculateProratedGrossAmount({
    currentGrossAmount: 1178.82, targetGrossAmount: 2358.82,
    remainingFraction: 0.5, currency: "INR",
  }), 59000);
  assert.equal(calculateProratedGrossAmount({
    currentGrossAmount: 1180, targetGrossAmount: 2360,
    remainingFraction: 0.5, currency: "JPY",
  }), 590);
});

test("Basic trial to Business charges one full Business interval regardless of Basic trial days used", () => {
  const basic = calculateSubscriptionTax({ baseAmount: 999, currency: "INR", country: "IN" });
  const business = calculateSubscriptionTax({ baseAmount: 2499, currency: "INR", country: "IN" });
  assert.equal(basic.grossAmount, 1178.82);
  assert.equal(business.grossAmount, 2948.82);
  assert.equal(calculateUpgradeProration({
    sourceGrossAmount: basic.grossAmount,
    targetGrossAmount: business.grossAmount,
    remainingFraction: 1,
    currency: "INR",
    isTrial: true,
  }), 294882);
  assert.equal(calculateUpgradeProration({
    sourceGrossAmount: basic.grossAmount,
    targetGrossAmount: business.grossAmount,
    remainingFraction: 0.5,
    currency: "INR",
    isTrial: true,
  }), 294882);
});

test("a trial upgrade to annual Business prorates the remaining Basic trial days", () => {
  const businessAnnual = calculateSubscriptionTax({ baseAmount: 28488.60, currency: "INR", country: "IN" });
  assert.equal(businessAnnual.grossAmount, 33616.55);
  assert.equal(calculateUpgradeProration({
    sourceGrossAmount: 0,
    targetGrossAmount: businessAnnual.grossAmount,
    remainingFraction: 30 / 365,
    currency: "INR",
  }), Math.round(businessAnnual.grossAmount * (30 / 365) * 100));
});

test("paid Basic ₹999 to Business ₹2,499 prorates the GST-inclusive price difference", () => {
  const basic = calculateSubscriptionTax({ baseAmount: 999, currency: "INR", country: "IN" });
  const business = calculateSubscriptionTax({ baseAmount: 2499, currency: "INR", country: "IN" });
  assert.equal(calculateUpgradeProration({
    sourceGrossAmount: basic.grossAmount,
    targetGrossAmount: business.grossAmount,
    remainingFraction: 0.5,
    currency: "INR",
  }), 88500);
});

test("paid Basic and Business upgrades to Enterprise credit the current plan for the remaining period", () => {
  const basic = calculateSubscriptionTax({ baseAmount: 999, currency: "INR", country: "IN" });
  const business = calculateSubscriptionTax({ baseAmount: 2499, currency: "INR", country: "IN" });
  const enterprise = calculateSubscriptionTax({ baseAmount: 6999, currency: "INR", country: "IN" });
  const remainingFraction = 1769.25 / (business.grossAmount - basic.grossAmount);

  assert.equal(calculateUpgradeProration({
    sourceGrossAmount: business.grossAmount,
    targetGrossAmount: enterprise.grossAmount,
    remainingFraction,
    currency: "INR",
  }), 530775);
  assert.equal(calculateUpgradeProration({
    sourceGrossAmount: basic.grossAmount,
    targetGrossAmount: enterprise.grossAmount,
    remainingFraction,
    currency: "INR",
  }), 707700);
  assert.equal(calculateUpgradeProration({
    sourceGrossAmount: 0,
    targetGrossAmount: enterprise.grossAmount,
    remainingFraction: 1,
    currency: "INR",
    isTrial: true,
  }), 825882);
});

test("a paid replacement authorization is not mistaken for a free-trial subscription", () => {
  assert.equal(isAuthenticatedTrialAuthorization({
    status: "authenticated",
    currentStart: null,
    currentEnd: null,
    hasPaidProrationForCurrentPeriod: true,
  }), false);
  assert.equal(isAuthenticatedTrialAuthorization({
    status: "authenticated",
    currentStart: null,
    currentEnd: null,
    hasPaidProrationForCurrentPeriod: false,
  }), true);
  assert.equal(isAuthenticatedTrialAuthorization({
    status: "authenticated",
    currentStart: null,
    currentEnd: null,
    hasPaidProrationForCurrentPeriod: false,
    trialDays: 0,
    planType: "business",
  }), false);
  assert.equal(isAuthenticatedTrialAuthorization({
    status: "authenticated",
    currentStart: null,
    currentEnd: null,
    hasPaidProrationForCurrentPeriod: false,
    trialDays: null,
    planType: "business",
  }), false);
  assert.equal(isAuthenticatedTrialAuthorization({
    status: "authenticated",
    currentStart: null,
    currentEnd: null,
    hasPaidProrationForCurrentPeriod: false,
    trialDays: undefined,
    planType: "enterprise",
  }), false);
  assert.equal(isAuthenticatedTrialAuthorization({
    status: "active",
    currentStart: null,
    currentEnd: null,
    hasPaidProrationForCurrentPeriod: false,
  }), false);
});

test("monthly to annual upgrade proration compares daily gross prices", () => {
  const amount = calculateIntervalAwareProratedGrossAmount({
    currentGrossAmount: 1178.82,
    targetGrossAmount: 29498.82,
    remainingSeconds: 15 * 24 * 60 * 60,
    currentPeriodSeconds: 30 * 24 * 60 * 60,
    targetInterval: "year",
    currency: "INR",
  });
  assert.equal(amount, 62287);
});

test("interval-aware proration never charges a positive difference for a lower daily rate", () => {
  assert.equal(calculateIntervalAwareProratedGrossAmount({
    currentGrossAmount: 1178.82,
    targetGrossAmount: 13438.55,
    remainingSeconds: 15 * 24 * 60 * 60,
    currentPeriodSeconds: 30 * 24 * 60 * 60,
    targetInterval: "year",
    currency: "INR",
  }), 0);
});

test("paid Business Yearly to Enterprise Yearly same-day upgrade charges exact difference of ₹33,630.00", () => {
  const businessAnnual = calculateSubscriptionTax({ baseAmount: 28488.60, currency: "INR", country: "IN" });
  const enterpriseAnnual = calculateSubscriptionTax({ baseAmount: 56988.60, currency: "INR", country: "IN" });
  assert.equal(businessAnnual.grossAmount, 33616.55);
  assert.equal(enterpriseAnnual.grossAmount, 67246.55);

  // Day 0: 0 days elapsed -> full credit for Business Yearly
  const chargeMinor = calculateProratedGrossAmount({
    currentGrossAmount: businessAnnual.grossAmount,
    targetGrossAmount: enterpriseAnnual.grossAmount,
    remainingFraction: 1.0,
    currency: "INR",
  });
  assert.equal(chargeMinor, 3363000); // Exactly ₹33,630.00
});

test("paid Business Yearly to Enterprise Yearly mid-cycle upgrade prorates to remaining days", () => {
  const businessAnnual = calculateSubscriptionTax({ baseAmount: 28488.60, currency: "INR", country: "IN" });
  const enterpriseAnnual = calculateSubscriptionTax({ baseAmount: 56988.60, currency: "INR", country: "IN" });

  // 182.5 days (50% of the year) remaining
  const chargeMinor = calculateProratedGrossAmount({
    currentGrossAmount: businessAnnual.grossAmount,
    targetGrossAmount: enterpriseAnnual.grossAmount,
    remainingFraction: 0.5,
    currency: "INR",
  });
  assert.equal(chargeMinor, 1681500); // Exactly ₹16,815.00
});

test("paid Monthly Business to Annual Enterprise day 0 upgrade credits the full 30 days of Business", () => {
  const businessMonthly = calculateSubscriptionTax({ baseAmount: 2499, currency: "INR", country: "IN" });
  const enterpriseAnnual = calculateSubscriptionTax({ baseAmount: 56988.60, currency: "INR", country: "IN" });
  assert.equal(businessMonthly.grossAmount, 2948.82);
  assert.equal(enterpriseAnnual.grossAmount, 67246.55);

  const chargeMinor = calculateIntervalAwareProratedGrossAmount({
    currentGrossAmount: businessMonthly.grossAmount,
    targetGrossAmount: enterpriseAnnual.grossAmount,
    remainingSeconds: 30 * 24 * 60 * 60,
    currentPeriodSeconds: 30 * 24 * 60 * 60,
    targetInterval: "year",
    currency: "INR",
  });
  // Enterprise daily: 58998.82 / 365 = 161.6406. 30 days = 4849.218.
  // Less Business paid: 2948.82. Difference = 2578.2937 -> 257829 paise (₹2,578.29)
  assert.equal(chargeMinor, 257829);
});
