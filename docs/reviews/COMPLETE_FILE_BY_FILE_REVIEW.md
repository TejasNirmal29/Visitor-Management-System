# VisitMI Comprehensive File-by-File Review

**Review date:** 2026-10-12
**Scope:** read-only review of the current worktree against the locally available `origin/production` ref. No database, production, GitHub account, or deployment changes were made.

## Repository evidence

- Branch: `codex/phase-1-7-ci-execution`.
- `HEAD`: `45ad9ae7a73480b163847f1247ba2c10c3e8884c`; local `origin/production`: `c8a73959243371fff27f6fe1c747759dd8df672a`. Merge base equals `origin/production`; one local commit is ahead.
- `git fetch --dry-run` failed before updating refs (`getaddrinfo() thread failed to start`), so the remote comparison may be stale. Do not treat this inventory as proof of current remote parity.
- At inspection time: 97 modified tracked paths, 50 untracked files, no staged changes, no tracked deletions/renames. The three review reports created for this task are additional untracked documentation artifacts and are not included in the 147-path baseline inventory below.
- `git diff --check` passed; Git emitted line-ending conversion notices only.
- No production access or database writes occurred. The local PostgreSQL port was unreachable; the schema/ledger state could not be verified.

## File inventory and classification

The inventory is complete for the Git worktree at review time. `WARNING` means changed source was inspected but runtime/database verification is incomplete; `BLOCKED` means an environment/account check could not be performed; `UNRELATED` marks existing audit/report artifacts rather than executable application changes. The concise note is a file-level review classification, not a claim that every line has runtime coverage.

| Path | State | Review | File-level note |
|---|---|---|---|
| `.github/workflows/deploy.yml` | modified | WARNING | Separate production deployment workflow; inspect order, migration preconditions, and stop conditions before release. |
| `.github/workflows/verify.yml` | modified | FAIL | Contradictory expected migration IDs and total ledger count guarantees PostgreSQL CI failure. |
| `client/e2e/critical-journeys.spec.ts` | modified | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `client/playwright.config.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/AdminSubHeader.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/appointment/AppointmentDetailSheet.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/appointment/AppointmentTable.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/appointment/CheckInForm.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/appointment/PrescheduleForm.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/appointment/SetPassIdDialog.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/appointment/table/appointment-cells.tsx` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/appointment/table/column.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/appointment/table/data-table.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/audit/table/column.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/dash/DashHome.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/form/FormFields.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/header/Header.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/OTPVerification.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/saas/admin-table/column.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/saas/DeactivateOrgModal.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/saas/OrgPublicLinks.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/team/AddOrgAdminModal.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/team/EditOrgAdminModal.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/team/EmployeeForm.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/team/ManageTeam.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/team/table/column.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/team/table/TeamActionsCell.tsx` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/team/TeamFilter.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/ui/button-variants.ts` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/ui/button.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/ui/calendar.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/ui/sonner.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/visitor/FaceCapture.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/components/visitor/VisitorForm.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/index.css` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/layouts/AdminLayout.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/lib/features/appointment/appointmentApi.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/lib/features/auth/authApi.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/lib/features/baseQuery.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/lib/features/employee/employeeApi.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/lib/features/platform/platformApi.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/lib/features/visitor-check-in/visitorApi.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/lib/utils/toasts.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/main.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/admin-check-in/CheckIn.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/appointment/ManageAppointment.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/Auth.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/employee/PreSchedule.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/ForgetPassword.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/platform/EditAdminPage.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/platform/EditOrganizationPage.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/platform/OrganizationDetailPage.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/platform/OrganizationsPage.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/settings/AuthenticatorSettings.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/settings/ChangePassword.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/settings/GoogleCalendarSettings.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/settings/OrganizationSettings.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/settings/Profile.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/settings/Settings.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/pages/vehicles/VehicleManagement.tsx` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/schema/employeeSchema.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/schema/orgAdminSchema.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/schema/passwordSchema.ts` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/schema/platformAdminSchema.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/schema/staffFields.ts` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/schema/visitorSchema.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `client/src/types.ts` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `docs/database/LOCAL_MIGRATION_RECONCILIATION.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/ARCHITECTURE_REVIEW.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/AUDIT_EVIDENCE.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/DATABASE_REVIEW.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/EXECUTIVE_SUMMARY.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/FEATURE_INVENTORY.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/FRONTEND_REVIEW.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/PHASE1_VERIFICATION.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/ROADMAP.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/SAAS_GAP_ANALYSIS.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/SECURITY_REVIEW.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/TECHNICAL_DEBT.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/enterprise-audit/TEST_COVERAGE.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/qa/CHECKIN_VISITOR_SUPERADMIN_ORGANIZATION_FIX_REPORT.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/qa/QA_FIX_REPORT.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/qa/VEHICLE_TEAMS_FIX_REPORT.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/reviews/PRE_PUSH_BLOCKER_FIXES.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/reviews/PRE_PUSH_REVIEW.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/security/EMAIL_DELIVERABILITY.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/security/MFA_AUTHENTICATOR_AUDIT.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/security/MFA_REMEDIATION_RESULTS.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/ui-ux/DESIGN_SYSTEM.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/ui-ux/IMPLEMENTATION_PLAN.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/ui-ux/TOAST_NOTIFICATION_REVIEW.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/ui-ux/UI_UX_AUDIT.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `docs/ui-ux/UX_TEST_RESULTS.md` | untracked | UNRELATED | Existing documentation/report artifact; inventoried, not executable application code. |
| `server/app.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/contollers/authController.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/contollers/employeeController.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/contollers/org_superAdmin.controller.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/contollers/superAdminController.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/contollers/vehicleController.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/contollers/visitorController.js` | modified | FAIL | Check-in flow accepts a missing photo at the API/service layer; see mandatory-photo finding. |
| `server/db/init.js` | modified | BLOCKED | Migration/schema source reviewed; local PostgreSQL unavailable for ledger/effect verification. |
| `server/db/init/init.sql` | modified | BLOCKED | Migration/schema source reviewed; local PostgreSQL unavailable for ledger/effect verification. |
| `server/db/init/visitmi_migration.sql` | modified | BLOCKED | Migration/schema source reviewed; local PostgreSQL unavailable for ledger/effect verification. |
| `server/db/init/visitmi.sql` | modified | BLOCKED | Migration/schema source reviewed; local PostgreSQL unavailable for ledger/effect verification. |
| `server/db/migrations/008_tenant_staff_phone_uniqueness.sql` | untracked | FAIL | Known duplicate phone group blocks this migration until approved data reconciliation. |
| `server/db/migrations/009_mfa_session_hardening.sql` | untracked | BLOCKED | Migration/schema source reviewed; local PostgreSQL unavailable for ledger/effect verification. |
| `server/db/migrations/010_totp_login_challenges.sql` | untracked | BLOCKED | Migration/schema source reviewed; local PostgreSQL unavailable for ledger/effect verification. |
| `server/db/migrations/011_organization_admin_audit_actions.sql` | untracked | BLOCKED | Migration/schema source reviewed; local PostgreSQL unavailable for ledger/effect verification. |
| `server/middlewares/authmiddleware.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/middlewares/organizationAdminOnly.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/routers/authRoutes.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/routers/org_superAdminRoutes.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/routers/superAdminsRoutes.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/scripts/backfillEncryptedSecrets.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/analytics.service.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/appointmentApproval.service.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/appointmentDecisionEmail.service.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/appointmentService.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/auth.service.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/emailOtp.service.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/employeeServices.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/org_superAdmin.service.js` | modified | WARNING | Organization-admin deactivation can leave an organization without an active admin. |
| `server/services/receptionist.service.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/superAdmin.service.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/token.service.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/totpLoginChallenge.service.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/services/visitorService.js` | modified | FAIL | Check-in flow accepts a missing photo at the API/service layer; see mandatory-photo finding. |
| `server/tests/appointmentDecisionEmail.test.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/tests/appointmentOrdering.integration.test.js` | untracked | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `server/tests/auditTypeMigration.integration.test.js` | untracked | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `server/tests/emailLoginChallenge.routes.test.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/tests/emailOtp.integration.test.js` | modified | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `server/tests/mailer.test.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/tests/migrationParity.test.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/tests/passwordChange.integration.test.js` | untracked | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `server/tests/passwordValidation.test.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/tests/receptionistPassId.integration.test.js` | untracked | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `server/tests/securityMigration.integration.test.js` | modified | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `server/tests/teamManagement.integration.test.js` | untracked | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `server/tests/teamRules.test.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/tests/visitorTenant.integration.test.js` | modified | BLOCKED | Test coverage exists but actual browser/PostgreSQL integration execution was unavailable. |
| `server/utils/emailLoginChallenge.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/utils/employeeVehicleValidation.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/utils/mailer.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/utils/staffValidation.js` | untracked | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/validations/authValidations.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |
| `server/validations/superAdminValidations.js` | modified | WARNING | Changed source or test; inspected in feature context, but runtime/integration verification is incomplete. |

## Release-blocking findings

### FAIL — verification workflow has contradictory migration ledger assertions

`.github/workflows/verify.yml` checks for 12 expected migration IDs, then separately requires the full ledger count to equal 11. In a ledger containing those 12 distinct expected IDs, the total cannot be 11. The PostgreSQL 16 CI job will fail deterministically once it reaches these checks. `server/tests/migrationParity.test.js` passes because it checks migration names/order but not the workflow's contradictory total. Fix the expected total or derive it from the explicit expected-ID set, then add a test that parses/asserts workflow expectations.

### FAIL — deployment can stop at migration 008 on known duplicate data

`server/db/migrations/008_tenant_staff_phone_uniqueness.sql` refuses to continue if normalized staff phone numbers contain duplicate groups. A prior read-only preflight recorded one duplicate group. `.github/workflows/deploy.yml` applies migration 008 without a data-reconciliation step, so deployment will stop if that duplicate still exists. The current database was unavailable, so persistence of the duplicate is not re-verified here. Do not delete or merge either staff record automatically; run an approved masked preflight and resolve the business ownership decision before deployment.

### FAIL — check-in API accepts a missing visitor photo

The upload middleware validates file signatures/size only when a file is present. The public visitor check-in route uses `diskUpload.single(...)`, and `visitorController`/`visitorService` continue when `req.file` is absent, persisting `photo_url = null`. The UI requires a photo, but a direct API request can complete OTP and check-in without one. If photo capture is a mandatory business/security rule, reject missing files server-side before creating the visit and add a route-level regression test.

## Other material findings

| Classification | Finding | Evidence / implication |
|---|---|---|
| WARNING | Last organization admin may be deactivated | `deleteOrganizationAdminService` deactivates the selected admin and reassigns `org_admin_id` only if a replacement is found. It does not reject deactivation of the last active admin, risking an organization lockout. Add an atomic active-admin count/last-admin guard or a documented recovery route. |
| WARNING | Migration 010 does not verify same-name schema drift | `CREATE TABLE/INDEX IF NOT EXISTS` can silently accept an existing object with a different definition. Compare catalog definitions and fail safely on mismatch, as migration 008 does for its index. |
| WARNING | Password reset and change-password policies differ | Reset validation accepts a weaker minimum/character policy than `client/src/schema/passwordSchema.ts` and the change-password endpoint. Align policies or document intended differences; server validation must remain authoritative. |
| WARNING | Error logs can contain raw provider/database details | Mailer and notification paths log raw exceptions. Review production log exposure/redaction and ensure secrets, OTPs, passwords, tokens, and personal data are not present in exception context. |
| WARNING | Organization-admin deletion / team APIs need live role tests | Middleware is scoped to `authorize("admin")`; source paths preserve role separation, but no isolated PostgreSQL route tests ran. Last-admin invariant remains unresolved. |
| WARNING | Approval/pass ID flow appears coherent at source level | Approval creates a `VIS-` pass ID; rejection does not create one; assignment uses a conditional update and organization scope. `pass_id`, appointment ID, and visitor profile ID are distinct. Database race/tenant tests and browser flows were not executed. |
| WARNING | CSRF and photo authorization not browser/integration verified | Unsafe cross-site requests are rejected and photo access checks authenticated organization scope in source. No browser-origin, tenant-photo, or live Express/DB test ran. |
| BLOCKED | Current local schema and migrations | PostgreSQL local connection was refused/unavailable. Cannot verify migration ledger, schema parity, duplicate groups, constraints, backfills, or appointment token FK in this session. |
| BLOCKED | GitHub protection configuration | No authenticated GitHub account settings inspection was performed. Required reviewers, self-review prevention, branch protection, and environment-scoped secrets remain unverified. |

## File-level review notes by group

- **Workflows and database:** migration ordering is visible in deployment configuration, but CI contains a deterministic count contradiction and migration 008 has a known data precondition. PostgreSQL 16.15 integration was not executed in this review.
- **Authentication/MFA/OTP:** source uses purpose-scoped email challenges, password-bound login challenge flow, session version checks, and TOTP challenge consumption. These are source findings only; route concurrency, stale session, replay, and migration compatibility were not exercised against PostgreSQL 16.
- **Appointments and visitor flow:** approval/pass ID handling appears organization scoped and rejection does not create an ID card/pass. Public visitor flow still permits absent photo at the API layer (FAIL).
- **Teams and vehicles:** client and server share name/phone normalization and vehicle registration validation. Phone uniqueness is constrained by migration 008 and is blocked by known duplicate data; no database integration proof is available.
- **Organization/platform administration:** route role split appears intentional. Last-admin deletion requires a guard. Super-admin edit/update behavior was not runtime tested.
- **Settings and toast/UI:** typed Sonner APIs and light-card styling are present, but no rendered computed-style browser verification was performed. Organization update code scopes the target from the authenticated organization; persistence and role behavior remain unverified.
- **Tests and documentation:** test files and audit reports exist, but files/configuration alone are not evidence of successful integration. Existing audit/documentation artifacts were inventoried and classified as non-executable artifacts.

## Sensitive-file and artifact review

Static pattern scans found only synthetic CI test credentials in the verification workflow and dynamic database URL construction in initialization code. No private-key or database-dump file appeared in the changed/untracked path inventory. No credential values were reproduced in this report. This is a bounded path/content scan, not a credential-scanning service result; run the repository's approved secret scanner before any push.

## Conclusion

Push readiness: **NO-GO** until the verification workflow contradiction is fixed and executed, migration 008's duplicate-data precondition is reconciled through an approved process, and the missing-photo API path is closed if photo is mandatory. Production readiness: **NO-GO**; PostgreSQL 16 integration, browser execution, current schema/ledger, backups, and GitHub protection remain unverified.
