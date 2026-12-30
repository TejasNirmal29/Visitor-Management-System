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
    "013_branches_and_gates.sql",
    "014_branch_subscription_limits.sql",
    "015_usual_gate_assignments.sql",
    "016_notification_inbox.sql",
    "017_organization_plan_alerts.sql",
    "018_plan_catalog_billing.sql",
    "019_custom_plan_types.sql",
    "020_gate_deletion_audit.sql",
    "021_single_branch_membership.sql",
    "022_device_sessions.sql",
    "023_razorpay_plan_catalog.sql",
    "024_saas_subscription_checkout.sql",
    "025_razorpay_subscription_lifecycle.sql",
    "026_subscription_renewal_checkout.sql",
    "027_flat_monthly_plan_tiers.sql",
    "028_enterprise_quote_requests.sql",
    "029_organization_subscription_start.sql",
    "030_upgrade_proration_references.sql",
    "031_annual_standard_plan_pricing.sql",
    "032_razorpay_currency_plan_mapping.sql",
    "033_plan_currency_mappings.sql",
    "034_scheduled_plan_change_cancellation.sql",
    "035_subscription_email_outbox.sql",
    "036_subscription_gst_pricing.sql",
    "037_enterprise_upgrade_offers.sql",
    "038_feedback_submissions.sql",
    "039_basic_annual_no_trial.sql",
    "040_restore_basic_trial_access_after_cancelled_upgrade.sql",
    "041_enterprise_offers.sql",
    "042_checkin_form_config_and_documents.sql",
    "043_employee_assets.sql",
    "044_employee_asset_lifecycle.sql",
    "045_mfa_and_session_audit_actions.sql",
    "046_id_document_other_name.sql",
    "047_canonical_seven_plans_and_uniqueness.sql",
    "048_all_plans_thirty_day_trial.sql",
    "049_multi_branch_memberships.sql",
    "050_account_recovery_contacts.sql",
    "051_annual_plans_5_percent_discount.sql",
    "052_checkin_disclaimer_config.sql",
    "053_compliance_documents.sql",
    "054_custom_id_types.sql",
    "055_visitor_categories.sql",
    "056_audit_trail_expansion.sql",
    "057_checkin_host_and_purpose_rules.sql",
    "058_platform_terms_consent.sql",
    "059_secure_account_recovery.sql",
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
  // Fresh installs apply migration 011 after the baseline schema, so audit
  // enum values belong to that migration rather than the baseline SQL file.
  for (const action of ["add_organization_admin", "update_organization_admin", "delete_organization_admin"]) {
    assert.match(adminAudit, new RegExp(`ADD VALUE IF NOT EXISTS '${action}'`));
  }
  assert.ok(init.indexOf("organizationAdminAuditMigrationSql") >= 0,
    "fresh initialization must apply the migration that adds organization-admin audit actions");
});

test("PostgreSQL verification derives all ledger assertions from one canonical migration ID list", async () => {
  const workflow = await fs.readFile(new URL("../../.github/workflows/verify.yml", import.meta.url), "utf8");
  const listMatch = workflow.match(/EXPECTED_MIGRATIONS=\(([\s\S]*?)\n\s*\)/);
  assert.ok(listMatch, "verify workflow must declare its canonical expected migration IDs");
  const expectedIds = listMatch[1].match(/[A-Za-z0-9][A-Za-z0-9-]*-v1/g) ?? [];
  assert.equal(expectedIds.length, 61, "the baseline and tracked migration ledger through 061 must be verified");
  assert.equal(new Set(expectedIds).size, expectedIds.length, "expected migration IDs must be unique");
  assert.match(workflow, /expected_migration_count="\$\{#EXPECTED_MIGRATIONS\[@\]\}"/,
    "expected ledger count must be derived from the canonical list");
  assert.match(workflow, /WHERE id = ANY\(ARRAY\[\$expected_migration_ids_sql\]\)/,
    "applied migration assertion must use the canonical IDs");
  assert.match(workflow, /test "\$ledger_entries" = "\$expected_migration_count"/,
    "total ledger assertion must use the derived count");
  for (const id of ["010-totp-login-challenges-v1", "011-organization-admin-audit-actions-v1", "012-checkin-idempotency-v1", "024-saas-subscription-checkout-v1", "025-razorpay-subscription-lifecycle-v1", "026-subscription-renewal-checkout-v1", "027-flat-monthly-plan-tiers-v1", "028-enterprise-quote-requests-v1", "029-organization-subscription-start-v1", "030-upgrade-proration-references-v1", "031-annual-standard-plan-pricing-v1", "032-razorpay-currency-plan-mapping-v1", "033-plan-currency-mappings-v1", "034-scheduled-plan-change-cancellation-v1", "035-subscription-email-outbox-v1", "036-subscription-gst-pricing-v1", "037-enterprise-upgrade-offers-v1", "038-feedback-submissions-v1", "039-basic-annual-no-trial-v1", "040-restore-basic-trial-after-cancelled-upgrade-v1", "041-enterprise-offers-v1", "042-checkin-form-config-and-documents-v1", "043-employee-assets-v1", "044-employee-asset-lifecycle-v1", "045-mfa-and-session-audit-actions-v1", "046-id-document-other-name-v1", "047-canonical-seven-plans-and-uniqueness-v1", "048-all-plans-thirty-day-trial-v1", "049-multi-branch-memberships-v1", "050-account-recovery-contacts-v1", "051-annual-plans-5-percent-discount-v1", "052-checkin-disclaimer-config-v1", "053-compliance-documents-v1", "054-custom-id-types-v1", "055-visitor-categories-v1", "056-audit-trail-expansion-v1", "057-checkin-host-and-purpose-rules-v1", "058-platform-terms-consent-v1", "059-secure-account-recovery-v1", "061-subscription-renewal-restoration-v1"]) {
    assert.ok(expectedIds.includes(id), `${id} must be covered by the fresh database migration check`);
  }
});
