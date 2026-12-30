import fs from "node:fs";
import path from "path";
import dotenv from "dotenv";
import { Pool } from "pg";
import { applyConcurrentIndexes } from "./migrations/applyConcurrentIndexes.js";
import { logSafeError } from "../utils/safeLogger.js";

dotenv.config({
  path: process.env.NODE_ENV === "production" ? "./.env.production" : "./.env",
  override: process.env.NODE_ENV !== "test",
});

const getConnectionString = (user, password, database) => {
  const host = process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost";
  const port = process.env.POSTGRES_PORT || process.env.DB_PORT || "5432";
  if (!host || !port || !database || !user || !password) {
    throw new Error(
      "Database connection environment variables are not fully defined.",
    );
  }

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
};

const migrationUser = process.env.DB_MIGRATION_USER;
const migrationPassword = process.env.DB_MIGRATION_PASSWORD;
const appUser = process.env.DB_USER;
const databaseName = process.env.POSTGRES_DB || process.env.DB_NAME;
if (!migrationUser || !migrationPassword || !appUser || !databaseName) {
  throw new Error("DB_MIGRATION_USER, DB_MIGRATION_PASSWORD, DB_USER, and DB_NAME are required for database initialization.");
}
if (migrationUser === appUser) {
  throw new Error("Database initialization requires a dedicated runtime application role separate from DB_MIGRATION_USER.");
}
const connectionString = getConnectionString(migrationUser, migrationPassword, databaseName);
const pool = new Pool({ connectionString });

const configuredSchemaFile = process.env.VISITMI_SCHEMA_FILE;
if (configuredSchemaFile && process.env.NODE_ENV !== "test") {
  throw new Error("VISITMI_SCHEMA_FILE overrides are permitted only in NODE_ENV=test.");
}
const schemaFilePath = path.resolve(configuredSchemaFile || "db/init/visitmi.sql");
const migrationFilePath = path.resolve("db/init/visitmi_migration.sql");
const securityMigrationFilePath = path.resolve("db/migrations/001_security_and_constraints.sql");
const employeeVehiclesMigrationFilePath = path.resolve("db/migrations/003_employee_vehicles.sql");
const employeeTenantMigrationFilePath = path.resolve("db/migrations/004_employee_tenant_backfill.sql");
const appointmentValidationMigrationFilePath = path.resolve("db/migrations/005_validate_appointment_constraints.sql");
const approvalTokensMigrationFilePath = path.resolve("db/migrations/006_appointment_approval_tokens.sql");
const tenantRelationshipsMigrationFilePath = path.resolve("db/migrations/007_tenant_relationship_constraints.sql");
const staffPhoneMigrationFilePath = path.resolve("db/migrations/008_tenant_staff_phone_uniqueness.sql");
const mfaSessionMigrationFilePath = path.resolve("db/migrations/009_mfa_session_hardening.sql");
const totpLoginChallengesMigrationFilePath = path.resolve("db/migrations/010_totp_login_challenges.sql");
const organizationAdminAuditMigrationFilePath = path.resolve("db/migrations/011_organization_admin_audit_actions.sql");
const receptionistCheckInMigrationFilePath = path.resolve("db/migrations/012_checkin_idempotency.sql");
const branchesAndGatesMigrationFilePath = path.resolve("db/migrations/013_branches_and_gates.sql");
const branchSubscriptionLimitsMigrationFilePath = path.resolve("db/migrations/014_branch_subscription_limits.sql");
const usualGateAssignmentsMigrationFilePath = path.resolve("db/migrations/015_usual_gate_assignments.sql");
const notificationInboxMigrationFilePath = path.resolve("db/migrations/016_notification_inbox.sql");
const organizationPlanAlertsMigrationFilePath = path.resolve("db/migrations/017_organization_plan_alerts.sql");
const planCatalogMigrationFilePath = path.resolve("db/migrations/018_plan_catalog_billing.sql");
const customPlanTypesMigrationFilePath = path.resolve("db/migrations/019_custom_plan_types.sql");
const gateDeleteMigrationFilePath = path.resolve("db/migrations/020_gate_deletion_audit.sql");
const singleBranchMembershipMigrationFilePath = path.resolve("db/migrations/021_single_branch_membership.sql");
const deviceSessionsMigrationFilePath = path.resolve("db/migrations/022_device_sessions.sql");
const razorpayPlanCatalogMigrationFilePath = path.resolve("db/migrations/023_razorpay_plan_catalog.sql");
const saasSubscriptionCheckoutMigrationFilePath = path.resolve("db/migrations/024_saas_subscription_checkout.sql");
const razorpaySubscriptionLifecycleMigrationFilePath = path.resolve("db/migrations/025_razorpay_subscription_lifecycle.sql");
const subscriptionRenewalCheckoutMigrationFilePath = path.resolve("db/migrations/026_subscription_renewal_checkout.sql");
const flatMonthlyPlanTiersMigrationFilePath = path.resolve("db/migrations/027_flat_monthly_plan_tiers.sql");
const enterpriseQuoteRequestsMigrationFilePath = path.resolve("db/migrations/028_enterprise_quote_requests.sql");
const organizationSubscriptionStartMigrationFilePath = path.resolve("db/migrations/029_organization_subscription_start.sql");
const upgradeProrationReferencesMigrationFilePath = path.resolve("db/migrations/030_upgrade_proration_references.sql");
const annualStandardPlanPricingMigrationFilePath = path.resolve("db/migrations/031_annual_standard_plan_pricing.sql");
const razorpayCurrencyPlanMappingMigrationFilePath = path.resolve("db/migrations/032_razorpay_currency_plan_mapping.sql");
const planCurrencyMappingsMigrationFilePath = path.resolve("db/migrations/033_plan_currency_mappings.sql");
const scheduledPlanChangeCancellationMigrationFilePath = path.resolve("db/migrations/034_scheduled_plan_change_cancellation.sql");
const subscriptionEmailOutboxMigrationFilePath = path.resolve("db/migrations/035_subscription_email_outbox.sql");
const subscriptionGstPricingMigrationFilePath = path.resolve("db/migrations/036_subscription_gst_pricing.sql");
const enterpriseUpgradeOffersMigrationFilePath = path.resolve("db/migrations/037_enterprise_upgrade_offers.sql");
const feedbackSubmissionsMigrationFilePath = path.resolve("db/migrations/038_feedback_submissions.sql");
const basicAnnualNoTrialMigrationFilePath = path.resolve("db/migrations/039_basic_annual_no_trial.sql");
const restoreBasicTrialAccessAfterCancelledUpgradeMigrationFilePath = path.resolve("db/migrations/040_restore_basic_trial_access_after_cancelled_upgrade.sql");
const enterpriseOffersMigrationFilePath = path.resolve("db/migrations/041_enterprise_offers.sql");
const checkinFormConfigMigrationFilePath = path.resolve("db/migrations/042_checkin_form_config_and_documents.sql");
const employeeAssetsMigrationFilePath = path.resolve("db/migrations/043_employee_assets.sql");
const employeeAssetLifecycleMigrationFilePath = path.resolve("db/migrations/044_employee_asset_lifecycle.sql");
const mfaAndSessionAuditMigrationFilePath = path.resolve("db/migrations/045_mfa_and_session_audit_actions.sql");
const idDocumentOtherNameMigrationFilePath = path.resolve("db/migrations/046_id_document_other_name.sql");
const canonicalSevenPlansMigrationFilePath = path.resolve("db/migrations/047_canonical_seven_plans_and_uniqueness.sql");
const allPlansThirtyDayTrialMigrationFilePath = path.resolve("db/migrations/048_all_plans_thirty_day_trial.sql");
const multiBranchMembershipsMigrationFilePath = path.resolve("db/migrations/049_multi_branch_memberships.sql");
const accountRecoveryContactsMigrationFilePath = path.resolve("db/migrations/050_account_recovery_contacts.sql");
const annualPlans5PercentDiscountMigrationFilePath = path.resolve("db/migrations/051_annual_plans_5_percent_discount.sql");
const checkinDisclaimerConfigMigrationFilePath = path.resolve("db/migrations/052_checkin_disclaimer_config.sql");
const complianceDocumentsMigrationFilePath = path.resolve("db/migrations/053_compliance_documents.sql");
const customIdTypesMigrationFilePath = path.resolve("db/migrations/054_custom_id_types.sql");
const visitorCategoriesMigrationFilePath = path.resolve("db/migrations/055_visitor_categories.sql");
const auditTrailExpansionMigrationFilePath = path.resolve("db/migrations/056_audit_trail_expansion.sql");
const checkinHostAndPurposeMigrationFilePath = path.resolve("db/migrations/057_checkin_host_and_purpose_rules.sql");
const platformTermsConsentMigrationFilePath = path.resolve("db/migrations/058_platform_terms_consent.sql");
const secureAccountRecoveryMigrationFilePath = path.resolve("db/migrations/059_secure_account_recovery.sql");
const visitorBlacklistMigrationFilePath = path.resolve("db/migrations/060_visitor_blacklist.sql");
const subscriptionRenewalRestorationMigrationFilePath = path.resolve("db/migrations/061_subscription_renewal_restoration.sql");
const schemaSql = fs.readFileSync(schemaFilePath, "utf8");
const migrationSql = fs.readFileSync(migrationFilePath, "utf8");
const securityMigrationSql = fs.readFileSync(securityMigrationFilePath, "utf8");
const employeeVehiclesMigrationSql = fs.readFileSync(employeeVehiclesMigrationFilePath, "utf8");
const employeeTenantMigrationSql = fs.readFileSync(employeeTenantMigrationFilePath, "utf8");
const appointmentValidationMigrationSql = fs.readFileSync(appointmentValidationMigrationFilePath, "utf8");
const approvalTokensMigrationSql = fs.readFileSync(approvalTokensMigrationFilePath, "utf8");
const tenantRelationshipsMigrationSql = fs.readFileSync(tenantRelationshipsMigrationFilePath, "utf8");
const staffPhoneMigrationSql = fs.readFileSync(staffPhoneMigrationFilePath, "utf8");
const mfaSessionMigrationSql = fs.readFileSync(mfaSessionMigrationFilePath, "utf8");
const totpLoginChallengesMigrationSql = fs.readFileSync(totpLoginChallengesMigrationFilePath, "utf8");
const organizationAdminAuditMigrationSql = fs.readFileSync(organizationAdminAuditMigrationFilePath, "utf8");
const receptionistCheckInMigrationSql = fs.readFileSync(receptionistCheckInMigrationFilePath, "utf8");
const branchesAndGatesMigrationSql = fs.readFileSync(branchesAndGatesMigrationFilePath, "utf8");
const branchSubscriptionLimitsMigrationSql = fs.readFileSync(branchSubscriptionLimitsMigrationFilePath, "utf8");
const usualGateAssignmentsMigrationSql = fs.readFileSync(usualGateAssignmentsMigrationFilePath, "utf8");
const notificationInboxMigrationSql = fs.readFileSync(notificationInboxMigrationFilePath, "utf8");
const organizationPlanAlertsMigrationSql = fs.readFileSync(organizationPlanAlertsMigrationFilePath, "utf8");
const planCatalogMigrationSql = fs.readFileSync(planCatalogMigrationFilePath, "utf8");
const customPlanTypesMigrationSql = fs.readFileSync(customPlanTypesMigrationFilePath, "utf8");
const gateDeleteMigrationSql = fs.readFileSync(gateDeleteMigrationFilePath, "utf8");
const singleBranchMembershipMigrationSql = fs.readFileSync(singleBranchMembershipMigrationFilePath, "utf8");
const deviceSessionsMigrationSql = fs.readFileSync(deviceSessionsMigrationFilePath, "utf8");
const razorpayPlanCatalogMigrationSql = fs.readFileSync(razorpayPlanCatalogMigrationFilePath, "utf8");
const saasSubscriptionCheckoutMigrationSql = fs.readFileSync(saasSubscriptionCheckoutMigrationFilePath, "utf8");
const razorpaySubscriptionLifecycleMigrationSql = fs.readFileSync(razorpaySubscriptionLifecycleMigrationFilePath, "utf8");
const subscriptionRenewalCheckoutMigrationSql = fs.readFileSync(subscriptionRenewalCheckoutMigrationFilePath, "utf8");
const flatMonthlyPlanTiersMigrationSql = fs.readFileSync(flatMonthlyPlanTiersMigrationFilePath, "utf8");
const enterpriseQuoteRequestsMigrationSql = fs.readFileSync(enterpriseQuoteRequestsMigrationFilePath, "utf8");
const organizationSubscriptionStartMigrationSql = fs.readFileSync(organizationSubscriptionStartMigrationFilePath, "utf8");
const upgradeProrationReferencesMigrationSql = fs.readFileSync(upgradeProrationReferencesMigrationFilePath, "utf8");
const annualStandardPlanPricingMigrationSql = fs.readFileSync(annualStandardPlanPricingMigrationFilePath, "utf8");
const razorpayCurrencyPlanMappingMigrationSql = fs.readFileSync(razorpayCurrencyPlanMappingMigrationFilePath, "utf8");
const planCurrencyMappingsMigrationSql = fs.readFileSync(planCurrencyMappingsMigrationFilePath, "utf8");
const scheduledPlanChangeCancellationMigrationSql = fs.readFileSync(scheduledPlanChangeCancellationMigrationFilePath, "utf8");
const subscriptionEmailOutboxMigrationSql = fs.readFileSync(subscriptionEmailOutboxMigrationFilePath, "utf8");
const subscriptionGstPricingMigrationSql = fs.readFileSync(subscriptionGstPricingMigrationFilePath, "utf8");
const enterpriseUpgradeOffersMigrationSql = fs.readFileSync(enterpriseUpgradeOffersMigrationFilePath, "utf8");
const feedbackSubmissionsMigrationSql = fs.readFileSync(feedbackSubmissionsMigrationFilePath, "utf8");
const basicAnnualNoTrialMigrationSql = fs.readFileSync(basicAnnualNoTrialMigrationFilePath, "utf8");
const restoreBasicTrialAccessAfterCancelledUpgradeMigrationSql = fs.readFileSync(restoreBasicTrialAccessAfterCancelledUpgradeMigrationFilePath, "utf8");
const enterpriseOffersMigrationSql = fs.readFileSync(enterpriseOffersMigrationFilePath, "utf8");
const checkinFormConfigMigrationSql = fs.readFileSync(checkinFormConfigMigrationFilePath, "utf8");
const employeeAssetsMigrationSql = fs.readFileSync(employeeAssetsMigrationFilePath, "utf8");
const employeeAssetLifecycleMigrationSql = fs.readFileSync(employeeAssetLifecycleMigrationFilePath, "utf8");
const mfaAndSessionAuditMigrationSql = fs.readFileSync(mfaAndSessionAuditMigrationFilePath, "utf8");
const idDocumentOtherNameMigrationSql = fs.readFileSync(idDocumentOtherNameMigrationFilePath, "utf8");
const canonicalSevenPlansMigrationSql = fs.readFileSync(canonicalSevenPlansMigrationFilePath, "utf8");
const allPlansThirtyDayTrialMigrationSql = fs.readFileSync(allPlansThirtyDayTrialMigrationFilePath, "utf8");
const multiBranchMembershipsMigrationSql = fs.readFileSync(multiBranchMembershipsMigrationFilePath, "utf8");
const accountRecoveryContactsMigrationSql = fs.readFileSync(accountRecoveryContactsMigrationFilePath, "utf8");
const annualPlans5PercentDiscountMigrationSql = fs.readFileSync(annualPlans5PercentDiscountMigrationFilePath, "utf8");
const checkinDisclaimerConfigMigrationSql = fs.readFileSync(checkinDisclaimerConfigMigrationFilePath, "utf8");
const complianceDocumentsMigrationSql = fs.readFileSync(complianceDocumentsMigrationFilePath, "utf8");
const customIdTypesMigrationSql = fs.readFileSync(customIdTypesMigrationFilePath, "utf8");
const visitorCategoriesMigrationSql = fs.readFileSync(visitorCategoriesMigrationFilePath, "utf8");
const auditTrailExpansionMigrationSql = fs.readFileSync(auditTrailExpansionMigrationFilePath, "utf8");
const checkinHostAndPurposeMigrationSql = fs.readFileSync(checkinHostAndPurposeMigrationFilePath, "utf8");
const platformTermsConsentMigrationSql = fs.readFileSync(platformTermsConsentMigrationFilePath, "utf8");
const secureAccountRecoveryMigrationSql = fs.readFileSync(secureAccountRecoveryMigrationFilePath, "utf8");
const visitorBlacklistMigrationSql = fs.readFileSync(visitorBlacklistMigrationFilePath, "utf8");
const subscriptionRenewalRestorationMigrationSql = fs.readFileSync(subscriptionRenewalRestorationMigrationFilePath, "utf8");

const run = async () => {
  let client;
  try {
    client = await pool.connect();
    const [identity] = (await client.query(`
      SELECT
        NOT r.rolsuper AND NOT r.rolcreatedb AND NOT r.rolcreaterole AND NOT r.rolbypassrls
          AND has_schema_privilege(current_user, 'public', 'CREATE')
          AND (SELECT count(*) = 3 FROM pg_roles
               WHERE rolname = ANY(ARRAY['visitmi_app', 'visitmi_audit_owner', 'visitmi_audit_maintenance'])
                 AND NOT rolcanlogin)
          AND CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'visitmi_audit_owner' AND NOT rolcanlogin)
                   THEN pg_has_role(current_user, 'visitmi_audit_owner', 'MEMBER')
                        AND has_schema_privilege('visitmi_audit_owner', 'public', 'CREATE') ELSE false END
          AND NOT EXISTS (
            SELECT 1
            FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'S', 'v', 'm', 'f')
              AND NOT pg_has_role(current_user, c.relowner, 'MEMBER')
          ) AS migration_ready,
        EXISTS (
          SELECT 1 FROM pg_roles app
          WHERE app.rolname = $1 AND app.rolcanlogin
            AND NOT app.rolsuper AND NOT app.rolcreatedb
            AND NOT app.rolcreaterole AND NOT app.rolbypassrls
            AND CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'visitmi_app' AND NOT rolcanlogin)
                     THEN pg_has_role(app.rolname, 'visitmi_app', 'MEMBER') ELSE false END
        ) AS app_ready
      FROM pg_roles r
      WHERE r.rolname = current_user
    `, [appUser])).rows;
    if (!identity?.migration_ready) {
      throw new Error("Migration login must be unprivileged, own existing public relations, have CREATE on public, and be a member of visitmi_audit_owner; capability roles must be pre-provisioned.");
    }
    if (!identity.app_ready) {
      throw new Error("Runtime DB_USER must be a non-superuser LOGIN member of visitmi_app; provision that membership separately.");
    }

    const schemaState = await client.query(`SELECT to_regclass('public."Plans"') AS plans_table`);
    if (!schemaState.rows[0].plans_table) {
      await client.query(schemaSql);
    }
    await client.query(migrationSql);
    await client.query(`GRANT USAGE ON SCHEMA public TO visitmi_app`);
    await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO visitmi_app`);
    await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO visitmi_app`);
    await client.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${quoteIdentifier(migrationUser)} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO visitmi_app`);
    await client.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${quoteIdentifier(migrationUser)} IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO visitmi_app`);
    await client.query(securityMigrationSql);
    await client.query(employeeVehiclesMigrationSql);
    await client.query(employeeTenantMigrationSql);
    await client.query(appointmentValidationMigrationSql);
    await client.query(approvalTokensMigrationSql);
    await client.query(tenantRelationshipsMigrationSql);
    await client.query(staffPhoneMigrationSql);
    await client.query(mfaSessionMigrationSql);
    await client.query(totpLoginChallengesMigrationSql);
    await client.query(organizationAdminAuditMigrationSql);
    await client.query(receptionistCheckInMigrationSql);
    await client.query(branchesAndGatesMigrationSql);
    await client.query(branchSubscriptionLimitsMigrationSql);
    await client.query(usualGateAssignmentsMigrationSql);
    await client.query(notificationInboxMigrationSql);
    await client.query(organizationPlanAlertsMigrationSql);
    await client.query(planCatalogMigrationSql);
    await client.query(customPlanTypesMigrationSql);
    await client.query(gateDeleteMigrationSql);
    await client.query(singleBranchMembershipMigrationSql);
    await client.query(deviceSessionsMigrationSql);
    await client.query(razorpayPlanCatalogMigrationSql);
    await client.query(saasSubscriptionCheckoutMigrationSql);
    await client.query(razorpaySubscriptionLifecycleMigrationSql);
    await client.query(subscriptionRenewalCheckoutMigrationSql);
    // Migration 027 normalizes the original monthly catalog by setting every
    // standard tier row to the monthly interval. Migration 047 later adds
    // annual rows and a unique active public (type, interval) index. Replaying
    // 027 after that point would try to turn each annual row into a second
    // monthly row and violate plans_public_type_interval_unique. The migration
    // ledger is authoritative: execute this one-time data migration only once.
    const flatMonthlyPlanTiersApplied = await client.query(
      `SELECT EXISTS (
         SELECT 1 FROM public."SchemaMigrations"
         WHERE id = $1
       ) AS applied`,
      ["027-flat-monthly-plan-tiers-v1"],
    );
    if (flatMonthlyPlanTiersApplied.rows[0]?.applied) {
      console.log("Skipping already-applied migration 027-flat-monthly-plan-tiers-v1.");
    } else {
      await client.query(flatMonthlyPlanTiersMigrationSql);
    }
    await client.query(enterpriseQuoteRequestsMigrationSql);
    await client.query(organizationSubscriptionStartMigrationSql);
    await client.query(upgradeProrationReferencesMigrationSql);
    await client.query(annualStandardPlanPricingMigrationSql);
    await client.query(razorpayCurrencyPlanMappingMigrationSql);
    await client.query(planCurrencyMappingsMigrationSql);
    await client.query(scheduledPlanChangeCancellationMigrationSql);
    await client.query(subscriptionEmailOutboxMigrationSql);
    await client.query(subscriptionGstPricingMigrationSql);
    await client.query(enterpriseUpgradeOffersMigrationSql);
    await client.query(feedbackSubmissionsMigrationSql);
    await client.query(basicAnnualNoTrialMigrationSql);
    await client.query(restoreBasicTrialAccessAfterCancelledUpgradeMigrationSql);
    await client.query(enterpriseOffersMigrationSql);
    await client.query(checkinFormConfigMigrationSql);
    await client.query(employeeAssetsMigrationSql);
    await client.query(employeeAssetLifecycleMigrationSql);
    await client.query(mfaAndSessionAuditMigrationSql);
    await client.query(idDocumentOtherNameMigrationSql);
    await client.query(canonicalSevenPlansMigrationSql);
    await client.query(allPlansThirtyDayTrialMigrationSql);
    await client.query(multiBranchMembershipsMigrationSql);
    await client.query(accountRecoveryContactsMigrationSql);
    await client.query(annualPlans5PercentDiscountMigrationSql);
    await client.query(checkinDisclaimerConfigMigrationSql);
    await client.query(complianceDocumentsMigrationSql);
    await client.query(customIdTypesMigrationSql);
    await client.query(visitorCategoriesMigrationSql);
    await client.query(auditTrailExpansionMigrationSql);
    await client.query(checkinHostAndPurposeMigrationSql);
    await client.query(platformTermsConsentMigrationSql);
    await client.query(secureAccountRecoveryMigrationSql);
    await client.query(visitorBlacklistMigrationSql);
    await client.query(subscriptionRenewalRestorationMigrationSql);
    await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO visitmi_app`);
    await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO visitmi_app`);
    await applyConcurrentIndexes(client);
    console.log("✅ Database initialization completed.");
  } catch (err) {
    logSafeError("database_initialization_failed", err, { operation: "apply_schema_and_migrations" });
    process.exit(1);
  } finally {
    if (client) client.release();
    await pool.end();
  }
};

run();

function quoteIdentifier(identifier) {
  return `"${String(identifier).replaceAll('"', '""')}"`;
}
