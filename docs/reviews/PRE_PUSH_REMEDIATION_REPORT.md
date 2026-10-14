# VisitMI Pre-Push Remediation Report

**Date:** 2026-10-12
**Scope:** code-level fixes for the findings in the three prior review reports. No files were staged or committed. No push, merge, deployment, production migration, or existing-local-database migration was performed.

## Summary and decision

Implemented the CI ledger-count fix, server-side mandatory-photo enforcement, organization-admin safeguards, migration 010 drift checks, a shared password policy, and sensitive-log redaction. Added unit, direct HTTP, static, and disposable-PostgreSQL regression tests.

**Release status: NO-GO.** PostgreSQL 16.15 execution and Chromium browser tests remain unverified. The current local `visitmi` database has two active duplicate staff-phone groups, so migration 008 must not be run there until an approved record resolution is completed. Production's read-only preflight returned zero groups at the time checked, but that is time-sensitive and does not resolve the local duplicate records.

## Findings and remediation

### 1. GitHub Actions migration verification

- **Root cause:** workflow assertions used a literal expected migration ID set and an inconsistent total ledger count.
- **Files changed:** `.github/workflows/verify.yml`, `server/tests/migrationParity.test.js`.
- **Fix:** one canonical Bash `EXPECTED_MIGRATIONS` array lists the baseline and migrations 001–011 (12 IDs). The workflow derives both the SQL ID set and total expected count from the array. Static regression coverage asserts uniqueness, count derivation, both ledger assertions, and inclusion through 011.
- **Migration order:** deployment migration order was not changed. Existing parity coverage continues to check transactional migrations before the separate concurrent-index migration.
- **Tests:** migration parity tests passed as part of `npm test` (78 total tests, 0 failures, 0 skips).
- **Database impact:** CI-only assertion change; no database change in this session.
- **Remaining risk:** GitHub Actions itself was not run because no push or workflow trigger was authorized. The new assertion has local static test evidence, not an Actions run URL.

### 2. Mandatory visitor photo

- **Root cause:** the browser form required a photo, but the API upload middleware allowed no file and the service could persist a visit with a null photo URL.
- **Files changed:** `server/middlewares/upload.middleware.js`, `server/routers/visitorRoutes.js`, `server/services/visitorService.js`, `server/tests/visitorPhotoRequired.test.js`, `server/tests/visitorTenant.integration.test.js`.
- **Fix:** check-in upload now translates unsupported upload types to 400 and files over 5 MB to 413; signature validation still checks JPEG/PNG/WebP contents; a required-photo middleware rejects absence with 400 before controller/OTP consumption; the service independently rejects absent, empty, or oversized files before database work. Existing validation and controller cleanup remove rejected upload files. OTP and tenant checks remain in their existing flow.
- **Regression coverage:** direct HTTP request without a photo, service no-photo guard, unsupported type, invalid image signature, oversize upload cleanup, and actual route middleware ordering.
- **Tests:** all photo tests passed in the full backend suite. Upload files used a temporary test directory; no test rows were created by these HTTP requests.
- **Database impact:** none. Valid check-ins still persist within the existing OTP transaction.
- **Remaining risk:** this does not certify real camera behavior or production storage permissions; photo upload/access still needs browser and deployment-environment verification.

### 3. Last organization administrator

- **Root cause:** deactivation did not require an active replacement, and role downgrade paths could bypass a deactivation-only guard.
- **Files changed:** `server/services/org_superAdmin.service.js`, `server/tests/teamManagement.integration.test.js`.
- **Fix:** organization-admin deletion locks the tenant organization row, validates the target admin in that tenant, counts active admins, locks an eligible replacement, and returns 409 if the target is the last active admin. Role changes that demote an admin use the same organization lock and invariant; organization admin deletion through the generic employee-delete path is rejected. The organization’s primary admin pointer is reassigned transactionally when appropriate.
- **Regression coverage:** last-admin deactivation conflict, last-admin role-downgrade conflict, replacement/pointer update, and concurrent removal requests. Existing role middleware was not bypassed or weakened.
- **Tests:** database-backed tests passed against a generated disposable PostgreSQL database; two concurrent deletion attempts left exactly one active admin.
- **Database impact:** transactional row locks and updates only during these application operations; no schema change.
- **Remaining risk:** the tests ran on PostgreSQL 18.1, not production's PostgreSQL 16.15. All admin-changing application paths should continue to acquire the organization lock if new paths are added.

### 4. Migration 010 drift protection

- **Root cause:** `IF NOT EXISTS` alone skips an existing same-name object without confirming its definition.
- **Files changed:** `server/db/migrations/010_totp_login_challenges.sql`, `server/tests/totpLoginMigration.integration.test.js`.
- **Fix:** after non-destructive `CREATE ... IF NOT EXISTS`, the migration validates the exact seven-column set, column types/nullability/defaults, primary key, cascading user foreign key, purpose check, and expiry index table/key/method/opclass/order/readiness/validity/predicate/expression/options. It fails with an explicit exception on drift and does not drop or recreate the object. PostgreSQL 18's catalog representation of NOT NULL constraints is handled separately from the three semantic constraints.
- **Regression coverage:** fresh schema, complete rerun, mismatched table definition, mismatched valid index definition, preservation of mismatched objects, and no ledger entry on failure.
- **Tests:** both integration tests passed against generated disposable PostgreSQL 18.1 databases.
- **Database impact:** migration 010 is additive and transactional; no existing database was migrated in this session. On drift, the transaction fails and leaves the existing object intact.
- **Remaining risk:** PostgreSQL 16.15 execution is still required before release. The local test validated against 18.1; CI's 16.15 job was not triggered.

### 5. Password policy

- **Root cause:** reset-password accepted weaker requirements than change-password and account setup.
- **Files changed:** `server/utils/passwordPolicy.js`, `server/validations/authValidations.js`, `server/validations/superAdminValidations.js`, `server/services/auth.service.js`, `server/services/superAdmin.service.js`, `client/src/schema/passwordSchema.ts`, `client/src/pages/ForgetPassword.tsx`, `client/src/schema/createOrganizationSchema.ts`, `client/src/schema/platformAdminSchema.ts`, `server/tests/passwordValidation.test.js`, `docs/security/PASSWORD_POLICY.md`.
- **Fix:** the server policy is 8–128 characters with at least one uppercase letter, digit, and special character. Validators and service entry points enforce it for registration, reset, change, and supplied initial admin passwords. Frontend schemas mirror the same rules. Password fields are not trimmed or rewritten.
- **Backward compatibility:** no password hashes were modified and sign-in verification was not tightened. Existing hashes continue to be verified as stored; users meet the policy when they choose a new password.
- **Tests:** positive and negative password API validation cases passed; full backend suite passed. Frontend build and targeted ESLint passed.
- **Database impact:** none; no hash migration.
- **Remaining risk:** existing accounts may continue using older passwords until they reset/change them; that is intentional compatibility behavior.

### 6. Sensitive logging

- **Root cause:** email, notification, OAuth, database, and other error paths logged raw messages/stacks that can contain request values, provider responses, paths, or credentials.
- **Files changed:** `server/utils/safeLogger.js`, `server/utils/mailer.js`, `server/services/visitorService.js`, `server/services/appointmentDecisionEmail.service.js`, `server/services/auth.service.js`, `server/services/org_superAdmin.service.js`, `server/services/superAdmin.service.js`, `server/contollers/org_superAdmin.controller.js`, `server/services/employeeServices.js`, `server/config/googleCalender.js`, `server/db/init.js`, `server/index.js`, `server/middlewares/globalErrorHandler.js`, `server/app.js`, `server/Seed/seed.js`, `server/services/dashboard.service.js`, `server/tests/safeLogger.test.js`.
- **Fix:** safe structured logs retain static event names, error type, safe diagnostic code/status, operation, method and route template only. Error messages, stacks, recipients, request bodies, secrets, OTPs, tokens, and email delivery results are omitted. Email callers receive a generic failure string while the mailer records a safe error code.
- **Tests:** safe-logger regression confirms that a synthetic password, OTP, email, and token do not enter emitted log output while SQLSTATE remains available; passed in the full backend suite.
- **Database impact:** none.
- **Remaining risk:** infrastructure logging policy/retention and third-party container logs were not inspected or changed. Review newly added error call sites with the same safe logger convention.

### 7. Migration 008 staff-phone preflight

- **Root cause:** the migration correctly stops when active staff phone numbers duplicate within an organization; the report's prior count was stale/incomplete for the current local database.
- **Files changed:** `docs/reviews/STAFF_PHONE_DUPLICATE_PREFLIGHT.md`.
- **Masked investigation:** local `visitmi` PostgreSQL 18.1 reports 2 exact duplicate groups, 4 affected staff records, across 2 organizations. Both groups consist of active records. The phone column is `bigint`; normalized duplicate groups also total 2, with 0 formatting-only collisions. Production's read-only aggregate query returned 0 exact groups/records/organizations and 0 normalization-only groups at the time checked. No phone values, organization IDs, names, emails, or rows were retrieved.
- **Resolution options:** confirm each owner's correct phone and make only approved corrections; if shared active phones are intentional, obtain a product decision and revise the uniqueness rule; if accounts are duplicates, prepare a separately reviewed merge/deactivation plan preserving tenant, appointment, MFA and audit references.
- **Tests:** read-only queries only; no record writes, merges, deactivations, or migration execution.
- **Database impact:** none.
- **Release risk:** migration 008 remains blocked for local `visitmi`. The production zero count is time-sensitive and must be rechecked immediately before any separately approved migration. The two local duplicate groups require a business/data-owner decision; no resolution is authorized here.

### 8. Verification results

| Check | Result | Evidence |
|---|---|---|
| Frontend production build | PASS | `npm run build` in `client`, exit 0. |
| Targeted frontend lint | PASS | `npx eslint src/schema/passwordSchema.ts src/pages/ForgetPassword.tsx src/schema/createOrganizationSchema.ts src/schema/platformAdminSchema.ts`, exit 0. |
| Server JavaScript syntax | PASS | `node --check` over all server `.js` files excluding `node_modules`, exit 0. |
| Backend suite | PASS | `npm test`: 78 passed, 0 failed, 0 skipped. Integration tests used generated disposable local databases; detected local PostgreSQL was 18.1. |
| Migration parity / 011 assertions | PASS | Included in `npm test`; deployment ordering through 011 and concurrent-index separation are unchanged. |
| PostgreSQL 16.15 integration | BLOCKED | No local PG16 runtime was available and no GitHub Actions run was triggered. PG18.1 results do not certify PG16. |
| Playwright | BLOCKED | `npx playwright install --list` failed because the local Playwright `.links` path is absent. No browser journey was run. |
| Production duplicate preflight | PASS, read-only snapshot | Masked aggregate query returned zero duplicate groups. Repeat before migration; no production object/data changes. |
| Migration 008 execution | NOT RUN | Local duplicate groups remain unresolved. |
| `git diff --check` | PASS | No whitespace errors; line-ending conversion notices only. |

## Files changed by this remediation

Application/workflow/test files changed: `.github/workflows/verify.yml`; client password schemas/pages listed in Task 5; server middleware, route, services, validators, logger, migration, and tests listed in Tasks 1–6. New artifacts: `server/utils/passwordPolicy.js`, `server/utils/safeLogger.js`, `server/tests/visitorPhotoRequired.test.js`, `server/tests/safeLogger.test.js`, `server/tests/totpLoginMigration.integration.test.js`, `docs/security/PASSWORD_POLICY.md`, `docs/reviews/STAFF_PHONE_DUPLICATE_PREFLIGHT.md`, and this report. Several of these paths already contained uncommitted work before remediation; those changes were preserved and no file was reset or cleaned.

## Remaining blockers

1. Resolve the two active local staff-phone duplicate groups through an approved decision; do not run migration 008 before the target's duplicate preflight is clean.
2. Run the full workflow on PostgreSQL 16.15 and review actual GitHub Actions logs.
3. Install/use Chromium in CI or an authorized local browser environment and execute Playwright journeys.
4. Re-run the production migration 008 preflight immediately before a separately authorized release.
5. Verify GitHub production Environment protections and backup restore readiness before deployment; not covered by this remediation.

**Final recommendation: NO-GO for push as a verified release candidate and NO-GO for production deployment.** The code fixes and local synthetic test evidence are ready for review, but PG16/CI/browser evidence and the local duplicate-data decision remain outstanding.
