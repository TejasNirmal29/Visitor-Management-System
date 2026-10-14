# Security Audit

Status: PARTIAL, source-based threat review. No production access, attack traffic, or database writes.

## Confirmed findings

### SEC-001 — Unauthenticated staff contact disclosure
P1 confirmed. Public GET /api/v1/visitors/employees/:dept_id returns staff email and phone; see server/routers/visitorRoutes.js:39, server/contollers/visitorController.js:84-90, server/services/visitorService.js:370-385. See BACKEND_AUDIT.md for evidence and recommendation.

### SEC-002 — Socket session revocation not enforced
P1 confirmed. Socket handshake does not check session_version and established sockets are not disconnected when HTTP sessions are revoked; see server/config/socket.js:29-50. HTTP middleware checks session version. Add revocation handling and a real socket test.

### SEC-003 — Visitor photo repository artifacts
P1 suspected. 26 files are tracked under server/uploads/visitor_photos/, although .gitignore excludes that directory. server/Dockerfile:33 copies the entire server build context; server/.dockerignore does not exclude uploads, so the files are also copied into backend image layers. Contents were intentionally not opened. Confirm whether they are synthetic. If they contain personal images, repository readers, future clones, and image-registry readers can access them; use an approved data/repository response. Do not infer identity or expose filenames.

### SEC-004 — Public employee/OAuth state enumeration
P2 confirmed. GET /api/v1/employee/google-calendar-status has no auth middleware and returns success for an active employee, including the calendar-connected boolean. It discloses employee existence and OAuth state. Minimize or protect response.

## Controls observed, not fully certified
CSRF middleware rejects cross-site and origin-less cookie-authenticated unsafe requests; focused tests passed. HTTP auth checks session version. OTP uses tenant/purpose-scoped HMAC hashes, transaction row lock, attempts, expiry and consumption. Photo retrieval validates filename and tenant access, returns private/no-store, and production Nginx routes visitor photos to that API. OAuth callback validates a nonce against an HTTP-only state cookie. These are targeted observations only.

## Not covered
Full XSS/CSP, all IDOR, password/MFA recovery threat review, real socket tenant behavior, dependency CVEs, secret scan of dump contents, rate-limit/proxy assumptions, audit retention and production config remain incomplete.

Security release recommendation: NO-GO until SEC-001/002 are addressed and SEC-003 is classified; full threat review is pending.

## Phase P1 remediation update — 2026-10-13

- SEC-001 source fix: public employee lookup now returns `id`, names, position, and department only. The SQL still scopes both department and user to the selected organization. Added a synthetic PostgreSQL regression in `server/tests/visitorTenant.integration.test.js`; database execution is blocked here.
- SEC-002 source fix: Socket.IO handshake now compares the JWT session version with the live user row. Logout, session revocation, password change/reset, MFA enable/disable, organization user deletion, organization-admin deactivation, and platform-admin deactivation invoke per-user socket disconnect. The real Socket.IO middleware/registry regression passed with synthetic JWTs and loopback sockets.
- SEC-003 mitigation only: privacy-preserving metadata reported 26 tracked JPGs, 518,073 bytes total; no filenames or image contents were displayed. Existing root `.gitignore` ignores future `server/uploads` files; `server/.dockerignore` now excludes uploads and data uploads. Existing tracked images remain in Git and were not removed or rewritten; classification/remediation is still blocked on data-owner approval.
- SEC-004 fix: the public calendar-status endpoint no longer reads an email or queries OAuth state and returns `google_calendar_connected: null`. Public prescheduling now relies on its existing OTP/schedule endpoints for host validation and no longer requests calendar status while typing.

Compatibility: existing host selection retains its `id`; contact fields are removed. Calendar status keeps its response field but now signals undisclosed state as `null`. Backend rollout requires migration 009/session-version schema before new code starts. In a multi-instance Socket.IO deployment, the in-memory registry would need a shared adapter/broadcast mechanism; current source deployment is treated as single-instance. Full tenant integration and browser verification remain blocked. Release stays NO-GO.

## Complete codebase review continuation — 2026-10-13

Current source audit remains PARTIAL / NO-GO. Refreshed client ESLint reports 130 errors and 11 warnings in 30 files (88 `no-explicit-any`, 42 `react-refresh/only-export-components`, 11 `react-hooks/incompatible-library`). `npm run build` passed. A selected database-independent Node test batch reported 23 pass / 1 loopback WebSocket failure under the restricted sandbox; the isolated Socket.IO test passed 2/2 when loopback networking was permitted. PostgreSQL, HTTP+DB integration, Playwright, GitHub Actions, and production protection settings were not verified in this pass.

New targeted P2 finding: public directory routes `server/routers/visitorRoutes.js:38-39` are not mounted behind a lookup rate limiter in `server/app.js`; response fields are minimized and SQL is organization-scoped, but public host enumeration remains unbounded. Socket session disconnect uses a process-local registry and requires shared revocation if backend instances are added. Twenty-six tracked visitor-photo artifacts remain unclassified; contents were not inspected. Current Git scope is 318 tracked + 96 untracked paths; no staging or history changes occurred. This addendum supersedes earlier statements in this report that the current audit was only at the prior snapshot; it does not certify full file or diff review.

## Batch 79 current verification correction — 2026-10-13

The current client lint command `npm run lint` exits 1 with 130 errors and 11 warnings across 30 files. Counts: 88 `@typescript-eslint/no-explicit-any`, 42 `react-refresh/only-export-components`, and 11 `react-hooks/incompatible-library` warnings. Corrected Git path normalization shows all 141 findings occur in tracked files that are not modified in the current worktree diff; none is attached to the current modified hunks. `no-explicit-any` is type-safety debt, Fast Refresh findings are development module-boundary issues, and the compiler warnings indicate memoization skips rather than hook-order violations. No runtime bug is proven by lint alone.

Current path inventory is 415 (318 tracked + 97 untracked), 114 modified tracked, 0 staged. The inventory contains all Git paths. The audit remains partial and NO-GO; no DB-backed HTTP, PostgreSQL, browser, GitHub Actions, or deployment-protection verification was run in this batch.

Rate-limit correction: public visitor directory routes at `server/routers/visitorRoutes.js:38-39` do pass through the shared global IP limiter at `server/app.js:44-52` (100 requests per 15 minutes). They have no dedicated route limiter. The prior wording “unbounded” is inaccurate; residual risk is the coarse shared cap and the `trust proxy`/client-IP deployment assumptions.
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
