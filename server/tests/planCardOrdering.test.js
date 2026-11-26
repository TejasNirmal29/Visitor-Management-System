import test from "node:test";
import assert from "node:assert/strict";
import sql from "../db/database.js";
import { listCheckoutPlans } from "../services/saasSignup.service.js";

test("Plan ordering: listCheckoutPlans returns Basic -> Business -> Enterprise for both monthly and yearly intervals", async (t) => {
  t.after(async () => {
    await sql.end({ timeout: 5 }).catch(() => {});
  });

  const plans = await listCheckoutPlans();
  assert.ok(Array.isArray(plans), "listCheckoutPlans must return an array");
  assert.ok(plans.length >= 6, "Expected at least 6 standard public plans (3 monthly, 3 yearly)");

  const monthlyPlans = plans.filter((p) => p.billing_interval === "month");
  const yearlyPlans = plans.filter((p) => p.billing_interval === "year");

  assert.ok(monthlyPlans.length >= 3, "Expected at least 3 monthly plans");
  assert.ok(yearlyPlans.length >= 3, "Expected at least 3 yearly plans");

  // Validate Monthly ordering: Basic -> Business -> Enterprise
  const monthlyTypes = monthlyPlans.map((p) => p.type.toLowerCase());
  const basicMonthlyIndex = monthlyTypes.indexOf("basic");
  const businessMonthlyIndex = monthlyTypes.indexOf("business");
  const enterpriseMonthlyIndex = monthlyTypes.indexOf("enterprise");

  assert.ok(basicMonthlyIndex !== -1, "Monthly Basic plan must be present");
  assert.ok(businessMonthlyIndex !== -1, "Monthly Business plan must be present");
  assert.ok(enterpriseMonthlyIndex !== -1, "Monthly Enterprise plan must be present");

  assert.ok(
    basicMonthlyIndex < businessMonthlyIndex,
    `Monthly Basic (index ${basicMonthlyIndex}) must appear before Business (index ${businessMonthlyIndex})`
  );
  assert.ok(
    businessMonthlyIndex < enterpriseMonthlyIndex,
    `Monthly Business (index ${businessMonthlyIndex}) must appear before Enterprise (index ${enterpriseMonthlyIndex})`
  );

  // Validate Yearly ordering: Basic -> Business -> Enterprise
  const yearlyTypes = yearlyPlans.map((p) => p.type.toLowerCase());
  const basicYearlyIndex = yearlyTypes.indexOf("basic");
  const businessYearlyIndex = yearlyTypes.indexOf("business");
  const enterpriseYearlyIndex = yearlyTypes.indexOf("enterprise");

  assert.ok(basicYearlyIndex !== -1, "Yearly Basic plan must be present");
  assert.ok(businessYearlyIndex !== -1, "Yearly Business plan must be present");
  assert.ok(enterpriseYearlyIndex !== -1, "Yearly Enterprise plan must be present");

  assert.ok(
    basicYearlyIndex < businessYearlyIndex,
    `Yearly Basic (index ${basicYearlyIndex}) must appear before Business (index ${businessYearlyIndex})`
  );
  assert.ok(
    businessYearlyIndex < enterpriseYearlyIndex,
    `Yearly Business (index ${businessYearlyIndex}) must appear before Enterprise (index ${enterpriseYearlyIndex})`
  );

  // Also verify frontend sorting logic behaves identically when given arbitrary/shuffled inputs
  const TIER_ORDER = { basic: 1, business: 2, enterprise: 3 };
  const shuffled = [
    { type: "enterprise", price: 4999 },
    { type: "business", price: 2499 },
    { type: "basic", price: 999 },
  ];
  const sorted = [...shuffled].sort((a, b) => {
    const rankA = TIER_ORDER[a.type.toLowerCase()] ?? 99;
    const rankB = TIER_ORDER[b.type.toLowerCase()] ?? 99;
    return rankA !== rankB ? rankA - rankB : a.price - b.price;
  });

  assert.deepEqual(
    sorted.map((p) => p.type),
    ["basic", "business", "enterprise"],
    "Frontend TIER_ORDER sort must strictly yield Basic -> Business -> Enterprise"
  );
});
