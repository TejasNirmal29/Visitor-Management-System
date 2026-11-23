import test from 'node:test';
import assert from 'node:assert/strict';

// Mirroring the pure business logic in getQuotaViolations from QuotaViolationBanner
function getQuotaViolations(org) {
  if (!org) return [];
  const violations = [];

  // 1. Branches limit check
  const branchesUsed = org.usage?.branches?.used ?? org.total_branches ?? 0;
  const branchesLimit = org.usage?.branches?.limit ?? org.no_of_branches ?? null;
  if (branchesLimit != null && branchesLimit > 0 && branchesUsed > branchesLimit) {
    violations.push({
      resource: "branches",
      singularLabel: "branch",
      pluralLabel: "branches",
      current: branchesUsed,
      limit: branchesLimit,
      excess: branchesUsed - branchesLimit,
    });
  }

  // 2. Users / Staff limit check
  const usersUsed = org.usage?.users?.used ?? org.total_users ?? 0;
  const usersLimit = org.usage?.users?.limit ?? org.no_of_users ?? null;
  if (usersLimit != null && usersLimit > 0 && usersUsed > usersLimit) {
    violations.push({
      resource: "staff",
      singularLabel: "staff account",
      pluralLabel: "staff",
      current: usersUsed,
      limit: usersLimit,
      excess: usersUsed - usersLimit,
    });
  }

  // 3. Admins limit check
  const adminsUsed = org.usage?.admins?.used ?? org.total_admins ?? 0;
  const adminsLimit = org.usage?.admins?.limit ?? org.no_of_admins ?? null;
  if (adminsLimit != null && adminsLimit > 0 && adminsUsed > adminsLimit) {
    violations.push({
      resource: "admins",
      singularLabel: "admin",
      pluralLabel: "admins",
      current: adminsUsed,
      limit: adminsLimit,
      excess: adminsUsed - adminsLimit,
    });
  }

  // 4. Monthly Visitors limit check
  const visitorsUsed = org.usage?.visitors?.used ?? org.total_visitors ?? 0;
  const visitorsLimit = org.usage?.visitors?.limit ?? org.no_of_visitors ?? null;
  if (visitorsLimit != null && visitorsLimit > 0 && visitorsUsed > visitorsLimit) {
    violations.push({
      resource: "visitors",
      singularLabel: "visitor/month",
      pluralLabel: "visitors/month",
      current: visitorsUsed,
      limit: visitorsLimit,
      excess: visitorsUsed - visitorsLimit,
    });
  }

  return violations;
}

function generateSummaryMessage(org, violations) {
  const currentParts = violations.map(
    (v) => `${v.current.toLocaleString()} ${v.current === 1 ? v.singularLabel : v.pluralLabel}`
  );
  const limitParts = violations.map(
    (v) => `${v.limit.toLocaleString()} ${v.limit === 1 ? v.singularLabel : v.pluralLabel}`
  );
  const currentStr = currentParts.join(", ");
  const limitStr = limitParts.join(", ");
  const planName = org?.plan_name ? `${org.plan_name} ` : "";

  return `Your current usage (${currentStr}) exceeds your ${planName}plan allowance (${limitStr}). Upgrade your plan or deactivate unused resources to restore full account flexibility.`;
}

test('Quota Violation Detection: Multiple violations on downgrade to Basic', () => {
  const downgradedOrg = {
    name: "Acme Corp",
    plan_name: "Basic",
    no_of_branches: 1,
    no_of_users: 10,
    no_of_admins: 2,
    total_branches: 4,
    total_users: 35,
    total_admins: 2,
    total_visitors: 120,
    no_of_visitors: 500,
  };

  const violations = getQuotaViolations(downgradedOrg);
  assert.equal(violations.length, 2);

  const branchViolation = violations.find((v) => v.resource === "branches");
  assert.ok(branchViolation);
  assert.equal(branchViolation.current, 4);
  assert.equal(branchViolation.limit, 1);
  assert.equal(branchViolation.excess, 3);

  const staffViolation = violations.find((v) => v.resource === "staff");
  assert.ok(staffViolation);
  assert.equal(staffViolation.current, 35);
  assert.equal(staffViolation.limit, 10);
  assert.equal(staffViolation.excess, 25);

  const message = generateSummaryMessage(downgradedOrg, violations);
  assert.equal(
    message,
    "Your current usage (4 branches, 35 staff) exceeds your Basic plan allowance (1 branch, 10 staff). Upgrade your plan or deactivate unused resources to restore full account flexibility."
  );
});

test('Quota Violation Detection: No violations when within plan limits', () => {
  const healthyOrg = {
    name: "Tech Solutions",
    plan_name: "Business",
    no_of_branches: 5,
    no_of_users: 50,
    no_of_admins: 5,
    total_branches: 2,
    total_users: 25,
    total_admins: 2,
    total_visitors: 450,
    no_of_visitors: 2000,
  };

  const violations = getQuotaViolations(healthyOrg);
  assert.equal(violations.length, 0);
});

test('Quota Violation Detection: Unlimited limits (null) never trigger violations', () => {
  const enterpriseOrg = {
    name: "Global Enterprise",
    plan_name: "Enterprise",
    no_of_branches: null,
    no_of_users: null,
    no_of_admins: null,
    total_branches: 100,
    total_users: 5000,
    total_admins: 50,
    total_visitors: 100000,
    no_of_visitors: null,
  };

  const violations = getQuotaViolations(enterpriseOrg);
  assert.equal(violations.length, 0);
});
