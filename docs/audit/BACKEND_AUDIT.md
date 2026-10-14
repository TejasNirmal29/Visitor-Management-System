# Backend Audit

Status: PARTIAL. All server routes/controllers/services are not yet individually traced.

## Verified findings

### BE-001 — Public employee lookup returns staff contact details
- Severity: P1 confirmed privacy exposure.
- Locations: server/routers/visitorRoutes.js:39; server/contollers/visitorController.js:84-90; server/services/visitorService.js:370-385.
- Workflow: Public prescheduling host selection.
- Evidence: The route has no protect middleware. The handler resolves a public organization slug and department ID, then returns getEmployeesService. That query selects u.email and u.phone. Organization-scoped department listing is public at visitorRoutes.js:38, enabling discovery of department IDs for active organizations.
- Expected: Public host picker returns minimum necessary host fields; direct email/phone access requires an authorized workflow.
- Actual: Unauthenticated clients can retrieve employee email and phone for a selected department in an active organization.
- Safe reproduction: Request public departments for a known organization slug, then employees for a returned department ID; inspect response field names using synthetic data. No production request was made.
- Recommended fix: Remove contact fields from public response and separate public host display data from authorized contact lookups. Add route-level tests asserting no email/phone and tenant scoping.
- Database impact: None. Risk: Employee personal information disclosure and scraping.

### BE-002 — Socket.IO sessions survive HTTP session revocation
- Severity: P1 confirmed revocation gap.
- Locations: server/config/socket.js:29-50; server/middlewares/authmiddleware.js HTTP session-version check; server/contollers/authController.js logout/revoke paths.
- Workflow: Logout, password change/reset, MFA change, explicit session revocation; organization broadcasts.
- Evidence: Socket handshake verifies JWT and account/organization activity but does not select or compare session_version. Socket joins user and organization rooms at connection. No socket disconnect/revalidation was found in the reviewed socket module.
- Expected: A revoked JWT cannot continue receiving private tenant events through an already-established socket.
- Actual: A connected socket remains joined after session_version increments; revocation only affects subsequent handshakes.
- Reproduction: With a synthetic authorized session, connect a socket, revoke/logout, then emit a tenant event; current code has no revoke-triggered disconnect or version check.
- Recommended fix: Bind sockets to current session version and disconnect matching sockets on revocation, or require reauthentication. Add a real Socket.IO regression test.
- Database impact: None. Risk: Continued real-time data access after account revocation.

### BE-003 — Public calendar status endpoint reveals account/connection state
- Severity: P2 confirmed information disclosure.
- Locations: server/routers/employeeRoutes.js:28-31; server/contollers/employeeController.js:337-362; server/services/employeeServices.js:372-385.
- Unauthenticated endpoint accepts organization slug and email and returns whether an active employee exists plus google_calendar_connected (404 vs 200 distinguishes existence). Its preschedule product need and response-minimization require review.
- Recommendation: Return a generic response not distinguishing user existence/OAuth state, or protect lookup; test enumeration.

## Test evidence
Database-independent backend subset: 19 passed, 0 failed, 0 skipped. Full backend/integration suite was not run because PostgreSQL tools/containers are unavailable. Existing reports document prior disposable PostgreSQL 18.1 tests, not rerun here. No production endpoint was called.

## Not reviewed
Authentication/MFA paths beyond targeted review, all admin/organization/vehicle/report routes, validation, transactions, cron, mailer call graph, SQL contracts, and full logging surface remain.

## Phase P1 remediation update — 2026-10-13

BE-001 public lookup is minimized in `visitorService.js` while retaining the original employee `id`, display names, position, department, and tenant predicates. A DB-backed test covers response keys and a cross-organization department lookup but was not run because PostgreSQL tooling was unavailable.

BE-002 is fixed at source in `config/socket.js`, `sockets/socketAuth.js`, `sockets/sessionRegistry.js`, and auth/admin controllers. Socket handshake now checks current `session_version`; revocation paths disconnect existing user sockets. Real synthetic Socket.IO middleware/registry tests passed. This validates the shared handshake path and disconnect behavior, not database-backed HTTP revocation integration.

BE-003 now returns a constant unknown (`google_calendar_connected: null`) response for any host email and removes the client-side status probe; existing OTP and schedule endpoints remain the host-membership authority. Exact changed paths and verification are in `P1_REMEDIATION_RESULTS.md`. Other controller/service modules and modified diffs remain unreviewed; overall backend audit status remains PARTIAL.

## Complete codebase review continuation — 2026-10-13

Current source audit remains PARTIAL / NO-GO. Refreshed client ESLint reports 130 errors and 11 warnings in 30 files (88 `no-explicit-any`, 42 `react-refresh/only-export-components`, 11 `react-hooks/incompatible-library`). `npm run build` passed. A selected database-independent Node test batch reported 23 pass / 1 loopback WebSocket failure under the restricted sandbox; the isolated Socket.IO test passed 2/2 when loopback networking was permitted. PostgreSQL, HTTP+DB integration, Playwright, GitHub Actions, and production protection settings were not verified in this pass.

New targeted P2 finding: public directory routes `server/routers/visitorRoutes.js:38-39` are not mounted behind a lookup rate limiter in `server/app.js`; response fields are minimized and SQL is organization-scoped, but public host enumeration remains unbounded. Socket session disconnect uses a process-local registry and requires shared revocation if backend instances are added. Twenty-six tracked visitor-photo artifacts remain unclassified; contents were not inspected. Current Git scope is 318 tracked + 96 untracked paths; no staging or history changes occurred. This addendum supersedes earlier statements in this report that the current audit was only at the prior snapshot; it does not certify full file or diff review.

## Batch 79 current verification correction — 2026-10-13

The current client lint command `npm run lint` exits 1 with 130 errors and 11 warnings across 30 files. Counts: 88 `@typescript-eslint/no-explicit-any`, 42 `react-refresh/only-export-components`, and 11 `react-hooks/incompatible-library` warnings. Corrected Git path normalization shows all 141 findings occur in tracked files that are not modified in the current worktree diff; none is attached to the current modified hunks. `no-explicit-any` is type-safety debt, Fast Refresh findings are development module-boundary issues, and the compiler warnings indicate memoization skips rather than hook-order violations. No runtime bug is proven by lint alone.

Current path inventory is 415 (318 tracked + 97 untracked), 114 modified tracked, 0 staged. The inventory contains all Git paths. The audit remains partial and NO-GO; no DB-backed HTTP, PostgreSQL, browser, GitHub Actions, or deployment-protection verification was run in this batch.

Rate-limit correction: public visitor directory routes at `server/routers/visitorRoutes.js:38-39` do pass through the shared global IP limiter at `server/app.js:44-52` (100 requests per 15 minutes). They have no dedicated route limiter. The prior wording “unbounded” is inaccurate; residual risk is the coarse shared cap and the `trust proxy`/client-IP deployment assumptions.
## Batch 80 — Appointment decision / checkout workflow review — 2026-10-13

Cross-layer source trace identified four P2 risks, not dynamically reproduced: (1) checkout does not require a physical arrival (`check_in`), so an approved pre-scheduled visit can be closed before arrival; (2) missing or malformed `is_approve` input is coerced to false and rejects a pending appointment; (3) post-mutation audit failure can return an error despite committed state; and (4) list page/limit parameters are not bounded at the server boundary. The optional selected-date predicate also uses database-session `::date` while appointment type filters use Asia/Kolkata, risking timezone disagreement near midnight. Tenant predicates and atomic pending-state/pass updates are present. See Batch 80 in `FILE_REVIEW_PROGRESS.md` for exact source evidence and proposed safe follow-up. No tests or DB access were run; release remains NO-GO.
## Batch 81 — Team and vehicle workflow trace — 2026-10-13

Cross-layer review found: the department-delete confirmation falsely claims employees are permanently deleted, while the service only nulls their department; employee deletion nulls appointment employee references and deletes the employee/user rows, so historical host identity is no longer reconstructible in appointment views; and editing an employee with queued vehicles is a sequence of independent writes that can partially succeed while the UI reports one failure. Role guards and tenant predicates are present in the reviewed paths, and vehicle history keeps its owner snapshot. These are source-level findings, not DB/browser reproductions. Exact evidence and safer follow-ups are in Batch 81 of `FILE_REVIEW_PROGRESS.md`. No tests or DB access were run; overall audit remains partial/NO-GO.
## Batch 82 — Analytics and reports workflow trace — 2026-10-13

Source-only cross-trace found missing analytics parameter validation/timezone consistency, NaN KPI percentages for zero-visit organizations, unbounded report date/row ranges, CSV formula interpretation risk, unbounded PDF photo-fetch concurrency/body buffering, and query-derived download filename construction needing validation. Tenant scoping, admin/user authorization, and report plan gating are present. The PDF path prefixes `BACKEND_URL`, so the prior possible SSRF statement is not established by visitor-controlled photo paths in the inspected implementation; resource exhaustion remains the supported finding. See Batch 82 for exact references. No tests, database, network fetch, or file export was run; audit remains partial/NO-GO.
## Batch 83 — Notification and mail workflow addendum — 2026-10-13

Source-only trace found a public preschedule email-amplification path: `/api/v1/employee/send-otp` can send caller-supplied visitor details to all active organization admins for an unknown host; `/api/v1/employee/verify-otp` sends an admin email when the code is missing or expired. Per-IP limits exist (5 sends and 10 verifies per 15 minutes), and tenant admin lookup plus HTML escaping are present, but there is no organization/recipient deduplication. Host existence is also distinguishable by route status. See Batch 83 in `FILE_REVIEW_PROGRESS.md` for source lines and details.

The prior duplicate birthday-cron issue is corroborated; this pass additionally found a possible socket-event race because the dashboard socket auto-connects before its React effect subscribes, and an unhandled notification-query rejection can reach the process-fatal handler. Appointment/pre-schedule mail remains synchronous best-effort without durable retry. No mail, socket, DB, HTTP, or external-provider test was run. No application code was changed; release remains NO-GO.

## Batch 84 — Google Calendar OAuth and event workflow — 2026-10-13

Source-only tracing confirmed strong controls at OAuth start/callback: authenticated same-organization eligible user, origin-constrained return path, short-lived state cookie/state equality, verified Google email binding, fresh active user/org/plan checks and encrypted token storage with plaintext clearing. Two source risks remain: Settings advertises Meet link generation although `conferenceData` setup is commented out, and if `APP_URL` is absent callback token persistence can succeed before the callback returns HTTP 500 instead of redirecting. Preschedule external delivery remains post-commit, synchronous best-effort without durable retry (Batch 83). No Google/account/provider/database calls or tests were made. Review remains partial and NO-GO; see Batch 84 in `FILE_REVIEW_PROGRESS.md`.

## Batch 85 — Organization and plan administration — 2026-10-13

Source-only review found a P1 plan-deactivation gap: the shared modal's assigned-organization guard receives no count from the plan table, while the authenticated server update accepts `is_active=false` without checking assignments. Inactive plans cause `protect` to reject their tenants, so one plan change can suspend all assigned organizations. Also found that suspending an organization leaves established Socket.IO connections active until disconnect, and organization/plan mutation handlers do not write audit events. Organization self-settings remain tenant-scoped and admin-authorized; platform routes remain super-admin-only. No dynamic tests or DB calls were made. See Batch 85 in `FILE_REVIEW_PROGRESS.md`; release remains NO-GO.

## Batch 86 — Plan entitlement and quota semantics — 2026-10-13

Source review found the plan UI/API contract for unlimited limits is inconsistent: blank user/visitor/storage values convert to `1` on create, while edit sends `null` that route validators reject. Separately, source quota checks treat nullable visitor caps as zero and nullable storage caps as exhausted if such plan rows exist; actual database plan values were not inspected. Staff/admin quota locking and bounded conditional storage updates otherwise exist. No dynamic plan tests or database reads were made. See Batch 86 in `FILE_REVIEW_PROGRESS.md`; audit remains partial and NO-GO.

## Batch 87 — Organization account and role transitions — 2026-10-13

Source review confirmed organization role updates enforce tenant scope, lock around admin-seat changes, and prevent last-admin demotion on tenant routes. A separate mounted `PUT /admin/update-user/:id` route has no shared request validator and persists unnormalized name/phone/email data after only role and tenant checks. The platform delete-admin path still has the previously reported last-active-admin bypass (Batch 75). No dynamic tests or DB operations were performed. See Batch 87 in `FILE_REVIEW_PROGRESS.md`; audit remains partial/NO-GO.

## Batch 88 — Profile and password workflow — 2026-10-13

Source review found that /auth/update-me relies on client-side profile validation: its authenticated route has no request validator, and the service writes name/phone/birth-date values without server validation. The service also commits User and Employee profile writes separately, allowing partial persistence on intermediate failure. Password change applies server policy/current-password/reuse checks and increments the session version; local socket revocation is called after success, with the previously documented cross-instance limitation. No dynamic tests or database calls were made. See Batch 88 in FILE_REVIEW_PROGRESS.md; review remains partial/NO-GO.

## Batch 89 — Current status correction — 2026-10-13

The report sections above are earlier snapshots. Later source-review batches superseded the stale E2E undefined-variable, public host-contact disclosure, and public Google Calendar status-enumeration findings; public host response minimization and Socket.IO handshake session-version checks/local disconnects are present. These are source-level verifications only: real HTTP/browser/database execution, Socket.IO multi-instance revocation, and GitHub account protection settings remain unverified. Current repository review remains partial and **NO-GO**. See `FILE_REVIEW_PROGRESS.md` Batches 79–89 and `MASTER_AUDIT_REPORT.md` for current coverage and findings. Batch 89 made no application code changes and ran no tests.

## Batch 90 — Subscription API data minimization — 2026-10-13

The subscription page consumes plan/usage data from a tenant-scoped endpoint, but the endpoint also serializes the primary organization admin's name, email and phone to both admin and ordinary `user` roles. This is source-confirmed same-tenant overexposure, not cross-tenant access. No code or runtime tests changed; follow-up can use a minimal user-role response while preserving the admin settings contract. See Batch 90 in `FILE_REVIEW_PROGRESS.md`. Audit remains partial and **NO-GO**.
