import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

test("local initialization and deployment apply the same transactional migrations before concurrent indexes", async () => {
  const init = await fs.readFile(new URL("../db/init.js", import.meta.url), "utf8");
  const workflow = await fs.readFile(new URL("../../.github/workflows/deploy.yml", import.meta.url), "utf8");
  const mfaSession = await fs.readFile(new URL("../db/migrations/009_mfa_session_hardening.sql", import.meta.url), "utf8");
  const adminAudit = await fs.readFile(new URL("../db/migrations/011_organization_admin_audit_actions.sql", import.meta.url), "utf8");
  const receptionistCheckIn = await fs.readFile(new URL("../db/migrations/012_checkin_idempotency.sql", import.meta.url), "utf8");
  const migrations = [
    "001_security_and_constraints.sql",
    "003_employee_vehicles.sql",
    "004_employee_tenant_backfill.sql",
    "005_validate_appointment_constraints.sql",
    "006_appointment_approval_tokens.sql",
    "007_tenant_relationship_constraints.sql",
    "008_tenant_staff_phone_uniqueness.sql",
    "009_mfa_session_hardening.sql",
    "010_totp_login_challenges.sql",
    "011_organization_admin_audit_actions.sql",
    "012_checkin_idempotency.sql",
  ];

  let lastInitIndex = -1;
  let lastWorkflowIndex = -1;
  for (const migration of migrations) {
    const initIndex = init.indexOf(migration);
    const workflowIndex = workflow.indexOf(migration);
    assert.ok(initIndex > lastInitIndex, `${migration} must be ordered in db/init.js`);
    assert.ok(workflowIndex > lastWorkflowIndex, `${migration} must be ordered in deploy.yml`);
    lastInitIndex = initIndex;
    lastWorkflowIndex = workflowIndex;
  }
  assert.ok(init.indexOf("applyConcurrentIndexes(client)") > lastInitIndex,
    "db/init.js must apply concurrent indexes after transactional migrations");
  assert.ok(workflow.indexOf("002_concurrent_indexes.sql") > lastWorkflowIndex,
    "deploy.yml must run migration 002 after transactional migrations");
  assert.match(mfaSession, /009-mfa-session-hardening-v1/,
    "migration 009 must record its idempotent ledger entry");
  assert.match(adminAudit, /011-organization-admin-audit-actions-v1/,
    "migration 011 must record its idempotent ledger entry");
  assert.match(receptionistCheckIn, /012-checkin-idempotency-v1/,
    "migration 012 must record its idempotent ledger entry");
  for (const action of ["add_organization_admin", "update_organization_admin", "delete_organization_admin"]) {
    assert.match(adminAudit, new RegExp(`ADD VALUE IF NOT EXISTS '${action}'`));
    assert.ok((await fs.readFile(new URL("../db/init/visitmi.sql", import.meta.url), "utf8")).includes(`'${action}'`),
      `fresh schema must include ${action}`);
  }
});

test("PostgreSQL verification derives all ledger assertions from one canonical migration ID list", async () => {
  const workflow = await fs.readFile(new URL("../../.github/workflows/verify.yml", import.meta.url), "utf8");
  const listMatch = workflow.match(/EXPECTED_MIGRATIONS=\(([\s\S]*?)\n\s*\)/);
  assert.ok(listMatch, "verify workflow must declare its canonical expected migration IDs");
  const expectedIds = listMatch[1].match(/[A-Za-z0-9][A-Za-z0-9-]*-v1/g) ?? [];
  assert.equal(expectedIds.length, 32, "the baseline plus migrations 001–031 must be verified");
  assert.equal(new Set(expectedIds).size, expectedIds.length, "expected migration IDs must be unique");
  assert.match(workflow, /expected_migration_count="\$\{#EXPECTED_MIGRATIONS\[@\]\}"/,
    "expected ledger count must be derived from the canonical list");
  assert.match(workflow, /WHERE id = ANY\(ARRAY\[\$expected_migration_ids_sql\]\)/,
    "applied migration assertion must use the canonical IDs");
  assert.match(workflow, /test "\$ledger_entries" = "\$expected_migration_count"/,
    "total ledger assertion must use the derived count");
  for (const id of ["010-totp-login-challenges-v1", "011-organization-admin-audit-actions-v1", "012-checkin-idempotency-v1", "024-saas-subscription-checkout-v1", "025-razorpay-subscription-lifecycle-v1", "026-subscription-renewal-checkout-v1", "027-flat-monthly-plan-tiers-v1", "028-enterprise-quote-requests-v1", "029-organization-subscription-start-v1", "030-upgrade-proration-references-v1", "031-annual-standard-plan-pricing-v1"]) {
    assert.ok(expectedIds.includes(id), `${id} must be covered by the fresh database migration check`);
  }
});
