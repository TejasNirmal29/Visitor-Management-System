# VisitMI File Review Progress

Review branch/HEAD: `codex/phase-1-7-ci-execution` / `45ad9ae7a73480b163847f1247ba2c10c3e8884c`
Live Git inventory at start: 318 tracked paths, 114 modified tracked paths, 96 untracked paths, 0 staged paths (414 current Git paths).
This ledger records only files whose complete current contents were read and whose full `HEAD` diff was reviewed when modified. A targeted or excerpt-only review elsewhere does not count.

## Batch 1 — Authentication, session, CSRF and MFA challenge core

- Exact reviewed file count: **22**.
- Modified-file diffs fully reviewed: **8**.
- No source/configuration implementation changes were made; only review documentation/inventory was updated.

Files reviewed in full:

1. `server/app.js` — modified; full diff reviewed.
2. `server/config/socket.js` — modified; full diff reviewed.
3. `server/sockets/socketAuth.js` — untracked; full file reviewed.
4. `server/sockets/sessionRegistry.js` — untracked; full file reviewed.
5. `server/middlewares/authmiddleware.js` — modified; full diff reviewed.
6. `server/middlewares/authoriseRoleMiddleware.js` — unchanged; full file reviewed.
7. `server/middlewares/csrfProtection.js` — unchanged; full file reviewed.
8. `server/middlewares/organizationAdminOnly.js` — untracked; full file reviewed.
9. `server/routers/authRoutes.js` — modified; full diff reviewed.
10. `server/contollers/authController.js` — modified; full diff reviewed.
11. `server/services/auth.service.js` — modified; full diff reviewed.
12. `server/services/token.service.js` — modified; full diff reviewed.
13. `server/services/emailOtp.service.js` — modified; full diff reviewed.
14. `server/services/totpLoginChallenge.service.js` — untracked; full file reviewed.
15. `server/utils/emailLoginChallenge.js` — untracked; full file reviewed.
16. `server/utils/cryptoSecrets.js` — unchanged; full file reviewed.
17. `server/utils/safeLogger.js` — untracked; full file reviewed.
18. `server/db/migrations/009_mfa_session_hardening.sql` — untracked; full file reviewed.
19. `server/db/migrations/010_totp_login_challenges.sql` — untracked; full file reviewed.
20. `server/tests/socketSessionRevocation.test.js` — untracked; full file reviewed.
21. `server/tests/emailLoginChallenge.routes.test.js` — untracked; full file reviewed.
22. `server/tests/totpLoginMigration.integration.test.js` — untracked; full file reviewed.

### Findings

- **P2 — Socket session revocation is process-local.** `server/sockets/sessionRegistry.js:1-31` stores socket handles in a process memory `Map`; `server/config/socket.js:37-41` registers sockets only with that local registry. An HTTP-side revocation can disconnect this process’s sockets, but cannot directly disconnect a socket on another Node instance. Handshake validation (`server/sockets/socketAuth.js:20-27`) rejects stale versions only when a new socket connects. If production ever runs multiple backend instances, add shared pub/sub, a Socket.IO adapter plus revocation broadcast, or periodic session revalidation before relying on immediate revocation across the fleet. The active deployment topology remains unverified.
- **P2 — Legacy JWTs can remain valid after adding session versions.** `server/middlewares/authmiddleware.js:34,74`, `server/sockets/sessionRegistry.js:3-4`, and `server/sockets/socketAuth.js:23` normalize a missing token claim to version `0`. Migration 009 initializes `Users.session_version` to `0` (`server/db/migrations/009_mfa_session_hardening.sql:7-10`). Therefore pre-migration JWTs without a `sessionVersion` claim continue to pass until that account version is incremented or the JWT expires. This is backward-compatible behavior, not immediate global revocation; product/release policy should explicitly accept or invalidate that legacy population.
- **P2 — Migration 010 assumes a pre-provisioned role name.** The migration grants challenge-table DML to `visitmi_app` (`server/db/migrations/010_totp_login_challenges.sql:136-137`). It fails transactionally if that role is absent. Verify the role-creation order and actual runtime role name in deployment provisioning before treating this migration as universally applicable. No database was connected to or modified.
- **P3 — Some regression assertions are source-shape checks, not full integration evidence.** `server/tests/socketSessionRevocation.test.js:82-104` asserts that controller source contains disconnect calls; it does not invoke logout/password/MFA/deactivation HTTP flows. `server/tests/emailLoginChallenge.routes.test.js:17-50` directly invokes the Express router with handcrafted request/response objects, so its title’s “real routes” means real route handlers, not a real HTTP listener or database integration. The loopback Socket.IO test is an actual local socket test but covers only the in-memory process registry.

### Dependencies and follow-up

- Inspect `server/db/migrations/001_security_and_constraints.sql` through 012 and `server/db/init.js` to verify session/MFA schema prerequisites, ledger semantics and role provisioning.
- Inspect organization/platform deactivation and password/MFA controller paths alongside their route middleware; current socket test only does textual wiring checks for some of those paths.
- Inspect `server/routers/visitorRoutes.js` and all relevant mount middleware to confirm public host-directory rate limiting. `server/app.js` currently mounts the employee lookup limiter on the calendar-status route but does not mount it on the public visitor directory prefix; verify the actual route paths next.
- No tests were run in this audit batch. Existing test results cited in prior audit reports remain historical evidence, not newly rerun results.

### Inventory reconciliation

The previous inventory table contained one stale generated path, `client/test-results/.last-run.json`, and lacked four currently tracked-by-Git-scope paths: `server/sockets/sessionRegistry.js`, `server/sockets/socketAuth.js`, `server/tests/publicLookupMinimization.test.js`, and `server/tests/socketSessionRevocation.test.js`. The three source/test omissions were added to the inventory; the generated path was removed from the active file list. `docs/audit/FILE_REVIEW_PROGRESS.md` is itself a new untracked documentation path and must be added to the inventory on the next refresh.

### Remaining queue

- Current total Git paths at batch start: 414.
- Fully reviewed in this run: 22.
- Remaining current paths not fully reviewed: **392** (subject to refresh because this progress document adds one untracked path).
- Next batch: complete authentication dependencies and revocation call sites, then public directory routes/services and file/photo access; proceed through the user’s priority order.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**. No 100% source or diff coverage claim is made.

## Batch 2 — Public visitor directory, visitor/photo workflows, approval and receptionist check-in

- Exact reviewed file count: **18**.
- Modified-file diffs fully reviewed: **9**.
- No application source changes were made.

Files reviewed in full:

1. `server/routers/visitorRoutes.js` — modified; full diff reviewed.
2. `server/routers/employeeRoutes.js` — unchanged; full file reviewed.
3. `server/contollers/employeeController.js` — modified; full diff reviewed.
4. `server/contollers/visitorController.js` — modified; full diff reviewed.
5. `server/services/employeeServices.js` — modified; full diff reviewed.
6. `server/services/visitorService.js` — modified; full diff reviewed.
7. `server/middlewares/upload.middleware.js` — modified; full diff reviewed.
8. `server/utils/upload.js` — unchanged; full file reviewed.
9. `server/utils/imageSignature.js` — unchanged; full file reviewed.
10. `server/services/appointmentApproval.service.js` — modified; full diff reviewed.
11. `server/services/appointmentDecisionEmail.service.js` — modified; full diff reviewed.
12. `server/utils/checkInIdempotency.js` — untracked; full file reviewed.
13. `server/services/receptionistCheckIn.service.js` — untracked; full file reviewed.
14. `server/contollers/receptionistCheckIn.controller.js` — untracked; full file reviewed.
15. `server/routers/receptionistRoutes.js` — modified; full diff reviewed.
16. `server/db/migrations/012_checkin_idempotency.sql` — untracked; full file reviewed.
17. `server/tests/receptionistCheckIn.routes.test.js` — untracked; full file reviewed.
18. `server/tests/receptionistMigration012.integration.test.js` — untracked; full file reviewed.

### Findings and corrections

- **P2 — Public prescheduling can overwrite a tenant visitor profile without visitor-owned proof.** `server/contollers/employeeController.js:162-183` verifies and consumes the selected host's `employee_preschedule` code, then calls `preScheduleService`. `server/services/employeeServices.js:181-226` finds an existing tenant visitor by the submitted email and updates first name, last name, phone, position and company. The service does not consume or validate a visitor-specific OTP before changing that profile; `visitor_otp` is removed from audit data at `employeeController.js:180-181`, but there is no verification call for it in this flow. This permits someone able to complete the host-code workflow to overwrite an existing visitor profile with submitted values. Verify the client request and intended product policy next; until then, treat profile mutation from this public route as a confirmed integrity risk and do not assume the unused `visitor_otp` field protects it.
- **P2 — Public host lookup can list inactive or unexpected-role users.** `server/services/visitorService.js:370-381` tenant-scopes the employee and department join and minimizes returned fields to ID, first/last name, position and department. It does not filter `u.is_active` or constrain `u.role`, so an inactive account with an `Employee` row can remain in the public host directory and be offered as a host even though `employeeEsistService` at `server/services/employeeServices.js:333-356` requires active users and an allowed role. Also verify that migration 007's composite tenant constraints cover the `Employee`/`Department` relation; this query omits an explicit `e.organization_id = organizationId` predicate.
- **Rate-limit correction — public host lookup is globally rate-limited, not unbounded.** The earlier report's claim that it had no application rate bound was too broad. `server/app.js:44-52` mounts a global IP limiter of 100 requests per 15 minutes before all routes. There is no dedicated visitor-directory limiter, while `employeeLookupLimiter` is mounted only on the calendar status endpoint (`server/app.js:157-160`). The accurate residual risk is that directory enumeration has only the coarse global cap; the user-visible data is currently names/position/department and the exact per-IP behavior depends on proxy/IP configuration. Reassess severity after reviewing Nginx and `trust proxy` configuration; do not call the endpoint unbounded.
- **P2 — Migration 012 drift checks accept some incomplete existing constraints.** `server/db/migrations/012_checkin_idempotency.sql:76-101` accepts any primary/FK with matching key columns but does not require the expected constraint names, `convalidated`, non-deferrability, or FK update/match behavior. The expiry-index check (`106-114`) checks valid/live, uniqueness, key count, column and no predicate/expression, but not access method/opclass/order options. Extra table columns are not rejected. Existing objects are not dropped, which is safe, but a same-name drifted schema can be accepted despite differing from the declared structure. The migration also hard-codes the migration/runtime role `visitmi_app` in its grant at `121-122`; role provisioning must precede execution.
- **P3 — Route-regression evidence is source-shape focused.** `server/tests/receptionistCheckIn.routes.test.js:6-16` uses regex assertions against source text and `18-34` unit-tests the `authorize` middleware. It does not dispatch real authenticated HTTP requests through the route stack. The migration integration test is designed for a disposable local DB and was not executed in this audit; it explicitly grants/checks `visitmi_app`, so it depends on that global role existing in the local PostgreSQL cluster.
- Photo validation in the inspected Express path is layered: Multer caps at 5 MB and MIME type, signature validation checks JPEG/PNG/WebP magic bytes, `requireVisitorPhoto` runs before the controller, and the service independently checks size/path. Photo authorization is organization-scoped in `canAccessVisitorPhotoService`; production direct-file serving still needs the Nginx configuration review before this is considered complete.
- Approval tokens are hashed, decision-bound, expiry-bound and consumed in the same transaction as appointment state change (`server/services/appointmentApproval.service.js:18-64`). The one-time GET page is read-only and POST confirms the action in `server/contollers/employeeController.js:45-60,63-94`. Rejection does not create a QR/pass in the decision email builder because it only selects `pass_id` when `approved` is true (`server/services/appointmentDecisionEmail.service.js:19-28,76-95`).

### Dependencies requiring follow-up

- Read `client/src/pages/employee/PreSchedule.tsx` and visitor form/API payloads to confirm the public preschedule interaction and whether a visitor OTP is collected but ignored. The backend currently does not enforce visitor proof before updating the existing profile.
- Review Nginx photo locations, Docker build contexts, and actual photo/static route exposure before concluding photo access is tenant-restricted in production.
- Review `server/db/migrations/001`–`008`, `applyConcurrentIndexes.js`, and baseline init paths to verify the composite constraints, role prerequisites, ledger order and consistency with 009–012.
- Inspect `server/package.json` and async route wrappers around `getGoogleCalendarStatus`; it is an exported `async` handler without `asyncHandler`, so confirm Express major/version and rejected-promise handling.
- Trace the idempotency receipt APIs and appointment query (`getAppointmentByIdService`) to verify replay responses remain appropriately scoped and minimal.

### Remaining queue

- Live Git paths after adding this progress document: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **40** files across Batches 1 and 2.
- Remaining current Git paths not fully reviewed: **375**; this count includes docs, generated/private artifacts, and other non-source paths, not just eligible source/configuration.
- Next batch: frontend preschedule/API contracts and public photo/proxy delivery configuration, then finish the remaining authentication/admin controllers and migration chain in the requested priority order.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 3 — Runtime configuration, deployment path and storage boundaries

- Exact reviewed file count: **12**.
- Modified-file diffs fully reviewed: **3** (`server/index.js`, `server/db/init.js`, `server/config/googleCalender.js`).
- Every file listed below was read completely; modified tracked files include a complete HEAD diff review.

Files reviewed in full:

1. `server/package.json` — tracked; full file.
2. `server/index.js` — modified; full file and diff.
3. `server/Dockerfile` — tracked; full file.
4. `server/.dockerignore` — modified; full file and diff.
5. `infra/nginx/nginx.conf` — tracked; full file.
6. `infra/nginx/sites-available/visitmi.conf` — tracked; full file.
7. `compose.yaml` — tracked; full file.
8. `server/db/database.js` — tracked; full file.
9. `server/db/init.js` — modified; full file and diff.
10. `server/config/runtimeUrls.js` — tracked; full file.
11. `server/config/googleCalender.js` — modified; full file and diff.
12. `server/config/uploadFile.js` — tracked; full file.

### Findings and verified boundaries

- **P2 — Initialization can mistake a partial baseline for an initialized database.** `server/db/init.js` checks only for `public."Plans"` before deciding whether to execute the full `visitmi.sql` baseline. If that marker table exists while other baseline tables are absent or incomplete, it skips baseline creation and proceeds into later migration SQL. This is a startup/migration failure risk on partial or drifted schemas; no automatic repair was attempted.
- **P2 — Migration execution has explicit pre-provisioned role and ownership requirements.** The init path rejects superuser/CREATEDB/CREATEROLE/BYPASSRLS logins, requires `visitmi_app`, `visitmi_audit_owner`, `visitmi_audit_maintenance`, requires membership and ownership capabilities, and grants runtime DML/default privileges. Migrations 010 and 012 also use the fixed `visitmi_app` role. This can be least-privilege, but only if the provisioning path creates the capability roles and aligns actual runtime/migration identities before init. This repository review did not inspect live role state.
- **Photo-serving source config is tenant-protected on the specific visitor-photo path.** `infra/nginx/sites-available/visitmi.conf` sends `/uploads/visitor_photos/` to the backend protected route; the generic upload storage service is bound to loopback in `compose.yaml`, so it is not directly published by that Compose mapping. The `.dockerignore` excludes runtime uploads/data uploads and environment/key/dump patterns. This verifies the checked source config only; no production edge/CDN or live routing was inspected.
- **Residual generic document exposure requires call-site classification.** `server/config/uploadFile.js` returns a Supabase public URL for the `documents` bucket when configured, otherwise writes under a caller-provided folder and returns a static `/uploads/...` URL. The exact folders and sensitivity of each caller remain in the queue; do not infer that all uploaded documents are public or private yet.
- `server/db/database.js` loads its own env file during module evaluation before constructing the client, so the static import order in `server/index.js` does not by itself establish the suspected env-load bug.
- The deployed Compose source contains a single backend service and fixed loopback host-port binding. This means the process-local Socket.IO revocation limitation from Batch 1 is not disproved for production, but multi-instance scaling would require an explicit shared revocation mechanism.
- `server/config/googleCalender.js` selects a `Users` row by supplied employee ID and persists refreshed OAuth credentials to both `Users` and `Employee`; authorization and tenant ownership of the caller remain dependent on appointment service call sites to be reviewed.

### Dependencies requiring follow-up

- Trace every `uploadFile` caller and `documents` object access policy, including whether sensitive proof files can be delivered from generic static storage.
- Trace `scheduleEvent` call sites and Google Calendar OAuth routes for caller authorization and organization scoping.
- Read baseline SQL and migration ledger/application helpers to assess partial-install detection, exact migration ordering, role ownership, and init rerun semantics.
- Review `.gitignore` and photo artifact metadata only (names/count/size/status); never open image contents.
- Review remaining auth/admin workflows, frontend contracts and tests in priority order.

No tests or database operations were run. No source/configuration files were changed.

### Remaining queue

- Current Git path count after this progress file was created: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged); refresh before final coverage calculations.
- Fully reviewed in this run: **52** files across Batches 1–3.
- Remaining current Git paths not fully reviewed: **363**; this includes docs, artifacts and private/runtime path candidates, not only eligible source/configuration.
- Next batch: resolve upload/Google Calendar call sites and inspect the actual baseline/concurrent migration chain, then continue through auth/admin controllers and client API contracts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 4 — Database migrations 001–008 and concurrent-index runner

- Exact reviewed file count: **9**.
- Modified-file diffs fully reviewed: **0**; migration 008 is untracked, the other SQL/JS files are unchanged from HEAD.
- Each migration and the helper was read in full. No database was connected to or modified.

Files reviewed in full:

1. `server/db/migrations/001_security_and_constraints.sql` — tracked; full file.
2. `server/db/migrations/002_concurrent_indexes.sql` — tracked; full file.
3. `server/db/migrations/003_employee_vehicles.sql` — tracked; full file.
4. `server/db/migrations/004_employee_tenant_backfill.sql` — tracked; full file.
5. `server/db/migrations/005_validate_appointment_constraints.sql` — tracked; full file.
6. `server/db/migrations/006_appointment_approval_tokens.sql` — tracked; full file.
7. `server/db/migrations/007_tenant_relationship_constraints.sql` — tracked; full file.
8. `server/db/migrations/008_tenant_staff_phone_uniqueness.sql` — untracked; full file.
9. `server/db/migrations/applyConcurrentIndexes.js` — tracked; full file.

### Findings

- **P2 — Several idempotent migration checks are name-only, not schema-parity checks.** Migration 001 checks constraint names (sometimes without relation scoping) before creating composite/check constraints; migrations 003, 006 and 007 use `CREATE TABLE/INDEX IF NOT EXISTS` or constraint-name checks without validating the existing object’s full definition. On a drifted schema, rerun can silently retain a same-name but structurally different object. Migration 005 then validates by expected name and relation, but does not itself prove the intended expression/FK columns. Migration 012 had a separate incomplete drift check recorded in Batch 2.
- **P2 — Migration 007 can ledger completion while leaving legacy constraints NOT VALID.** It intentionally detects tenant relationship mismatches and emits notices, then records `007-tenant-relationship-constraints-v1` even when one or more newly added constraints remain unvalidated. This is safe against silent row edits and the ledger can mean “migration executed,” but CI/release checks must independently assert `convalidated` before treating tenant integrity as complete.
- **P2 — Migration 008 preflights duplicate groups but the prior group remains unresolved.** It counts staff `(organization_id, phone)` duplicate groups and aborts before creating the unique index; no identity details or rows were read in this review. The migration’s existing-index check verifies table, uniqueness, key names/count and normalized predicate, and preserves valid drift, but does not explicitly verify access method/opclass/collation/order/null options. A same-key index with unusual catalog options could evade full parity detection.
- Migration 001 deliberately invalidates plaintext OTP rows (`otp = NULL`, expiry clamped to now) while preserving row IDs. Its exact impact on local data was not inspected and it was not run. It creates audit-owner/retention functions and role grants; complete safety depends on the bootstrap role sequence.
- Migration 002 keeps `CREATE/DROP INDEX CONCURRENTLY` outside transactions and only drops named invalid indexes. It validates valid named indexes by table, uniqueness, keys and predicate before `IF NOT EXISTS`; catalog checks do not cover every index method/opclass/storage option.
- Migrations 003/006 and migration 012 grant to the fixed role `visitmi_app`; capability role provisioning and database init prerequisites are documented in Batch 3.
- Migration 004 derives employee tenant IDs only from associated `Users` organization; it leaves nulls where source organization is null and does not silently guess. Migration 005 validates the three named appointment constraints in one bounded transaction.

### Dependencies requiring follow-up

- Read `server/db/init/init.sql`, `server/db/init/visitmi.sql`, `server/db/init/visitmi_migration.sql`, migration ledger declarations and deployment workflow to compare baseline/ordered migration contracts and determine what “applied” means.
- Review actual regression tests for fresh/rerun/drift cases without executing them against an existing database.
- Continue with migration 009–012 already fully reviewed in Batch 1/2; do not duplicate reads unless a diff or new dependency requires it.
- Revisit P1/P2 endpoint and admin authorization callsites, trace frontend contract and report exact severities.

No migration or test was executed. No source files were changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged); this audit progress document is already included in the 97 untracked count.
- Fully reviewed in this run: **61** files across Batches 1–4.
- Remaining current Git paths not fully reviewed: **354**, including docs, artifacts and runtime candidates.
- Next batch: inspect baseline/init SQL and migration/deploy ordering; then trace storage/Google Calendar callers and auth/deactivation callsites.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 5 — Fresh-install schema and baseline upgrade SQL

- Exact reviewed file count: **3**.
- Modified-file diffs fully reviewed: **3**.
- The complete 375-line legacy `init.sql`, 538-line `visitmi.sql`, 740-line `visitmi_migration.sql`, and all hunks in their HEAD diffs were read in sequential sections. No SQL was executed.

Files reviewed in full:

1. `server/db/init/init.sql` — modified; full file and diff.
2. `server/db/init/visitmi.sql` — modified; full file and diff.
3. `server/db/init/visitmi_migration.sql` — modified; full file and diff.

### Findings

- **P1 — Baseline upgrade performs broad, persistent production-data rewrites.** `visitmi_migration.sql` lowercases/trims user emails, normalizes and can replace organization slugs (including adding UUID suffixes), backfills appointment organization IDs, copies visitor profiles including photo references into tenant-specific records, relinks appointments, and changes OTP/account uniqueness. These are in a transaction and designed to be rerunnable, but they are material customer-data/URL changes, not purely additive schema operations. They need an explicit data-impact review, backup and preflight before release; none were run in this task.
- **P1 — Fresh-install baseline seeds active accounts, including a platform-level role.** `visitmi.sql` and `visitmi_migration.sql` insert fixed seed identities with enabled account flags and version-controlled password hashes. This review does not reproduce or disclose the identities or hashes. Confirm these are non-production bootstrap accounts, securely rotated/removed before a public fresh install, or gated by deployment secrets; `ON CONFLICT` makes the seed repeat-safe but does not make those accounts safe.
- **P2 — Baseline migration can silently retain incorrect constraints.** `_visitmi_ensure_pk` treats any existing primary key as correct and may only rename it; `_visitmi_ensure_fk` returns when a constraint name exists anywhere or renames any FK that mentions the selected column without checking the target table/column and actions. Thus `CREATE/ensure` names do not prove exact schema parity and can leave intended integrity absent on drifted databases.
- **P2 — Phone uniqueness is removed before migration 008 enforces tenant scope.** The baseline upgrade drops the old global `Users_phone_key`; migration 008 later creates per-organization staff uniqueness only after duplicate preflight. During this interval writers can add duplicates, and migration 008 can block on a preexisting duplicate group. The exact deploy/traffic serialization must be verified before release; no rows were inspected or modified.
- **P2 — A stale alternate `init.sql` is not a valid fresh-schema path.** Its `plan_type` guard has a top-level `BEGIN ... IF ... END$$` block without `DO $$`, and its table-creation bodies are commented while subsequent `ALTER TABLE` statements assume those tables exist. The current Compose/init.js source selects `visitmi.sql`, not this legacy script, so this is dormant unless an operator invokes it manually. Keep it out of runbooks until corrected or clearly retired.
- Fresh `visitmi.sql` creates enums/tables/constraints and seed rows without wrapping the full script in one transaction; official Compose mounts this file as PostgreSQL entrypoint SQL. If any statement fails, the data volume may retain a partial initialization and require explicit disposable-volume recovery or operator review. No fresh install was rehearsed.
- Baseline includes the default department seed behavior in the subsequent migration: defaults are inserted per organization only when case-insensitive names are absent; existing custom rows are preserved.

### Dependencies requiring follow-up

- Trace deployment workflow to determine whether runtime traffic can write during the phone-uniqueness gap and whether all migrations are serialized before backend replacement.
- Trace `visitmi_migration.sql` data rewrites against current service contracts and audit expected output without reading live data.
- Review init/helper tests and public seed account documentation; do not attempt seed login or expose hash values.
- Continue with upload and Google OAuth call sites plus remaining auth/deactivation controllers and frontend API contracts.

No production/local database access, migration execution, test run or source edit occurred.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **64** files across Batches 1–5.
- Remaining current Git paths not fully reviewed: **351**, including audit docs, generated/private candidates and other non-source paths.
- Next batch: inspect deployment migration concurrency/order and data-safe backups as source only; then trace uploads/calendar call sites and authentication/admin callsites.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 6 — CI/deployment workflow and Linux backup scripts

- Exact reviewed file count: **5**.
- Modified-file diffs fully reviewed: **2** (`.github/workflows/deploy.yml`, `.github/workflows/verify.yml`).
- Both workflow files were read from first to last line and their complete HEAD diffs inspected. All three shell scripts were read completely. No workflow was triggered and no backup/restore command was executed.

Files reviewed in full:

1. `.github/workflows/deploy.yml` — modified; full file and diff.
2. `.github/workflows/verify.yml` — modified; full file and diff.
3. `infra/scripts/run-backup.sh` — tracked; full file.
4. `infra/scripts/verify-backup-restore.sh` — tracked; full file.
5. `infra/scripts/backup-scheduler.sh` — tracked; full file.

### Findings

- **P1 — Deployment migration login is the configured PostgreSQL administrator.** The workflow sets `DB_MIGRATION_USER` equal to `POSTGRES_USER`, verifies that identity is a superuser, applies migrations as it, and only then launches the restricted runtime role. Runtime is separated, but DDL does not run through a least-privilege migration role. Treat database-owner credential exposure in the CI deployment environment as a high-impact release risk; GitHub environment/account protections remain externally unverifiable here.
- **P1 — Approval/account settings are not provable from workflow YAML.** The deploy job names the `production` Environment and uses `if`/branch gating and serialized concurrency (`cancel-in-progress: false`), but required reviewers, self-review prevention, deployment branch allow-list, environment-scoped secret configuration and repository rulesets require GitHub account access. They remain BLOCKED; this source review did not contact GitHub.
- **P2 — CI's catalog assertions are not fully relation-scoped.** The PostgreSQL job checks validation by constraint name and index validity by index name, without asserting each constraint's table/definition or each index's schema/table/key definition. On its isolated fresh synthetic database this may pass the intended chain, but it is weaker than the “schema parity” claim under catalog drift.
- The deployment workflow stops the backend, makes the authenticated encrypted backup, then sets a forward-only guard before migrations; runs baseline/001/003–012 and migration 002 concurrent indexes last; performs the encrypted-secret backfill; then starts and health-checks the new stack. On failure after migration begins it explicitly refuses to restart the old image or automatically restore the database. This is a source-level check only, not execution evidence.
- Verification workflow uses isolated PostgreSQL service credentials and synthetic database/data; it exposes no production SSH or deployment secrets in the reusable verification job. Browser job is explicitly mocked-services E2E, not full-stack. Configured tests assert migration ledger/columns, indexes, runtime privileges, audit-write protection and backup script scenarios, but were not run in this task.
- Backup script uses AES-256-CBC with PBKDF2 and a domain-derived HMAC-SHA256 sidecar; publishes the sidecar before the final `.enc` file; cleans invocation-owned partial outputs; retains unauthenticated legacy backups; and prunes authenticated pairs only after age threshold. Restore verifies HMAC before decrypting and refuses non-loopback hosts or preexisting restore DBs, checks upload archive paths, and restores into a newly named disposable DB.
- **P2 — Backup authentication comparisons and archive link semantics need hardening review.** The restore script compares HMAC strings with shell `=` (not constant-time) and validates archive member names but not symlink/hardlink targets before extraction. Local disposable-only use limits exposure, but the production recovery procedure must protect authenticated backup files and extraction destination; test link-target traversal explicitly before relying on arbitrary archives.
- **P3 — Scheduler accepts broader cron syntax than it implements.** `backup-scheduler.sh` parses only minute, hour and day-of-week, ignores day-of-month/month fields, and falls back for nonnumeric values. Configuring a general five-field schedule can therefore execute on a different cadence than operators expect; document/scope supported schedule grammar.

### Dependencies requiring follow-up

- Read `infra/FIRST_DEPLOY.md`, role procedure, forward-recovery runbook, Compose backup service, client/server Dockerfiles and Git ignore rules.
- Inspect seed scripts and generated env handling to see whether baseline seed accounts are replaced or retained on fresh installation.
- Review all tests and socket/session/visitor source that the workflows claim to exercise. Do not run PG16 CI for this task.
- Continue auth/tenant workflows and frontend contracts; do not treat CI configuration as executed evidence.

No tests, migrations, deployment, backup or restore were executed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **69** files across Batches 1–6.
- Remaining current Git paths not fully reviewed: **346**, including documentation/artifacts and private/runtime candidates.
- Next batch: review deployment/role/recovery documentation and Compose storage wiring, then trace uploads and Google OAuth call sites.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 7 — Organization administration and platform admin services

- Exact reviewed file count: **2**.
- Modified-file diffs fully reviewed: **2**.
- Both services were read completely (940 and 1,150 lines); all modified hunks were reviewed.

Files reviewed in full:

1. `server/services/org_superAdmin.service.js` — modified; full file and diff.
2. `server/services/superAdmin.service.js` — modified; full file and diff.

### Findings

- **P1 — Platform-admin organization-admin deactivation bypasses the final-admin guard.** `org_superAdmin.service.js` protects the final active organization admin and serializes org-level deactivation/add/promotion using the organization row lock. `superAdmin.service.js` exposes a separate `deleteOrgAdminService` path that deactivates a role=`admin` row without checking for an eligible active replacement. If that path is available to platform admins, it can leave an organization without an active admin. Verify its route/controller and intended emergency override policy; current source has no guard.
- Organization-admin add/promotion paths lock the tenant and enforce plan admin/user capacity. The team-level final-admin checks are transactionally serialized by organization row locks; cross-path guard coverage still needs route-level confirmation.
- Staff updates validate first/last name and normalized phone in the changed organization service and catch unique constraints. However, role demotions to non-admin do not increment `session_version`; HTTP middleware re-reads DB role, but any already-authenticated Socket.IO authorization snapshot should be checked for prompt permission revocation.
- Organization admin deactivation increments `session_version` and selects a replacement; platform admin deactivation does too, but does not enforce replacement. Hard deletion of ordinary staff is tenant-scoped and nulls appointment references first; its socket revocation behavior requires route/socket follow-up.
- **P2 — Platform deactivation audit category is inaccurate.** `superAdmin.service.js` records admin deactivation as `delete_employee`, while migration 011 adds separate organization-admin audit actions. Verify the controller’s audit event and intended immutable action taxonomy; service itself does not use the new admin-specific enum value in this flow.
- **P2 — Organization admin profile updates do not lock the organization row.** They do not alter admin capacity, so this is not by itself a final-admin race; keep the org-lock requirement focused on role/capacity transitions.
- **P3 — Search/pagination limits are inconsistent.** Several organization service functions rely on caller-validated `page`/`limit`, while the plan list clamps to 500. Confirm route validation bounds every untrusted call before SQL pagination.

### Dependencies requiring follow-up

- Review the matching super-admin and organization-admin controllers/routes/middleware for reachability and authorization, then inspect Socket.IO room authorization/revocation behavior.
- Review role-change flows and hard-delete service call sites for session and socket invalidation.
- Inspect tests for last-admin concurrent deactivation, promotion, cross-tenant access and role revocation; do not treat prior mock results as current execution.
- Continue through remaining backend controllers/routes and frontend contracts.

No tests or database operations were run. No source files were changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **71** files across Batches 1–7.
- Remaining current Git paths not fully reviewed: **344**; includes docs, generated/private candidates and source/configuration.
- Next batch: inspect admin controller/route authorization and socket authorization call sites, then continue through remaining authentication and public visitor workflows.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 8 — Admin controllers and role-protected routes

- Exact reviewed file count: **4**.
- Modified-file diffs fully reviewed: **4**.
- The 608-line organization controller, 257-line platform controller and both route modules were read in full with complete diffs.

Files reviewed in full:

1. `server/contollers/org_superAdmin.controller.js` — modified; full file and diff.
2. `server/contollers/superAdminController.js` — modified; full file and diff.
3. `server/routers/org_superAdminRoutes.js` — modified; full file and diff.
4. `server/routers/superAdminsRoutes.js` — modified; full file and diff.

### Findings and route verification

- **Confirmed P1 — Platform super-admin can deactivate an organization’s last admin.** `server/routers/superAdminsRoutes.js` exposes `DELETE /delete-admin/:id` behind `protect` + `authorize("super_admin")`; `superAdminController.deleteOrgAdmin` calls the service reviewed in Batch 7. That service has no active-replacement count/guard. The organization-scoped route has a separate protected method that does guard the last admin. This is not merely a theoretical unmounted service.
- **P2 — Role demotion does not revoke active sessions/sockets.** `PUT /update-employee/:id` and `PUT /update-user/:id` are admin-only and call service updates that change a user role without incrementing `session_version`; their controller handlers do not disconnect that user’s sockets. `server/config/socket.js` authenticates once and joins user + organization rooms; organization events are emitted to the room. HTTP authorization re-reads current DB role, but existing sockets remain connected with their original room membership. This is distinct from the cross-instance problem: even in a single instance, role-change flow does not invoke the local disconnect registry.
- **P2 — Platform admin deactivation emits the wrong audit taxonomy.** Reachable `DELETE /delete-admin/:id` calls `deleteOrgAdminService`, which records action `delete_employee` rather than the organization-admin action names added in migration 011. Organization-scoped admin deactivation records `delete_organization_admin` in the controller. Audit reporting therefore classifies the platform action differently.
- `GET /get-org/:id` is super-admin protected, but the controller sends a response only when the service returns an organization; a missing ID falls through without a response. It should be a 404 path; requests can remain pending. Other newly added super-admin detail endpoint returns a 404 explicitly.
- Organization routes use `organizationAdminOnly` for tenant organization setting changes and org-admin lifecycle operations; the other staff mutations remain protected by role middleware. Platform-admin routes reviewed here require `super_admin`.
- **P3 — Bulk import failures return uploaded row objects.** The controller includes each failed CSV row in the JSON response and records the result set in an audit record. This is intentionally returned to the importing admin, but it duplicates all submitted fields into immutable audit storage and should be minimized to row number, normalized email or masked identifier, and reason if the audit policy does not require full submitted row values.
- No tests or real HTTP calls were run; route protection conclusions are from source wiring only.

### Dependencies requiring follow-up

- Review socket event payloads and browser listeners to determine the data impact of stale room membership (the server currently emits appointment-update signals, not full appointment objects, based on current source search).
- Review validation middleware/schema bounds for bulk imports, update-user payloads, IDs, pagination and settings.
- Review direct auth routes/services, deactivation behavior for platform users and mail/OAuth upload callsites.
- Continue remaining backend services/controllers and frontend clients; do not mark entire modules reviewed based on this batch.

No source change, database operation, test, or external access occurred.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **75** files across Batches 1–8.
- Remaining current Git paths not fully reviewed: **340**, including documentation/artifacts and private/runtime candidates.
- Next batch: follow auth and staff role-update socket behavior through tests and client contracts; inspect remaining security-critical routes/services.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 9 — Git ignore and frontend build-context boundaries

- Exact reviewed file count: **4**.
- Modified-file diffs fully reviewed: **0**; all four files are unchanged from HEAD.

Files reviewed in full:

1. `.gitignore` — tracked; full file.
2. `client/.gitignore` — tracked; full file.
3. `client/.dockerignore` — tracked; full file.
4. `client/Dockerfile` — tracked; full file.

### Findings and metadata-only check

- Metadata-only check (no file contents opened): `git ls-files` yielded **26 tracked upload/image paths**, all 26 current files were JPG, totaling **518,073 bytes**. Paths, names, pixels and metadata tags were not output or exported. These files remain tracked; ignore rules do not retroactively untrack them, and they were not removed.
- Backend `.dockerignore` (Batch 3) excludes uploads and data/uploads from its build context. Frontend `.dockerignore` excludes environment files and key/certificate extensions; it has no runtime photo concern because the frontend build context is separate.
- **P2 — Git ignore coverage does not include the configured nested runtime path.** The root `.gitignore` covers `/uploads/*`, `uploads/*` and `server/uploads`, but `git check-ignore --no-index` showed that synthetic `server/data/uploads/visitor_photos/future.jpg` and `data/uploads/...` paths are not ignored. Workflow sets container `UPLOAD_BASE_DIR=/app/data/uploads` and production data is mounted outside the repository, so the normal production path is external; however any local host/runtime copy under `server/data/uploads` can be accidentally added. No ignore rule was changed.
- Synthetic ignore check confirmed future files under `server/uploads/visitor_photos/` and root `uploads/visitor_photos/` are ignored. Docker context exclusions are source-configured only; no image build was run.

### Dependencies requiring follow-up

- Trace the configured runtime upload path in Compose, init settings and developer commands; add nested host paths to Git ignore if they can be created inside the checkout (requires a code/doc change, not performed in this audit).
- Review remaining tests and scripts for runtime photo output paths; preserve the 26 tracked artifacts until separately authorized.
- Continue the remaining backend/frontend source and full-diff review queue.

No visitor-photo contents were read; no files were staged, deleted, or rewritten. No image was built.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **79** files across Batches 1–9.
- Remaining current Git paths not fully reviewed: **336**, including audit documentation, other docs, generated/private candidates and source/configuration.
- Next batch: return to auth/receptionist API contracts and upload/photo tests, then continue the full queue by user priority.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 10 — Appointment list and appointment detail API

- Exact reviewed file count: **3**.
- Modified-file diffs fully reviewed: **3**.
- The 429-line service, controller and route module were read in full; each complete HEAD diff was inspected.

Files reviewed in full:

1. `server/services/appointmentService.js` — modified; full file and diff.
2. `server/contollers/appointmentController.js` — modified; full file and diff.
3. `server/routers/appointmentRoutes.js` — modified; full file and diff.

### Findings

- Past appointments are filtered by local `Asia/Kolkata` calendar date and server-paginated in descending `date_time` with `id DESC` tie-break; the modified list query adds tenant-scoped joins and includes appointment pass/status/photo fields. Ordering behavior is stable by source inspection, not runtime-tested.
- **P2 — Explicit appointment date filter uses a different timezone basis.** The list’s type classification uses `DATE(a.date_time AT TIME ZONE 'Asia/Kolkata')`, while the explicit `date` filter is `a.date_time::date = date` and therefore depends on the PostgreSQL session timezone. Same UI day can include/exclude a different instant near midnight. Align filter with the displayed timezone or document the contract.
- **P2 — New appointment detail endpoint excludes receptionist role.** `GET /appointments/:appointmentId` requires `admin` or `user`, while receptionist routes elsewhere support appointment actions and the quick-check-in route. Confirm intended receptionist view/detail workflow; a valid receptionist can receive 403 if this detail endpoint is used.
- Appointment detail query and list are scoped by `a.organization_id = login_user.organization_id` and join visitors on matching organization, reducing cross-tenant reads. API tests were not run.
- **P3 — Appointment list pagination values are not bounded in controller.** `page` and `limit` are parsed with `Number(...) || default` but lack positive/max validation in this route; negative/oversized values reach SQL. Check centralized validation and add bounded query schema if none exists.
- Public `check-slug/:slug` returns only active org metadata and is separate from protected appointment APIs; its rate limiting depends on the global application limit recorded in Batch 2.

### Dependencies requiring follow-up

- Trace appointment create/approve/reject/checkout transitions through appointment and employee/receptionist services, including approval token service already reviewed in Batch 2.
- Confirm frontend appointment date and detail-page route contracts and receptionist role navigation.
- Inspect relevant appointment ordering and HTTP integration tests; no tests run in this audit batch.

No database access or source changes occurred.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **82** files across Batches 1–10.
- Remaining current Git paths not fully reviewed: **333**.
- Next batch: inspect appointment action services/controllers and receptionist/check-in APIs, then review their client contracts and regressions.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 11 — Appointment decisions, checkout and vehicle API

- Exact reviewed file count: **3**.
- Modified-file diffs fully reviewed: **3**.
- All files read completely; complete diffs for both modified tracked files were reviewed. The organization route wiring for these methods was already fully reviewed in Batch 8; focused route-line checks were repeated.

Files reviewed in full:

1. `server/contollers/receptionistController.js` — modified; full file and diff.
2. `server/services/receptionist.service.js` — modified; full file and diff.
3. `server/contollers/vehicleController.js` — modified; full file and diff.

### Findings

- **P2 — Invalid approval payloads are treated as rejection.** `checkIsApprove` maps only `true`/`"true"` to approval; every other value, including missing or malformed input, becomes `false` and invokes the rejection path. The route has no schema validator. A malformed client request can therefore perform a consequential rejection instead of receiving a 400.
- **P2 — Checkout relies on approved state but does not explicitly reject legacy rejected/approved conflicts.** The conditional update requires `is_approve IS TRUE` and an open checkout, but does not test `is_rejected IS FALSE`. Migration 001 adds a NOT VALID conflict constraint and migration 005 validates it; legacy/drifted rows can only be assumed clean after successful validation. Keep this state precondition explicit or make the release gate prove all rows are validated.
- Decision/update queries are tenant-scoped and conditional: approval/rejection only acts on pending, open rows; pass IDs are generated only on approval and never overwritten by `setPassId`; checkout requires approved + nonempty pass ID + no existing checkout. Concurrent duplicate state transitions fail the conditional update.
- **P2 — Mutations can commit before later audit/email side effects fail.** Service state changes are committed by their SQL statement/transaction before controller-side audit and notification calls. A later audit/email failure can return an error after the appointment has already changed; a client retry may then see a conflict. Use an outbox or clear “state succeeded, notification failed” semantics if reliable notification is required. This is an operational consistency risk, not a failed state transition.
- `getEmployeeVehicles` and `getVisitorVehicles` are organization-filtered, bounded to 100 rows and search text to 100 characters. Employee profile vehicle lookup also checks organization. Vehicle creation scopes employee ownership through the authenticated tenant, repairs only a null legacy `Employee.organization_id` after joining the user to the same organization, and maps uniqueness conflict to 409. No SQL/database integration was run.
- The reviewed receptionist routes for pass assignment, approval/rejection, and checkout allow `admin` and `user`; `receptionist` role is not in those specific route authorization lists. Confirm product policy before describing the “receptionist” title as role-enabled.
- No tests were run.

### Dependencies requiring follow-up

- Inspect validation schemas and clients for approval payload encoding, appointment state transitions and the exact role paths used by receptionist screens.
- Review notification service failure behavior and app API error mapping so a committed action is not mistaken for an uncommitted one.
- Inspect remaining visitor check-in services, appointment tests, frontend API clients and role navigation.

No database or production access occurred; no code was changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **85** files across Batches 1–11.
- Remaining current Git paths not fully reviewed: **330**.
- Next batch: continue check-in/public visitor and notification contracts, then revisit service tests and frontend appointment flows.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 12 — Public and portal prescheduling client/API contract

- Exact reviewed file count: **3**.
- Modified-file diffs fully reviewed: **3**.
- Full current contents of all three components/modules were read; each modified HEAD diff was inspected in full.

Files reviewed in full:

1. `client/src/pages/employee/PreSchedule.tsx` — modified; full file and diff.
2. `client/src/lib/features/visitor-check-in/visitorApi.ts` — modified; full file and diff.
3. `client/src/components/appointment/PrescheduleForm.tsx` — modified; full file and diff.

### Findings

- **Confirms Batch 2 P2 profile-integrity issue.** Public self-serve page collects visitor profile data and sends only the host email OTP (`otp_email: empEmail`, one `otp`); its typed request has no visitor-owned OTP proof. Backend consumes the host’s `employee_preschedule` proof and may overwrite an existing visitor profile from submitted values. Do not treat frontend field validation as visitor identity verification.
- Portal “Other host” sends the logged-in org portal account’s OTP challenge (without an employee email in the send payload) while carrying a separate host name/phone/optional email in the appointment request. Confirm the route enforces the logged-in account proof and communicates that the invitation for “Other” is not proof that the other named person owns the profile; client source alone does not establish backend enforcement.
- The public page removed the prior Google Calendar status probe and gates OTP by valid email syntax; membership is authoritatively checked by the backend on code send/verify. It retains OTP reset when the host email changes and requires OTP verification before submit.
- RTK Query endpoints for these OTP/submit flows set `skipToast: true`; the portal component owns semantic success/error toasts, preventing duplicate global notifications in this path.
- The same RTK module defines receptionist visitor/profile/appointment lookup and OTP/check-in contracts; its required tenant identity is not supplied by browser organization ID, but route/controller integration remains a separate backend authority check. No tests were run.

### Dependencies requiring follow-up

- Review `server/contollers/employeeController.js`, `server/services/employeeServices.js` and `employeeRoutes.js` together with the portal endpoints to verify auth middleware, host OTP purpose scope, and existing-profile mutation (backend files were fully read in Batch 2; inspect focused callsite lines as needed).
- Review `client/src/lib/features/employee/employeeApi.ts`, employee search selector, receptionist quick-check-in component and route/nav guards.
- Review tests for behavior rather than field-shape only; no app execution occurred.

No code changed and no external service was called.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **88** files across Batches 1–12.
- Remaining current Git paths not fully reviewed: **327**.
- Next batch: review employee search, quick-check-in UI/API wiring and role navigation; then continue client/backend module queue.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 13 — Receptionist quick check-in and employee search client

- Exact reviewed file count: **3**.
- Modified-file diffs fully reviewed: **1**.
- All current source contents were read completely. The modified RTK Query module diff was inspected in full. Backend search route/controller/service were traced to the already fully reviewed backend modules.

Files reviewed in full:

1. `client/src/components/appointment/ReceptionistQuickCheckIn.tsx` — untracked; full file reviewed.
2. `client/src/components/EmployeeSearchSelect.tsx` — unchanged; full file reviewed.
3. `client/src/lib/features/employee/employeeApi.ts` — modified; full diff reviewed.

### Findings

- **P2 — Stale async search results can overwrite the current receptionist selection.** Visitor search clears the displayed matches on input edit, but an earlier in-flight search can resolve later and repopulate those matches. Enter-key submission is not guarded by the same loading disable as the visible button. Prescheduled lookup similarly clears an appointment when the reference changes, but an earlier lookup can finish afterward and restore the old appointment. Results are tenant-scoped by the backend; this is a wrong-record selection/correctness risk, not evidence of cross-tenant exposure. Use request sequencing or abort/ignore stale responses and bind rendered results to the submitted query/reference.
- Employee directory search is protected by `protect` and `authorize('admin','user','receptionist')`; the controller resolves the requested slug, requires an active org/plan and checks the authenticated user's `organization_id` matches. The SQL binds the organization, limits results to 10 and returns names/email/position/department but not phone. The client displays the email for host disambiguation. The service role filter excludes `receptionist` accounts although the route permits them as callers; confirm whether receptionist accounts are allowed to be selected as appointment hosts.
- The quick check-in UI requires explicit identity confirmation, email OTP verification and a captured current photo before enabling submission. It uses server-provided appointment eligibility, fresh idempotency keys for changed payloads, and a ref lock to prevent concurrent local submissions. Backend validation remains authoritative; no live request or database test was run.
- Prescheduled vehicle declaration fields are not enforced by a form-level submit and the visitor vehicle number input has no `required` attribute. Whether a number is mandatory when `is_vehicle` is true is not explicit in the reviewed UI contract; confirm the business rule and server validation before classifying as a defect.
- `EmployeeSearchSelect` exposes host email and position in its same-tenant authenticated dropdown. It clears selected employee and “Other” host fields when the query changes; outside-click behavior closes the dropdown. Accessibility and OTP child-component behavior still require review of shared components.

### Dependencies requiring follow-up

- Review `client/src/pages/admin-check-in/CheckIn.tsx`, `client/src/components/appointment/CheckInForm.tsx`, remaining appointment detail/form/table components and their query/cache transitions.
- Review `client/src/components/OTPVerification.tsx` and the route guard/navigation files before closing receptionist role behavior and keyboard accessibility.
- Confirm allowed host account roles and whether visitor vehicle registration is conditionally mandatory; no policy inferred from frontend alone.

No tests were run. No application, database or production state was changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **91** files across Batches 1–13.
- Remaining current Git paths not fully reviewed: **324**, including documentation, generated/private candidates and source/configuration files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 14 — New visitor check-in flow and form

- Exact reviewed file count: **2**.
- Modified-file diffs fully reviewed: **2**.
- Read all 1,255 lines of the check-in page in sequential sections and all 358 lines of the form; reviewed both complete diffs. Traced OTP/check-in RTK endpoints and required-photo route middleware to already reviewed API/backend files.

Files reviewed in full:

1. `client/src/pages/admin-check-in/CheckIn.tsx` — modified; full diff reviewed.
2. `client/src/components/appointment/CheckInForm.tsx` — modified; full diff reviewed.

### Findings

- **P2 — Changing the email after returning-profile autofill leaves the previous visitor's fields in the form.** Email edit resets OTP sent/verified and the “returning profile found” indicator, but it does not clear the saved first/last name, phone, company, position or equipment values populated after verifying the prior email. If the new email has no saved profile, a new check-in can submit those stale values under the newly verified email. Clear profile-derived values on email change, or distinguish user-entered fields from autofilled profile values and reset only the latter. Backend OTP remains required and photo is attached as required by both client guard and route middleware.
- The email/code mutations use `skipToast: true` and this page owns feedback, avoiding duplicate global + local toast ownership for this flow. The check-in mutation also skips global toasts.
- `CheckInForm` adds a visible purpose label and marks “Other host” email optional while retaining format validation. Walk-in photo is required at UI and server route; missing photo is rejected by `requireVisitorPhoto` before the check-in controller. No runtime request was sent.
- **Unverified policy dependency:** submission computes `is_vehicle` as checked AND a nonempty vehicle number, and `is_laptop` as checked AND all three laptop fields nonempty. A checked declaration with incomplete details is silently recorded as false. The form labels these details as requested but does not mark them required; confirm the intended data rule before changing behavior.
- The page has a form-level lock against duplicate concurrent submits, but idempotency across a lost response/reload is not implemented on this legacy walk-in endpoint. This is distinct from the receptionist quick-check-in idempotency receipt flow. Existing policy for accidental retry needs integration-level assessment before asserting duplicate visits are prevented server-side.
- `CheckIn.tsx` retains a large fully commented prior implementation before the active component. It has no runtime effect but adds review/maintenance noise.

### Dependencies requiring follow-up

- Read the complete visitor Zod schema and employee/visitor selector fields to confirm which profile and device fields are required, then continue appointment form/list/detail components.
- Check role guards against the rendered “New Visitor” tab and server authorization, and review camera/OTP shared components. No tests were run.

No database, production, or application state was changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **93** files across Batches 1–14.
- Remaining current Git paths not fully reviewed: **322**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 15 — Appointment filters, legacy form and reporting export

- Exact reviewed file count: **3**.
- Modified-file diffs fully reviewed: **0** (all three files are unchanged in the worktree).
- Read complete current contents. The legacy appointment form has no active code: its entire component implementation is commented and repository search finds no imports or exports referencing it.

Files reviewed in full:

1. `client/src/components/appointment/AppointmentFilters.tsx` — unchanged; full file reviewed.
2. `client/src/components/appointment/AppointmentForm.tsx` — unchanged; full file reviewed; entirely commented/unused.
3. `client/src/components/appointment/AppointmentReportDownload.tsx` — unchanged; full 708-line file reviewed in sequential sections.

### Findings

- **P2 — Appointment filter icon-only controls lack accessible names.** The clear-search button and clear-date button render only an X icon without `aria-label`/visually-hidden text. The search input also relies on placeholder text rather than an explicit accessible label. Keyboard operation remains available, but screen-reader identification is inadequate.
- The export component catches errors and logs a generic `console.error`, but the RTK endpoint does not set `skipToast`, and `baseQueryWithToast` emits an error toast for failed mutations. Thus a user-visible error notification exists; the local catch still does not provide contextual feedback or retry guidance.
- **P2 — Download object URL is revoked immediately after synthetic click.** The report blob URL is revoked synchronously after `a.click()`. This can race browser download consumption in some engines; retain/revoke after the browser has started the download or use an established helper.
- Date-range validation prevents `fromDate > toDate`; output format is selected from a closed enum. Backend authorization and export range limits were not retested here.
- `AppointmentForm.tsx` is dead commented implementation and is not imported by active source. It should not be confused with the current check-in flow.

### Dependencies requiring follow-up

- Inspect `AppointmentTable`, its column/cell renderers, detail sheet/page, pass ID dialog/card and appointment RTK API together. No browser or API tests were run.

No application or database state was changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **96** files across Batches 1–15.
- Remaining current Git paths not fully reviewed: **319**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 16 — Appointment list, action cells and table states

- Exact reviewed file count: **4**.
- Modified-file diffs fully reviewed: **3**.
- Read all source contents completely and inspected every diff hunk for the modified files.

Files reviewed in full:

1. `client/src/components/appointment/AppointmentTable.tsx` — modified; full diff reviewed.
2. `client/src/components/appointment/table/column.tsx` — modified; full diff reviewed.
3. `client/src/components/appointment/table/data-table.tsx` — modified; full diff reviewed.
4. `client/src/components/appointment/table/appointment-cells.tsx` — untracked; full file reviewed.

### Findings

- **P2 — Changing a server-side filter does not reset pagination.** Search changes eventually set page 1, but date changes and TanStack status/type filters only update filter state. On a later page, a newly narrowed query can return no rows even though matching appointments exist on page 1. Reset pagination for each filter/search change.
- **P2 — Pass ID sort is client-page-only while appointment pagination is server-side.** The new header toggles TanStack sorting for only the 10 currently loaded rows; it does not request server sorting. The control implies global ordering and can mislead users about pass-ID order across pages. Remove the sort affordance or make ordering server-side.
- **P2 — Past table prints visitor phone in the row and exposes appointment identifiers and details to every role that can reach this route.** The API’s route authorization and frontend role route visibility need to be checked together; this review does not establish an unauthorized exposure. Within authorized table access, phone display is more PII than is needed to identify the row and should be policy-reviewed.
- Centralized approve/reject/checkout confirmation prevents repeat clicks with a lock and pending disabled state, surfaces success/failure toasts, and attempts focus restoration with an appointment-results fallback when checkout removes its trigger. Action eligibility and backend role authorization still need route/navigation cross-check.
- Initial API failure is distinct from empty results; stale cached rows produce an explicit refresh warning. Retry calls RTK Query refetch. The table itself remains a ten-record server page; local filtering/sorting behavior must not be mistaken for global server ordering.
- Existing appointment state badges prioritize `check_out`, then `is_approve`, then `is_rejected`; malformed legacy rows with both approve and reject set display “Approved.” The migration constraint/release validation is relied upon to exclude that state.
- No UI, browser, or backend tests were executed.

### Dependencies requiring follow-up

- Review detail sheet/page, pass-ID dialog/card, appointment API and route/nav roles. Confirm phone visibility policy and whether receptionist users are meant to reach decision endpoints.
- Verify filter reset and server pagination behavior with mocked/browser tests in the appropriate test phase; not run as part of this audit.

No app, database or production state changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **100** files across Batches 1–16.
- Remaining current Git paths not fully reviewed: **315**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 17 — Appointment details, pass assignment and printable card

- Exact reviewed file count: **4**.
- Modified-file diffs fully reviewed: **2**.
- Read the complete files and the full diffs for the modified detail sheet and pass-ID dialog. Searched imports and confirmed the sheet is currently unused; the new appointment detail page is the active detail route.

Files reviewed in full:

1. `client/src/components/appointment/AppointmentDetailSheet.tsx` — modified; full diff reviewed; currently orphaned from active source.
2. `client/src/components/appointment/SetPassIdDialog.tsx` — modified; full diff reviewed.
3. `client/src/components/appointment/VisitorPassCard.tsx` — untracked; full file reviewed.
4. `client/src/pages/appointment/AppointmentDetailsPage.tsx` — untracked; full file reviewed.

### Findings

- The active detail page gates pass printing on an approved, non-rejected appointment with a nonempty pass ID. The shared card includes visitor contact details and a QR payload containing organization ID + pass ID; the current renderer itself does not validate the appointment state, so all call sites must retain the gate. This QR is an identifier payload, not a demonstrated authorization credential or implemented check-out scanner.
- The pass-ID RTK mutation does not set `skipToast`, so non-2xx errors (including 409) are shown by the global mutation error toaster. Its `invalidatesTags` callback invalidates appointment data on errors as well as success, refreshing the open detail query/list. The dialog's 409 catch closes the dialog; the server error toast still communicates the conflict. Success is locally notified once because the base query emits only errors.
- The backend `setPassId` operation remains the security boundary. Route/service source checks confirmed tenant matching, approved-only assignment, rejection of checked-out rows, no pass-ID overwrite, and collision handling; the detail query is invalidated after success/conflict. No database-backed/concurrent test was run.
- The modified detail sheet now calls `onRequestSetPassId` then opens another dialog, but repository search finds no active import/caller; treat it as orphaned implementation, not the current active flow.
- Visitor pass print card is vertical 54 × 85.6 mm and A4 positioning is applied in print styles; card rows include mobile/email, host/date and optional declared assets. No browser rendering/print test was run, so clipping, QR scan reliability and cross-browser print behavior remain unverified.
- `AppointmentDetailsPage` has explicit loading/error/retry states and shows the authenticated appointment details returned by the ID endpoint. Route authorization/role reachability must be checked with `AppointmentTable` navigation and API client next.

### Dependencies requiring follow-up

- Review the complete appointment RTK API and the corresponding route/controller/service for detail, pass assignment, approval and checkout. Cross-check role access for the active details route.
- No tests, browser printing or database calls were performed.

No source implementation was changed; only audit documents were updated.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **104** files across Batches 1–17.
- Remaining current Git paths not fully reviewed: **311**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 18 — Appointment API, client bootstrap and role routes

- Exact reviewed file count: **12**.
- Modified-file diffs fully reviewed: **4**.
- Read full current source and all diffs for modified files. Traced appointment detail/pass assignment queries through already-reviewed Express routes/controllers/services.

Files reviewed in full:

1. `client/src/lib/features/appointment/appointmentApi.ts` — modified; full diff reviewed.
2. `client/src/lib/features/baseQuery.ts` — modified; full diff reviewed.
3. `client/src/lib/features/api.ts` — unchanged.
4. `client/src/App.tsx` — unchanged; not mounted by `main.tsx`.
5. `client/src/AuthLoader.tsx` — unchanged.
6. `client/src/ProtectedRoute.tsx` — unchanged.
7. `client/src/PublicRoute.tsx` — unchanged.
8. `client/src/router.tsx` — modified; full diff reviewed.
9. `client/src/contants.ts` — unchanged.
10. `client/src/lib/features/auth/authSlice.ts` — unchanged.
11. `client/src/lib/store.ts` — unchanged.
12. `client/src/main.tsx` — modified; full diff reviewed.

### Findings

- **P1 — A server-supported `receptionist` role has no protected client route.** Backend authorization and the quick check-in capability explicitly include `receptionist`, and `CheckIn.tsx` computes feature access for that role. But frontend `UserRole`/`ROLES` omit it, `homePathForRole` falls back to `/`, and `/user` only admits literal `user`. A receptionist session therefore cannot reach the new client check-in flow despite the backend role support. Confirm the intended role mapping and add a guarded route/menu/home mapping if `receptionist` is provisioned.
- Appointment detail API query provides the `Appointments` tag. Pass-ID mutation invalidates that tag on success and errors, including 409, so the active detail view refreshes after a concurrent assignment. Its error is surfaced once by global mutation toast; success is local once. Checkout/approve skip global toast and table owns feedback.
- Appointment decision payload includes a client `user` object, but the traced server controller/service use `req.user`; client actor details are not trusted as the authorization identity. API route decisions and detail reads allow `admin` and `user`, not `receptionist`.
- `baseQueryWithToast` reports mutation errors only, while page/query errors are expected to be represented by query states. It does not emit generic success toasts, supporting single local success feedback ownership. One custom Toaster is mounted from `main.tsx`.
- `AuthLoader` checks failed `/me` results before cached success, avoiding stale cached user data from re-authenticating after failed refetch. It disables automatic refetch on focus/reconnect, so a currently mounted session is not proactively revalidated on those events; requests still encounter backend authorization on each call.
- `App.tsx` is not the active app entry: `main.tsx` mounts `RouterProvider` and leaves `<App />` commented. Treat it as legacy/unreachable source.
- Existing tests were not run; role availability and actual frontend navigation were not browser-tested.

### Dependencies requiring follow-up

- Review `ManageAppointment.tsx`, `AdminLayout.tsx`, `DashHome.tsx` and role menus to determine whether the receptionist role has a separate supported mapping or whether the backend role is dormant. Review user/session API handling next.
- No tests, browser checks, database access or production access occurred.

No implementation changes were made.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **116** files across Batches 1–18.
- Remaining current Git paths not fully reviewed: **299**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 19 — Appointment navigation, layout and dashboard tasks

- Exact reviewed file count: **5**.
- Modified-file diffs fully reviewed: **3**.
- Read full source and complete diffs where changed. The dashboard task list and router were cross-checked against the role constants reviewed in Batch 18.

Files reviewed in full:

1. client/src/pages/appointment/ManageAppointment.tsx — modified; full diff reviewed.
2. client/src/layouts/AdminLayout.tsx — modified; full diff reviewed.
3. client/src/components/dash/DashHome.tsx — modified; full diff reviewed.
4. client/src/components/dash/DashHomeCard.tsx — unchanged.
5. client/src/tasks.tsx — unchanged.

### Findings

- **P1 — Role routing concern from Batch 18 is corroborated by dashboard task targets.** Dashboard renders RECEPTIONIST_TASKS for every non-super-admin/admin role, linking visitor/check-in routes under /user. But the /user route guard allows only user and the shared role constants have no receptionist member. If the backend's explicitly supported receptionist account role is provisioned, the dashboard links lead to redirects and home resolution falls back to /.
- ManageAppointment invalidates RTK Appointments queries in response to four socket events and cleans up exact listeners. It preserves tab selection in ?tab= and uses the search parameter to re-key child tables. The socket handshake/revocation limitations remain as documented in Batch 1.
- No application-level role-based filtering occurs inside the dashboard card list; its tasks input is role-selected, while route guards remain the access boundary. The home page subtitle also treats any unknown role as receptionist.
- **P2 — Nested main landmark on dashboard.** AdminLayout renders the route outlet inside <main id="main-content">, while DashHomeCard renders another <main>. On dashboard routes this creates nested main landmarks, which is invalid landmark structure for assistive technology. Change the card wrapper to a neutral section/div or remove the outer landmark in a compatible layout.
- Birthday notifications append to unbounded in-memory state for the page lifetime and use array index keys; low-severity maintainability/runtime growth concern, not an immediate authorization defect. No test was run.

### Dependencies requiring follow-up

- Review shared header/mobile navigation and any additional role-based menus against the route tree; inspect Socket.IO client initialization/session handling and notification event contract.
- No browser or socket tests were executed.

No app, database or production state changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **121** files across Batches 1–19.
- Remaining current Git paths not fully reviewed: **294**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 20 — Header, client socket, auth API and shared types

- Exact reviewed file count: **4**.
- Modified-file diffs fully reviewed: **3**.
- Read full current source and all diffs for changed files; traced MFA setup payload to the already reviewed authentication route/controller.

Files reviewed in full:

1. `client/src/components/header/Header.tsx` — modified; full diff reviewed.
2. `client/src/lib/utils/socket.ts` — unchanged; full file reviewed.
3. `client/src/lib/features/auth/authApi.ts` — modified; full diff reviewed.
4. `client/src/types.ts` — modified; full diff reviewed.

### Findings

- **P1 — Authenticator enrollment sends no reauthentication proof.** `useSetupAuthenticatorMutation` is typed to accept `{ reauthToken }`, and `AuthenticatorSettings` calls it with the token returned by recent password verification, but the RTK endpoint's `query: () =>` drops the argument and sends an empty POST. Server controller requires `req.body.reauthToken` and rejects missing proof with 401. MFA setup cannot complete through this client until the token is included in request body.
- **P2 — Header logout does not explicitly disconnect the client Socket.IO singleton.** The sign-out mutation clears Redux and resets RTK cache after server success, but `disconnectSocket()` is never called by any client caller. Server-side session registry may disconnect this socket locally; explicit client teardown would prevent lingering/reconnect attempts and should be verified with real logout/socket tests. Cross-instance revocation remains separately unresolved.
- Socket client uses websocket-only transport, cookie credentials and bounded automatic reconnection. It logs connection ID, disconnect reason and connect-error message; no auth token or OTP is logged in this file. `ManageAppointment` and dashboard subscribe/cleanup exact events.
- The shared `User.role` union only represents super_admin/admin/user, corroborating that the separately supported backend receptionist role is absent from frontend types/routes.
- Header logout dispatches Redux clear/cache reset only when the server logout mutation succeeds. Both Header and RTK lifecycle log generic logout failures; global mutation toast owns user-visible error. Header uses one actual button as the dropdown trigger (no nested interactive elements).

### Dependencies requiring follow-up

- Review complete `AuthenticatorSettings.tsx` to trace password reauthentication, enrollment state, errors, cancellation, MFA activation and role gating. Review auth forms/profile UI and any APIs that alter session state.
- Real Socket.IO logout, password change/reset, MFA and deactivation browser/session tests remain unrun.

No app, database or production state changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **125** files across Batches 1–20.
- Remaining current Git paths not fully reviewed: **290**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 21 — Authenticator MFA settings workflow

- Exact reviewed file count: **1**.
- Modified-file diffs fully reviewed: **1**.
- Read all 603 lines in sequential sections and inspected every hunk in its worktree diff; cross-traced setup, reauthentication and cancel endpoints to the auth API and server controller.

Files reviewed in full:

1. `client/src/pages/settings/AuthenticatorSettings.tsx` — modified; full diff reviewed.

### Findings

- **Confirms Batch 20 P1: enrollment cannot get past setup request.** Settings obtains a short-lived reauthentication token and passes it to the setup mutation, but the mutation drops the body. Server requires the token in `req.body`, so this request receives 401 and setup QR/secret is not generated.
- **P2 — Reauthentication dialog Cancel only closes the dialog; it retains the password string in React state.** The value is cleared when beginning a new setup, but should also be cleared when the dialog closes/cancels to minimize credential lifetime.
- Inline MFA setup/disable errors are accessible through `role=alert`, but corresponding mutations do not all use `skipToast`; global mutation errors can appear alongside inline errors. This is one toast plus inline text, not duplicate toast providers. Consider one clear owner for failure feedback.
- Server-driven plan feature remains authoritative for setup routes; UI feature check shows Super Admin override and blocks enrollment where `mfa_security` is unavailable. Existing enabled MFA can still be disabled with password plus current OTP.
- Email-code auth-way toggle updates local user state on success and rolls back optimistic state on failure; no user-controlled secret is logged. Password and OTP input values are not placed in logs.
- No integration tests or browser checks were run; enrollment success remains blocked by the confirmed dropped token even before server integration evidence.

### Dependencies requiring follow-up

- Review login, password reset, MFA challenge components, settings container and password/profile forms together with their validation schemas and APIs.
- No implementation changes were made.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **126** files across Batches 1–21.
- Remaining current Git paths not fully reviewed: **289**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 22 — Sign-in, password recovery and OTP screens

- Exact reviewed file count: **6**.
- Modified-file diffs fully reviewed: **4**.
- Read the complete current source of all six files; inspected all hunks of each modified file's diff. `ForgetPassword.tsx`'s large replacement diff was read in sequential sections. Cross-traced login challenges, recovery OTP and reset-password behavior to the auth API, controller, service and route.

Files reviewed in full:

1. `client/src/pages/Auth.tsx` — modified; full diff reviewed.
2. `client/src/pages/ForgetPassword.tsx` — modified; full diff reviewed.
3. `client/src/pages/settings/ChangePassword.tsx` — modified; full diff reviewed.
4. `client/src/components/OTPVerification.tsx` — modified; full diff reviewed.
5. `client/src/components/OTPVerification/index.tsx` — unchanged; full file reviewed.
6. `client/src/layouts/AuthLayout.tsx` — unchanged; full file reviewed.

### Findings

- **P2 — Recovery validation failures have two user-facing error channels.** `OtpVerify` and `ResetPassword` RTK mutations do not set `skipToast`, while `ForgetPassword` catches their failures and renders an inline `role=alert`; shared `baseQuery` also owns a mutation error toast. Invalid/expired OTP and reset failures therefore show a global toast plus page alert. This is duplicate feedback, though not duplicate Toaster providers.
- Password recovery sends a purpose-specific reset OTP. `otp-verify` checks the `password_reset` purpose without consuming the code; reset consumes it transactionally with password update and increments `session_version`. This two-step usage is consistent with the backend contract. The client verified flag is only UI gating; the reset service independently requires and consumes the valid OTP.
- Login UI handles `otpRequired` and `requires2FA` challenge responses. The server emits mutually exclusive branches: enabled TOTP returns only a TOTP challenge; email OTP is allowed only when TOTP is disabled and email OTP is enabled; otherwise a session is issued after password verification. Email OTP verification is bound to its login challenge and purpose. No client-side bypass was identified in the inspected flow.
- Change-password mutation explicitly sets `skipToast`, so its local error toast is the only error toast; success feedback is local after successful mutation. Backend verifies current password, distinguishes reuse, enforces server password policy and increments session version while returning the new version for the current session cookie.
- OTP entry labels digits accessibly and supports paste; the unchanged alternate OTP component retains a `console.log(pathname)` statement, which logs only the current route path (not a secret) and appears to be diagnostic noise.
- Password recovery's new compact form removes previously persisted challenge state and the demo MFA recovery flow. No password, OTP or recovery token is persisted by the new screen.

### Dependencies requiring follow-up

- Continue with profile/password policies, settings and organization APIs; preserve auth role and session-version contracts when reviewing those files.
- No tests or build were run as part of this audit batch.

No app, database or production state changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **132** files across Batches 1–22.
- Remaining current Git paths not fully reviewed: **283**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.
## Batch 23 — Shared schemas, form controls, server validators and response helpers

- Exact reviewed file count: **21**.
- Modified-file diffs fully reviewed: **9**.
- Read complete current contents for all 21 files and every diff hunk for all modified files. Followed shared password/name/phone rules across client and server validation.

Files reviewed in full:

1. client/src/schema/passwordSchema.ts — untracked.
2. client/src/schema/signInSchema.ts — unchanged.
3. client/src/schema/userSchema.ts — unchanged.
4. client/src/schema/visitorSchema.ts — modified; full diff reviewed.
5. client/src/schema/employeeSchema.ts — modified; full diff reviewed.
6. client/src/schema/orgAdminSchema.ts — modified; full diff reviewed.
7. client/src/schema/platformAdminSchema.ts — modified; full diff reviewed.
8. client/src/schema/createOrganizationSchema.ts — modified; full diff reviewed.
9. client/src/schema/planSchema.ts — unchanged.
10. client/src/schema/staffFields.ts — untracked.
11. client/src/components/form/FormFields.tsx — modified; full diff reviewed.
12. server/validations/authValidations.js — modified; full diff reviewed.
13. server/validations/superAdminValidations.js — modified; full diff reviewed.
14. server/validations/visitorValidations.js — modified; full diff reviewed.
15. server/middlewares/validate.js — unchanged.
16. server/middlewares/requirePlanFeature.js — unchanged.
17. server/utils/ApiError.js — unchanged.
18. server/utils/ApiResponse.js — unchanged.
19. server/utils/asyncHandler.js — unchanged.
20. server/utils/escapeHtml.js — unchanged.
21. server/utils/sendResponse.js — unchanged.

### Findings

- **P2 — Visitor phone validation checks length but not phone syntax.** The visitor schema trims and requires at least ten characters, then strips a small set of formatting characters; it does not reject letters or enforce a phone-number format. The new backend checkInValidations similarly checks only a 10–32 character length. Malformed values can be persisted as contact numbers. International-number policy should be settled before choosing a specific parser/country rule.
- Staff name/phone validators now share client/server rules for employee/admin create paths. Server password policy is centralized and applied by register, change and reset validators; the client shared schema enforces the same visible requirements. Existing password hashes are unaffected.
- requirePlanFeature derives organization scope from the authenticated principal, checks active organization and plan, and requires the named feature boolean to be true. validate returns 400 and deletes a staged upload when validation fails.
- No additional correctness/security findings in the small error/response helpers. escapeHtml escapes the five HTML-sensitive characters and is not a substitute for context-aware encoding where used in HTML attributes/scripts; verify call sites when reviewing mail templates.
- No tests/build were run in this audit batch.

### Dependencies requiring follow-up

- Trace checkInValidations into both public and receptionist check-in routes/services, especially multipart phone values and profile reuse.
- Review the use sites of the shared form controls, public visitor schemas and escape helper in later workflow/template batches.

No app, database or production state changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **153** files across Batches 1–23.
- Remaining current Git paths not fully reviewed: **262**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 24 — Organization, profile, calendar settings and platform API

- Exact reviewed file count: **6**.
- Modified-file diffs fully reviewed: **5**.
- Read all source files in full, including the 728-line profile page and 911-line platform API module in sequential sections; reviewed complete diffs for changed files. Traced organization update request through RTK Query, route authorization, validator, controller and service. Cross-checked the Google OAuth redirect and callback validation in the already reviewed Express app.

Files reviewed in full:

1. client/src/pages/settings/Settings.tsx — modified; full diff reviewed.
2. client/src/pages/settings/Profile.tsx — modified; full diff reviewed.
3. client/src/pages/settings/OrganizationSettings.tsx — modified; full diff reviewed.
4. client/src/pages/settings/GoogleCalendarSettings.tsx — modified; full diff reviewed.
5. client/src/lib/features/platform/platformApi.ts — modified; full diff reviewed.
6. client/src/lib/features/users/usersApi.ts — unchanged; full file reviewed.

### Findings

- Organization profile updates use a dedicated authenticated endpoint; `organizationAdminOnly`, server-side validators and service role/organization checks are all present. The service writes only the authenticated admin's `organization_id`; RTK invalidates the organization cache. The client suppresses the global error toast and owns local success/error feedback. The inspected contract preserves plan and slug fields.
- Google Calendar connect now sends a role-derived return path without an email query parameter. The Express OAuth flow binds user/org/email and redirect in a signed, expiring, nonce-checked cookie; it checks the Google verified email and active account/tenant/plan before encrypted token storage. No external OAuth call was made.
- The profile page uses current authenticated profile data and submits department separately; route authorizes roles and server update checks department tenant scope. Auth query invalidation is expected to refresh profile state via AuthLoader, but no browser execution verified it.
- No additional confirmed security or correctness defect was found in these six files. UI errors and OAuth success/failure status are accessible; no secrets are rendered in the settings page.
- No tests/build were run in this audit batch.

### Dependencies requiring follow-up

- Inspect remaining platform pages/forms and their list/table components against the already reviewed `platformApi` payloads and super-admin routes.
- Inspect remaining settings-related organization service/route callers where the API contract differs between platform and tenant admins.
- Browser verification of account-profile cache refresh and OAuth return state remains unrun.

No app, database or production state changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **159** files across Batches 1–24.
- Remaining current Git paths not fully reviewed: **256**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 25 — Organization-admin and employee team management UI

- Exact reviewed file count: **11**.
- Modified-file diffs fully reviewed: **6**.
- Read complete source for all team forms, list/table, actions, department management and CSV import. Read all changed-file diff hunks. Traced action identifiers and mutations to the existing organization service/API contracts; service returns both user and employee identifiers, with the UI actions consistently using the user ID for account operations.

Files reviewed in full:

1. client/src/components/team/AddOrgAdminModal.tsx — modified; full diff reviewed.
2. client/src/components/team/EditOrgAdminModal.tsx — modified; full diff reviewed.
3. client/src/components/team/EmployeeForm.tsx — modified; full diff reviewed.
4. client/src/components/team/ManageTeam.tsx — modified; full diff reviewed.
5. client/src/components/team/TeamFilter.tsx — modified; full diff reviewed.
6. client/src/components/team/TeamTable.tsx — unchanged.
7. client/src/components/team/table/column.tsx — modified; full diff reviewed.
8. client/src/components/team/table/data-table.tsx — unchanged.
9. client/src/components/team/table/TeamActionsCell.tsx — untracked.
10. client/src/components/team/DepartmentForm.tsx — unchanged.
11. client/src/components/team/ImportEmployeesDialog.tsx — unchanged.

### Findings

- **P2 — Team-list API failures are rendered as an empty list.** ManageTeam does not consume the query's error state and TeamDataTable only distinguishes fetching from rows/no rows. When the employees query fails, undefined data becomes an empty array and the UI says “No team members found.” This can mislead admins into treating an outage as no staff records.
- Employee and organization-admin create/edit/delete controls are hidden from non-admin UI, while server routes use authenticated role checks; org-admin CRUD routes also use organizationAdminOnly. Requests omit client-supplied organization IDs for these actions, and backend services scope by authenticated organization. Employee account IDs and employee-row IDs are distinguishable in returned records; edit/delete use the user ID.
- Employee vehicle draft validation and duplicate lookup are client-side preflight only; the service/database uniqueness path remains authoritative against concurrent registration. Employee creation sends queued vehicles in the creation request; edit-mode vehicle creation persists immediately. No database or live data was touched.
- CSV import displays row emails and reasons and allows downloading rejected rows; that is personal data available to authorized admin users. Import file type validation in the browser is extension-only, so the server parser/size/row limits remain the actual security boundary and will be reviewed with import backend handling.
- DepartmentForm logs submitted department data and catches mutation failures to the console without contextual visible feedback; mutation-level shared error handling may display a toast. No department operation was executed.
- No tests/build were run in this audit batch.

### Dependencies requiring follow-up

- Review server employee-import parser limits and rejection payload minimization.
- Review the shared DeleteModal confirmation/accessibility behavior and department API invalidation/error ownership.
- Continue platform admin pages and route/API contracts.

No app, database or production state changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **170** files across Batches 1–25.
- Remaining current Git paths not fully reviewed: **245**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 26 — Platform admin, organization and plan pages

- Exact reviewed file count: **11**.
- Modified-file diffs fully reviewed: **4**.
- Read all page source in full, using sequential sections for longer forms/detail pages; inspected every worktree diff hunk for changed pages. Cross-checked list/detail/edit/create payloads against the previously reviewed platform RTK API and source-reviewed plan/organization validators.

Files reviewed in full:

1. client/src/pages/platform/AdminsPage.tsx — unchanged.
2. client/src/pages/platform/CreateAdminPage.tsx — unchanged.
3. client/src/pages/platform/CreateOrganizationPage.tsx — unchanged.
4. client/src/pages/platform/CreatePlanPage.tsx — unchanged.
5. client/src/pages/platform/EditAdminPage.tsx — modified; full diff reviewed.
6. client/src/pages/platform/EditOrganizationPage.tsx — modified; full diff reviewed.
7. client/src/pages/platform/EditPlanPage.tsx — unchanged.
8. client/src/pages/platform/OrganizationDetailPage.tsx — modified; full diff reviewed.
9. client/src/pages/platform/OrganizationsPage.tsx — modified; full diff reviewed.
10. client/src/pages/platform/OverviewPage.tsx — unchanged.
11. client/src/pages/platform/PlansPage.tsx — unchanged.

### Findings

- **P2 — Platform list request failures can look like no records.** AdminsPage, OrganizationsPage and PlansPage ignore RTK Query error flags and pass default empty arrays into tables. A failed request can render the same empty state as a successful zero-row response. OverviewPage and the individual edit forms do handle errors.
- **P2 — New-account password helper text contradicts the enforced password policy.** CreateAdminPage and CreateOrganizationPage say “At least 6 characters” and describe only uppercase plus a subset of special characters, but their shared schema and server validators require the stronger centralized policy (8+ chars, uppercase, number and special character). The backend remains authoritative; the visible guidance is stale and causes avoidable invalid submissions.
- Platform organization create/edit uses server-validated schemas and update mutations; organization ID comes from route detail and server authorization, while active toggles submit a boolean. The detail/list callbacks can reject without page-local catch; mutation-level toast behavior must remain verified in shared modal/table actions.
- Plan form mapping transforms unlimited empty limits to null and converts included feature keys into the backend object shape. Server API remains the enforcement layer; no plan/organization operation was executed.
- No tests/build were run in this audit batch.

### Dependencies requiring follow-up

- Review the shared SaaS table/filter/form components and modals for error states, confirmation behavior, active toggle failures and plan/organization payload interpretation.
- Review backend organization, plan and platform-admin route authorization and validators against these pages.
- No browser interaction or API request was run.

No app, database or production state changed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **181** files across Batches 1–26.
- Remaining current Git paths not fully reviewed: **234**, including source/configuration, docs and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 27 — Shared SaaS tables, filters and dialogs

- Exact reviewed file count: **16**.
- Modified-file diffs fully reviewed: **3** (`DeactivateOrgModal.tsx`, `OrgPublicLinks.tsx`, and `admin-table/column.tsx`); all hunks inspected.
- Read every file in full. Cross-checked action callbacks against the platform pages and RTK Query behavior reviewed in Batches 24 and 26.

Files reviewed in full:

1. `client/src/components/saas/AdminFilters.tsx` — unchanged.
2. `client/src/components/saas/AdminsTable.tsx` — unchanged.
3. `client/src/components/saas/DeactivateOrgModal.tsx` — modified; full diff reviewed.
4. `client/src/components/saas/OrgPublicLinks.tsx` — modified; full diff reviewed.
5. `client/src/components/saas/OrganizationFilters.tsx` — unchanged.
6. `client/src/components/saas/OrganizationsTable.tsx` — unchanged.
7. `client/src/components/saas/PlanFilters.tsx` — unchanged.
8. `client/src/components/saas/PlanFormFields.tsx` — unchanged.
9. `client/src/components/saas/PlansTable.tsx` — unchanged.
10. `client/src/components/saas/UsageMeter.tsx` — unchanged.
11. `client/src/components/saas/admin-table/column.tsx` — modified; full diff reviewed.
12. `client/src/components/saas/admin-table/data-table.tsx` — unchanged.
13. `client/src/components/saas/plan-table/column.tsx` — unchanged.
14. `client/src/components/saas/plan-table/data-table.tsx` — unchanged.
15. `client/src/components/saas/table/column.tsx` — unchanged.
16. `client/src/components/saas/table/data-table.tsx` — unchanged.

### Findings

- **P2 — Rejected status mutations can create an unhandled promise rejection.** `DeactivateOrgModal.tsx:40-49` and `:52-59` reset submission state in `finally` but do not catch rejected `onConfirm` promises. The admin-column callback handles ordinary `{ ok: false }` results, but organization and plan callbacks may reject through RTK mutation errors; this can leave the dialog open while surfacing an unhandled rejection. Verify the exact callback behavior when backend routes are reviewed. This is a confirmed frontend error-handling gap; no code was changed.
- The three data tables intentionally show empty-state rows when their `data` is empty. Their pages must distinguish request errors before passing empty data; Batches 26 and 27 confirm that the platform list pages currently do not. This is the same P2 finding recorded in Batch 26, not a new table-specific issue.
- No additional correctness/security issue found in filter composition, organization usage rendering, plan limits/features form binding, or A4 QR poster generation. Public URLs are sourced from component props or the current origin and slug; this component does not issue network requests.
- No tests/builds were run as part of this audit batch.

### Dependencies requiring follow-up

- Trace platform activation mutation rejection semantics to decide whether errors are swallowed, toast-only, or propagated to this modal.
- Review remaining source/configuration and all remaining full diffs. No test execution or API call was performed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **197** files across Batches 1–27.
- Remaining current Git paths not fully reviewed: **218**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 28 — Shared UI primitives and portal components

- Exact reviewed file count: **21**.
- Modified tracked-file diffs fully reviewed: **3** (`button.tsx`, `calendar.tsx`, and `sonner.tsx`); every diff hunk inspected. The untracked `button-variants.ts` was read in full.
- Read each listed source file completely, including sequential reads for longer primitives. Cross-checked calendar date-picker and toast changes against the reviewed forms and centralized notification helper/API behavior; CSS selector compatibility remains queued with stylesheet review.

Files reviewed in full:

1. `client/src/components/ui/avatar.tsx` — unchanged.
2. `client/src/components/ui/badge.tsx` — unchanged.
3. `client/src/components/ui/button.tsx` — modified; full diff reviewed.
4. `client/src/components/ui/button-variants.ts` — untracked source; full file reviewed.
5. `client/src/components/ui/calendar.tsx` — modified; full diff reviewed.
6. `client/src/components/ui/card.tsx` — unchanged.
7. `client/src/components/ui/dialog.tsx` — unchanged.
8. `client/src/components/ui/dropdown-menu.tsx` — unchanged.
9. `client/src/components/ui/field.tsx` — unchanged.
10. `client/src/components/ui/input-group.tsx` — unchanged.
11. `client/src/components/ui/input.tsx` — unchanged.
12. `client/src/components/ui/label.tsx` — unchanged.
13. `client/src/components/ui/popover.tsx` — unchanged.
14. `client/src/components/ui/select.tsx` — unchanged.
15. `client/src/components/ui/separator.tsx` — unchanged.
16. `client/src/components/ui/sheet.tsx` — unchanged.
17. `client/src/components/ui/sonner.tsx` — modified; full diff reviewed.
18. `client/src/components/ui/spinner.tsx` — unchanged.
19. `client/src/components/ui/table.tsx` — unchanged.
20. `client/src/components/ui/tabs.tsx` — unchanged.
21. `client/src/components/ui/textarea.tsx` — unchanged.

### Findings

- **P2 — Shared toast behavior has a one-second fixed duration.** `sonner.tsx` sets `toastOptions.duration` to 1000 ms for all toast classes, including errors and API failures. This is consistent with the explicit user preference in the earlier thread that toasts should show for seconds, but can be too brief for assistive-technology users or longer messages; actual accessibility announcement/visibility needs browser verification, which was not run here. CSS state/semantic-color effectiveness is still pending review of `index.css`.
- `input-group.tsx:118` applies `bg-red-500` to every `InputGroupInput`, but repository search found no current consumers of `InputGroupInput`/`InputGroupTextarea`; therefore this is an unused-export latent styling defect, not a presently observed rendered issue. No change made.
- Button style extraction preserves the exported button component while moving variants to a dedicated module; the reviewed calendar import was updated consistently. Portal wrappers use Radix primitives and provide accessible close labels; no authorization/business logic is present in these primitives.
- No tests/builds or rendered browser inspection were run in this audit batch.

### Dependencies requiring follow-up

- Inspect `client/src/index.css` and toast helper to confirm the changed `visitmi-toast*` class names actually style portal-rendered Sonner cards, and inspect remaining CSS/font changes.
- Resolve the captured UI diff’s visual/typography compatibility only after stylesheet evidence; do not infer computed rendering from source classes.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **218** files across Batches 1–28.
- Remaining current Git paths not fully reviewed: **197**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 29 — Public visitor capture, form, confirmation and vehicle management

- Exact reviewed file count: **7**.
- Modified-file diffs fully reviewed: **4** (`FaceCapture.tsx`, `VisitBookSuccess.tsx`, `VisitorForm.tsx`, and `VehicleManagement.tsx`); every hunk inspected. `VisitorForm.tsx` was read in four contiguous sections covering its complete 903-line source.
- Cross-checked public visitor API error ownership (`skipToast`), visitor check-in controller actor construction, existing visitor profile OTP flow, photo server checks, and employee vehicle API error behavior.

Files reviewed in full:

1. `client/src/components/visitor/CheckInQRCode.tsx` — unchanged.
2. `client/src/components/visitor/FaceCapture.tsx` — modified; full diff reviewed.
3. `client/src/components/visitor/VisitBookSuccess.tsx` — modified; full diff reviewed.
4. `client/src/components/visitor/VisitorCheckIn.tsx` — unchanged.
5. `client/src/components/visitor/VisitorForm.tsx` — modified; full diff reviewed.
6. `client/src/pages/employee/VisitorCard.tsx` — unchanged.
7. `client/src/pages/vehicles/VehicleManagement.tsx` — modified; full diff reviewed.

### Findings

- **P2 — Vehicle queries do not distinguish errors from empty results.** `VehicleManagement.tsx:48-50`, `:161`, and `:224-232` omit RTK Query `isError/error` states for the vehicle lists and employee picker. The employee API query uses `skipToast: true`, so a failed employee search can explicitly display “No employees match this search”; list failures likewise become “No matching … vehicles.” The user cannot tell an outage from an empty result.
- **P2 — Vehicle duplicate preflight only checks one bounded result page.** `VehicleManagement.tsx:104-113` queries `limit: 20` and decides whether an exact normalized plate exists only within the returned page. Backend uniqueness remains authoritative and prevents a duplicate write, but the client preflight can miss an existing plate outside the first 20 matches and provide a later, less clear server error. Verify this query's exact-search behavior when backend vehicle search is reviewed; do not treat the preflight as an integrity guarantee.
- **P2 — Confirmation text says “home screen” while the actual timer returns to the QR/check-in phase.** `VisitBookSuccess.tsx:121` says redirecting to home; the effect at lines 18-25 calls `setPhase("qr")`. This is confusing but does not alter visit state.
- Check-in submit rechecks verified-email and photo state, prevents duplicate click submission with both a ref lock and mutation loading state, and sets the photo as required in FormData. Visitor OTP/check-in RTK endpoints suppress global error toasts; the component owns user messages, avoiding duplicate error notifications. Server controller overwrites client-supplied actor data with the authenticated actor only when the authenticated account belongs to the target organization. Public identity remains visitor-submitted and is subject to server-side OTP validation.
- Photo chooser checks declared MIME and file size client-side; backend route/service perform their own upload/type/size checks. Face guidance/model failure has a file-selection path and does not permit completion without a file. No photo content was viewed.
- No tests/builds were run in this audit batch.

### Dependencies requiring follow-up

- Review vehicle search SQL/index scope and archive authorization/error behavior.
- Verify toast style selectors in CSS and continue the remaining source/configuration queue.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **225** files across Batches 1–29.
- Remaining current Git paths not fully reviewed: **190**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 30 — Audit trail frontend and API

- Exact reviewed file count: **6**.
- Modified-file diffs fully reviewed: **1** (`components/audit/table/column.tsx`); all three formatting hunks inspected.
- Read AuditFilters in full and all other source files completely. Traced date/action controls to query arguments and confirmed `auditApi.getAllAudits` sets `skipToast: true`.

Files reviewed in full:

1. `client/src/components/audit/AuditFilters.tsx` — unchanged.
2. `client/src/components/audit/AuditTable.tsx` — unchanged.
3. `client/src/components/audit/table/column.tsx` — modified; full diff reviewed.
4. `client/src/components/audit/table/data-table.tsx` — unchanged.
5. `client/src/lib/features/audit/auditApi.ts` — unchanged.
6. `client/src/pages/audit/Audit.tsx` — unchanged.

### Findings

- **P2 — Audit API failures are indistinguishable from an empty log.** `Audit.tsx:30-45` reads only `data/isLoading/isFetching`; the query suppresses global error toasts, and absent response data becomes an empty array. A request failure therefore renders “No audit logs found.”
- **P2 — Changing audit date/action filters does not reset server pagination.** `Audit.tsx:26-28, 30-35` updates filter state while retaining `page`. If an operator is on a later page and narrows the result set, the query may return an empty page despite matching records on earlier pages.
- Audit-detail UI renders IP, email, phone and complete audit JSON. This is an authorized-audience data-minimization concern to check against the audit route's role and tenant scope, not a proven unauthenticated exposure; the server contract is queued for backend route review.
- The table is configured with `manualFiltering: false` although audit data is server paginated; currently action/date use server query parameters and the TanStack column filter state is not populated by the action header, so no demonstrated page-local filtering defect was observed. The data table's row cursor styling suggests clickable rows, but details open only from the action icon.
- No tests/builds were run in this audit batch.

### Dependencies requiring follow-up

- Review audit backend route, controller/service SQL, tenant scoping, and redaction rules before judging sensitive-field display.
- Continue source/configuration and modified-diff queue.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **231** files across Batches 1–30.
- Remaining current Git paths not fully reviewed: **184**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 31 — Analytics cards, data and API-backed page

- Exact reviewed file count: **6**.
- Modified-file diffs fully reviewed: **0**; all six files are unchanged tracked sources.
- Read the API types/endpoints, both analytics pages and every static analytics datum. Confirmed `DummyAnalytics` is not routed; only the API-backed `AnalyticsPage` is mounted.

Files reviewed in full:

1. `client/src/components/analytics/MetricCard.tsx` — unchanged.
2. `client/src/components/analytics/SectionLabel.tsx` — unchanged.
3. `client/src/components/analytics/analyticsData.ts` — unchanged; synthetic static demo records only.
4. `client/src/lib/features/analytics/analyticsApi.ts` — unchanged.
5. `client/src/pages/analytics/AnalyticsPage.tsx` — unchanged.
6. `client/src/pages/analytics/DummyAnalytics.tsx` — unchanged; not referenced by the active router.

### Findings

- **P2 — Analytics percentages render `NaN%` when total visits are zero.** `AnalyticsPage.tsx` divides walk-ins, prescheduled, checked-out and registered counts by `total_appointments ?? 0` and rounds without guarding a zero denominator. An empty day produces `0 / 0` and displays `NaN%` rather than a useful zero/empty state.
- **P2 — Passes-issued trend indicator uses an invented fixed delta.** `AnalyticsPage.tsx` passes `delta={5}` to “Passes issued” despite no delta in the analytics API response. The card therefore asserts a positive trend that the server did not provide.
- **P3 — MetricCard treats a zero delta as a negative trend.** `MetricCard.tsx` only treats `undefined` as neutral and uses `delta > 0` for positive; an actual `delta={0}` receives the down-arrow/red style. Current API-backed calls omit zero delta except hardcoded values, but component contract allows it.
- API errors are handled on the live analytics page with a visible retry, though it reloads the whole page rather than retrying only failed queries. The page writes aggregate response objects to `console.log`; no personally identifying fields are part of the declared response types, but the logs are unnecessary in production.
- Static analyticsData contains hardcoded names/metrics but is not reachable through the router. No test/build was run.

### Dependencies requiring follow-up

- Review analytics backend response calculations and role/tenant scope; compare API response field semantics with the UI metrics.
- Continue remaining page, settings, static configuration and backend queues.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **237** files across Batches 1–31.
- Remaining current Git paths not fully reviewed: **178**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 32 — Shared navigation, modal, URL, toast and subscription helpers

- Exact reviewed file count: **12**.
- Modified-file diffs fully reviewed: **2** (`AdminSubHeader.tsx`, `lib/utils/toasts.ts`); all hunks inspected.
- Read all helper/page sources in full. Cross-checked `RequireValidOrgSlug` against the public check-in route and subscription data against the existing organization API contract. Confirmed `DeleteModal` is used by the team action cell.

Files reviewed in full:

1. `client/src/components/AdminSubHeader.tsx` — modified; full diff reviewed.
2. `client/src/components/DeleteModal.tsx` — unchanged.
3. `client/src/components/LoadinSpinner.tsx` — unchanged.
4. `client/src/components/RequireValidOrgSlug.tsx` — unchanged.
5. `client/src/components/lib/utils.ts` — unchanged.
6. `client/src/lib/utils/helperFunctions.ts` — unchanged.
7. `client/src/lib/utils/toasts.ts` — modified; full diff reviewed.
8. `client/src/lib/utils/urlConfig.ts` — unchanged.
9. `client/src/data/saasModels.ts` — unchanged.
10. `client/src/pages/NotFoundPage.tsx` — unchanged.
11. `client/src/pages/RouteErrorPage.tsx` — unchanged.
12. `client/src/pages/org/SubscriptionPage.tsx` — unchanged.

### Findings

- **P2 — Delete confirmation action failures are uncaught.** `DeleteModal.tsx` passes an async `onConfirm` directly to a click handler without a catch, and only uses the external `isLoading` prop. If the caller's promise rejects, the modal does not give local recovery feedback and can produce an unhandled rejection. Its icon-only trigger also has no accessible name. In `isCancel` mode, the dialog still says the action permanently deletes data, contradicting the deactivation action.
- **P2 — A transient public organization lookup error is presented as an invalid/not-found slug.** `RequireValidOrgSlug.tsx` routes both `isError` and a confirmed absent slug to `/404`, even though `checkSlug` suppresses global error toasts. A temporary network/server outage therefore looks like an invalid public check-in URL and has no retry action.
- **P2 — Subscription query errors are mislabeled as missing organizations.** `SubscriptionPage.tsx` renders “Organization not found” for any `isError`, with no retry, although the request can fail for server/network/authorization reasons.
- `AdminSubHeader` routes to the supplied `to` destination, not the browser history, so the accessible name “Back to previous page” is inaccurate on screens where the destination is home. The modified styling diff otherwise follows the shared layout direction.
- Toast error handling avoids database/internal SQL detail patterns and uses stable short IDs. No automatic log or server call exists in these helpers. Full computed toast styling remains a CSS/browser verification dependency.
- `resolveImageUrl` passes through arbitrary HTTP(S) URLs; this is only a client URL resolver, so safety depends on which server-controlled fields are supplied. Verify image URL provenance in relevant API serializers; no direct attacker-controlled URL flow proven here.
- No tests/builds were run in this audit batch.

### Dependencies requiring follow-up

- Review team action callers and backend deletion semantics to determine which confirmation copy and error ownership are actually used.
- Review public organization-check endpoint failure semantics and organization subscription route/API behavior.
- Continue remaining source/configuration and complete worktree diff review.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **249** files across Batches 1–32.
- Remaining current Git paths not fully reviewed: **166**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 33 — Frontend build, style, browser and static asset configuration

- Exact fully reviewed file count: **20** (15 source/configuration files read completely, plus four SVG assets and one JSON asset parsed in full).
- Modified-file diffs fully reviewed: **2** (`client/src/index.css`, `client/playwright.config.ts`); all hunks inspected.
- The entire 9,569-line `client/package-lock.json` was parsed and its root dependency set compared with `client/package.json`; 673 package entries, no root dependency mismatch and no git/file package sources.
- SVG assets and the face-api model manifest were parsed without opening image/model binary contents. Binary asset candidates remain classified as metadata-only and are not counted as reviewed source.

Files reviewed in full:

1. `client/src/App.css`
2. `client/src/index.css` — modified; complete diff reviewed.
3. `client/playwright.config.ts` — modified; complete diff reviewed.
4. `client/vite.config.ts`
5. `client/tsconfig.app.json`
6. `client/tsconfig.json`
7. `client/tsconfig.node.json`
8. `client/src/vite-env.d.ts`
9. `client/eslint.config.js`
10. `client/index.html`
11. `client/nginx.conf`
12. `client/components.json`
13. `client/README.md`
14. `client/package.json`
15. `client/package-lock.json`
16. `client/public/favicon.svg`
17. `client/public/icons.svg`
18. `client/public/models/tiny_face_detector_model-weights_manifest.json`
19. `client/src/assets/react.svg`
20. `client/src/assets/vite.svg`

### Findings

- **P2 — Global A4 print CSS may conflict with card-specific print output.** `client/src/App.css` declares `@page { size: A4; margin: 20mm; }`; visitor pass and visitor ID components inject page-specific A4/zero-margin print rules. Source suggests differing page styles can compete depending on `react-to-print` style-copy and cascade order. This requires rendered print verification; no browser print validation was performed.
- **P2 — Icon-only favicon linkage is inconsistent.** `client/index.html` references `/logo.png`, while `client/public/favicon.svg` is present but unused. This is a branding/asset consistency issue, not an authorization risk.
- The modified toast CSS class selectors match the shared Sonner wrapper's class names, and the Toaster supports typed toast classes. This is source-level consistency only; computed styles were not revalidated in this audit.
- Playwright config starts a local preview bound to loopback and supports an explicit port; no production endpoint or credential is defined in this client config. Browser tests remain dependent on the external backend/application state configured by individual specs.
- The client Nginx config serves static SPA content with a fallback and has no API reverse-proxy rules; deployment topology must provide API routing elsewhere.
- The face model manifest references one local shard; no contents of the shard, images, or vendored minified runtime were inspected. They remain binary/vendor artifacts, not reviewed source.
- No tests, builds, or browser runs were executed.

### Dependencies requiring follow-up

- Read all visitor-card print component callsites and the complete global print stylesheet interaction; confirm generated print output only in an available browser.
- Review browser test specs and workflow wiring to determine whether a backend is started or APIs are mocked.
- Continue backend source/configuration and remaining worktree diff queue.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **269** files across Batches 1–33.
- Remaining current Git paths not fully reviewed: **146**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 34 — Bootstrap, external service config and analytics/dashboard/notification HTTP entry points

- Exact fully reviewed file count: **9**.
- Modified-file diffs fully reviewed: **1** (`server/Seed/seed.js`); all hunks inspected.
- Read all files from imports through exports; route access was traced to `protect`, role authorization, analytics/dashboard services, and plan-feature middleware. The dashboard service itself remains an explicit follow-up dependency and has not yet been counted.
- No runtime tests were run.

Files reviewed in full:

1. `server/Seed/seed.js` — modified; complete diff reviewed.
2. `server/config/firebase.js`
3. `server/config/supabase.js`
4. `server/contollers/analyticsController.js`
5. `server/contollers/dashboardController.js`
6. `server/contollers/notificationController.js`
7. `server/routers/analyticsRoutes.js`
8. `server/routers/dashboardRoutes.js`
9. `server/README.Docker.md`

### Findings

- **P2 — Seed script is a privileged, mutating bootstrap, not a harmless repeatable fixture.** It upserts plan definitions, reactivates the Nimbus organization, and updates bootstrap users’ password/profile fields on each execution. The role and organization scope predicates prevent changing an existing user’s role/scope, but an intentional repeated seed still rotates the password and rewrites plan/org state. `seed.js` also logs bootstrap email addresses, and a failed `ROLLBACK` could mask the original error. Run only with explicit bootstrap credentials and intentional environment/database targeting.
- **P2 — Firebase initialization fails hard when its configuration is absent or malformed.** The config emits a console message for missing environment values and immediately calls `credential.cert`/`initializeApp`; an optional integration can prevent server startup. The unused filesystem import and commented service-account code add stale alternate credential guidance. No secret values are logged by this file.
- **P2 — Supabase service-role client is created from environment configuration with no URL validation or explicit lifecycle options.** Missing values fail only when a proxied member is accessed, which defers failure to the feature call; this is intentional startup behavior but requires callsites to handle the thrown config error. The service key is not logged or returned here.
- **P2 — Dashboard past endpoint returns HTTP 201 for a GET.** This is a protocol/status inconsistency. It is protected and role-limited; tenant scoping and pagination bounds depend on `pastAppointmentsService`, still pending review.
- `dashboardController.js` accepts parseInt page/limit and delegates without controller-level validation; service behavior remains to be inspected. Its report handler passes `req.user`, sends attachment metadata, then ends with the file buffer.
- Analytics routes require authentication and allow `admin`/`user`; controllers derive identity from `req.user`, with tenant SQL review pending in analytics service. No client-supplied organization identifier is forwarded by these controllers.
- Notification controller only exposes the birthday processing function; it imports several unrelated modules and uses `console.log` for a fixed marker. The exact invocation boundary/scheduler remains to be located.
- Both route modules import unused validators; no security bypass is apparent in the route composition itself.

### Dependencies requiring follow-up

- Fully inspect `server/services/dashboard.service.js` (1,982 lines) sequentially, then `analytics.service.js`; verify tenant predicates, date/SQL construction, pagination, report field exposure, and DB query contracts.
- Trace analytics/dashboard route mounting and the birthday notification invocation/scheduler.
- Inspect Firebase/Supabase callsites, deployment environment requirements and failure behavior.
- Continue scripts, sockets and tests in the remaining queue.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **278** files across Batches 1–34.
- Remaining current Git paths not fully reviewed: **137**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 35 — Analytics, report exports, and encrypted-secret migration utilities

- Exact fully reviewed file count: **4**.
- Modified-file diffs fully reviewed: **3** (`server/scripts/backfillEncryptedSecrets.js`, `server/services/analytics.service.js`, `server/services/dashboard.service.js`); every diff hunk inspected.
- `server/services/dashboard.service.js` was read sequentially in full (2,413 lines, including the large commented-out prior export implementations); active SQL/export code and complete diff were reviewed.
- No database, script, or application code was executed.

Files reviewed in full:

1. `server/services/dashboard.service.js` — modified; entire file and full diff reviewed.
2. `server/services/analytics.service.js` — modified; full diff reviewed.
3. `server/scripts/backfillEncryptedSecrets.js` — modified; full diff reviewed.
4. `server/scripts/restoreLegacySecrets.js`

### Findings

- **P1 — Appointment report export exposes organization-wide visitor and employee PII to every authenticated `user` role in the organization.** `dashboardRoutes.js` allows `user` and `admin` for `/get-reports`; `downloadAppointmentsService` exports visitor/host names, email, phone, company, photo URL, appointment status, vehicle, laptop and pass details. Tenant predicates scope rows to `login_user.organization_id`, so no cross-tenant exposure was found in this query. Confirm whether the product intends ordinary employees to export all organization visitor records; otherwise restrict by permission and minimize columns.
- **P1/P2 — PDF export fetches all selected visitor image URLs without an allowlist, timeout, response-size cap, or bounded concurrency.** URL values are assembled from configured `BACKEND_URL` and database photo values, then `fetch` downloads every image in parallel and buffers each entire body before PDF generation. If photo paths or URL configuration can point off-host, this creates SSRF exposure; independently, a large date range or large images can exhaust outbound sockets/memory. Verify photo-path provenance and enforce a trusted origin, size limit, timeout, and bounded job/query window.
- **P2 — CSV export is vulnerable to spreadsheet formula interpretation if visitor/host fields begin with formula characters.** Export includes untrusted names, email, phone, company, vehicle and other fields through JSON2CSV without neutralizing leading `=`, `+`, `-`, `@`, tab or carriage-return payloads. CSV quoting alone does not prevent spreadsheet formula execution. XLSX cells are emitted through the spreadsheet library as strings, a different path, but should also be regression-checked.
- **P2 — Report date/format inputs are not validated at the route/controller boundary.** The report route has authentication and plan entitlement but no `validate` middleware. Dates flow to PostgreSQL `DATE` conversion and are copied into the attachment filename; unsupported formats throw a generic `Error` (500). There is no maximum range or row limit, allowing expensive unbounded exports.
- **P2 — Analytics filter parsing accepts invalid/incomplete periods.** `analyticsGraphnService` accepts numeric conversions without integer/range checks. A month without a year can return empty graph arrays while the approval-status query falls back to `WHERE TRUE`; malformed year/month values can similarly leave parts unfiltered or cause `MAKE_DATE` errors. Route imports validation but does not apply it. Tenant predicates are present on appointment aggregates and department rows.
- **P2 — Analytics date boundaries use database `CURRENT_DATE` and `DATE(timestamp)` without an explicit business timezone.** Past/last-15-day results can disagree with the client’s India-local date near midnight if PostgreSQL session timezone differs. Past results sort by `date_time DESC` only, so ties have no deterministic secondary key.
- **P2 — The secret backfill can retain a disabled user’s former TOTP secret in the pending-enrollment columns (expired immediately).** It explicitly clears the active field for MFA-disabled users and sets an expiration at or before now, so the inactive secret should not verify as active; however, keeping it is unnecessary sensitive material. It must only run after migration 009 columns exist, under an operator-selected database and a configured encryption key. The one transaction locks and processes matching rows; failures roll back and `sql.end()` runs in `finally`.
- `restoreLegacySecrets.js` decrypts encrypted fields back into plaintext legacy columns, including TOTP and Google credentials. This is a high-impact rollback-only compatibility utility; the reviewed code does not itself validate a rollback authorization flag, and its log prints only row counts. It must not run in normal migration/deployment automation and should be protected by an explicit recovery procedure.
- Existing report-generation code retains several obsolete, fully commented implementations with stale table/column assumptions, public Supabase URL storage, filesystem output, and unscoped SQL. They are inactive but substantially increase maintenance/audit burden; remove only through a separately reviewed cleanup.

### Dependencies requiring follow-up

- Trace `v.photo`/`visitor_img` write paths and `BACKEND_URL` configuration to settle whether PDF image fetch permits attacker-controlled destinations.
- Confirm intended report permission for ordinary `user` versus admin; inspect product authorization requirements and any export audit event.
- Inspect `visitmi.sql` only as schema text and avoid all SQL dump row data; compare the analytics/exports fields and secret columns with migrations.
- Trace analytics and report UI validation, birthday scheduling, and report endpoint callers.
- Continue socket/test/workflow and remaining untracked-source review.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **281** files across Batches 1–35.
- Remaining current Git paths not fully reviewed: **134**, including source/configuration, audit documents, and generated/private candidates.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 36 — Audit/notification services and Socket.IO revocation dependency trace

- Exact newly completed file count: **5** (`audit.service`, `notification.service`, both socket modules, and `utils/mailer.js`); all read completely.
- Cross-checked the already reviewed `socketAuth`, in-memory session registry, socket bootstrap, HTTP auth middleware, session-revocation callsites and `socketSessionRevocation.test.js`; no files were counted twice.
- The complete `mailer.js` source and diff were inspected as a dependency check and counted as the fifth file in this batch.
- No live socket server, database or external service was started.

Files completed in this batch:

1. `server/services/audit.service.js`
2. `server/services/notification.service.js`
3. `server/sockets/appointments.socket.js` — inactive/comment-only implementation.
4. `server/sockets/notify.socket.js`
5. `server/utils/mailer.js` — modified; complete diff reviewed.

### Findings

- **P1 — Socket revocation is process-local and does not revoke established sockets on other backend instances.** `sessionRegistry.js` stores sockets in a process-local `Map`; `disconnectUserSockets` only disconnects sockets attached to the current process. Auth controllers and deactivation controllers call this local function after incrementing `Users.session_version`, and `socketAuth` validates the version only during handshake. No Socket.IO cross-instance adapter or revocation pub/sub mechanism is configured. Therefore, a remote instance’s existing socket can remain connected and receive room broadcasts after logout/password reset/MFA change/account deactivation until it disconnects or reconnects. New connections with the old JWT are rejected. This is a confirmed single-process limitation, not a failure of the handshake check.
- The existing socket regression test starts one local Socket.IO server and uses an injected synthetic user lookup. It verifies stale handshake rejection and multiple sockets in one process, then uses source-pattern assertions for revocation callsites. It does not verify DB-backed middleware, separate backend instances, remote revocation propagation, or org-room broadcast behavior.
- **P2 — Birthday notification creation is not idempotent.** Each invocation inserts notifications for every birthday user without a same-day uniqueness guard or “already sent” check. `config/socket.js` schedules the processor inside each backend process; multiple replicas can insert duplicate notifications and emit duplicate birthday events. `notifyBirthday` emits the most recent same-day record when each socket connects.
- `appointments.socket.js` is entirely commented-out and exports no runtime handler. Its old SQL would have omitted organization filters and selected visitor/employee PII, but it is inactive; reactivation without scope and minimization would be unsafe.
- `audit.service.js` is a thin SQL insert accepting caller-supplied `ip`, `audit_record`, `action`, and organization. Immutability and tenant correctness depend on its many callers plus database role/trigger design. Unused imports remain. No direct mutation API is in this service.
- `mailer.js` verification-code HTML embeds only a validated six-digit code and static purpose copy; SMTP errors go through `logSafeError`, and the user-facing error is generic. `attachments` are passed to Nodemailer without a local size/type cap; caller review is still needed.

### Dependencies requiring follow-up

- Product/deployment must choose a multi-instance Socket.IO adapter or durable revocation broadcast mechanism before horizontally scaling or claiming immediate session revocation across replicas.
- Review the complete audit call graph and DB audit immutability grants; review birthday-job deployment cadence/idempotency.
- Trace mail attachments and visitor photo URL derivation from upload/database through report generation.
- Continue source, migration/test fixtures, deployment/infrastructure and audit-document queues.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **287** files across Batches 1–36.
- Remaining current Git paths not fully reviewed: **128**, including source/configuration, audit documentation and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 37 — Deployment and database operations guidance

- Exact fully reviewed file count: **5**.
- Modified-file diffs fully reviewed: **0**; all five are unchanged tracked text files.
- `infra/constraint-violations-readonly.sql` was read as SQL text only; it was not connected to or run against any database.

Files reviewed in full:

1. `DEPLOY.md`
2. `infra/DATABASE_ROLES.md`
3. `infra/FIRST_DEPLOY.md`
4. `infra/FORWARD_RECOVERY.md`
5. `infra/constraint-violations-readonly.sql`

### Findings

- **P1 — Deployment/runbook statements are not yet reconciled with the current workflow and migration chain.** `infra/FORWARD_RECOVERY.md` describes the stop/backup/forward-only behavior and names baseline plus migrations 001–005, but its recovery checklist does not explicitly enumerate the later 006–012 migrations or describe each later migration’s failure state. The runbook must be verified against the current deployment YAML and complete migration runner before it is treated as an exact release procedure. `DEPLOY.md`, `DATABASE_ROLES.md`, and `FIRST_DEPLOY.md` also present different deployment/environment guidance. This is documentation/configuration drift risk, not evidence that a production command was executed.
- **P1/P2 — Runtime grants are broad.** `DATABASE_ROLES.md` explicitly grants application table DML across all public tables except audit mutation restrictions. It acknowledges that per-table least privilege has not been inventoried. This increases impact if the runtime identity is compromised; the document says a production GO requires a query-by-query grant inventory and runtime role integration test.
- `FIRST_DEPLOY.md` contains privileged one-time production host commands and concrete ownership/mode requirements. They are documentation only. Their compatibility depends on Docker service UIDs, bind mounts and backup container execution; cross-check Compose and backup scripts before using them.
- The forward-recovery document correctly says the old backend cannot read HMAC-only OTP rows, migrations become forward-only, and database restore is a separate approved recovery action. It appropriately forbids fabricating legacy HMAC sidecars. Its statements about backup/recovery and PG16.15 are requirements, not evidence of successful rehearsal.
- The read-only SQL begins a read-only transaction, returns only counts for three appointment constraints, and rolls back. It emits no person or appointment rows. It must remain unexecuted on production absent a separate scope authorization.
- `DEPLOY.md` includes a production address and SSH command. No access was attempted. It advises keeping environment files mode 600 and not granting broad passwordless sudo.

### Dependencies requiring follow-up

- Compare all operational runbooks with `.github/workflows/deploy.yml`, migration runner ordering 001–012, Compose bind mounts/UIDs and current backup/restore scripts.
- Review root `visitmi.sql` as schema-only text while avoiding any row data; review the SVG schema diagram structurally.
- Continue remaining backend tests and untracked reports.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **290** files across Batches 1–37.
- Remaining current Git paths not fully reviewed: **125**, including source/configuration, audit documentation and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 38 — PostgreSQL integration-test sources and fixtures

- Exact fully reviewed file count: **7**.
- Modified-file diffs fully reviewed: **3** (`emailOtp.integration.test.js`, `securityMigration.integration.test.js`, `visitorTenant.integration.test.js`); all hunks inspected.
- Read complete test setup/hooks/assertions and synthetic SQL fixture. Tests were reviewed only; none were executed.

Files reviewed in full:

1. `server/tests/emailOtp.integration.test.js` — modified; full diff reviewed.
2. `server/tests/securityMigration.integration.test.js` — modified; full diff reviewed.
3. `server/tests/visitorTenant.integration.test.js` — modified; full diff reviewed.
4. `server/tests/fixtures/minimal-fresh-schema.sql`
5. `server/tests/appointmentDecisionEmail.test.js`
6. `server/tests/appointmentOrdering.integration.test.js`
7. `server/tests/auditTypeMigration.integration.test.js`

### Findings

- **P1 — The security-migration integration test does not execute the canonical migration order.** It applies 001, then 003–010, and runs concurrent-index migration 002 last. It omits 011 and 012 in this suite. This is a focused migration test, but must not be represented as proof of a correctly ordered full chain. Its before hook creates temporary cluster-wide roles and a disposable database using the configured local account; it is host/name guarded but needs a local PostgreSQL role with CREATE ROLE/CREATE DATABASE rights.
- **P2 — The idempotency tests do not demonstrate same-response retries.** In `visitorTenant.integration.test.js`, the tests confirm the receipt maps to the first appointment and no second row appears, but then expect the identical replay to fail with HTTP/service 409. The prescheduled arrival test likewise expects a duplicate identical request to reject 409. This demonstrates duplicate prevention, not transparent replay returning the original success result; the documented/API contract should clarify this.
- **P2 — The focused visitor integration suite manually builds a synthetic subset schema rather than applying the canonical migrations.** It exercises services and tenant behavior against synthetic data, but cannot establish migration/schema parity or all route middleware behavior.
- The OTP suite has synthetic tests for HMAC storage, attempt limits, purpose/tenant scope, concurrent consumption, transaction rollback, TOTP replay, challenge replay, expiry, session-version invalidation and enrollment. The test itself initializes a disposable database, refusing non-loopback hosts and DB names containing `prod`.
- The visitor suite tests repeat-profile behavior, same-tenant reuse, masked receptionist search, cross-tenant misses, direct service check-in/checkout, photo authorization service, appointment decision tokens and status. It does not run the Express HTTP stack or actual multipart upload in this file.
- The ordering suite’s tied timestamps have a deterministic UUID tie-break assertion and verifies order across pages. It uses its own hand-built schema and service call; timezone behavior is not tested.
- The audit enum test checks migration 011 rerun and the three organization-admin actions against a focused synthetic enum/table. It does not test application audit callers or full baseline compatibility.
- `minimal-fresh-schema.sql` deliberately creates only a Plans sentinel so the normal initializer can construct the rest of an empty schema; this prevents CI from executing the unclassified SQL snapshot. Compatibility with the current initializer path depends on that sentinel-detection logic.
- No test execution or database creation occurred in this batch.

### Dependencies requiring follow-up

- Reconcile the CI workflow’s migration ID/order assertions with actual `init.js`, migration runner and migration 002 non-transactional treatment.
- Inspect the remaining full HTTP, migration 012, photo-required, mailer/logger, login-route and password integration tests and their diffs.
- Clarify retry API semantics and ensure the API/browser contract matches the intended idempotency guarantee.
- Review synthetic fixture sentinel handling and SQL snapshot provenance without reading any snapshot rows.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **299** files across Batches 1–38.
- Remaining current Git paths not fully reviewed: **116**, including source/configuration, audit documentation and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 39 — Migration 011, password/photo/privacy regressions, email template and backend lockfile

- Exact fully reviewed file count: **10**.
- Modified-file diffs fully reviewed: **0**; all files in this batch are unmodified tracked or untracked files.
- Parsed the complete 2,977-line backend `package-lock.json` as JSON and compared its root package entries to `server/package.json`: lockfile v3, 263 package entries, 27 root direct dependencies, zero missing/extra dependency declarations, zero package entries without versions.
- No tests or migrations were executed.

Files reviewed in full:

1. `server/db/migrations/011_organization_admin_audit_actions.sql`
2. `server/tests/mailer.test.js`
3. `server/tests/passwordChange.integration.test.js`
4. `server/tests/passwordValidation.test.js`
5. `server/tests/publicLookupMinimization.test.js`
6. `server/tests/safeLogger.test.js`
7. `server/tests/teamRules.test.js`
8. `server/tests/visitorPhotoRequired.test.js`
9. `server/public/html_templates/checkInApproval.html`
10. `server/package-lock.json`

### Findings

- Migration 011 adds three enum values under a five-second local lock timeout and commits a ledger ID. It is additive and repeatable via `IF NOT EXISTS`/ledger conflict handling. Existing enum additions are not removed. PostgreSQL must be new enough to permit `ALTER TYPE ... ADD VALUE` within a transaction; verify target-version compatibility as part of the supported migration-chain rehearsal.
- **P2 — Visitor photo regression coverage has no positive valid-image multipart case.** The suite verifies missing, unsupported MIME, invalid JPEG signature, oversized upload and no residual files, but never proves a valid signed upload reaches the successful route response. Its final “actual route” check is a regex over route source rather than executing the production router. The miniature Express stack executes upload/signature/photo-required middleware, not production validation/auth/controller wiring.
- **P2 — Password integration tests exercise the service directly, not the protected HTTP endpoint/cookie behavior.** They verify wrong current password, same-as-current distinction, stored hash and session version increment; validator tests separately verify policy and confirmation mismatch. No combined request demonstrates the route maps each outcome and refreshes the current session cookie.
- The password reset/registration tests assert validator behavior only; they do not test DB hash compatibility or password reset session revocation.
- Public minimization tests use source slicing and regex assertions, not live route execution. They check host contact-field projection, neutral calendar status source, and Git/Docker upload ignore rules.
- Safe logger regression proves selected message/context fields are omitted while an SQLSTATE and event remain; it is not a full audit of all logger callsites or every secret-key spelling.
- Migration 011’s separate synthetic integration test reviewed in Batch 38 covers rerun and three enum actions, but not old snapshot/initializer parity.
- The appointment decision HTML template uses static boolean-selected copy and no visitor/host data, reducing injection exposure for the shown template. It loads Google Fonts from external origins, which may not load in restrictive email clients and causes an external request when rendered in a browser.
- Lockfile root declarations match the manifest. The package manifest specifies no Node engine range, so runtime compatibility remains governed by Docker/workflow image pins.

### Dependencies requiring follow-up

- Inspect the production visitor route/upload middleware and include a valid signed image case in the coverage assessment; do not run it against any existing database.
- Review all source for custom logger calls, private-photo artifact metadata and `.gitignore`/Docker contexts; avoid binary/photo contents.
- Continue large HTTP, pass-ID, team integration, E2E, package/config and remaining documentation queues.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **309** files across Batches 1–39.
- Remaining current Git paths not fully reviewed: **106**, including source/configuration, audit documentation and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 40 — Receptionist and team integration test source review — 2026-10-13

- Exact fully reviewed file count: **3**.
- Modified-file diffs fully reviewed: **0**; all three files are untracked and were read in full.
- No tests were executed; this task is audit-only.

Files reviewed in full:

1. `server/tests/receptionistHttp.integration.test.js` (631 lines)
2. `server/tests/receptionistPassId.integration.test.js` (172 lines)
3. `server/tests/teamManagement.integration.test.js` (272 lines)

### Findings

- The receptionist HTTP test provisions a uniquely named local disposable DB, synthetic rows, loopback SMTP sink, local upload directory, actual Express listener and local Vite/Playwright browser. It drops only its random test database and temp upload directory during teardown. It contains HTTP authorization, tenant isolation, OTP replay/concurrency/transaction rollback, upload rejection, idempotency, appointment arrival, pass preservation, and browser journey assertions. The test source is comprehensive but was **not executed**.
- The receptionist test creates its own partial schema rather than applying the canonical migration chain. It exercises the live middleware/controllers/SQL against synthetic schema, but cannot establish migration parity or compatibility with all production DDL details. Browser coverage is a real local browser over Express and the custom synthetic DB, not mocked API calls; it covers a 768px tablet viewport only and does not cover checkout in this test.
- The HTTP test supplies synthetic `X-Forwarded-For` values. `server/app.js:40` sets `trust proxy` to one hop, so those IPs affect rate limiting as intended; deployment proxy topology must match this setting to prevent spoofing or incorrect aggregation.
- The pass-ID test uses a random local DB with a hand-built subset schema and tests tenant scoping, overwrite refusal, appointment state checks, approval-generated IDs, rejection behavior and concurrent assignment. It is service-level DB integration, not route authorization or migration-chain verification.
- The team-management test uses a random local DB and hand-built schema and invokes services directly. It covers duplicate email/phone, tenant scoping, employee name/plate validation, organization update, session-version bump on platform-admin deactivation, and concurrent last-admin preservation. It does not execute HTTP auth middleware/routes and was not run.
- These integration tests refuse non-loopback PostgreSQL, but require local credentials able to `CREATE DATABASE` and `DROP DATABASE`; they are test-owner setup, not restricted-runtime-role tests.

### Findings by severity

- **P2 — Coverage boundary:** the real receptionist HTTP/browser test’s partial schema does not establish canonical migration parity; a separate canonical-chain integration run remains necessary.
- **P2 — Proxy assumption:** HTTP test’s rate-limit IP assertions depend on one trusted proxy hop, matching current `app.js`; verify deployment proxy topology.
- No new P0/P1 defect established by static review of these three test files. No test results are claimed.

### Dependencies requiring follow-up

- Review the modified 933-line Playwright critical-journeys file and migration parity/security test diffs in full before updating inventory statuses.
- Continue remaining integration tests, test/config files and documentation queue. Keep custom-schema suites distinct from canonical migration/full-stack evidence.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **312** files across Batches 1–40.
- Remaining current Git paths not fully reviewed: **103**, including source/configuration, audit documentation and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 41 — Critical journey Playwright spec and runner config — 2026-10-13

- Exact fully reviewed file count: **2**.
- Modified-file diffs fully reviewed: **2**; complete HEAD diffs were read for both files.
- Full source of the 1,006-line Playwright spec and 24-line runner configuration was read.
- No tests were executed; this task is audit-only.

Files reviewed:

1. `client/e2e/critical-journeys.spec.ts` — complete source and full 816-addition/50-deletion diff.
2. `client/playwright.config.ts` — complete source and full diff.

### Findings

- **P2 — Definite E2E assertion mismatch:** `client/e2e/critical-journeys.spec.ts:98` now records each call as `{ method, pathname, headers }`, but line 351 still uses `toContainEqual({ method, pathname })` for the approval form POST. Jest/Playwright deep equality includes object keys, so the expected object cannot equal any recorded call because the actual has an extra `headers` property. Change the assertion to inspect the matching method/pathname (or assert headers explicitly). This was not fixed because the current task is audit-only; the E2E suite was not run.
- The spec is fully mocked for most scenarios and blocks cross-origin browser requests. These cases verify client behavior only, not server authorization, persistence, OTP validity or migration correctness. The separate receptionist HTTP suite provides real local Express/DB coverage but uses partial schema.
- Browser checks span desktop/mobile typography and dashboard widths 360/390/768/1024/1440, but only Chromium is configured and no browser run occurred in this audit.
- The mock approval endpoint accepts its synthetic one-time token without server cryptographic verification; this is appropriate only as a UI fixture and is not evidence of approval-token security.
- The config binds preview to loopback and supports an environment-selected port; CI disables reuse-existing-server and marks `forbidOnly`. No unsafe production endpoint or secret appears in the reviewed test/config diffs.

### Dependencies requiring follow-up

- Review remaining source and diffs, beginning with migration parity and security regression tests; then reconcile all untracked docs, SQL/schema artifacts, and generated/private artifacts without opening private photo contents.
- Existing test assertion should be fixed in a remediation task before relying on the approval confirmation case.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **314** files across Batches 1–41.
- Remaining current Git paths not fully reviewed: **101**, including source/configuration, audit documentation and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 42 — Migration parity, encryption, CSRF and image-signature tests — 2026-10-13

- Exact fully reviewed file count: **4**.
- Modified-file diffs fully reviewed: **1** (`server/tests/migrationParity.test.js`).
- Full contents of all four tests were read. No tests were executed.

Files reviewed:

1. `server/tests/migrationParity.test.js` (modified; full source and diff)
2. `server/tests/cryptoSecrets.test.js`
3. `server/tests/csrfProtection.test.js`
4. `server/tests/imageSignature.test.js`

### Findings

- Migration parity test checks order in `db/init.js` and deploy workflow, the 001–012 transactional sequence with 002 placed after, ledger marker presence for 009/011/012, and fresh-schema audit enum values. The added verify-workflow test checks 13 unique extracted IDs, derived count, and several required IDs. It is static text inspection only; it does not execute migrations or prove every expected ID maps to a real file/ledger entry. Its final failure text says “through migration 011” while the loop includes 012 (P3 wording defect).
- Crypto tests use a random test key and validate v2 row-bound decryption, v1 rollback compatibility, and unknown-version rejection. They explicitly require legacy cleartext to remain readable during backfill; therefore migration/backfill completion remains essential before claiming all stored credentials are encrypted. These tests do not inspect every auth/OAuth read/write path.
- CSRF tests cover allowed configured origin, cross-origin and missing-origin authenticated-cookie mutations, safe GET, and public no-cookie behavior. The “public mutation” case confirms absence of cookie passes CSRF middleware; endpoint-specific auth/OTP protections must independently authorize each route. These are direct middleware unit tests, not HTTP stack tests.
- Image signature unit test checks JPEG/PNG/WebP headers and rejects mismatch/GIF. It does not exercise upload size limits, multipart handling, decoder validation, cleanup, storage authorization or photo-access tenant scope.
- No new P0/P1 defect established in these test sources. Test coverage boundaries above remain.

### Dependencies requiring follow-up

- Continue remaining backend tests and modified source diffs; audit-only conclusions do not imply test execution.
- Reconcile migration test assertions against the actual full migration file/ledger inventory; avoid treating static regex checks as runtime migration proof.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **318** files across Batches 1–42.
- Remaining current Git paths not fully reviewed: **97**, including source/configuration, audit documentation and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 43 — Existing enterprise-audit reports — 2026-10-13

- Exact fully reviewed file count: **10**; each entire document was read. These are documentation artifacts, not source files.
- Modified-file diffs fully reviewed: **0**; all ten reports are untracked.
- No application tests, builds or databases were run.

Files reviewed in full:

1. `docs/enterprise-audit/ARCHITECTURE_REVIEW.md`
2. `docs/enterprise-audit/AUDIT_EVIDENCE.md`
3. `docs/enterprise-audit/DATABASE_REVIEW.md`
4. `docs/enterprise-audit/EXECUTIVE_SUMMARY.md`
5. `docs/enterprise-audit/FEATURE_INVENTORY.md`
6. `docs/enterprise-audit/FRONTEND_REVIEW.md`
7. `docs/enterprise-audit/PHASE1_VERIFICATION.md`
8. `docs/enterprise-audit/ROADMAP.md`
9. `docs/enterprise-audit/SAAS_GAP_ANALYSIS.md`
10. `docs/enterprise-audit/SECURITY_REVIEW.md`

### Findings

- These reports describe a historical audit at commit `c8a73959243371fff27f6fe1c747759dd8df672a` dated 2026-10-10, whereas this review is on `45ad9ae7a73480b163847f1247ba2c10c3e8884c`. Findings are context, not current verification.
- Several report claims have since become stale according to reviewed current source: init/deployment migration parity around migration 005; unauthenticated employee lookup/contact exposure; appointment approval capability authorization; and missing CSRF protections. Current code changes were reviewed in earlier batches, but account-level deployment settings and live behavior remain unverified.
- Historical lint/test counts (197 errors/14 warnings and 22 backend tests) and reported PG18.1 test/build results are tied to the old audit snapshot and were not rerun or recertified here. Current test inventory has since expanded substantially.
- The architecture and SaaS reports explicitly make no capacity claim, retain modular-monolith scope, and treat billing, locations, SSO and evacuation features as conditional/product decisions. Those are roadmap suggestions, not defects requiring implementation in this audit.
- The historic security review calls tokenized approval, CSRF and public employee minimization unresolved; the current source audit records implemented corrections. Do not keep these as current open code findings without rechecking current routes/controllers. The tracked SQL dump remains uninspected by content and unclassified.
- Phase 1 report records historical successful local test/build output, but also calls PG16 rehearsal, production data preflight, GitHub protection, backup restore and production readiness blocked. Its old evidence must not be used as current release certification.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **328** files across Batches 1–43.
- Remaining current Git paths not fully reviewed: **87**, including source/configuration, audit/QA/review documentation and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 44 — Remaining enterprise-audit reports — 2026-10-13

- Exact fully reviewed file count: **3**; complete text of each report was read.
- Modified-file diffs fully reviewed: **0**; the tracked Phase 1.5 report has no current diff, and the other two are untracked.
- No tests or CI commands were executed.

Files reviewed:

1. `docs/enterprise-audit/TECHNICAL_DEBT.md`
2. `docs/enterprise-audit/TEST_COVERAGE.md`
3. `docs/enterprise-audit/PHASE1_5_CI_VERIFICATION.md`

### Findings

- All three are earlier snapshots and must not be treated as current results. The Phase 1.5 report describes an older HEAD `c8a739...`, records mocked Playwright 5/5 and four focused local tests, and explicitly says PG16/GitHub/backup jobs were not run. Current E2E spec has expanded since the five-test count; report’s count is historical. No GitHub workflow run URL/SHA or real PG16 result is supplied.
- Technical-debt rows for migration 005 parity, approval capability, CSRF and employee directory exposure are superseded by current changes reviewed in earlier batches. Rate limiter memory store, per-process cron, same-host backup storage and absence of evidence for offsite restore remain candidate current risks, but require operational/source verification before release claims.
- The test inventory’s count of 22 tests and listed missing journeys is historical; current repository includes additional untracked integration/browser tests. It correctly distinguishes source inventory from executed pass results and says full migration/PG16, real browser access, recovery and operational evidence are separate gates.
- The Phase 1.5 workflow safety assertions are repository-source conclusions only; its own report blocks account-level environment reviewer/self-review/branch-protection checks and lack of actual CI logs. Do not elevate static workflow review to GitHub account verification.
- The old report enumerates a `VISITMI_SCHEMA_FILE` test seam and E2E-mode check-in; those behavior and safety claims are not reconfirmed by reading the report. Current source/config evidence remains in corresponding code batches.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **331** files across Batches 1–44.
- Remaining current Git paths not fully reviewed: **84**, including audit/QA/review documentation, schema artifacts and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.

## Batch 45 — Vehicle/teams, consolidated QA and check-in result reports — 2026-10-13

- Exact fully reviewed file count: **3**; all report contents were read.
- Modified-file diffs fully reviewed: **0**; reports are untracked.
- No tests were run; reported historical outcomes are not recertified.

Files reviewed:

1. `docs/qa/VEHICLE_TEAMS_FIX_REPORT.md`
2. `docs/qa/QA_FIX_REPORT.md`
3. `docs/qa/CHECKIN_FLOW_TEST_RESULTS.md`

### Findings

- The reports document significant test/build results (39 passing backend tests in the vehicle report; 45 backend tests and 0 targeted lint findings in QA_FIX; and 35 PG18.1 integration tests plus six mocked Playwright tests in the check-in report). These are separate historical runs with different scopes and counts, not results executed in this audit. They do not establish PostgreSQL 16 or production readiness.
- Browser outcomes differ by reported selection/time: the vehicle report says its focused run was interrupted, whereas the check-in report records six selected mocked Chromium tests passed. These may cover different selectors and are not inherently contradictory; neither implies all current E2E cases passed.
- The reports describe previously implemented organization-admin routing, name/phone/vehicle validation, password/settings/error notification handling, past appointment ordering and repeat-visitor check-in. Current source was reviewed in earlier batches; report narratives do not replace line-level implementation or execution evidence.
- `CHECKIN_FLOW_TEST_RESULTS.md` explicitly marks authenticated receptionist visitor search and prescheduled express arrival as not implemented at that report’s snapshot; the newer quick-check-in implementation and Batch 40 tests supersede that snapshot. It correctly distinguishes visitor profile ID from appointment-specific `pass_id` and says no broad active-visit uniqueness policy was introduced.
- Migration 008 requires a masked duplicate preflight and does not mutate existing data automatically; the report keeps PG16, Playwright and data preflight as release gates. No local or production database query was run here.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **334** files across Batches 1–45.
- Remaining current Git paths not fully reviewed: **81**, including audit/QA/review documentation, schema artifacts and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.
## Batch 46 — Final release safety and migration/active-visit reports — 2026-10-13

- Exact fully reviewed file count: **2**; entire report contents were read.
- Modified-file diffs fully reviewed: **0**; both reports are untracked.
- No tests, migration, backup, database or deployment commands were executed in this audit.

Files reviewed:

1. `docs/qa/FINAL_RELEASE_SAFETY_REVIEW.md`
2. `docs/qa/MIGRATION_AND_ACTIVE_VISIT_READINESS.md`

### Findings

- Both reports document a PostgreSQL 18.1 disposable migration rehearsal through 012, 13/13 ledger entries, validated constraints/indexes, restricted runtime denial (`42501`), and synthetic focused test outcomes. These are detailed report assertions, but this audit did not reproduce them or inspect CI/run logs. PG16 remains intentionally untested; this is not contradicted by PG18 results.
- `FINAL_RELEASE_SAFETY_REVIEW.md` states the canonical `server/db/init/visitmi.sql` DDL was used while the tracked root `visitmi.sql` seed INSERTs were omitted. It explicitly distinguishes that from running the root dump verbatim and leaves seed provenance blocked. No SQL row data was inspected in this audit.
- The final report acknowledges backup/restore was blocked, despite static CI assertions, and enumerates concrete limitations: no role/constraint checks after restore, upload fixture is `fixture.txt` rather than a photo, and ciphertext-tamper-with-valid-original-HMAC case is absent. These are actionable recovery-test gaps.
- Migration/active-visit report correctly treats one physically active visit as pending product approval because public walk-in `check_in` currently marks a pending request while prescheduled arrival marks physical entry. It recommends additive state, manual review of ambiguous legacy open rows, dual compatibility, concurrency control, and no automatic history rewrite.
- Both reports retain NO-GO for PG16, restore verification, GitHub protection, active-visit decision and production preflight. `FINAL_RELEASE_SAFETY_REVIEW` also reports the migration role can be non-superuser on PG18, while deployment workflow still provisions roles with configured administrator. This is a report-level lab result, not evidence production uses a restricted migrator.
- Distinction to preserve: Batch 40 confirms test source creates a disposable synthetic DB and executes actual local Express/browser paths, but because the test file was not run here, its existence alone is not runtime proof.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **336** files across Batches 1–46.
- Remaining current Git paths not fully reviewed: **79**, including QA/review/security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.
## Batch 47 — Visitor/platform QA and receptionist verification reports — 2026-10-13

- Exact fully reviewed file count: **3**; all contents were read.
- Modified-file diffs fully reviewed: **0**; reports are untracked.
- No tests were run in this audit; reported outcomes are not recertified.

Files reviewed:

1. `docs/qa/CHECKIN_VISITOR_SUPERADMIN_ORGANIZATION_FIX_REPORT.md`
2. `docs/qa/RECEPTIONIST_FULL_STACK_VERIFICATION.md`
3. `docs/qa/RECEPTIONIST_QUICK_CHECKIN_RESULTS.md`

### Findings

- The receptionist quick-check-in results document an earlier 38-test PG18.1 run, three mocked Playwright passes, and mark full HTTP integration not run. The later full-stack report supersedes that snapshot with a claimed 49-test and real HTTP/browser run. These are sequential report states; use the later report as the latest local account, but none was rerun during this audit.
- The full-stack report gives exact local suite commands and detailed HTTP/browser assertions for the 631-line test harness reviewed in Batch 40. The source itself creates a synthetic partial schema rather than running migrations 001–011; report accurately says migration 012’s baseline is partial and full migration compatibility is a distinct gap.
- It reports PG18.1 only, explicitly blocks PG16.15, production and active-visit semantic changes. It notes browser coverage at 768px, not broad accessibility certification or load/capacity proof.
- The check-in/super-admin QA report records a prior loopback access refusal (`EACCES`) for visitor phone preflight and DB tests and Chromium `ENOENT`; later reports describe other successful local DB/browser environments. They are environment/time-specific and should not be collapsed into one universal result.
- The quick-check-in report says migration 012 must precede application deployment and identifies tenant-scoped OTP/photo/idempotency gates. It does not itself certify that deployment or production schema was changed.
- No production data or credentials appear in these reports; they contain synthetic examples/test values and claims. No external systems were accessed.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **339** files across Batches 1–47.
- Remaining current Git paths not fully reviewed: **76**, including QA/review/security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.
## Batch 48 — Feature QA and pre-push decision reports — 2026-10-13

- Exact fully reviewed file count: **3**; complete contents were read.
- Modified-file diffs fully reviewed: **0**; all three reports are untracked.
- No tests/database/CI commands were executed.

Files reviewed:

1. `docs/reviews/FEATURE_AND_QA_REVIEW.md`
2. `docs/reviews/PRE_PUSH_BLOCKER_FIXES.md`
3. `docs/reviews/PRE_PUSH_FINAL_DECISION.md`

### Findings

- These reports record earlier snapshots (feature review dated 2026-10-12; pre-push decision dated 2026-10-12; blocker report tied to current branch/HEAD but reports local test evidence not reproduced in this audit). They are not themselves current execution artifacts.
- `FEATURE_AND_QA_REVIEW.md` states the missing-photo server issue, last-admin deactivation risk and migration-008 duplicate preflight were open then. Current test/source review and newer QA reports describe later photo guards, last-admin protection and PG18 migration rehearsal. Those earlier findings should not be copied forward without checking current implementation; PG16 remains blocked.
- `PRE_PUSH_BLOCKER_FIXES.md` claims 54 backend tests passed and describes TOTP challenge, migration 008 drift handling, 009/010 ledger/schema, and encrypted backfill. It explicitly says test PostgreSQL version was not read, Chromium was unavailable, and no GitHub Actions result exists. It also records migration 009/010 execution against an existing local `visitmi` database in that historical task; this audit did not connect to or modify any existing DB.
- `PRE_PUSH_FINAL_DECISION.md` records earlier 127 lint errors, 11 warnings, 27 test discovery and local PostgreSQL EACCES; its worktree inventory (97 modified, 50 untracked) is stale relative to the current 415-path inventory. The report explicitly treats discovery as not execution and network-derived remote comparison as provisional.
- Product/release decision remains NO-GO across these reports. Do not conflate their divergent test counts (9, 38, 45, 49, 54, etc.)—they describe different dates/selection scopes and were not run now.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **342** files across Batches 1–48.
- Remaining current Git paths not fully reviewed: **73**, including remaining review/security/database/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.
## Batch 49 — Pre-push remediation and staff-phone preflight reports — 2026-10-13

- Exact fully reviewed file count: **2**; full document contents were read.
- Modified-file diffs fully reviewed: **0**; both are untracked reports.
- No local/production DB was accessed and no tests were run.

Files reviewed:

1. `docs/reviews/PRE_PUSH_REMEDIATION_REPORT.md`
2. `docs/reviews/STAFF_PHONE_DUPLICATE_PREFLIGHT.md`

### Findings

- Pre-push remediation report records code fixes for workflow ledger assertions, required photos, last-admin protection, migration 010 drift, a unified password policy and safe logging; it reports 78 passing backend tests on local PostgreSQL 18.1, while PG16, Chromium execution and GitHub Actions remain blocked. These outcomes are report claims from 2026-10-12, not reproduced now.
- The report also contains historical read-only duplicate preflight counts: two local groups/four active staff rows and zero production groups at that time. The standalone masked report gives the same counts and no phone values or row identifiers. The local uniqueness migration was not run; production count is explicitly time-sensitive. This audit did not read duplicate rows, connect to either database, or recheck any count.
- The remediation report’s implementation narratives are consistent with current inventory on migration 010 drift checks, mandatory photo guard, last-admin concurrency guard, password policy and sensitive logging, based on earlier code batches; actual behavior still requires execution against supported DB versions.
- The report recognizes full-suite success against PG18.1 does not establish PG16, and static migration test success is not GitHub Actions execution. Do not treat the old production preflight as authorization to execute migration 008 now.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **344** files across Batches 1–49.
- Remaining current Git paths not fully reviewed: **71**, including remaining review/security/database/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.
## Batch 50 — Local migration reconciliation report — 2026-10-13

- Exact fully reviewed file count: **1**; all 145 lines were read.
- Modified-file diffs fully reviewed: **0**; the report is untracked.
- No local database connection, SQL, migration, or test was performed in this audit.

File reviewed:

1. `docs/database/LOCAL_MIGRATION_RECONCILIATION.md`

### Findings

- This is a historical read-only snapshot of local PostgreSQL 18.1 database `visitmi`, not current evidence. It reports an older ledger gap state and one active staff-phone duplicate group. Later reviewed reports give different local state (two duplicate groups; migration 009/010 ledger updates; and later full disposable PG18 migration rehearsals). Do not execute its proposed commands or reuse its counts without a newly authorized, read-only inventory.
- The report correctly warns not to infer migration completion from ledger entries alone, not to insert ledger rows manually, and to treat 002 concurrent indexes outside transactions. It records specific legacy side effects in migration 001 (one OTP with legacy purpose would be invalidated; one inactive plaintext TOTP secret needed encryption) and incomplete audit ownership/grants at that snapshot. Those details may have changed and were not checked against an existing DB here.
- Its 008 duplicate group details are masked and contain no row-level identifiers or phone values. The later duplicate preflight report updates the aggregate count; neither historical report authorizes editing records or running migration 008.
- It proposed counts-only verification queries and explicitly stopped before executing more migrations. This audit likewise did not access any existing database.
- PostgreSQL 18.1 inventory is not PostgreSQL 16 evidence; report says so.

### Remaining queue

- Current Git paths: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **345** files across Batches 1–50.
- Remaining current Git paths not fully reviewed: **70**, including review/security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 51 — Historical complete file-by-file review report — 2026-10-13

- Exact fully reviewed file count: **1**; all 213 lines were read in sequential sections.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No production, database, GitHub account, deployment, or test action was performed.

File reviewed:

1. `docs/reviews/COMPLETE_FILE_BY_FILE_REVIEW.md`

### Findings

- This report documents a prior 2026-10-12 worktree snapshot and explicitly notes its remote ref may be stale, its local database was unavailable, and its path inventory excluded three reports created then. It is historical evidence only; its Git counts, origin comparison and findings were not rerun in this audit.
- It identifies migration ledger-count contradiction, migration 008 duplicate preflight, missing-photo check-in API path, last-organization-admin deactivation, migration 010 schema drift, password policy mismatch, and raw error logging as prior findings. The current state of these issues must be derived from source reviewed elsewhere in this audit, not assumed from this document.
- It records test and protection gaps (PG16, browser/database, backup recovery, GitHub settings). No test results or production readiness are inferred from this report.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **346** files across Batches 1–51.
- Remaining current Git paths not fully reviewed: **69**, including remaining review/security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 52 — Historical pre-push review report — 2026-10-13

- Exact fully reviewed file count: **1**; all 202 lines were read in sequential sections.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No tests, Git state mutations, production access, database access, or deployment actions were performed.

File reviewed:

1. `docs/reviews/PRE_PUSH_REVIEW.md`

### Findings

- This report is dated 2026-10-12 and captures a prior worktree/test environment. Its command results, file counts, branch comparison, migration data preflights, and code conclusions are historical; none were rerun here.
- It records historical release concerns around one-time TOTP challenge consumption, migration 009 CI assertions, migration 008 index drift, PG16 integration, backup/restore, Playwright execution, production preflights, MFA recovery, and mixed worktree changes. Source status must be established from the actual files; this report alone is not current proof.
- Its final recommendation is NO-GO for the full worktree release. I retain NO-GO pending actual current verification and all remaining unreviewed paths.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **347** files across Batches 1–52.
- Remaining current Git paths not fully reviewed: **68**, including remaining security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 53 — Email deliverability guidance — 2026-10-13

- Exact fully reviewed file count: **1**; all 24 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No email was sent and no provider/DNS account was accessed.

File reviewed:

1. `docs/security/EMAIL_DELIVERABILITY.md`

### Findings

- The note describes application sender headers/content and lists provider-controlled SPF, DKIM, DMARC and bounce checks. It explicitly makes no inbox-placement guarantee and says no DNS/provider configuration was changed.
- The referenced mailer unit test only checks message construction; real SMTP delivery remains unverified. This document cannot establish sender authentication or current provider status.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **348** files across Batches 1–53.
- Remaining current Git paths not fully reviewed: **67**, including remaining security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 54 — Historical MFA/authenticator security audit — 2026-10-13

- Exact fully reviewed file count: **1**; all 192 lines were read sequentially.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No credentials, OTPs, production accounts, database, provider or GitHub account were accessed; no tests were run.

File reviewed:

1. `docs/security/MFA_AUTHENTICATOR_AUDIT.md`

### Findings

- The report is a 2026-10-12 source/schema snapshot and explicitly says its tests were not run. Its P0 email-OTP bypass, enrollment, session, recovery, and audit-event findings are historical. Later reviewed implementation/remediation documents describe P0 policy fixes and session versioning, but current dynamic verification remains incomplete; do not treat this old report as current implementation truth.
- Persistent concerns documented include single-use challenge assurance, no supported lost-authenticator recovery, replica-local rate limiting, no external SMTP/OAuth proof, and migration/backfill rollback compatibility. Validate actual source and current tests; this artifact cannot resolve them.
- It says migration 001 may invalidate legacy plaintext OTP records and older backend rollback may not read migrated encrypted-only secrets. This is a compatibility warning, not permission to run migration or inspect stored secrets.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **349** files across Batches 1–54.
- Remaining current Git paths not fully reviewed: **66**, including remaining security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 55 — Historical MFA remediation results — 2026-10-13

- Exact fully reviewed file count: **1**; all 74 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No tests, DB connections, external auth/provider requests, or production actions were performed.

File reviewed:

1. `docs/security/MFA_REMEDIATION_RESULTS.md`

### Findings

- The report states that the P0 email-OTP bypass was fixed in source; it describes password-bound login challenges, TOTP priority, pending MFA enrollment, Super Admin exception, session-version revocation, removal of `demo-login-token`, and secret-free audit events. These are historical implementation claims; the source and later challenge-specific changes still require full current-file/diff review and runtime verification.
- It documents additive migration 009 as a runtime prerequisite and says old backend images do not enforce session-version revocation, making downgrade security-unsafe. This is a forward-recovery limitation.
- Its recorded 7 route/CSRF/password-policy tests and client build were historical results from that remediation task. They were not rerun in this audit and do not establish current state. PG16, database success paths, browser journeys, recovery operations, and GitHub Actions were explicitly blocked/not run.
- Lost-authenticator process is only an operational proposal; no recovery codes or staffed recovery workflow is implemented per the report.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **350** files across Batches 1–55.
- Remaining current Git paths not fully reviewed: **65**, including remaining security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 56 — Password policy document — 2026-10-13

- Exact fully reviewed file count: **1**; all 9 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No password tests or source changes were performed.

File reviewed:

1. `docs/security/PASSWORD_POLICY.md`

### Findings

- The document specifies 8–128 characters, uppercase ASCII, digit, and non-alphanumeric requirements, with no trimming/rewriting, and says registration/reset/change/admin initial passwords share a server-authoritative policy. Existing stored hashes remain accepted at sign-in.
- This is documentation only. The rule's alignment with all source validators and runtime behavior must be established from source/tests; no execution occurred during this batch.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **351** files across Batches 1–56.
- Remaining current Git paths not fully reviewed: **64**, including remaining security/UI/UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 57 — Visitor pass QR format — 2026-10-13

- Exact fully reviewed file count: **1**; all 35 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No QR scanner or database behavior was executed.

File reviewed:

1. `docs/security/VISITOR_PASS_QR_FORMAT.md`

### Findings

- The design treats QR contents as an identifier, never a bearer credential, and limits payload to version/type/organization/pass ID. It calls for authenticated device/receptionist, tenant-scoped appointment lookup, approved-state checks, transactional transitions, audit events, time-window validation and prior-check-in checkout rules before scanner launch.
- It distinguishes profile `visitor_id` from appointment `pass_id` and states scanner support is not implemented. These are documented requirements; this batch did not verify current source behavior.
- Email behavior described (CID PNG on approval/pass assignment, no QR on rejection, sanitized fallback) is not delivery-tested in this review.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **352** files across Batches 1–57.
- Remaining current Git paths not fully reviewed: **63**, including UI/UX and check-in documents, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 58 — UI design system document — 2026-10-13

- Exact fully reviewed file count: **1**; all 33 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No UI/browser tests were run.

File reviewed:

1. `docs/ui-ux/DESIGN_SYSTEM.md`

### Findings

- The document limits its scope to selected pages and references Inter, a sidebar, and mobile navigation sheet. Those statements are stale relative to later user-directed Times New Roman typography and sidebar removal; current implementation must be evaluated from source, not this artifact.
- It documents semantic tokens, keyboard focus, status text labels, separate appointment loading/error/empty states, and mandatory OTP/photo expectations. This is design guidance, not visual/accessibility verification.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **353** files across Batches 1–58.
- Remaining current Git paths not fully reviewed: **62**, including UI/UX and check-in documents, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 59 — UI/UX implementation plan — 2026-10-13

- Exact fully reviewed file count: **1**; all 49 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No build or browser test was run.

File reviewed:

1. `docs/ui-ux/IMPLEMENTATION_PLAN.md`

### Findings

- The plan describes completed Phase B/C/E1 implementation at a prior point: Inter typography, sidebar/mobile navigation, previews from existing appointment API, and mocked-browser-first verification. Later user instructions changed global typography to Times New Roman and asked to remove sidebar/internal page navigation, so those parts of this plan are no longer current.
- It acknowledges dashboard previews are partial (first API page only), “today” uses Asia/Kolkata, and photo fallback's client MIME/size validation is not authoritative. This is scoped documentation, not current runtime proof.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **354** files across Batches 1–59.
- Remaining current Git paths not fully reviewed: **61**, including UI/UX and check-in documents, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 60 — Toast notification review — 2026-10-13

- Exact fully reviewed file count: **1**; all 94 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No browser or build verification was run in this audit batch.

File reviewed:

1. `docs/ui-ux/TOAST_NOTIFICATION_REVIEW.md`

### Findings

- The report records Sonner root-cause remediation (one wrapper, `richColors`, semantic variables, typed APIs, mutation-only safe fallback, deduplication, white-card preference and Times New Roman). It includes a historical direct-Chrome computed-style test for colored light/dark cards, but that evidence predates the final white-card preference in the last section. White-card rendering itself is not verified by that earlier table.
- The report says managed Playwright Chromium/full app journey and mobile position checks were unavailable; browser style harness alone was not full workflow E2E. These results are historical and were not rerun.
- It calls out `skipToast` ownership for component-managed feedback and absence of app `ThemeProvider`; duplicate notification behavior is a source-level design constraint requiring current code/test verification.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **355** files across Batches 1–60.
- Remaining current Git paths not fully reviewed: **60**, including UI/UX and check-in reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 61 — Original UI/UX Phase A audit — 2026-10-13

- Exact fully reviewed file count: **1**; all 116 lines were read sequentially.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No visual/browser checks or tests were run.

File reviewed:

1. `docs/ui-ux/UI_UX_AUDIT.md`

### Findings

- This is explicitly the original audit-only Phase A artifact. It records source-only UX findings and no implementation; later implementation reports and user steering supersede claims such as Times New Roman being undesirable, the absence of navigation, and missing appointment feedback.
- It correctly labels accessibility/viewport review not certified and proposes a viewport/keyboard matrix that was not completed according to this report. No visual or accessibility assertion is made by this batch.
- It identifies old issues (launcher-only receptionist workflow, appointment error/empty conflation, silent decisions, camera error handling, typography, wide tables, OTP labels, validation indicators, and console logging). These are historical hypotheses; current source was reviewed separately and must be used to assess present status.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **356** files across Batches 1–61.
- Remaining current Git paths not fully reviewed: **59**, including UX check-in reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 62 — Historical UI/UX regression results — 2026-10-13

- Exact fully reviewed file count: **1**; all 80 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No tests/browser sessions were run in this batch.

File reviewed:

1. `docs/ui-ux/UX_TEST_RESULTS.md`

### Findings

- The 2026-10-11 report records a client build, targeted lint, 16/16 mocked Playwright cases, focus restoration, approval/rejection, loading/error/empty and viewport behavior. These are prior results and were not rerun here. They do not establish backend/OTP/photo/tenant checks; the report itself says PostgreSQL integration was blocked and no screen-reader/WCAG certification was done.
- Current `critical-journeys.spec.ts` was fully reviewed in Batch 41 and contains a request assertion that mismatches the recorded object shape, so the historical E2E pass must not be treated as current proof until suite is rerun/fixed.
- The historical full-client lint result was 154 errors/12 warnings at that date and scope; it does not match later 130/11 or 42/3 snapshots. No current lint totals were run for this audit.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **357** files across Batches 1–62.
- Remaining current Git paths not fully reviewed: **58**, including UX check-in reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 63 — Check-in flow design — 2026-10-13

- Exact fully reviewed file count: **1**; all 47 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No database, API, or performance tests were run.

File reviewed:

1. `docs/ux/CHECKIN_FLOW_DESIGN.md`

### Findings

- Design preserves mandatory public OTP/photo verification, tenant-scoped profile reuse only after OTP, explicit profile correction, and appointment-specific equipment/pass data. It says receptionist prescheduled express lookup and scanner are not implemented and require scoped contracts/transition rules.
- It claims no schema change for the public returning visitor flow and describes a backward-compatible `update_visitor_profile` multipart field default. These are contract statements only; source/route test confirmation remains necessary.
- Performance section explicitly reports only a UI-step reduction, not a measured time/API/concurrency improvement.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **358** files across Batches 1–63.
- Remaining current Git paths not fully reviewed: **57**, including two UX reports, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 64 — Check-in workflow pre-change audit — 2026-10-13

- Exact fully reviewed file count: **1**; all 55 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No database/API integration tests were run.

File reviewed:

1. `docs/ux/CHECKIN_WORKFLOW_AUDIT.md`

### Findings

- This report is explicitly a pre-change baseline. It documents tenant/email-scoped OTP, visitor-profile reuse, per-appointment pass IDs, role-gated host selection, and the intended photo verification sequence.
- It claims mandatory photo checks exist in upload middleware and service; this conflicts with the later pre-push source review which found a missing-photo request could persist `photo_url = null`. That is a substantive evidence conflict; only inspection of current route/middleware/controller/service plus a direct HTTP test can settle it. No such integration test was run in this batch.
- It describes no idempotency-key contract for newly reissued OTP retries and says active-visit duplicate semantics require product decision. Do not add broad dedupe/active-visit constraints based on this report alone.
- The trace map covers UI, RTK Query, route, controller, service, OTP and data relations; these are links to inspect rather than current independently verified contract.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **359** files across Batches 1–64.
- Remaining current Git paths not fully reviewed: **56**, including receptionist quick-check-in design, root schema artifacts and classified generated/private files.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 65 — Receptionist quick check-in design — 2026-10-13

- Exact fully reviewed file count: **1**; all 83 lines were read.
- Modified-file diffs fully reviewed: **0**; report is untracked.
- No HTTP, browser, database, migration or performance test was run.

File reviewed:

1. `docs/ux/RECEPTIONIST_QUICK_CHECKIN_DESIGN.md`

### Findings

- The report specifies authenticated org-scoped returning/prescheduled lookup, masked/minimal search, OTP binding to selected visitor/appointment, required current photo, idempotency keys and preservation of existing pass IDs. The integration test sources were inspected separately in Batch 40, but this design document's described success/security behaviors were not executed in this audit.
- Migration 012 is a hard runtime dependency for new check-in code; the report states no existing DB was migrated. Deployment must apply it before application code that accesses the receipt table.
- Product-policy blockers remain for cross-appointment active visits, legacy walk-ins with early `check_in`, and cancellation modeling. It explicitly says no global active-visit uniqueness constraint was added and no completion-time measurement was collected.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **360** files across Batches 1–65.
- Remaining current Git paths not fully reviewed: **55**, including root schema artifacts and classified generated/private files plus any status entries not yet reconciled.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 66 — Tracked database schema diagram — 2026-10-13

- Exact fully reviewed file count: **1**; all 49 SVG XML lines (8,366 bytes) were inspected.
- Modified-file diffs fully reviewed: **0**; diagram is tracked and not reported modified.
- No database or private record data was accessed.

File reviewed:

1. `visitmi-database-schema.svg`

### Findings

- Diagram is only a high-level ERD and labels its source as `server/db/init/visitmi.sql`; it does not represent the complete current schema or newer MFA, approval-token, vehicle, idempotency and session-version additions.
- It depicts `EmailOtp` with plaintext `otp` and no purpose/HMAC/attempt state, despite reviewed current code/migration design using HMAC and purpose-scoped OTP state. It omits `Appointments.pass_id` and approval tokens. These omissions can mislead reviewers about sensitive schema and relation semantics.
- Its user styling says it includes Google tokens without noting encryption or credential boundaries. Recommend updating only after canonical schema reconciliation; no diagram change was made in this audit.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **361** files across Batches 1–66.
- Remaining current Git paths not fully reviewed: **54**, including the protected SQL dump (metadata-only by design) and classified generated/private artifacts.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 67 — Protected SQL artifact classification — 2026-10-13

- Files fully content-reviewed: **0**. One tracked file was classified using filesystem/Git metadata only.
- `visitmi.sql` was not opened, searched, hashed, parsed, or displayed because it may contain sensitive row data and the audit safety boundary prohibits inspecting dump rows. Only tracked status and file metadata were queried.
- No database operation or source change occurred.

### Disposition

- `visitmi.sql` remains **excluded / not content reviewed** by design. Do not count it as fully reviewed. To review schema without exposing rows, obtain authorization for a safe schema-only extraction or use an independently sanitized schema artifact.
- No other inventory entry was changed in this batch.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **361** files across Batches 1–66; the SQL artifact is explicitly excluded from that total.
- Remaining paths not fully reviewed or eligible for closure: **53**; includes the excluded SQL dump and generated/private artifacts requiring privacy-safe classification.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 68 — Error handling and shared input validators — 2026-10-13

- Exact fully reviewed file count: **4**; each full source file was read (global error handler, employee vehicle validation, shared password policy, shared staff validation).
- Modified-file diffs fully reviewed: **1** (`server/middlewares/globalErrorHandler.js`, complete diff).
- No tests were run; no source behavior was changed.

Files reviewed:

1. `server/middlewares/globalErrorHandler.js`
2. `server/utils/employeeVehicleValidation.js`
3. `server/utils/passwordPolicy.js`
4. `server/utils/staffValidation.js`

### Findings

- Production non-operational exceptions now use `logSafeError` with method, route template/base URL and status, and return generic 500 text. Operational errors still return `err.message` in production; ensure only intentionally safe, user-facing operational errors are tagged that way. Development deliberately returns full error/stack and must remain disabled in production.
- Staff validators normalize Unicode names and Indian phone forms before the database layer. Phone uniqueness/normalization collision policy still depends on migration 008 and its unresolved duplicate preflight. Regex behavior and DB uniqueness were source-reviewed only.
- Vehicle validation supports Indian registration/BH shapes, uppercases/removes spaces, bounds details, and whitelists types. Whether this regex matches all supported state registration forms and migration/database constraints requires business/schema tests; none ran here.
- Password policy helper is server authoritative per documentation; validators require 8–128 characters, uppercase ASCII, digit and non-ASCII-alphanumeric special character. Existing hashes remain sign-in compatible by design; source consumers and client schema alignment still need full dependency review where not previously inspected.

### Remaining queue

- Current Git paths at Batch 50 inventory: **415** (318 tracked, 114 modified tracked, 97 untracked, 0 staged).
- Fully reviewed in this run: **365** files across Batches 1–68.
- Remaining current paths not fully reviewed or eligible for closure: **50**, including generated/vendor/private artifacts and remaining P1-targeted source entries requiring complete-file/diff review.
- Whole-repository review status: **IN PROGRESS / NOT COMPLETE**.## Batch 69 — Prescheduling host lookup and OTP flow — 2026-10-13

- Current source reviewed: **1 file** (603 lines); complete diff reviewed in full.
- Unique file count increased: **0**; this file was already counted as fully reviewed in an earlier feature batch. This batch closes its separate P1-security targeted-review note.
- No tests or API/database calls were run.

File reviewed:

1. `client/src/pages/employee/PreSchedule.tsx`

### Findings

- The UI no longer queries public Google Calendar status or renders host-existence/calendar-connected state; it proceeds with email format validation and sends host email to the existing OTP/pre-schedule mutations. This removes the prior public status probe from the client path. The backend response-minimization/tenant authorization contract requires the service/controller review recorded separately.
- Changing host email clears OTP state, and scheduling controls appear only for valid host email; schedule submission is visually gated on verified OTP. Server-side enforcement remains authoritative and was not exercised here.
- `onSubmit` constructs `date_time` with browser-local `new Date(...).toISOString()`, so the effective appointment instant depends on the receptionist/browser timezone. Backend timezone contract should be checked; this may mismatch an organization in another timezone.
- Send OTP pending state changes its button label but is not included in `disabled`; rapid repeated clicks can issue concurrent sends until rate limiting/database cooldown rejects them. This is a UI duplicate-action gap to verify against current mutation behavior.
- Current source still contains old commented-out calendar UI and several `console.log` error paths; these are maintainability/log-noise issues, not evidence of credential leakage.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. See the inventory’s P1 targeted notes and remaining path list for exact continuation; no coverage completion is claimed.## Batch 70 — Visitor API client and public employee projection type — 2026-10-13

- Current source reviewed: **1 file** (397 lines); complete Git diff reviewed.
- Unique file count increased: **0**; closes a separate P1 targeted-review note for this already inventoried module.
- No requests, browser tests or database operations were performed.

File reviewed:

1. `client/src/lib/features/visitor-check-in/visitorApi.ts`

### Findings

- Public `Employee` response type no longer includes `user_id` or `email`, reducing what the client expects from the unauthenticated host directory. This only proves client typing; the server's actual JSON projection and cross-tenant filtering must be verified in the corresponding service/controller.
- The added receptionist API client carries visitor/appointment UUIDs, masked phones, eligibility/status values, and idempotency header keys, and invalidates appointment/visitor tags after check-in. These endpoint contracts must remain synchronized with Express paths and response shapes.
- Current lookup endpoint is modeled as an RTK Query mutation despite issuing GET; this avoids caching but makes intent less clear and prevents ordinary query-cache semantics. Not a security defect by itself.
- OTP and check-in endpoints opt out of global toast handling; one UI owner must provide success/failure feedback. No API compatibility runtime check was performed.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. Continue through the still-targeted security files in `CODEBASE_AUDIT_INVENTORY.md`, then reconcile remaining repository paths and classified artifacts.## Batch 71 — Visitor service and tenant-sensitive projections — 2026-10-13

- Current source reviewed: **1 file** (413 lines); complete diff (181 changed lines) reviewed in full.
- Unique file count increased: **0**; closes its separate P1 targeted-review note.
- No SQL was executed and no integration test was run.

File reviewed:

1. `server/services/visitorService.js`

### Findings

- `getEmployeesService` projects only employee ID/position/department and host first/last name; it joins the department to the requested organization and requires the user organization to match. Email, full phone and user ID are no longer selected for public host results. This is source evidence only; response serialization and direct cross-tenant route behavior require runtime tests.
- `canAccessVisitorPhotoService` requires the photo path to be referenced by an appointment or visitor in the same organization. `visitorInfoService` also scopes appointment, visitor and optional user joins by organization. Route authorization must be checked in its controller/routes.
- Current `checkInService` rejects absent/invalid-size/path photos before opening its transaction; middleware remains responsible for MIME signature and upload authorization. It creates the appointment and storage accounting inside the transaction. This current code differs from the historical pre-push report that described missing-photo acceptance; test the actual multipart HTTP route to resolve fully.
- Returning profile selection is organization + normalized email; if a profile UUID is supplied it must match that email/tenant. Profile writes require an explicit update flag. New-profile locking uses an advisory transaction lock keyed by tenant/email and quota is checked while organization is locked.
- Appointment creation still sets `check_in` to creation time, including the current walk-in path, while approval is a separate state; cross-appointment active-visit policy remains unresolved. Idempotency is integrated transactionally for check-in requests.
- Notification approval/rejection tokens are inserted after appointment commit (fixing the composite FK ordering issue), but notification delivery remains a separate side effect. A send failure leaves the appointment committed, so delivery retry/outbox behavior remains an operational concern.
- PII is included in an audit event when host lookup fails; verify audit access/retention policy. No personal values were emitted during this source review.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. Continue with the controller/routes, socket/session, public host controller, then inventory-only generated/private artifacts and final coverage reconciliation.## Batch 72 — Employee prescheduling, approval and public status controller — 2026-10-13

- Current source reviewed: **1 file** (346 lines); complete diff (124 changed lines) reviewed.
- Unique file count increased: **0**; closes its separate P1 targeted-review note.
- No route requests, tests, email delivery or database operations were run.

File reviewed:

1. `server/contollers/employeeController.js`

### Findings

- Public calendar status no longer accepts a host email or returns host existence/connection state; it returns a null compatibility field after org plan checks. However the older verify-OTP response still includes `google_calendar_connected` after successful host mailbox OTP verification. This is bound to host-email proof, but assess whether that response field is needed.
- Public `sendOtp` still returns 404 when host email is not found versus success when it exists, allowing host-membership enumeration. When absent, it emails organization admins with visitor-submitted personal details; rate limits and anti-abuse behavior need route-level review.
- Public `verifyOtp` sends a host/visitor detail email to organization admins when the provided OTP is invalid or expired. This can create unnecessary PII notifications and an abuse vector; investigate whether the notification is intended and rate-limited before changing business behavior.
- Portal OTP endpoints require authenticated user and same organization in controller; selecting another host resolves their email server-side within that tenant. Route role authorization and plan checks need route/service contract review.
- Public appointment scheduling checks OTP target matches selected host email and consumes OTP before calling the service; if later scheduling fails, the code is consumed. This is conservative against replay but may require a fresh OTP on retry.
- Approval email GET is read-only and requires explicit POST; token decision/purpose validation is delegated to approval service. Decision state commits before audit/email/socket side effects; if a later side effect fails, response consistency depends on wrappers and retries.
- Controller audit payloads include host/visitor details in preschedule events. Audit access/retention policy must govern that PII.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. Continue with `employeeServices.js`, `authController.js`, socket auth/session registry, route wiring, and then final status reconciliation.## Batch 73 — Socket.IO authentication and session revocation — 2026-10-13

- Current source reviewed: **4 files**; complete current diff reviewed for the modified Socket.IO initializer.
- Unique file count increased: **0**; closes prior targeted-review notes.
- No Socket.IO test was executed in this batch; no database connection was made.

Files reviewed:

1. `server/config/socket.js` (78 lines; full diff)
2. `server/sockets/socketAuth.js` (35 lines)
3. `server/sockets/sessionRegistry.js` (32 lines)
4. `server/tests/socketSessionRevocation.test.js` (104 lines)

### Findings

- Handshake validation verifies cookie JWT, re-queries user/account/org/plan state, and compares token `sessionVersion` to DB `session_version` before room joining.
- Socket disconnect registry is a process-local `Map`; calling `disconnectUserSockets` only closes sockets connected to that Node process. DB version checks reject stale clients on reconnect but do not immediately close already-open sockets on other replicas. Multi-instance revocation remains unresolved unless deployment is guaranteed single backend instance or a shared adapter/pub-sub mechanism is introduced and tested.
- Missing JWT sessionVersion is coerced to version 0. This preserves legacy JWTs when the migrated user DB value remains 0, so pre-migration tokens can remain valid until expiry or a session-version bump. Confirm the intended compatibility window and ensure every revoking event increments the DB version.
- Socket test creates a real local Socket.IO server/client for handshake and process-local disconnect but injects a synthetic user lookup. Its revocation wiring test uses regex/string scans of controller source; it does not execute logout/password/MFA/deactivation handlers or observe DB changes. The repository note that this test passed is historical and was not rerun.
- Test imports Socket.IO client from `client/node_modules`, coupling backend tests to client installation. CI must install client dependencies before this test or move/use an explicitly declared test dependency.
- `config/socket.js` schedules the birthday cron only outside `NODE_ENV=test`; cron callback remains process-local, so multi-replica duplicate notification scheduling is also possible if deployment ever scales.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. Next review the current `authController.js` and deactivation controllers in full, then reconcile session-version mutation order and all targeted statuses.## Batch 74 — Authentication controller and session lifecycle — 2026-10-13

- Current source reviewed: **1 file** (604 lines); complete current diff (372 changed lines) reviewed in full.
- Unique file count increased: **0**; closes prior targeted-review note.
- No HTTP/auth tests or database operations were run.

File reviewed:

1. `server/contollers/authController.js`

### Findings

- Password login routes MFA-enabled accounts only to the persisted TOTP challenge and email-code accounts to a signed email challenge created after password verification. Email OTP verification checks challenge user/email/session version, email-OTP policy, TOTP flag, and active org/plan before consuming purpose-scoped code. This is source evidence, not successful auth-flow execution.
- Session version is bumped for logout, explicit revocation, password change/reset, MFA enable and disable; the initiating session is reissued where intended. Socket disconnect calls remain process-local per Batch 73. `verifySetup` and `disableMFA` update state/revoke sockets before audit/response, so audit failure can report 500 after the security transition has committed.
- Reset and OTP flows separate `password_reset` and `email_login`; password reset uses generic request response, while invalid verification returns generic errors. `askAuthenticationWays` now returns a generic “instructions will be sent” message but this handler itself sends no instructions; confirm whether retained clients still call it.
- Public controller endpoints still depend on route rate limits and the `session_version`/pending columns from migration 009; no current request flow was exercised.
- Several audit records contain full email/name/phone or request data (not credentials). Keep them in protected audit storage and avoid copying into ordinary Docker logs.
- `sendOtp` reset mode tolerates email delivery failure by releasing the code and returning the same generic response; email sign-in mode surfaces a safe 503. This avoids account enumeration while making delivery failure indistinguishable for recovery as intended.
- `setAuthenticationWays` returns without sending a response when service returns no updated user (empty/invalid patch), which can leave a request unanswered under common Express versions. Check request validator/service behavior.
- Existing sessions with missing version claims compare as version zero in middleware. Once a version is incremented they are rejected; before that they may remain accepted until JWT expiry.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. Next inspect organization/platform deactivation controllers in full to verify transaction ordering, tenant scope and socket revocation, then reconcile the rest of the targeted queue.## Batch 75 — Organization-admin deactivation and route paths — 2026-10-13

- Targeted current paths rechecked: **4** (organization controller, organization service, platform controller, platform service); the two controllers and services had already received full-file/diff review in earlier batches.
- Unique fully reviewed file count increased: **0**; this closes a focused last-admin/session-revocation review note.
- No DB tests or mutations were run.

Files and paths checked:

1. `server/contollers/org_superAdmin.controller.js` deactivation handlers
2. `server/services/org_superAdmin.service.js` create/role-change/deactivation/employee deletion paths
3. `server/contollers/superAdminController.js` `deleteOrgAdmin`/`updateOrgAdmin` handlers
4. `server/services/superAdmin.service.js` admin update/deactivation services
5. `server/routers/org_superAdminRoutes.js` org-admin-only mutation gates
6. `server/routers/superAdminsRoutes.js` platform `super_admin` gate

### Findings

- Organization-admin self-service deletion uses a transaction, locks the organization first, locks and validates the target active admin in that same tenant, counts active admins, requires a replacement, updates session_version, and selects a replacement org_admin_id. Add-admin and role-promotion/demotion paths also lock the organization row, serializing organization-level admin-count changes. Staff delete rejects admin role; employee role-update path guards the last active admin.
- **Confirmed P1 last-admin bypass:** the separate platform route `DELETE /api/v1/super-admin/delete-admin/:id` is authorized to `super_admin` and calls `deleteOrgAdminService`. That service locks the user then organization, deactivates any org admin, increments session_version, and does not check active admin count or require a replacement. It can remove an organization's final active admin, defeating the invariant enforced on the organization-admin route. A platform-admin product policy could explicitly allow recovery deactivation, but absent that approved exception this remains a defect.
- Lock ordering differs: org self-service path locks organization then target user; platform delete path locks user then organization. Concurrent calls can deadlock, though PostgreSQL aborting one would avoid double execution. Align lock order if both paths remain.
- Both controllers disconnect local sockets after successful database service completion, then write audit. Audit failure can return an error after committed deactivation. Cross-instance socket closure remains unsupported per Batch 73.
- Organization admin endpoints have `protect` plus `organizationAdminOnly` and service predicates bind to `req.user.organization_id`; platform endpoint has `protect` plus `authorize("super_admin")`. This prevents casual role bypass but not the last-admin business-rule gap.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. Continue with `server/services/employeeServices.js` and any remaining targeted source statuses, then handle generated/private classifications and final coverage reconciliation.## Batch 76 — Prescheduling service contract cross-check — 2026-10-13

- Rechecked current `server/services/employeeServices.js` relevant source and the complete current diff; the file had already been fully inventoried/reviewed earlier.
- Unique file count increased: **0**. No tests, mail or database operations were run.

### Findings

- `employeeEsistService` is an internal server service that selects email/phone/calendar state for OTP and scheduling controllers and scopes every result to the supplied organization, active user and eligible host roles. It is not directly returned by the public employee-directory endpoint; controller response paths must continue projecting minimal results.
- `getGoogleCalendarStatusService` remains exported but `rg` found no current server references. It is dead code that still selects host calendar state by email+organization; retaining unused sensitive-data helpers increases future misuse risk, though current public controller no longer calls it.
- Approval assigns a `VIS-` pass only when approving and only when empty; rejection leaves pass ID unchanged. Update is conditional on pending state and tenant, making simultaneous decisions resolve to one state transition. Runtime database/concurrency proof was not run.
- Preschedule invitation delivery catches provider failures and uses `logSafeError`; delivery result is returned, but no durable retry/outbox was observed in this reviewed diff.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. Continue through the remaining P1-specific files and unreviewed artifact classifications; final coverage reconciliation still required.## Batch 77 — Upload artifact exclusions and host-lookup regressions — 2026-10-13

- Targeted files rechecked: **3** (`server/.dockerignore`, `server/tests/publicLookupMinimization.test.js`, and the new host projection test hunk in `server/tests/visitorTenant.integration.test.js`). Full files/diffs were already reviewed in Batches 3, 38, and 39; current relevant diff was inspected.
- Unique file count increased: **0**. No tests, Docker build, DB access, or photo file reads occurred.

### Findings

- `.gitignore` contains `/uploads/*`, `uploads/*`, and `server/uploads`; backend `.dockerignore` excludes `uploads/`, nested upload folders, and `data/uploads/`. These prevent future untracked uploads from entering normal Git status/build contexts when the patterns apply.
- Metadata-only Git enumeration still finds **26 tracked visitor-photo paths**. Ignore rules do not remove already tracked files, and Docker ignore rules prevent them from entering new image contexts only if their path matches the rules. Their contents were not opened, viewed, hashed, copied, or exposed. No deletion/history rewrite was performed.
- `publicLookupMinimization.test.js` is static source-text checking for projections, tenant predicates and ignore rules; it does not exercise route serialization, auth boundaries, `docker build` context matching, or Git behavior. The added `visitorTenant.integration.test.js` test invokes `getEmployeesService` directly against a synthetic schema, not the public HTTP route/middleware; DB integration remains unexecuted.
- Therefore the host contact minimization is present in the service projection but unauthenticated HTTP response minimization and cross-tenant authorization have not been dynamically proven in this audit.

### Remaining queue

- Whole audit remains **IN PROGRESS / NOT COMPLETE**. Continue with remaining targeted socket/login/public-route tests, reconcile all inventory statuses, then produce current counts/NO-GO without opening private media or SQL dump rows.
## Batch 78 — Complete remaining modified backend diffs — 2026-10-13

- Reconciled the 17 modified backend files whose inventory rows did not explicitly evidence full current-diff review. Complete current diffs were inspected for all 17: 12 in this batch, plus `server/config/socket.js` (Batch 73), `server/contollers/authController.js` (Batch 74), `server/contollers/employeeController.js` (Batch 72), `server/services/employeeServices.js` (Batch 76), and `server/services/visitorService.js` (Batch 71).
- The 12 complete diffs inspected here: `server/app.js`, `server/contollers/visitorController.js`, `server/middlewares/authmiddleware.js`, `server/middlewares/upload.middleware.js`, `server/routers/authRoutes.js`, `server/routers/receptionistRoutes.js`, `server/routers/visitorRoutes.js`, `server/services/appointmentApproval.service.js`, `server/services/appointmentDecisionEmail.service.js`, `server/services/auth.service.js`, `server/services/emailOtp.service.js`, `server/services/token.service.js`.
- Unique file count increased: **0**. This closes an evidence gap for already source-reviewed files. No tests, builds, mail, database access, production access, Git mutations, or visitor-photo reads were performed.

### Findings and residual risks

- **Session compatibility:** `server/services/token.service.js:5-7` defaults absent JWT `sessionVersion` to 0, and `server/middlewares/authmiddleware.js:34,74` also interprets absent claim as 0. Existing unversioned JWTs remain accepted while their database `session_version` is 0; revocation depends on version increments. Legacy-token policy/expiry needs explicit migration or a deliberate compatibility decision.
- **Photo enforcement:** `server/routers/visitorRoutes.js:27-33` and `server/routers/receptionistRoutes.js:39-48,54-63` order upload, signature validation, required-photo guard, request validation, then check-in. The source enforces presence/type-size/signature gates before the controller, but direct multipart HTTP behavior and cleanup were not dynamically verified in this audit.
- **Check-in replay:** `server/contollers/visitorController.js:120-191` performs an idempotency lookup before OTP consumption and a second lookup after failures; it deletes a newly uploaded file on replay. Response authorization/serialization for replayed appointments should be exercised through the actual optional-auth/public and authenticated receptionist HTTP routes.
- **OTP email cleanup:** `server/contollers/visitorController.js:37-50` releases the reservation only on a reported mail-delivery failure; release is guarded by OTP row identity/hash/expiry in `server/services/emailOtp.service.js:81-98`, preventing deletion of a newer resend. Delivery/provider failure behavior still requires integration coverage.
- **OAuth state:** `server/app.js:209-231,237-264` binds a random nonce to a signed short-lived state cookie and checks callback state. The requested Calendar scope is narrowed to `calendar.events`; verify all Calendar API operations need only that scope before release. Callback behavior requires provider-mocked end-to-end tests.
- **Approval and pass:** `server/services/appointmentApproval.service.js:54-58` assigns a pass only on approval and preserves an existing value; generated identifier collision behavior relies on database constraints/UUID entropy. `appointmentDecisionEmail.service.js:73-148` embeds the identifier QR as a non-authorizing identifier and omits pass data for rejection. Email delivery remains best-effort with no durable retry observed in this diff.
- **MFA setup:** `server/services/auth.service.js:423-470` stores a pending encrypted secret with ten-minute expiry and promotes it only after TOTP verification; expiry is checked in `emailOtp.service.js:211-216`. Cancellation is user-scoped. Session-version change after enabling MFA is returned to the controller; end-to-end confirmation that the current session is rotated and sockets are closed remains a test requirement.
- **Receptionist routes:** route definitions apply authenticated role guards and photo checks. The route parameter/body validation is not uniform across endpoints; ensure controller-level tenant and state checks remain authoritative. The browser/API contract has not been exercised here.
- **Audit scope:** The review identified no basis to change code in this batch. Findings above are verification gaps or compatibility risks, not assertions that runtime exploitability was reproduced.

### Remaining queue

- Continue with any modified tracked diffs that still lack an explicit full-diff marker, then reconcile the complete inventory against fresh Git metadata.
- Classify the remaining non-source/generated/private artifacts without opening visitor-photo contents or SQL dump rows.
- Reconcile the lint inventory and remaining workflow findings; no lint command was run in this audit continuation.
- Whole audit remains **IN PROGRESS / NOT COMPLETE**; do not claim all files or workflows fully reviewed until the inventory and required diffs are reconciled.
## Batch 79 — Inventory reconciliation and current lint classification — 2026-10-13

- Refreshed Git path comparison: **415 unique paths** (318 tracked + 97 untracked, 0 staged). All 415 Git paths have inventory rows. The parser's apparent one extra row was the table header `Path`; there are zero stale file rows and zero missing file rows.
- The current inventory records **114 modified tracked paths**. All 114 have a complete-diff review marker from the prior batch ledger; Batch 78 closed the last 17 missing explicit markers. Unique full-content-reviewed paths remain **365**; no unique content-reviewed file was added in this reconciliation. No eligible code/config path was found without a full-review marker by the extension/status inventory check, but the overall audit remains partial because protected/generated/binary/vendor material is not content-reviewed and several major workflow/runtime checks remain incomplete.
- Ran the configured full client lint: `npm run lint` from `client/`; **exit 1**. The machine-readable repeat (`npx eslint . --format json --output-file <temporary-json>`) confirmed **130 errors, 11 warnings across 30 files**.
- Rule breakdown: 88 `@typescript-eslint/no-explicit-any` errors; 42 `react-refresh/only-export-components` errors; 11 `react-hooks/incompatible-library` warnings. No other rule IDs were reported by this ESLint configuration. The 88 explicit-any findings are type-safety debt and may hide bad API/nullability assumptions, but the rule output alone proves no runtime defect. Fast Refresh export findings concern development module boundaries, not production execution by themselves. The 11 compiler warnings report memoization skips for React Hook Form/TanStack Table APIs, not Rules-of-Hooks violations.
- Correctly normalized lint file paths against Git's repository-root paths: **all 141 findings are in tracked files absent from the current modified-file diff**. Thus no finding is attributable to the current modified hunks based on path-level comparison; all remain baseline relative to this worktree. This comparison is not a separate checkout/build of HEAD.
- Full configured ESLint does not report unused-code, accessibility, or formatting/style rules; no absence claim for those categories is made.
- Current route-rate-limit cross-check: the public directory routes `server/routers/visitorRoutes.js:38-39` are mounted after the global IP limiter `server/app.js:44-52` (100 requests/15 minutes), so they are **not unbounded**. They have no dedicated directory limiter; `employeeLookupLimiter` at `server/app.js:120-125` is applied only to `/api/v1/employee/google-calendar-status` at line 157. Keep the residual finding scoped to the coarse shared cap and proxy/IP identity assumptions, not absence of all rate limiting.
- No application code, database, production system, Git history, or staging state was changed. No tests/builds other than the explicitly requested lint were run in this batch.

### Remaining queue

- Audit remains **IN PROGRESS / NOT COMPLETE**. Maintain NO-GO because protected visitor-photo artifacts remain unclassified, `visitmi.sql` remains intentionally unread for row privacy, the workflows lack complete real integration/browser evidence, and historical reports require reconciliation against current code. Do not report 100% file or workflow coverage.
## Batch 80 — Appointment decision and checkout cross-layer trace — 2026-10-13

- Cross-traced API client → Express route → controller → service → PostgreSQL writes → UI action gating for approval/rejection, pass assignment, and checkout. Files rechecked: `client/src/lib/features/appointment/appointmentApi.ts`, `client/src/components/appointment/AppointmentTable.tsx`, `client/src/components/appointment/table/appointment-cells.tsx`, `server/routers/appointmentRoutes.js`, `server/routers/receptionistRoutes.js`, `server/contollers/appointmentController.js`, `server/contollers/receptionistController.js`, `server/services/appointmentService.js`, `server/services/receptionist.service.js`, `server/services/employeeServices.js`, and `server/services/receptionistCheckIn.service.js`. These had prior file-level reviews; this batch adds workflow evidence, not unique full files.
- No tests or database access were run. No app source was changed.

### Findings

- **P2 — Checkout can close a prescheduled visit that never arrived.** The preschedule writer inserts `is_preschedule=true` with no `check_in` value (`server/services/employeeServices.js:231-233`); actual arrival sets `check_in=NOW()` in the transactional receptionist arrival service. But checkout SQL (`server/services/receptionist.service.js:47-54`) requires only tenant match, `check_out IS NULL`, approval, and a nonempty pass ID; it does not require `check_in IS NOT NULL`. The table exposes Check Out for every approved row without checkout (`client/src/components/appointment/table/appointment-cells.tsx:137-147`), likewise without checking arrival. Thus an approved future/prescheduled appointment can be marked checked out before arrival. Preserve existing policy until approved, but recommended guard is an atomic `check_in IS NOT NULL` predicate, UI gating, and conflict response; decide explicitly how approved walk-ins map to physical arrival because current walk-in creation writes `check_in` before approval.
- **P2 — Missing or malformed decision input is interpreted as rejection.** `PUT /is-approve/:appointment_id` has auth/role middleware but no body or UUID validator (`server/routers/receptionistRoutes.js:69`). Controller computes `is_approve` as true only for boolean/string true; any missing, false-like, or malformed value becomes false (`server/contollers/receptionistController.js:79-80`). The service then atomically marks a pending appointment rejected. Client currently sends an explicit boolean (`client/src/lib/features/appointment/appointmentApi.ts:160-183`), so this is an API-boundary robustness risk rather than an observed client regression. Validate the boolean strictly and reject malformed input before mutation.
- **P2 — Successful state changes can be reported as failures if audit persistence fails.** Checkout updates the appointment before controller audit (`receptionist.service.js:47-55`, `receptionistController.js:53-74`); approval likewise mutates before audit/email/response (`receptionist.service.js:92-120`, `receptionistController.js:79-115`). If audit insertion fails, global error handling can return an error after the state is already committed; client catches it and asks the operator to retry. This needs an explicit transaction/outbox/response policy so success/failure is not ambiguous while preserving audit immutability.
- **P2 operational risk — appointment list pagination accepts unchecked bounds.** `appointmentController.js:42-43` converts query `page`/`limit` without integer/range validation; `appointmentService.js:144-150` directly derives offset and passes limit to SQL. The UI uses limit 10, but a caller with an authorized session can send a huge limit, negative values or NaN and cause oversized work or SQL errors. Add bounded server validation; tenant scope is present in the query.
- Pass assignment uses a conditional tenant-scoped update and refuses overwrite; concurrent assignment is serialized by the conditional row update (`receptionist.service.js:5-39`). Approval assigns a pass only for the approved branch, rejection preserves it (`receptionist.service.js:96-105` and `appointmentApproval.service.js:49-59`). Checkout and approval SQL enforce organization scope, while action routes authorize only `admin`/`user`; receptionist access is handled by the separate quick-check-in routes, not these management actions.
- UI mutation requests invalidate appointment tags, show one result toast, prevent duplicate dialog submissions, and restore focus through the trigger/fallback path. These are source observations; browser behavior was not rerun.
- **Time filter caveat:** the appointment type filters use India-local date boundaries, but the optional selected-date filter compares `a.date_time::date` in the database session timezone (`appointmentService.js:145-148,239-246`). If the session timezone differs from the organization timezone, selected-date filtering near midnight can disagree with the displayed calendar date.

### Remaining queue

- Audit remains **IN PROGRESS / NOT COMPLETE**. Cross-trace other still-partial user workflows (team/admin lifecycle and reports/analytics) or identify a concrete continuation boundary; retain NO-GO until the stated data/privacy, integration, browser, and account-protection gates are resolved.
## Batch 81 — Team, department, and employee vehicle lifecycle trace — 2026-10-13

- Cross-traced Manage Team UI → RTK Query → organization routes/role middleware → controller/service → employee/department/vehicle tables and indexes. Files rechecked: `client/src/components/team/ManageTeam.tsx`, `TeamFilter.tsx`, `EmployeeForm.tsx`, `DepartmentForm.tsx`, `table/TeamActionsCell.tsx`, `client/src/lib/features/employee/employeeApi.ts`, `server/routers/org_superAdminRoutes.js`, `server/contollers/org_superAdmin.controller.js`, `server/contollers/vehicleController.js`, `server/services/org_superAdmin.service.js`, `server/db/migrations/003_employee_vehicles.sql`, and migration 008's staff uniqueness definition. Existing source-file reviews are cross-referenced; this batch adds workflow evidence, not new unique files.
- No tests or database access were run. No application code was changed.

### Findings

- **P2 — Department deletion confirmation is factually wrong.** The UI says the operation “will also permanently delete all employees” in `client/src/components/team/DepartmentForm.tsx:240-242`. The server instead sets the department FK to NULL for the organization's employees and deletes only the department inside one transaction (`server/services/org_superAdmin.service.js:738-758`). Employees remain active. This message risks users confirming a destructive action under a false understanding; correct the copy before release.
- **P2 — Employee deletion removes historical appointment host identity.** The authorized delete flow is tenant-scoped and transactional, but it first sets matching appointment `employee_id` to NULL, deletes the `Employee` row, then deletes the `Users` row (`server/services/org_superAdmin.service.js:788-813`). Appointment listing/details derive host name/contact by joining through those rows and use `other_person_name` only for “Other” hosts (`server/services/appointmentService.js:262-266,349-353`). Normal employee-host appointments therefore lose their host identity in historical views after deletion. By contrast, migration 003 intentionally preserves employee vehicle snapshot names/emails while nulling vehicle `employee_id` (`server/db/migrations/003_employee_vehicles.sql:28-41`). Prefer deactivation/retention or snapshot host identity on appointments; do not change deletion semantics without product/data-retention approval.
- **P2 reliability — Editing an employee and adding queued vehicles is non-atomic.** On edit, the form commits `updateEmployee` first, then loops through pending vehicle mutations (`EmployeeForm.tsx:173-189`). A later vehicle failure leaves the profile and any earlier vehicles saved, but the UI presents the overall operation as failed and keeps the queued set available for retry; this can produce partial completion and duplicate/conflict follow-up. New employee plus vehicles is atomic in `addEmployeeService` transaction (`org_superAdmin.service.js:219-350`). Edit workflow should either offer per-vehicle success/remaining state or a server transaction endpoint; no API change made here.
- Authorization review: the UI shows edit/delete actions only for organization admins (`TeamActionsCell.tsx`), and server routes separately enforce roles: admin/user can add/import staff; only admin can edit/delete employees, manage departments and add/archive vehicles (`org_superAdminRoutes.js:35-51`). Service predicates bind employee, department and vehicle operations to `req.user.organization_id`. Department creation and mutation have service-side validation/uniqueness handling; staff create/update use shared name/phone normalization and catch unique violations. Vehicle number uniqueness is organization-scoped and active-only; client duplicate lookup is advisory, while the DB unique index is authoritative.
- Residual: bulk import uses per-row processing and has a partial success contract; this trace did not validate CSV/Excel adversarial inputs, idempotency, or row-level HTTP authorization. No dynamic cross-tenant tests were run.

### Remaining queue

- Audit remains **IN PROGRESS / NOT COMPLETE**. Continue cross-layer review for reporting/analytics and notification workflows; preserve NO-GO pending real integration, browser, private-data classification, and GitHub/deployment-protection evidence.
## Batch 82 — Analytics and appointment-report workflow trace — 2026-10-13

- Cross-traced Analytics UI/RTK Query → authenticated routes/controller → aggregate SQL, plus report download UI → plan-gated route/controller → export SQL → CSV/XLSX/PDF generation. Files rechecked: `client/src/pages/analytics/AnalyticsPage.tsx`, `client/src/lib/features/analytics/analyticsApi.ts`, `server/routers/analyticsRoutes.js`, `server/contollers/analyticsController.js`, `server/services/analytics.service.js`, `server/routers/dashboardRoutes.js`, `server/contollers/dashboardController.js`, and the active `downloadAppointmentsService` implementation in `server/services/dashboard.service.js` (lines 1668 onward). Source-only review; no tests, DB, file export, or network fetch was run.

### Findings

- **P2 — Analytics accepts invalid periods without route validation.** `analyticsRoutes.js` imports `validate` but attaches no validators to `/graph-data` (`:4,12`); the controller forwards raw `req.query` (`analyticsController.js:18-20`). Service parses year/month with `Number`, uses `MAKE_DATE` for month queries, and only creates a date filter for recognized branches (`analytics.service.js:52-61,200-212,278-298`). Malformed values may yield incomplete/empty line data or SQL date errors while approval-status SQL falls back to a broad date window, all still tenant-scoped. Add strict bounded integer validation (year range, month 1–12, mutually valid combinations) and a consistent timezone rule.
- **P2 — Analytics use database-session dates, not an explicit organization timezone.** Last-15-day generation and chart joins use `CURRENT_DATE`, `DATE(a.date_time)`, and `EXTRACT` (`analytics.service.js:64-93,151-188,206-240,278-286`). Results can shift around midnight if PostgreSQL session timezone differs from the intended business timezone. Same issue is visible in the current-day header denominator context; database/query role is properly tenant-scoped.
- **P2 UI correctness — zero-visit analytics display NaN percentages.** Five cards divide by `total_appointments ?? 0` with no zero-denominator guard (`AnalyticsPage.tsx:214-225,491-503`). A new organization with no visits therefore computes `0 / 0` for labels.
- Report route requires authenticated `admin`/`user` and the `smart_reports` plan feature (`dashboardRoutes.js:13`); report SQL filters on `login_user.organization_id` (`dashboard.service.js:1718-1720`). Query values are SQL parameters. However, the route/controller do not validate `from_date`, `to_date`, or `format`, and no maximum range/row limit was found. Arbitrary large ranges can materialize every matching appointment and the full export buffer in memory; malformed dates/formats surface as query/service errors rather than field-level validation.
- **P2 — CSV formula injection exposure.** CSV fields are built directly from visitor/host names, contact fields, vehicle details and other stored text, then passed to `json2csv` without neutralizing formula-leading cell values (`dashboard.service.js:1750-1789,1890-1897`). CSV quoting does not stop spreadsheet formula evaluation. This is a confirmed export-sanitization gap; no payload was executed.
- **P2 availability/privacy — PDF photo work is unbounded.** The PDF branch fetches every row's photo with `Promise.all`, no abort timeout or response-size limit, and buffers each full body (`dashboard.service.js:1904-1925`). This creates unbounded concurrency and memory use for a large date range. The URL is prefixed with configured `BACKEND_URL` (`:1758`), so the inspected code does **not** prove visitor-controlled off-host SSRF; earlier SSRF wording is narrowed to conditional configuration/path risk, with resource exhaustion remaining confirmed.
- Report headers put query-derived date strings in a quoted `Content-Disposition` filename (`dashboardController.js:92-95`, `dashboard.service.js:1674`). Input validation/filename sanitization should precede header construction. Query parameters are not interpolated into SQL syntax.
- UI shows aggregate KPIs and chart states, but no dynamic comparison was made between fixture counts and rendered values. `AnalyticsPage.tsx` also logs graph/header response objects to browser console (`:114,145`); these are aggregate values, not secrets, but can create avoidable production console noise.

### Remaining queue

- Continue with notification/mail delivery workflow and reconciliation of findings against older audit text, especially conditional SSRF claims.
- Audit remains **IN PROGRESS / NOT COMPLETE**. No full-stack analytics/report verification is claimed; keep release NO-GO pending tests and remaining protected-data/production-protection gates.

## Batch 83 — Notification, mail delivery, and public preschedule side effects — 2026-10-13

- Cross-traced public preschedule OTP routes through Express rate limiting, controller, OTP service, admin-email helper, mailer, and the notification socket/dashboard path. Rechecked `server/routers/employeeRoutes.js`, `server/app.js`, `server/contollers/employeeController.js`, `server/services/employeeServices.js`, `server/services/emailOtp.service.js`, `server/services/notification.service.js`, `server/services/appointmentDecisionEmail.service.js`, `server/utils/mailer.js`, `server/config/socket.js`, `server/sockets/notify.socket.js`, `client/src/lib/utils/socket.ts`, and `client/src/components/dash/DashHome.tsx`; these already have source-review entries, so unique file count increased **0**.
- No email was sent, no socket server/database was started, no tests were run, and no application code was changed.

### Findings

- **P2 — Public OTP endpoints can trigger admin-email amplification.** `POST /api/v1/employee/send-otp` is public (`employeeRoutes.js:23-24`) and has a per-IP 5/15-minute limiter (`app.js:91-97,155`). If the supplied host is not found, the controller sends caller-provided visitor details to every active organization admin, then returns 404 (`employeeController.js:26-40,123-125`; admin query is tenant-scoped in `employeeServices.js:368-380`). `POST /api/v1/employee/verify-otp` is also public and capped at 10/IP/15 minutes (`employeeRoutes.js:24`, `app.js:99-105,156`). For an existing host, a missing/expired OTP makes `extendEmailOtp` return null (`emailOtp.service.js:161-164`), after which the controller sends an admin email and returns 401 (`employeeController.js:130-149`). A wrong non-expired code throws from the OTP service before that branch, so it does not send the alert. The limits bound one IP but there is no organization/recipient cooldown or deduplication; distributed clients can still generate repeated emails. HTML fields are escaped and recipients are restricted to active admins in the resolved tenant. Confirm whether these alerts are intended, then add purpose-specific alert throttling/deduplication or remove the unauthenticated alert side effect.
- **P2 — Birthday notifications can duplicate and have a delivery race/failure path.** The existing Batch 36 finding is confirmed: a per-process 09:00 cron inserts one row per birthday user on every invocation without a dedupe key (`config/socket.js:60-76`, `notification.service.js:6-39`), and the `Notifications` table definition contains no idempotency key (`visitmi.sql:247-254`). Replicas can independently insert and emit duplicates. Additionally, socket startup calls `void notifyBirthday(socket)` (`config/socket.js:42`); that async database read has no catch (`notify.socket.js:3-18`), and `index.js:46-48` treats an unhandled rejection as process-fatal. A transient notification-query error can therefore terminate the backend process. On the client, `DashHome.tsx:24` creates an auto-connecting socket at module evaluation (`socket.ts:17`), but registers the birthday listener later in `useEffect` (`DashHome.tsx:59-77`); an initial server event can race ahead of listener registration. These are source-derived risks; none was reproduced dynamically.
- **Email delivery is synchronous best-effort, not durable.** `sendEmail` catches provider errors and returns `{success:false}` (`mailer.js:66-94`). Appointment decision emails log failures and do not persist a retry (`appointmentDecisionEmail.service.js:60-148`). Check-in approval email failure is reported as a response flag, while preschedule calendar/email invitations happen after appointment creation and expose aggregate send counts (`visitorService.js:320-329`, `employeeServices.js:290-328`). This preserves the primary visit write but permits a committed appointment with a missing email; there is no durable retry/outbox in the reviewed path. Google Calendar fallback emails after any `scheduleEvent` error can also duplicate an invitation when the provider accepted the event but the response was lost; this is an at-least-once ambiguity, not reproduced here.
- **Public host existence remains distinguishable through preschedule OTP responses.** `/send-otp` returns 200 for a host found in the organization and 404 for a missing one; `/verify-otp` returns 404 before OTP validation for a missing host but can return 401 for an existing host with absent/expired OTP (`employeeController.js:108-150`). This is bounded by per-IP limits but permits host-email membership probing. Whether that disclosure is acceptable is a product/privacy decision; existing UI supports email-based host verification.
- Mailer error handling uses the safe logger, and decision/check-in email templates escape dynamic HTML fields. No secret or OTP values were exposed in logs during this source review. Birthday messages contain the recipient's own name and employment context; storage is recipient/org scoped, but user/organization activation filtering was not found in the scheduler query.

### Remaining queue

- Continue the source audit only where a workflow has not yet been cross-traced; reconcile older audit findings against present source and keep protected artifacts metadata-only. Repository-wide audit remains **IN PROGRESS / NOT COMPLETE** and release remains **NO-GO**. No mail delivery, socket integration, or database behavior is claimed as tested.

## Batch 84 — Google Calendar OAuth and event-write workflow — 2026-10-13

- Cross-traced Settings connect action → protected OAuth start route → state cookie and Google callback → identity check → encrypted token persistence → Google Calendar event insertion and invitation fallback. Files rechecked: `client/src/pages/settings/GoogleCalendarSettings.tsx`, `server/app.js`, `server/config/googleCalender.js`, `server/config/runtimeUrls.js`, `server/utils/cryptoSecrets.js`, and `server/services/employeeServices.js`; all already have source-review entries, so unique file count increased **0**.
- No Google request, account access, calendar event, credential read, database operation, or test was performed. No application source was changed.

### Findings

- **P2 — Settings promise Google Meet link generation without implementing it.** The Settings page lists “Google Meet link generation” (`GoogleCalendarSettings.tsx:79-87`), but the event resource's `conferenceData` request is commented out (`googleCalender.js:106-117`). The insert sets `conferenceDataVersion: 1` but supplies no conference request (`:126-130`), so this source does not implement Meet-link creation. This is a user-facing feature-contract mismatch; no provider response was tested.
- **P2 configuration behavior — OAuth may persist successfully but end with an HTTP 500 when `APP_URL` is unset.** The callback can finish token exchange and persist encrypted credentials, then its `finally` block returns 500 if `FRONTEND_URL`/`APP_URL` is missing (`app.js:298-339`). In that configuration the UI cannot receive the status redirect even though the connection may already be stored. Deployment configuration reportedly supplies `APP_URL`, but absence behavior needs explicit configuration validation or a redirect-safe failure policy. No environment values were read.
- Positive controls observed: OAuth initiation requires `protect`, active same-organization account, active org/plan and allowed role (`app.js:191-211`); redirect path is same-origin constrained (`:179-189`); callback checks a signed short-lived cookie against provider `state`, checks verified Google email equality, and revalidates active user/org/plan before saving (`:234-290`). Access/refresh tokens are encrypted with user-ID context and plaintext columns are cleared in both `Users` and `Employee` (`:298-329`). Event creation uses a per-call OAuth client, calendar.events insert with `sendUpdates: all`, Asia/Kolkata timezone, and encrypted refresh-token persistence (`googleCalender.js:45-83,89-132`).
- Preschedule commits appointment records before external calendar/email delivery; provider errors trigger fallback email. The result reports aggregate provider/fallback counts, but there is no durable retry/outbox in the inspected path (Batch 83). Calendar-provider acceptance and final attendee delivery were not verified.

### Remaining queue

- Continue auditing remaining cross-layer workflows and reconcile report wording. Whole review remains **IN PROGRESS / NOT COMPLETE**; preserve the NO-GO decision pending dynamic tests, protected artifact classification, deployment-protection evidence and resolution of confirmed findings.

## Batch 85 — Organization settings, platform plan changes, and suspension — 2026-10-13

- Cross-traced organization self-settings and platform organization/plan mutation UI → RTK Query → role middleware/validators → controllers/services → auth and socket consequences. Rechecked `client/src/pages/settings/OrganizationSettings.tsx`, `client/src/pages/platform/EditOrganizationPage.tsx`, `client/src/pages/platform/OrganizationDetailPage.tsx`, `client/src/pages/platform/PlansPage.tsx`, `client/src/components/saas/plan-table/column.tsx`, `client/src/components/saas/DeactivateOrgModal.tsx`, `client/src/lib/features/platform/platformApi.ts`, `server/routers/org_superAdminRoutes.js`, `server/routers/superAdminsRoutes.js`, `server/contollers/org_superAdmin.controller.js`, `server/contollers/superAdminController.js`, `server/services/org_superAdmin.service.js`, `server/services/superAdmin.service.js`, `server/validations/superAdminValidations.js`, `server/middlewares/organizationAdminOnly.js`, `server/middlewares/authmiddleware.js`, and `server/config/socket.js`; all were previously content-reviewed, so unique file count increased **0**.
- No DB, HTTP, browser, or platform account tests were run. No application code was changed.

### Findings

- **P1 — Plan deactivation guard exists only as UI copy and is not wired or enforced server-side.** The plan list data includes `assigned_org_count` (`superAdmin.service.js:322-367`), and the shared modal blocks when `entityLabel === "plan" && assignedOrgCount > 0` (`DeactivateOrgModal.tsx:24-42`). But the plan table passes `entityLabel="plan"` without `assignedOrgCount` (`plan-table/column.tsx:168-172`), so it defaults to zero. The protected `PUT /update-plan/:id` accepts `is_active` (`superAdminsRoutes.js:39`, `editPlanValidator` in `superAdminValidations.js`) and `editPlanService` writes it directly with no assigned-organization check (`superAdmin.service.js:371-410`). `protect` rejects every organization user whose assigned plan is inactive (`authmiddleware.js:20-39,67-76`). Therefore a platform admin can deactivate an assigned plan despite the UI warning and immediately deny HTTP access to all tenants on it. This is a source-confirmed route/service/UI invariant gap; no request was sent. Make the assigned-org restriction a transactional server invariant, or obtain explicit product approval for a suspension workflow and its impact confirmation.
- **P2 — Organization suspension does not close existing sockets.** Platform suspension uses the same `update-org/:id` mutation path (`OrganizationDetailPage.tsx`/`OrganizationsPage.tsx` → `superAdminController.updateOrganization` → `updateOrganizationService`, which changes `is_active`). New HTTP requests and new Socket.IO handshakes reject inactive organizations (`authmiddleware.js:38`, `config/socket.js:21-34`), but the update handler does not disconnect the organization's users, and Socket.IO only checks organization state at handshake. Existing sockets stay joined to the organization room until disconnected; today `appointment_updated` carries only a type tag, but this weakens immediate suspension and could expose future room events. Distinguish this same-process gap from the already documented cross-instance user-session revocation limitation.
- **P2 auditability gap — Platform organization/plan edits are not audited in their mutation handlers.** `superAdminController.updateOrganization` and `editPlan` call services and return the updated row but do not write an audit record; the corresponding services issue direct `UPDATE` statements. This includes plan assignment and organization suspension/activation. Whether each field mutation must be in immutable audit history is a policy decision, but source shows no actor/action record at these endpoints. No audit/database behavior was run.
- Positive controls: organization self-edit is `organizationAdminOnly`, the service independently checks `role === admin`, and its UPDATE predicate uses `user.organization_id`; platform mutations require authenticated `super_admin` and validated path/body fields. The platform edit form mutation invalidates organization tags. Its catch logs the error, while shared RTK baseQuery emits mutation error feedback, so no silent failure is asserted from the inspected UI.

### Remaining queue

- Continue with remaining user, billing, subscription and deployment-related workflows only where cross-layer coverage is incomplete; do not claim the complete repository/workflow review. Keep release **NO-GO** until the plan deactivation invariant and suspension session handling receive an explicit resolution and the previously listed data-classification, integration, browser and GitHub protection gates are closed.

## Batch 86 — Plan quota and unlimited-limit semantics — 2026-10-13

- Cross-traced plan form/schema → client API transformation → add/edit validators → plan row writes → staff, visitor and photo-storage quota enforcement. Rechecked `client/src/components/saas/PlanFormFields.tsx`, `client/src/schema/planSchema.ts`, `client/src/lib/features/platform/platformApi.ts`, `server/validations/superAdminValidations.js`, `server/services/superAdmin.service.js`, `server/services/org_superAdmin.service.js`, `server/services/visitorService.js`, `server/services/employeeServices.js`, and `server/services/receptionistCheckIn.service.js`; all have prior content-review entries. Unique file count increased **0**.
- No plan/API/database test was run and no app source changed.

### Findings

- **P2 — “Blank means Unlimited / Custom” is not honored consistently by plan create/edit.** The UI says blank limits mean “Unlimited / Custom” (`PlanFormFields.tsx:140-145`); schema transforms blank values to `null` (`planSchema.ts:14-19,32-35`). But create conversion replaces blank user, visitor, and storage limits with `1` (`platformApi.ts:363-370`), and the add-plan API explicitly requires positive integers (`superAdminValidations.js:281-304`). A platform operator can therefore submit a blank limit believing it is unlimited and silently create a one-seat/one-visitor/1-GB plan. Edit conversion sends `null` (`platformApi.ts:376-385`), but edit validators use `.optional().isInt({min:1})` without allowing nullable values (`superAdminValidations.js:435-454`), so clearing a finite limit to the UI's declared unlimited state is rejected. Admin count differs: the form conversion keeps null and server checks treat null as unlimited. This is a confirmed contract mismatch; exact outcomes were read from source, not executed.
- **P2 conditional runtime defect — nullable visitor/storage caps deny service rather than mean unlimited.** New visitor and pre-schedule quota checks compare `used >= no_of_visitors` without a null guard (`visitorService.js:232-245`, `employeeServices.js:185-202`); JavaScript coerces `null` to zero, so any `used >= 0` is true. Photo storage updates require `storage_used + file_size <= storage_gb * 1024` (`visitorService.js:64-75`, `receptionistCheckIn.service.js:233-242`); a NULL cap makes the SQL predicate unknown, updates no row, and throws “Storage limit exceeded.” Current plan create UI instead stores 1 for blank and edit API rejects null, so this behavior is conditional on existing/imported/directly-created plan rows with NULL values; no plan data was inspected.
- **Positive quota controls:** staff/admin addition locks the organization and uses `limit IS NOT NULL AND used >= limit` checks (`org_superAdmin.service.js:198-214,300-319`); visitor creation also locks the organization before counting, preventing concurrent over-allocation across the reviewed paths. Storage updates are atomic conditional updates. Plan deactivation bypass remains Batch 85 and can suspend tenants independently of quota semantics.

### Remaining queue

- Continue with any remaining source workflows that are not cross-traced, then perform a final progress/inventory reconciliation without reading protected dump/media contents. Audit remains **IN PROGRESS / NOT COMPLETE**; retain NO-GO and do not claim the plan contract or quota behavior was dynamically tested.

## Batch 87 — Organization role transitions and account update routes — 2026-10-13

- Cross-traced organization employee/admin role transitions and platform admin reassignment/deactivation through routes, validators, controllers, services, tenant locks, session changes and socket disconnection calls. Rechecked `server/routers/org_superAdminRoutes.js`, `server/routers/superAdminsRoutes.js`, `server/validations/superAdminValidations.js`, `server/contollers/org_superAdmin.controller.js`, `server/contollers/superAdminController.js`, `server/services/org_superAdmin.service.js`, `server/services/superAdmin.service.js`, `server/middlewares/authmiddleware.js`, and `server/sockets/sessionRegistry.js`; all were previously reviewed, so unique file count increased **0**.
- No requests, DB changes, tests or source fixes were made.

### Findings

- **P2 — Mounted organization user-update API bypasses the shared field validators.** `PUT /api/v1/admin/update-user/:id` attaches `protect` and `authorize('admin')` but no `updateEmployeeValidator`/`validate` (`org_superAdminRoutes.js:44`). The controller forwards `req.body` directly (`org_superAdmin.controller.js:543-550`); `updateUserService` checks role membership and organization-scoped user existence/locks, but trims/lowercases email only and does not normalize/validate first/last names, email syntax, or phone (`org_superAdmin.service.js:666-720`). This route can persist malformed profile data if called directly. The current client contains an RTK mutation definition but no component call was found in the inspected client search; it remains an exposed server API. Database duplicate-key errors are also not translated in this service/controller path. This is a validation/correctness gap, not an authorization or tenant-isolation bypass.
- **Reconfirmed prior P1 — platform admin deactivation can bypass the tenant's last-active-admin invariant.** The separate super-admin `DELETE /delete-admin/:id` calls `deleteOrgAdminService`, which deactivates an org admin without counting/requiring a replacement; it does update session_version and disconnect local sockets. The tenant self-service delete path does enforce a remaining active admin (Batch 75). This is the already documented Batch 75 issue, not a new unique finding.
- **Role-transition controls observed:** tenant employee/user updates lock the organization, validate promotions against admin capacity, and prevent demoting the last active admin (`org_superAdmin.service.js:410-476,666-719`); org-admin deletion locks tenant and target and checks for a replacement (Batch 75). Platform reassignment locks source/destination organizations in deterministic order, checks the destination admin seat, updates `org_admin_id`, and increments session version for deactivation (`superAdmin.service.js:518-650`). Platform admin deactivation invokes process-local socket disconnect in the controller; remote-instance revocation remains the previously documented limitation.
- No role or permission behavior was dynamically exercised. Overall audit remains incomplete and release **NO-GO**.

### Remaining queue

- Continue auditing remaining workflow/source areas, then reconcile file classifications and counts; avoid duplicating prior findings while preserving their current evidence.
## Batch 88 — Self-service profile and password settings — 2026-10-13

- Cross-traced Profile/Change Password UI → RTK Query → authenticated routes → validators/controllers/services → user/employee updates, audit and session-version handling. Rechecked client/src/pages/settings/Profile.tsx, client/src/pages/settings/ChangePassword.tsx, client/src/lib/features/auth/authApi.ts, server/routers/authRoutes.js, server/validations/authValidations.js, server/contollers/authController.js, and server/services/auth.service.js; all had prior content-review entries. Unique file count increased 0.
- No auth, HTTP, DB or browser test was run; no application source was changed.

### Findings

- **P2 — Profile field validation is only enforced by the React form.** PUT /api/v1/auth/update-me requires an authenticated authorized role but attaches no server validator (authRoutes.js:55). The form schema checks name lengths, phone minimum length and department requirements (Profile.tsx:87-121), but updateMeService updates names, phone and birth date without server normalization/format validation (auth.service.js:310-423). It validates a supplied employee department against the current organization, so tenant department isolation is retained. A direct API caller can save malformed/empty profile values or trigger a database cast/unique error; the route/controller does not map field violations to a clean 400/409 response. Treat as input integrity/correctness risk; self-service access does not permit changing another user or tenant.
- **P2 reliability — profile persistence spans separate non-transactional writes.** The service updates Users and then Employee in independent statements before reading the response. A database failure between statements can leave contact/profile and employee metadata partially updated even though the request fails. No failure was injected; transaction behavior was not tested.
- **Password path controls observed:** route uses changePassValidation, service applies the server password policy, verifies the current password, rejects password reuse, increments session_version in the same user update, and controller refreshes the caller cookie and disconnects local sockets after success (authRoutes.js:54, auth.service.js:238-308, authController.js:237-267). Password reset similarly uses validators and session invalidation in the previously reviewed service. This source trace does not prove all session revocation reaches other backend instances; that limitation remains Batch 36/78.
- Audit writes occur after the profile/password mutation in controller/service paths; an audit storage error can make a committed change appear unsuccessful. This follows the previously documented post-commit audit ambiguity (Batch 80), not a separate finding.

### Remaining queue

- Continue only on source areas without substantive cross-layer coverage and reconcile report status; source-level observations are not runtime verification. Audit remains IN PROGRESS / NOT COMPLETE, release NO-GO.

## Batch 89 — Inventory and report-status reconciliation — 2026-10-13

- Reconciled current inventory statuses against source/configuration/test extensions and full-review markers. The status-based eligibility check found **0 eligible source/config/test rows lacking a full-review marker**. This is an inventory reconciliation, not proof that every workflow was dynamically verified or every repository artifact can be inspected.
- Current inventory: **415 paths** (318 tracked + 97 untracked), **114 modified tracked paths**, **0 staged**. The ledger records **365 unique paths with documented full-content review** and complete-diff evidence for **114/114 modified tracked paths**. The remaining **50** are not established as fully reviewed and include protected/private, generated, binary, vendored or historical-report items. The 26 tracked visitor-photo artifacts remain metadata-only; SQL dump rows remain unopened.
- Corrected status context in `MASTER_AUDIT_REPORT.md` and `COMPLETE_CODEBASE_REVIEW_RESULTS.md`: their opening P1 findings and inventory figures are historical snapshots. Later source review superseded the old undefined E2E variable, public host-contact disclosure, and public Calendar status enumeration findings; Socket.IO handshake version checks and local revocation are present, while dynamic and cross-instance behavior remain unverified/limited.
- No application source files were changed. No tests, build, database operation, network/provider call, production access, or Git staging/commit operation was performed. `git diff --check -- docs/audit` passed.

### Findings and remaining queue

- No new unique source finding in this reconciliation. Existing source-level risks and integration gaps from Batches 80–88 remain open, including plan deactivation, last-admin platform deactivation, notification delivery/retry, profile validation/atomicity, and other cross-layer issues recorded in this ledger.
- Repository-wide review remains **IN PROGRESS / NOT COMPLETE**. Source/config/test inventory rows have no unresolved full-review marker according to this reconciliation, but 50 paths lack established full-content review and real database/HTTP/browser, multi-instance Socket.IO, GitHub protection, private-artifact classification, and production-readiness gates remain incomplete. Maintain **NO-GO**; do not claim full repository or enterprise readiness.

## Batch 90 — Subscription view and organization-scope data — 2026-10-13

- Traced `SubscriptionPage` → RTK Query `getMyOrganization` → mounted Express route → controller → shared organization service and query. Inspected `client/src/pages/org/SubscriptionPage.tsx`, `client/src/lib/features/platform/platformApi.ts`, `server/routers/org_superAdminRoutes.js`, `server/contollers/org_superAdmin.controller.js`, and `server/services/superAdmin.service.js`; full source was read for the relevant flow. No new unique full-content-reviewed files were needed beyond already inventoried files.
- **P2 privacy/data minimization — organization self-read includes primary admin contact details for ordinary users.** `GET /api/v1/admin/my-organization` authorizes both `admin` and `user` (`server/routers/org_superAdminRoutes.js:31`). The controller derives the tenant ID from `req.user` (controller lines 433–438), preserving tenant scope. The shared `getOrganizationsService` returns `o.*` and plan/usage fields (`server/services/superAdmin.service.js:890–925`), then separately adds `primary_admin` including first/last name, email and phone (`:929–943`). The SubscriptionPage consumes the plan/usage response and does not use `primary_admin` (`client/src/pages/org/SubscriptionPage.tsx:34–43, 152–213`). Thus user-role staff can fetch a broader organization payload, including the admin's direct contact details and organization settings, than this view needs. No cross-tenant exposure is indicated; impact is within-tenant disclosure. Consider a role-specific/minimal response for the self-read route, preserving the existing admin settings contract.
- Subscription usage counters are computed from active staff/admin rows and visitor profile rows; storage values are returned from organization state. UsageMeter handles nullable caps as unlimited. The null visitor/storage enforcement mismatch and unlimited-plan form/API mismatch are already recorded in Batch 86, not duplicated here.
- No HTTP/API test, database query, browser run, or source change was made. This is source-confirmed only. `git diff --check -- docs/audit` passed after recording.

### Remaining queue

- Continue reviewing source workflows that lack cross-layer tracing, without treating source traces as dynamic validation. Review remains IN PROGRESS / NOT COMPLETE; tenant-scoped role authorization is present, but excess same-tenant admin-contact payload should be considered in remediation. Release remains NO-GO.
