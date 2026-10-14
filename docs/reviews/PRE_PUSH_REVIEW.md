# VisitMI Pre-Push Review

**Review date:** 2026-10-12
**Decision:** **NO-GO to push this worktree as a release**
**Scope:** Read-only review of Git state, changed source, CI/deployment, MFA/auth, database migrations, UI/UX and the reported QA fixes. No production access was used. No application code, Git index, commit, remote, or deployment was changed. This report is the only file added by this review.

## Executive findings

1. **P1 — TOTP login challenges can be replayed with later authenticator codes for their five-minute lifetime.** TOTP code replay is blocked, but the signed login challenge has no server-side one-time consumption record. This does not bypass the password or TOTP; it permits multiple sessions after one password proof while the challenge is live.
2. **P1 — PostgreSQL 16 CI does not assert migration 009.** The application initialization and deployment apply it, but the CI migration ledger assertion checks only through 008. CI could pass while the schema needed for session revocation and pending MFA enrollment is absent from its expected migration set.
3. **P1 — Migration 008 can silently accept a valid but mismatched index with the expected name.** `CREATE UNIQUE INDEX IF NOT EXISTS` skips index creation based on name; unlike migration 002, migration 008 does not inspect the existing index definition first.
4. **P1 — The current full backend suite cannot be verified here.** Database-backed tests fail before their assertions because local PostgreSQL connections are denied (`EACCES`). The current Playwright attempt also stalled before reporting tests and was stopped. No PG16 or browser pass is claimed.
5. **P1 — Do not push the entire current worktree as one change.** It contains 69 modified tracked files and numerous untracked files spanning CI/security, MFA, UI/UX, team/vehicle and settings changes. There are no staged changes. The local HEAD commit itself is one commit ahead of `origin/production`; the uncommitted work will not be included by pushing HEAD unless separately committed.

No P0 password/email-OTP bypass was found in the reviewed current source: email sign-in requires the password-issued challenge, OTP purpose is checked, and MFA-enabled accounts are routed through TOTP. This is source evidence plus route rejection tests, not successful PostgreSQL-backed auth evidence.

## 1. Git state and branch comparison

- Branch: `codex/phase-1-7-ci-execution`.
- HEAD: `45ad9ae7a73480b163847f1247ba2c10c3e8884c` — `test(ci): add enterprise SaaS verification and security regression tests`.
- `origin/production`: `c8a73959243371fff27f6fe1c747759dd8df672a`; HEAD's direct parent. `origin/production...HEAD` is 0 behind / 1 ahead, merge base is `c8a73959243371fff27f6fe1c747759dd8df672a`.
- `origin/main`: `6ad36965e440eaaaa80973aa6d5c1075d5d33f8c`; merge base with HEAD is `6fd720c2086b1bbf355725349401fe6cd8ef5826`. `origin/main...HEAD` is 1 ahead / 15 behind. `main` has diverged and is not a safe implicit target.
- Staged: none (`git diff --cached --stat` empty).
- Tracked worktree: 69 modified files, 2,394 insertions / 2,282 deletions in the unstaged diff. `git diff --check` exits 0; Git only reports LF-to-CRLF conversion warnings.
- Untracked files: client source additions; enterprise audit, QA, security and UI/UX reports; migrations 008/009; staff/vehicle validation and organization-admin middleware; and new backend tests. Full paths are grouped below.
- No deleted or renamed paths were reported by `git diff --name-status`.
- HEAD commit: 26 files, 1,459 insertions / 224 deletions. It is a local feature-branch commit, not yet in `origin/production`.

The committed change is the CI/security increment; the unstaged worktree mixes subsequent feature and remediation work. A push of the branch would publish the commit, while a later commit made from the whole worktree could unintentionally bundle unrelated product work. GitHub Environment reviewer configuration cannot be verified from repository files or this local session.

## 2. Findings requiring action before release push

### P1 — TOTP login challenge is reusable

- **Evidence:** `server/contollers/authController.js:401-449` verifies a signed `purpose: "2fa"` JWT and then calls `verifyAuthenticatorOtp`; `server/utils/emailLoginChallenge.js` is for the separate email-code flow. The TOTP verifier stores `totp_last_verified_step`, which prevents reuse of the same time-step, but no challenge ID/consumed marker is persisted for the login JWT.
- **Impact:** A party holding the challenge JWT can submit a later valid TOTP step during the five-minute JWT lifetime and receive another authenticated session. This matches the prior MFA audit's one-time-challenge finding, which remains unresolved.
- **Correction:** Add a random challenge identifier in a dedicated table or equivalent atomic single-use store and consume it in the same transaction as successful TOTP verification. Bind user and session version; expire challenge rows. Do not weaken TOTP replay protection.
- **Regression:** Successful first use; second and concurrent use rejected; later TOTP with already-consumed challenge rejected; expired/stale-session challenges rejected.

### P1 — PG16 CI migration assertion omits migration 009

- **Evidence:** `.github/workflows/verify.yml:97-103` runs `npm run db:init` twice, and `server/db/init.js` includes `009_mfa_session_hardening.sql`. But `.github/workflows/verify.yml:111-112` counts exactly nine migration IDs ending at `008-tenant-staff-phone-uniqueness-v1`. Migration 009 adds `session_version` and pending MFA columns.
- **Impact:** CI's ledger assertion does not prove migration 009 is applied or rerunnable. Later authentication code selects `session_version` and pending fields, so an omitted migration is a runtime authentication/MFA failure.
- **Correction:** Assert the exact expected migration IDs including `009-mfa-session-hardening-v1`, assert `session_version`, `totp_pending_secret_enc` and `totp_pending_expires_at` exist, and fail if any expected migration is absent. Verify the initialized runtime-role path uses the migrated schema.
- **Regression:** Fresh schema, second full rerun, and migration ledger/schema-catalog assertions on PostgreSQL 16.15.

### P1 — Migration 008 does not detect index-name drift

- **Evidence:** `server/db/migrations/008_tenant_staff_phone_uniqueness.sql:27-31` uses `CREATE UNIQUE INDEX IF NOT EXISTS "Users_org_staff_phone_key"` without checking `pg_index`/`pg_get_indexdef`. Migration 002 has an explicit valid-index shape check in `server/db/migrations/002_concurrent_indexes.sql`.
- **Impact:** A valid but incorrectly defined index with this name makes migration 008 skip creation, while it still inserts the migration ledger row. Staff phone uniqueness could therefore be absent or scoped incorrectly while initialization reports success.
- **Correction:** Before creating, inspect the named index's table, uniqueness, key expressions, predicate and validity; stop on drift. Preserve valid indexes and only remove/rebuild catalog-invalid indexes through a reviewed procedure.
- **Regression:** Correct index accepted; mismatched valid index causes a clear failure without being dropped; invalid interrupted index is safely repaired; same phone in another tenant remains allowed.

### P1 — Production schema and compatibility remain unverified

- **Evidence:** `server/db/init.js` requires migration role/owner capability roles, applies the transactional migration chain and then concurrent indexes. Migration 005 validates three appointment constraints and fails if historical records violate them. Migration 007 leaves tenant constraints `NOT VALID` when legacy mismatches are found. Migration 008 intentionally aborts on duplicate staff-phone groups. No production data was queried, and local PostgreSQL access failed.
- **Impact:** Existing data/schema drift can stop deployment after the prior backend has been stopped and after earlier migration files may have committed. Migration 001 intentionally invalidates legacy plaintext OTPs. Migration 009 changes inactive TOTP ciphertext to expired pending enrollment. There is no safe automatic downgrade after migration begins.
- **Correction:** Require the authorized PG16.15 schema-only rehearsal and separately approved read-only production violation preflights before release. Keep a verified encrypted backup and use the documented forward-only recovery flow. Do not run production migrations during this review.
- **Regression:** Legacy synthetic fixtures with valid and invalid rows; each migration and full rerun; all required constraints validated; preservation checks; failure stops at expected preflight without silently modifying unrelated rows.

### P1 — Current test evidence is incomplete

- **Evidence:** The current full backend command exited 1: `npm test` reported 54 test cases, 15 pass / 39 fail / 0 skipped; database-backed suites failed setup with `EACCES` while opening local PostgreSQL connections. No PostgreSQL 16.15 service is available in this execution context. `npm run test:e2e -- --workers=1 --retries=0` and the focused Times New Roman Playwright run both produced no test result after startup; they were interrupted. The prior reports also say there is no completed PG16 rehearsal and no GitHub Actions run URL.
- **Impact:** Migration integration, tenancy, MFA lifecycle, server-side authorization, and browser workflows do not have current verified results. The pass count of the non-DB tests must not be presented as a full-suite pass.
- **Correction:** Run the workflow on a review PR and attach actual logs, ensuring the 009 assertions above are present. Run mocked browser cases in an operational Playwright runner and clearly distinguish them from real backend/PostgreSQL integration.
- **Regression:** Require zero failed and zero skipped tests; record run SHA/URL, PostgreSQL exact version, test totals and all job outcomes.

### P1 — Worktree is mixed and not a reviewable release changeset

- **Evidence:** `git status --short` lists 69 modified tracked paths and untracked work in several independent areas; nothing is staged. The changed paths include CI, MFA/auth, team/vehicle, UI/UX, settings and QA reports. A push of HEAD only publishes the one local commit; including current modifications would require a new commit.
- **Impact:** Bundling all current work would make review, rollback and release attribution difficult and could include unverified or unrelated UX/vehicle changes.
- **Correction:** Keep each user-requested increment logically separate, inspect the exact final diff and secrets scan before creating any additional commit. This report does not stage or commit anything.
- **Regression:** Review staged file list, diff check and complete commit diff before authorizing any push.

## 3. Security and authentication assessment

| Area | Assessment |
|---|---|
| Email OTP login bypass | **Source fix present; route rejection tested.** `/signin` issues the email-login challenge only after password verification. `/send-otp` and `/verify-otp` require its signed email/purpose-bound token; the verifier also checks account/org/plan status and rejects TOTP-enabled accounts. Successful paths and database behavior are not proven in this run. |
| OTP scope, attempts and replay | **Implemented in source.** `server/services/emailOtp.service.js` has HMAC-only storage, purpose and tenant predicates, row locking, bounded attempts, expiry and atomic consume. Database integration was blocked this run. OTP rows are unique by email/org, not purpose; issuing another purpose can replace an outstanding code, an availability issue already documented in the MFA report. |
| TOTP attempts/replay | **Implemented in source.** Row lock, attempt limit, lockout and `totp_last_verified_step` prevent authenticator-code reuse. The challenge JWT itself remains reusable until expiry (P1 above). |
| MFA enrollment | Recent password proof, session-version binding, pending encrypted secret, ten-minute expiry, no-store response, cancellation and TOTP promotion are present in controller/service. Super-admin plan-gate exception is explicit. PostgreSQL success paths were not verified here. |
| Session revocation | `session_version` is embedded in tokens and compared by auth middleware. Password reset/change, logout, MFA transitions, explicit revocation, and account deactivation paths increment it. Migration 009 is required before runtime. Session revocation has no separate session registry, so it invalidates all sessions for the user as intended. |
| MFA recovery | **Not implemented.** The fake `demo-login-token` path is absent from production flow and public OTP does not disable MFA. There is no recovery-code or staffed recovery mechanism; lockout/lost-device recovery remains an operations blocker. |
| Account enumeration | Public `ask-auth-ways` and reset-code request responses are generic. Reset completion still returns differing errors after a caller supplies a code; no successful OTP is available for an unknown account. Verify public response behavior in integration tests. |
| Audit events | Secret-free successful security events are emitted in controller paths. Audit insert and state transition are not consistently in one database transaction; if audit storage fails after a committed transition, the request may return an error even though state changed. Review transactional audit requirements before treating immutability as atomic event coverage. |
| CSRF | Global middleware rejects cross-site fetch metadata, null/untrusted Origin, and origin-less cookie-authenticated unsafe requests. Focused tests pass (3/3). Public unauthenticated workflows are intentionally allowed; route authentication/OTP remains authoritative. |
| Credential encryption | V1 and V2 compatibility source tests exist and pass in prior recorded checks. This run did not query production rows or execute the encrypted-secret backfill. Protect encryption key provisioning and test rollback compatibility against synthetic data before release. |

## 4. Database and migration assessment

- Migration order in `server/db/init.js` and deployment is baseline, 001, 003-009, then 002 concurrent indexes. `server/tests/migrationParity.test.js` asserts the order; it passed in this review's focused test run.
- Migration 002 correctly checks catalog validity/shape and only drops invalid named indexes; concurrent DDL is kept outside a transaction. Its SQL script and JS runner should remain behaviorally aligned; regression tests should exercise both paths on PG16.
- Migration 005 validates the appointment FK and two check constraints. It is intentionally a hard stop on invalid existing appointment rows; production compatibility is unverified.
- Migration 007's three tenant constraints are added `NOT VALID`, then validated only if preflight finds no mismatches. A successful migration ledger insert does not itself imply all three are validated; the CI assertion does check six constraints but only in its synthetic fresh-schema fixture.
- Migration 008 rejects existing duplicate staff phone groups without deleting data and makes uniqueness tenant scoped. It requires the index-drift fix above. The exact phone uniqueness rule is organization + raw stored phone, so historical formatting variants can evade business-level duplicate detection unless all existing numbers were normalized.
- Migration 003 creates an active vehicle unique index. Existing duplicates in a partially provisioned/legacy `EmployeeVehicles` table would stop that migration; no cleanup is performed, which preserves rows but can block release.
- Runtime role is granted DML on application tables, with Audits restricted to SELECT/INSERT and table ownership transferred to the audit owner. The CI job tests audit UPDATE/DELETE/TRUNCATE and schema-change denial. Actual CI logs were not available; local PG integration was blocked.
- The baseline and additive migration sequence has no global transaction. Failure after an earlier migration commits leaves a partially advanced schema. The deploy workflow stops the old backend before applying migrations and explicitly uses forward recovery; this is a known release constraint, not an automatic rollback.

## 5. Backend/API and authorization findings

- Organization settings update is exposed as `PUT /api/v1/admin/my-organization`, protected by `organizationAdminOnly`; service verifies admin role and updates `WHERE id = user.organization_id`. This preserves tenant scope. Database route integration is currently blocked.
- Employee/organization-admin create/edit normalizes names and Indian mobile numbers; duplicate phone/email database errors are mapped to 409. Migration 008 is the database enforcement layer. Route tests for authorization and tenant isolation need real PostgreSQL execution.
- Vehicle registration is normalized/validated in frontend and backend; employee/visitor vehicle searches are tenant scoped. Vehicle schema migration must precede any backend paths querying `EmployeeVehicles`.
- Past appointment query uses database ordering `a.date_time DESC, a.id DESC` for the past type; timezone filtering uses Asia/Kolkata date. The ordering integration test was not runnable in this environment.
- Appointment approval uses hashed, decision-bound, expiring DB tokens and transactional one-time consumption; migration 006 is a runtime dependency. Existing approval messages without tokens are not compatible with new decision links, as noted in recovery docs.
- Visitor photo route requires an authenticated admin/user/receptionist and checks the photo's appointment/organization association in the controller/service. Host Nginx routes `/uploads/visitor_photos/` to that API route ahead of the generic upload proxy. No browser or live proxy verification was performed; confirm production Nginx uses the reviewed file.
- No endpoint was tested against production. API compatibility findings are source-level only where database execution was blocked.

## 6. Frontend and UI/UX review

- Global `--font-sans` and `--font-heading` in `client/src/index.css` resolve to `"Times New Roman", Times, serif`; body and controls apply `font-sans`. The SVG check-in poster explicitly sets the same family. The existing Playwright test is configured to inspect controls/dialogs but did not execute in this review.
- Sidebar removal is reflected in `client/src/layouts/AdminLayout.tsx`; `Header` exposes role-aware home navigation and logout. Route authorization remains in the existing router guards. No role/browser test completed in this run.
- Appointment table separates initial loading, initial API error, stale data refresh error, empty results and retry. Confirmation actions disable while pending, lock duplicate submissions, and show success/failure feedback. Source includes focus restoration fallback after successful checkout. Browser evidence from older reports is mocked and should not be represented as this run's result.
- Visitor form retains client checks for verified email, photo, OTP field and a submission lock. Camera has file fallback with file type/size checks. These are UX guards; server-side requirements remain the security boundary and need integration verification.
- Settings subtitle text is role specific and organization admin gets the requested wording. Change-password UI differentiates field mismatch/reuse/current-password errors; backend hash comparison remains authoritative.
- No complete responsive, keyboard, screen-reader or computed-font browser verification was completed during this review.

## 7. Screenshot QA verification matrix

| Reported issue | Current source evidence | Review status |
|---|---|---|
| Vehicle modal Cancel / Save / Save & Add Another | `EmployeeForm.tsx` has all three actions, draft validation, duplicate checks and reset when dialog opens/closes. | **Implemented in source; browser run blocked.** |
| Header consistency | `VehicleManagement.tsx`/shared header changes present. | **Not independently verifiable as visual behavior; browser run blocked.** |
| Authorized admin create/edit/delete | Org-admin mutation routes use existing role middleware; org IDs are tenant-scoped in services. | **Source-reviewed; DB/API integration blocked.** |
| First/last name validation | Shared frontend Zod and backend `staffValidation`/Express validators enforce letters and allowed separators. | **Unit validation passed; API integration blocked.** |
| Duplicate email and phone | Service maps unique violations; migration 008 introduces tenant-scoped unique index. | **Source fix present; migration/pre-existing data and database test blocked.** |
| Vehicle creation feedback with employee form | Form distinguishes queued vehicle (create) from saved vehicle (edit), with success/error text. | **Implemented in source; browser test blocked.** |
| Vehicle registration validation | Shared frontend/backend India registration validation; server validates before insert. | **Unit test passed; database persistence test blocked.** |
| Stale pending vehicle message after close/reopen | Dialog handler clears message/error when opened and clears draft/error on close. | **Implemented in source; browser test blocked.** |
| Duplicate toast | API endpoints with component feedback use `skipToast`; global and local feedback paths were reviewed. | **Source mitigation present; “exactly one” browser assertion not run.** |
| Past appointment ordering | Backend query orders by `date_time DESC, id DESC`, with server pagination. | **Source fix present; PG integration blocked.** |
| Edit Organization | New admin-only route plus tenant-scoped service/update/cache path. | **Source fix present; database integration blocked.** |
| Settings subtitle | Role-specific wording; org admin string matches request. | **Fixed in source; browser test not run.** |
| Change-password error accuracy | Backend checks old password then bcrypt-compares reuse; UI differentiates mismatch and reuse. | **Source fix present; database-backed password tests blocked.** |

## 8. Test and quality results from this review

| Command | Result |
|---|---|
| `git diff --check` | **PASS**, exit 0; line-ending conversion warnings only. |
| `node --test tests/csrfProtection.test.js tests/emailLoginChallenge.routes.test.js tests/migrationParity.test.js tests/passwordValidation.test.js tests/teamRules.test.js` (`server`) | **PASS**, 11 tests, 0 failed, 0 skipped, exit 0. These are route rejection, CSRF, migration-order and input policy checks; successful DB workflows are not covered. |
| `npm run build` (`client`) | **PASS**, exit 0 (`tsc -b` + Vite). Vite warns that the face-api chunk is about 1.3 MB after minification. |
| `npm test` (`server`) | **FAIL/BLOCKED**, exit 1. Current complete run: 54 tests, 15 pass / 39 fail / 0 skipped. PostgreSQL-backed test hooks fail to open local DB with `EACCES`; assertions for those DB cases did not run. An earlier concurrent attempt also surfaced an MFA test expectation mismatch (`Authenticator is already enabled` vs expected replay text), but DB setup was inconsistent in that run; resolve/re-run this test in working PG16 CI before treating it as a source regression. |
| `npm run lint` (`client`) | **FAIL**, exit 1: 127 errors / 12 warnings across full client. Changed-source-only lint: 47 files, 12 errors / 1 warning. The 11 errors in `src/components/audit/table/column.tsx` are `any` and Fast Refresh findings; one Fast Refresh finding in `src/components/saas/OrgPublicLinks.tsx`; one React Compiler warning in appointment `data-table.tsx`. The current run does not establish whether these are new vs baseline; the audit/organization-link files have small diffs unrelated to most findings. No rules were suppressed. |
| `npx playwright test --list` (`client`) | **PASS**, exit 0; 22 tests discovered in one spec. Test fixtures block requests outside local preview and mock API/OAuth/SMTP-dependent flows. |
| `npm run test:e2e -- --workers=1 --retries=0` (`client`) | **BLOCKED**, no test results appeared after preview startup; interrupted. |
| `npx playwright test -g "Times New Roman" --workers=1 --retries=0 --timeout=15000` (`client`) | **BLOCKED**, runner again produced no test result after preview startup; interrupted. |
| PostgreSQL 16.15 / integration | **BLOCKED**. No isolated PG16.15 service was available; current local DB connections from tests return `EACCES`. No production database was used. |
| GitHub Actions / Environment settings | **BLOCKED**. No authorized account settings or actual workflow run logs/URLs were available in this review. |

## 9. CI, deployment and secret handling

- `.github/workflows/verify.yml` triggers on PRs targeting `production` and `workflow_call`; it requests only `contents: read`. Its PostgreSQL service uses synthetic fixed CI-only credentials and the backup test uses synthetic data/storage. The verification job has no production SSH/deploy steps or production environment secrets. Browser tests block non-local requests and mock APIs; they are not full Express/PostgreSQL end-to-end tests.
- `.github/workflows/deploy.yml` deploy job is gated to `refs/heads/production`; `workflow_dispatch` from a feature ref does not satisfy that condition. The production push trigger can deploy when the `production` branch is pushed. Concurrency has `cancel-in-progress: false`. Deployment requires the `production` Environment, but required reviewers, self-approval prevention, branch restrictions and environment-scoped secrets cannot be verified from source. Never push directly to production as part of this review.
- Deployment stops the old backend after backup/preflight and before migrations, runs baseline and transactional migrations 001/003-009, then concurrent indexes 002 and backfill before bringing up the new image. The workflow documents forward-only failure handling; schema downgrade/automatic database rollback is not supported.
- Secret-pattern scan found no private-key/AWS/GitHub-token markers in scanned non-environment source files. Environment files, archives, logs and SQL data dumps were excluded from content scanning; SQL dump rows were not reviewed. `git ls-files --others --exclude-standard` did not list a new dump, backup, key or `.env` file. Review `.gitignore` and the exact commit contents before push. This is not proof of repository-wide secret absence.

## 10. Changed-file inventory

### Committed HEAD (26 files)

`.github/workflows/deploy.yml`; `.github/workflows/verify.yml`; `client/e2e/critical-journeys.spec.ts`; `client/package.json`; `client/package-lock.json`; `client/playwright.config.ts`; `client/src/components/EmployeeSearchSelect.tsx`; `client/src/lib/features/employee/employeeApi.ts`; `client/src/components/visitor/VisitorForm.tsx`; `docs/enterprise-audit/PHASE1_5_CI_VERIFICATION.md`; `server/app.js`; `server/contollers/employeeController.js`; `server/contollers/org_superAdmin.controller.js`; `server/db/init.js`; `server/db/migrations/006_appointment_approval_tokens.sql`; `server/db/migrations/007_tenant_relationship_constraints.sql`; `server/middlewares/csrfProtection.js`; `server/routers/org_superAdminRoutes.js`; `server/services/appointmentApproval.service.js`; `server/services/org_superAdmin.service.js`; `server/services/visitorService.js`; `server/tests/csrfProtection.test.js`; `server/tests/fixtures/minimal-fresh-schema.sql`; `server/tests/migrationParity.test.js`; `server/tests/securityMigration.integration.test.js`; `server/tests/visitorTenant.integration.test.js`.

### Modified but unstaged (69 tracked paths)

**CI/security/auth:** `.github/workflows/deploy.yml`, `.github/workflows/verify.yml`, `server/app.js`, `server/contollers/authController.js`, `server/contollers/org_superAdmin.controller.js`, `server/contollers/vehicleController.js`, `server/db/init.js`, `server/db/init/visitmi.sql`, `server/db/init/visitmi_migration.sql`, `server/middlewares/authmiddleware.js`, `server/routers/authRoutes.js`, `server/routers/org_superAdminRoutes.js`, `server/scripts/backfillEncryptedSecrets.js`, `server/services/auth.service.js`, `server/services/emailOtp.service.js`, `server/services/org_superAdmin.service.js`, `server/services/superAdmin.service.js`, `server/services/token.service.js`, `server/validations/authValidations.js`, `server/validations/superAdminValidations.js`.

**Backend regression tests:** `server/tests/emailOtp.integration.test.js`, `server/tests/migrationParity.test.js`, `server/tests/securityMigration.integration.test.js`.

**Client UI/components:** `client/src/components/AdminSubHeader.tsx`, `client/src/components/OTPVerification.tsx`, `client/src/components/appointment/AppointmentDetailSheet.tsx`, `client/src/components/appointment/AppointmentTable.tsx`, `client/src/components/appointment/CheckInForm.tsx`, `client/src/components/appointment/table/column.tsx`, `client/src/components/appointment/table/data-table.tsx`, `client/src/components/audit/table/column.tsx`, `client/src/components/dash/DashHome.tsx`, `client/src/components/form/FormFields.tsx`, `client/src/components/header/Header.tsx`, `client/src/components/saas/OrgPublicLinks.tsx`, `client/src/components/team/AddOrgAdminModal.tsx`, `client/src/components/team/EditOrgAdminModal.tsx`, `client/src/components/team/EmployeeForm.tsx`, `client/src/components/team/ManageTeam.tsx`, `client/src/components/team/TeamFilter.tsx`, `client/src/components/team/table/column.tsx`, `client/src/components/ui/button.tsx`, `client/src/components/ui/calendar.tsx`, `client/src/components/visitor/FaceCapture.tsx`, `client/src/components/visitor/VisitorForm.tsx`, `client/src/index.css`, `client/src/layouts/AdminLayout.tsx`, `client/src/types.ts`.

**Client API/pages/schema/tests:** `client/e2e/critical-journeys.spec.ts`, `client/playwright.config.ts`, `client/src/lib/features/appointment/appointmentApi.ts`, `client/src/lib/features/auth/authApi.ts`, `client/src/lib/features/employee/employeeApi.ts`, `client/src/lib/features/platform/platformApi.ts`, `client/src/lib/features/visitor-check-in/visitorApi.ts`, `client/src/lib/utils/toasts.ts`, `client/src/pages/Auth.tsx`, `client/src/pages/ForgetPassword.tsx`, `client/src/pages/admin-check-in/CheckIn.tsx`, `client/src/pages/appointment/ManageAppointment.tsx`, `client/src/pages/settings/AuthenticatorSettings.tsx`, `client/src/pages/settings/ChangePassword.tsx`, `client/src/pages/settings/GoogleCalendarSettings.tsx`, `client/src/pages/settings/OrganizationSettings.tsx`, `client/src/pages/settings/Settings.tsx`, `client/src/pages/vehicles/VehicleManagement.tsx`, `client/src/schema/employeeSchema.ts`, `client/src/schema/orgAdminSchema.ts`.

### Untracked paths

**Client:** `client/src/components/appointment/table/appointment-cells.tsx`, `client/src/components/team/table/TeamActionsCell.tsx`, `client/src/components/ui/button-variants.ts`, `client/src/schema/passwordSchema.ts`, `client/src/schema/staffFields.ts`.

**Docs:** `docs/enterprise-audit/ARCHITECTURE_REVIEW.md`, `AUDIT_EVIDENCE.md`, `DATABASE_REVIEW.md`, `EXECUTIVE_SUMMARY.md`, `FEATURE_INVENTORY.md`, `FRONTEND_REVIEW.md`, `PHASE1_VERIFICATION.md`, `ROADMAP.md`, `SAAS_GAP_ANALYSIS.md`, `SECURITY_REVIEW.md`, `TECHNICAL_DEBT.md`, `TEST_COVERAGE.md`; `docs/qa/QA_FIX_REPORT.md`, `docs/qa/VEHICLE_TEAMS_FIX_REPORT.md`; `docs/security/MFA_AUTHENTICATOR_AUDIT.md`, `docs/security/MFA_REMEDIATION_RESULTS.md`; `docs/ui-ux/DESIGN_SYSTEM.md`, `IMPLEMENTATION_PLAN.md`, `UI_UX_AUDIT.md`, `UX_TEST_RESULTS.md`.

**Backend:** `server/db/migrations/008_tenant_staff_phone_uniqueness.sql`, `server/db/migrations/009_mfa_session_hardening.sql`, `server/middlewares/organizationAdminOnly.js`, `server/tests/appointmentOrdering.integration.test.js`, `emailLoginChallenge.routes.test.js`, `passwordChange.integration.test.js`, `passwordValidation.test.js`, `teamManagement.integration.test.js`, `teamRules.test.js`, `server/utils/emailLoginChallenge.js`, `employeeVehicleValidation.js`, `staffValidation.js`.

## 11. Files recommended for inclusion/exclusion

- The already-created HEAD commit is narrowly described as CI/security tests but updates both deploy and verification workflows and UI/API regression coverage. Keep that commit isolated from current uncommitted UI, MFA, vehicle/team and settings modifications.
- Do not include a further change to `.github/workflows/verify.yml` until it asserts migration 009 and corresponding schema. Do not describe the current workflow as full migration verification.
- Keep source fixes and their focused tests together. Keep `docs/reviews/PRE_PUSH_REVIEW.md` with the review artifact if desired; it does not constitute release evidence.
- Exclude local environment files, database dumps, credentials, provider secrets, private keys, generated Playwright traces/results and build output. This review did not stage any paths.
- Do not push directly to `production`; the deploy workflow is triggered by a push to that branch.

## 12. Remaining blockers and recommendation

1. Resolve one-time TOTP challenge reuse and add atomic replay/concurrency route tests.
2. Fix migration 008 index definition drift handling; update PG16 CI to assert migration 009 and its schema effects.
3. Obtain successful actual GitHub Actions logs for PostgreSQL 16.15 migration/rerun/runtime-role tests and the isolated Linux backup/restore job.
4. Run Playwright in a functional Chromium runner and capture results; separate mocked journey evidence from server integration.
5. Complete approved read-only production-data preflight for appointment and tenant constraint violations and duplicate staff phone groups before any production migration. This review did not access production.
6. Operationalize lost-authenticator recovery and verify GitHub production Environment protection with authorized account access.
7. Separate the mixed worktree into reviewed changesets and repeat the exact staged-content/secrets check before any future commit/push.

**Final recommendation: NO-GO to push this entire worktree as a release or deploy to production.** The local commit is one commit ahead of production and could be pushed to a feature branch for review, but it must not be represented as having passed full PG16/browser CI. The unstaged worktree is not part of that commit. No changes were staged, committed, pushed, merged, or deployed by this review.
