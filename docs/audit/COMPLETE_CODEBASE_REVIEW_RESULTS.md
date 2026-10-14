# VisitMI Complete Codebase Review Results

Review date: 2026-10-13
Branch / HEAD: `codex/phase-1-7-ci-execution` / `45ad9ae7a73480b163847f1247ba2c10c3e8884c`
Decision: **NO-GO — review coverage is incomplete**

> **Status correction — Batch 89 (2026-10-13):** The findings below retain the earlier report snapshot. For current implementation status, use `FILE_REVIEW_PROGRESS.md` Batches 79–89 and the later addenda in the audit reports. Source review subsequently verified the public host-contact response minimization and the Socket.IO handshake session-version check/local socket revocation, and the earlier E2E undefined-variable and public Calendar status findings were superseded by later source review. Dynamic Socket.IO revocation, real backend/browser integration, multi-instance behavior, private artifact classification and production-account protections remain unverified or blocked. Current Git inventory remains 415 paths; 365 have documented full-content review, all 114 modified tracked diffs have full-diff evidence, and 50 paths are not established as full-content reviewed. This is not a 100% review claim; NO-GO remains.

## Scope and coverage

Current Git enumeration reconciled in Batch 79: **415 unique paths** (318 tracked + 97 untracked; 114 modified tracked; 0 staged). The inventory has one row for every current Git path; the apparent extra row from the simple parser was the `Path` column header, not a stale file.

| Measure | Result |
|---|---:|
| Current in-scope Git paths | 415 |
| Unique paths with documented full-content review | 365 |
| Modified tracked files with complete-diff evidence | 114 / 114 in the batch ledger |
| Eligible code/config inventory rows lacking a full-review marker | 0 in the extension/status reconciliation; this is not a workflow-completeness claim |
| Paths not established as full-content reviewed | 50 |
| Visitor photo artifacts | 26; metadata only, contents not inspected |
| SQL dump | `visitmi.sql`; content intentionally not read because it may contain private rows |

The audit remains partial. The non-full-content set contains protected/private, generated, binary or vendored artifacts and partial/historical report records. Important cross-module workflows still have only source-level tracing and lack actual disposable-database HTTP/browser evidence. No 100% repository-review claim is made.

## Findings

### P1 — Tracked visitor-photo artifacts remain unclassified

Twenty-six visitor-photo JPG files remain tracked in `server/uploads/visitor_photos/`. Their metadata was counted in the prior phase (518,073 bytes); no names or contents were opened in this phase. `.gitignore` does not untrack existing files. `server/.dockerignore` now excludes upload paths from future backend build contexts, but old Git history and image layers are unaffected. Data-owner classification and any repository/history remediation remain required.

### P2 — Public host directory has no application rate limit

The response minimization fix is present: `server/services/visitorService.js` selects only employee ID, names, position, and department, and constrains employee and department to the organization resolved from the public slug. However, `GET /api/v1/visitors/departments/:slug` and `GET /api/v1/visitors/employees/:dept_id` are public (`server/routers/visitorRoutes.js:38-39`). `server/app.js:120-123` defines `employeeLookupLimiter`, but mounts it only on `/api/v1/employee/google-calendar-status` at line 157; the public visitor directory routes at line 159 have no lookup limiter. Names and work metadata can therefore be enumerated without an application rate bound. No cross-tenant response was demonstrated; database integration remains unavailable. Recommended follow-up: apply a suitable bounded limiter to public department/host lookup and add route-level rate-limit and tenant tests.

### P2 — Socket revocation is process-local

`server/sockets/sessionRegistry.js` stores sockets in an in-memory `Map`; disconnect calls only affect sockets connected to that Node process. Handshake session-version validation rejects stale tokens on a new connection, and the inspected logout, password, MFA, reset, and deactivation call sites invoke local disconnect. This is adequate only for a single backend process. If deployment uses multiple instances, other instances can retain live room membership until a shared adapter/revocation channel or periodic revalidation is used. Current deployment topology and scaling settings were not independently confirmed in this pass.

### P2 — Legacy JWT compatibility caveat

HTTP and Socket.IO compare `Number(decoded.sessionVersion ?? 0)` with the database version. Migration 009 adds `session_version DEFAULT 0`; consequently, JWTs minted before the claim existed continue to compare as version zero until the account’s version is incremented. This is compatible with existing sessions but does not invalidate all pre-migration tokens at rollout. Decide and document whether this compatibility is intended; do not assume the migration itself revoked legacy tokens.

### Release-blocking unknowns

The full diffs, remaining APIs, auth/admin/team/vehicle/settings/reporting workflows, all migration effects against supported schemas, and the full set of untracked source/docs are not reviewed. A schema dump was not opened. No database was connected to. Existing photo classification, PostgreSQL-backed integration, browser behavior, GitHub protection settings, and multi-instance topology remain unknown.

## P1 remediation revalidation

- Public employee response projection and tenant predicates: inspected in service and route/controller flow; source-level regression passes. Database-backed tenant test not run.
- Socket handshake and revocation: source call sites inspected. Synthetic Socket.IO loopback test passes when run with permitted loopback networking (2/2). One combined sandbox-restricted run failed its WebSocket handshake; the isolated allowed run passed. No real HTTP/PostgreSQL revocation test ran.
- Google Calendar status: controller returns `google_calendar_connected: null` without reading/querying the supplied email. Client preschedule no longer probes this endpoint. Public organization/plan availability remains observable by slug; the employee OAuth state is not returned.
- Docker uploads exclusion: `server/.dockerignore` excludes uploads. Existing tracked images remain in Git and were not modified.
- E2E `calls` build issue: current production build completed successfully.

## Lint classification

Command from `client/`: `npx eslint . --no-warn-ignored --format json --output-file <unique-temporary-json>`; exit code 1. Result: **130 errors, 11 warnings, 30 files**.

| Rule | Count | Classification | Risk assessment |
|---|---:|---|---|
| `@typescript-eslint/no-explicit-any` | 88 errors | Type safety / unsafe typing | Can hide API shape and nullability mismatches; no individual runtime failure was proven by lint alone. These are correctness-review candidates, especially in table/API boundaries. |
| `react-refresh/only-export-components` | 42 errors | Fast Refresh/module boundaries | Primarily development hot-reload and maintainability; not evidence of a production runtime bug by itself. |
| `react-hooks/incompatible-library` | 11 warnings | React Compiler compatibility | Compiler skips memoization around React Hook Form `watch()` and TanStack Table hooks. Warnings are not Rules-of-Hooks violations and do not alone establish a runtime defect. |
| Unused code, accessibility, formatting/style rules | 0 reported by this ESLint run | Not reported by configured rules | This does not establish that the repository is free of accessibility or dead-code issues. |

Lint findings occur in 30 files. Exact current per-file totals (errors / warnings): `AppointmentReportDownload.tsx` 0/1; appointment `table/column.tsx` 2/0 and `table/data-table.tsx` 0/1; `AuditTable.tsx` 3/0, audit `table/column.tsx` 11/0 and `table/data-table.tsx` 5/1; `AdminsTable.tsx` 2/0, `OrgPublicLinks.tsx` 1/0, `OrganizationsTable.tsx` 2/0, `PlansTable.tsx` 2/0; SaaS `admin-table/column.tsx` 8/0 and `data-table.tsx` 5/1; `plan-table/column.tsx` 11/0 and `data-table.tsx` 5/1; SaaS `table/column.tsx` 15/0 and `data-table.tsx` 5/1; `DepartmentForm.tsx` 0/1; `ImportEmployeesDialog.tsx` 3/1; `TeamTable.tsx` 2/0 and team `table/data-table.tsx` 5/1; `badge.tsx` 1/0; `tabs.tsx` 1/0; analytics pages 2/0 each; `VisitorCard.tsx` 1/0; `CreateOrganizationPage.tsx` 0/1; `EditOrganizationPage.tsx` 0/1; `Profile.tsx` 2/0; `router.tsx` 31/0; `tasks.tsx` 3/0. No lint rule was disabled and no cleanup was attempted.

No HEAD-vs-worktree lint baseline comparison was run, so findings are not labeled introduced or pre-existing. Several findings are on modified paths; those changed files need full diff review before assigning provenance.

Requested category view:

| Category | Actual findings | Assessment |
|---|---:|---|
| React Hooks correctness violations | 0 lint errors | 11 compiler-compatibility warnings are not Rules-of-Hooks violations; they indicate compiler memoization skips |
| TypeScript/type safety | 88 `any` errors | Real type-safety debt; inspect API/table boundaries for shape mismatches, but no individual runtime bug is proven by the rule alone |
| Unused code | 0 from configured lint rules | Not reported by this ESLint configuration |
| Unsafe patterns | 88 explicit-`any` errors; no separate unsafe rule findings | Potentially obscures invalid shapes; requires source review |
| Accessibility | 0 from configured lint rules | Not an accessibility audit or proof of accessibility |
| Test-only issues | 0 lint findings in test-only files | Browser/test behavior remains unverified |
| Formatting/style | 0 findings | Formatting/style is not a production correctness blocker in this run |
| Fast Refresh/module boundaries | 42 errors | Development tooling/module-boundary issue, generally maintainability rather than user-visible production behavior |

## Workflow review status

| Workflow | Review evidence | Status / gap |
|---|---|---|
| Public host selection / preschedule | Public routes, controller/service projection, client preschedule probe removal | Targeted; directory rate-limit gap above; real DB tenant test not run |
| Login / email OTP / TOTP | Selected auth controller/service and challenge source/call sites | Partial; route/integration matrix not run in this continuation |
| Socket authentication / revocation | Handshake, session registry, client setup, revocation call-site search | Targeted; in-memory multi-instance limitation; no DB-backed HTTP test |
| Public visitor check-in | Upload middleware, check-in route/controller/service and OTP helper excerpts | Partial; transaction behavior and edge cases require disposable DB HTTP tests |
| Receptionist returning/prescheduled check-in | Route middleware, controller, SQL service, idempotency helper and selected UI | Partial; no actual HTTP/DB/browser journey run |
| Appointment approval/rejection/checkout | Prior audit reports only; not comprehensively re-traced in this pass | Unreviewed / blocked |
| Team, vehicles, organization settings, plans, analytics, audits, notifications, OAuth refresh | Existing reports and source inventory | Unreviewed or partial; no end-to-end certification |

## Tests and commands executed

- `npm run build` (`client/`): **PASS**; TypeScript project build and Vite production bundle completed. Vite reports the Face API chunk is about 1.315 MB and exceeds the configured warning threshold.
- `npx eslint . --no-warn-ignored --format json --output-file <temporary-json>` (`client/`): **FAIL**, exit 1; 130 errors and 11 warnings as classified above.
- `node --test tests/csrfProtection.test.js tests/cryptoSecrets.test.js tests/imageSignature.test.js tests/migrationParity.test.js tests/mailer.test.js tests/passwordValidation.test.js tests/safeLogger.test.js tests/teamRules.test.js tests/publicLookupMinimization.test.js` (`server/`): **PASS**, 22 passed, 0 failed, 0 skipped, exit 0.
- `node --test tests/csrfProtection.test.js tests/cryptoSecrets.test.js tests/imageSignature.test.js tests/migrationParity.test.js tests/mailer.test.js tests/passwordValidation.test.js tests/safeLogger.test.js tests/teamRules.test.js tests/publicLookupMinimization.test.js tests/socketSessionRevocation.test.js` (`server/`, sandbox default): **23 passed, 1 failed**. The failure was the Socket.IO test’s loopback WebSocket handshake (`websocket error` before auth middleware); it is an environment/network restriction, not a passing test.
- `node --test tests/socketSessionRevocation.test.js` (`server/`, permitted loopback): **2 passed, 0 failed**.
- Historical targeted backend safe set recorded in `P1_REMEDIATION_RESULTS.md`: 22 passed; prior result remains historical, not a substitute for current DB-backed tests.
- PostgreSQL integration, actual HTTP stack, browser Playwright, and GitHub Actions: **NOT RUN / BLOCKED**. No PostgreSQL CLI/container or browser execution evidence was available in this continuation. No database or production system was contacted.
- No stage, commit, push, merge, production access, migration, or deployment occurred.

## Files changed in this audit continuation

Only audit documentation was modified in this phase. Existing application code and unrelated worktree changes were preserved.

- `docs/audit/ALL_CODE_CHANGES_REVIEW.md`
- `docs/audit/BACKEND_AUDIT.md`
- `docs/audit/CODEBASE_AUDIT_INVENTORY.md`
- `docs/audit/COMPLETE_CODEBASE_REVIEW_RESULTS.md` (new)
- `docs/audit/DATABASE_AUDIT.md`
- `docs/audit/DEVOPS_CICD_AUDIT.md`
- `docs/audit/FRONTEND_AUDIT.md`
- `docs/audit/MASTER_AUDIT_REPORT.md`
- `docs/audit/P1_REMEDIATION_RESULTS.md`
- `docs/audit/SECURITY_AUDIT.md`
- `docs/audit/TEST_COVERAGE_AUDIT.md`
- `docs/audit/WORKFLOW_AUDIT.md`

## Review coverage and release decision

This review is **not complete**. The reports and inventory should remain marked partial. As of Batch 79, 365/415 paths have documented full-content review and the ledger records complete diffs for all 114 current modified tracked files; remaining non-full-content artifacts and incomplete workflow verification keep this audit partial. The principal unresolved risks are the unclassified tracked photo artifacts, public directory lookup protected by only the shared coarse global rate limit, without a dedicated lookup cap, process-local socket revocation if scaled, legacy JWT compatibility policy, broad lint type-safety findings, and missing real DB/browser/CI evidence.

**Production recommendation: NO-GO.** Complete the remaining source/diff inventory, resolve the public lookup rate-limit policy, classify tracked photos through the data owner without opening their contents, run isolated database and browser tests, and verify deployment protections before a release decision.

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
