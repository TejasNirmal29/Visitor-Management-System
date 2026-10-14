# VisitMI Master Codebase Audit Report

Review date: 2026-10-13
Repository: J:/Iravya/Visitor-Management-System
Branch/HEAD: codex/phase-1-7-ci-execution / 45ad9ae7a73480b163847f1247ba2c10c3e8884c
Decision: NO-GO. Audit partial; frontend build fails.

> **Status correction — Batch 89 (2026-10-13):** The finding list and inventory snapshot below preserve the earlier audit state and are historical, not the latest implementation status. Later source review verified that the undefined `calls` reference was corrected, public host responses were minimized, and Socket.IO now checks session version at handshake and disconnects local sockets on revocation. These changes were source-reviewed; the corresponding full-stack/dynamic verification remains incomplete. Cross-instance socket revocation is still a limitation. The tracked photo artifacts remain unclassified (contents intentionally not inspected). The Google Calendar status endpoint was reviewed later and its prior user-enumeration finding is superseded by that source review. Current inventory: 318 tracked, 114 modified tracked, 97 untracked, 0 staged (415 paths); 365 paths have documented full-content review, 114/114 modified tracked diffs have complete-diff evidence, and 50 paths are not established as fully reviewed because they include protected/private, generated, binary, vendored or historical-report material. The audit remains partial and NO-GO. See `FILE_REVIEW_PROGRESS.md`, Batches 79–89, for current evidence.

## 1. Executive summary
Targeted review found an unauthenticated employee contact-data exposure, a Socket.IO session-revocation gap, and a TypeScript error blocking the current frontend build. Twenty-six tracked visitor-photo files require classification; contents were not viewed. Prior repository reports contain PostgreSQL 18.1 migration evidence, but no live database was contacted or changed in this pass. PostgreSQL 16.15, Linux restore, Chromium E2E, GitHub Actions, and GitHub protection settings remain unverified.

This does not claim a full codebase audit. A per-file ledger records actual review status and remaining coverage.

## 2. Scope and inventory
- 318 tracked paths; 113 modified tracked paths.
- 81 untracked non-ignored paths at audit start.
- Zero staged paths.
- Tracked diffs compare with HEAD above; untracked files have no tracked baseline.
- 26 tracked files under server/uploads/visitor_photos; file contents were not inspected.
- Two tracked generated Vite cache metadata paths under client/.vite.
- No tracked .env files were listed. Ignored local environment configuration exists; values were not opened. SQL snapshots were not read for row content.
- git diff --check: pass.
- Server JavaScript syntax: 103 files checked, 0 syntax failures; syntax-only.
- See CODEBASE_AUDIT_INVENTORY.md for all paths and individual coverage labels.

## 3. Findings by severity

### P1
1. Unauthenticated staff contact disclosure — confirmed. Public employee lookup returns employee email and phone: server/routers/visitorRoutes.js:39, server/contollers/visitorController.js:84-90, server/services/visitorService.js:370-385.
2. Socket.IO ignores HTTP session revocation — confirmed. Handshake omits session_version; established sockets are not disconnected: server/config/socket.js:29-50.
3. Frontend build failure — confirmed. Undefined calls at client/e2e/critical-journeys.spec.ts:351 causes TypeScript exit 1.
4. Tracked visitor-photo artifacts — suspected sensitive-data exposure. 26 files tracked under server/uploads/visitor_photos; server/Dockerfile:33 copies the build context and server/.dockerignore does not exclude uploads. Synthetic status unknown and contents were not viewed.

### P2
5. Public employee and OAuth connection-state enumeration — confirmed. server/routers/employeeRoutes.js:28-31 exposes calendar status lookup without authentication; service returns connected boolean and handler distinguishes missing employee.

No P0 finding is asserted from the limited review. Absence of a P0 classification does not clear unreviewed code.

## 4. Confirmed vulnerabilities and broken workflows
- Public preschedule host lookup allows staff contact scraping.
- Existing Socket.IO connections may continue receiving organization-room events after logout/password/MFA/session revocation.
- CI/build fails before Vite bundling due to undefined browser-test variable.
- Tracked photo artifacts may expose personal images through repository history and built image layers; classification required.

See BACKEND_AUDIT.md, SECURITY_AUDIT.md, and FRONTEND_AUDIT.md for evidence.

## 5. Database and migration risks
Prior FINAL_RELEASE_SAFETY_REVIEW.md records PostgreSQL 18.1 synthetic full-chain migration/rerun and restricted-role evidence. Not rerun here. PG16.15 remains blocked. Migration 008 is data-dependent; an earlier report records duplicate local staff-phone groups and no automatic reconciliation. Do not apply before approved preflight/resolution. Active-visit semantics require product approval. No existing database was accessed.

## 6. Security and performance
Security review is targeted only. Unfinished areas: full IDOR/cross-tenant review, browser storage/XSS/CSP, upload paths, websocket lifecycle, auth/MFA recovery, DB privilege drift, proxy/rate limits, dependency/secret scans, audit retention, and production configuration. No performance test or capacity claim.

## 7. Missing tests and unverified assumptions
- Browser inventory unavailable; 30 tests discovered, none executed.
- Full lint did not finish; status unknown.
- Full backend DB integration not run here.
- Server JavaScript syntax passed, but that does not validate runtime behavior.
- PG16.15 migration/restore not verified.
- GitHub Actions run unavailable.
- Production Environment settings and branch ruleset unavailable.
- Photo classification unknown.
- Files marked inventory-only remain unreviewed.

## 8. Recommended remediation order (not executed)
1. Correct frontend TypeScript error and restore build.
2. Remove staff email/phone from anonymous host lookup; add response tests.
3. Enforce socket session version/revocation and disconnect existing sockets.
4. Classify tracked visitor-photo files; use approved repository remediation if real.
5. Minimize/protect public Google Calendar status.
6. Complete remaining file-by-file reviews and rerun tests in disposable environments, especially PG16.15 and Chromium.
7. Verify GitHub protection and backup recovery before a release review.

## 9. Production decision
NO-GO. Confirmed P1 issues and a build failure remain. Coverage is partial; this is not enterprise-readiness or release certification.

## Report index
- Inventory and progress ledger: CODEBASE_AUDIT_INVENTORY.md
- All code changes review: ALL_CODE_CHANGES_REVIEW.md
- Frontend audit: FRONTEND_AUDIT.md
- Backend audit: BACKEND_AUDIT.md
- Database audit: DATABASE_AUDIT.md
- Security audit: SECURITY_AUDIT.md
- Workflow audit: WORKFLOW_AUDIT.md
- DevOps and CI/CD audit: DEVOPS_CICD_AUDIT.md
- Test coverage audit: TEST_COVERAGE_AUDIT.md

## Phase P1 remediation update — 2026-10-13

The confirmed source-level P1 fixes in `P1_REMEDIATION_RESULTS.md` are implemented: the E2E TypeScript reference is fixed; public host lookup contact fields were removed while preserving the employee `id` and tenant filter; socket handshake version checks and per-user disconnects are wired to logout, password change/reset, MFA enable/disable, user/admin deletion/deactivation; uploads are excluded from future Docker build contexts; and the public calendar-status response is neutral. The public preschedule form no longer calls that status endpoint.

Verification: client production build passed; 22 safe backend tests passed; the real Socket.IO loopback regression passed. Targeted lint passed; full client lint remains at 130 errors and 11 warnings. Browser execution and PostgreSQL-backed tests are blocked in this workstation, and the 26 tracked visitor photos remain unclassified because their contents were not viewed. The complete file-by-file audit is still partial. **Release remains NO-GO.** See `P1_REMEDIATION_RESULTS.md` for commands and compatibility risks.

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

## Batch 90 — Subscription API data minimization — 2026-10-13

The subscription page consumes plan/usage data from a tenant-scoped endpoint, but the endpoint also serializes the primary organization admin's name, email and phone to both admin and ordinary `user` roles. This is source-confirmed same-tenant overexposure, not cross-tenant access. No code or runtime tests changed; follow-up can use a minimal user-role response while preserving the admin settings contract. See Batch 90 in `FILE_REVIEW_PROGRESS.md`. Audit remains partial and **NO-GO**.
