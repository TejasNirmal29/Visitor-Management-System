# Frontend Audit

Status: PARTIAL. This is not a full review of all React components, pages, hooks, stores, schemas, and API integrations. See the per-file ledger.

## Verified findings
### FE-001 — Client build fails in browser test TypeScript
- Severity: P1 confirmed.
- Location: client/e2e/critical-journeys.spec.ts:346-352.
- installApiMocks returns calls, but the approval test destructures only externalRequests and then asserts against calls.
- Observed command/result: npm run build -- --outDir <temporary-path> failed during tsc -b with TS2304 at line 351. Vite build did not run.
- Risk: PR verification and release build fail before bundling.
- Recommendation: Correct the local destructuring and rerun TypeScript/build, then run Playwright in a browser-enabled environment.

## Test and UI coverage observed
Playwright discovery lists 30 test cases, including authentication, appointment decisions, check-in, settings, pass cards, teams/vehicles, and responsive dashboards. Browser inventory failed because the local Playwright browser-link directory is missing (ENOENT ... ms-playwright/.links). No browser test ran. Prior mocked-browser results are historical and were not reproduced. client/src/index.css sets the Tailwind sans token to Times New Roman and uses it for body/form inheritance; this is a source spot-check, not computed-style verification. Full ESLint was interrupted without results. Public employee lookup returns staff contact data; see SECURITY_AUDIT.md.

## Not reviewed yet
Full component tree, router guards, role navigation, RTK Query, form contracts, accessibility, responsive screenshots, bundle composition, dependency advisories, and all modified UI diffs are not individually audited. No browser or visual/accessibility certification is claimed.

Frontend release status: NO-GO due confirmed build failure and incomplete review.

## Phase P1 remediation update — 2026-10-13

The approval E2E TypeScript error is fixed by destructuring `calls` from the mock helper. `npm run build` now passes (TypeScript and Vite). Targeted ESLint for the changed E2E, public preschedule page, and public visitor API type passes. The calendar-state request and email/OAuth existence messages were removed from public prescheduling; host verification proceeds through the existing email OTP endpoint. The selected host workflow remains available, and the public employee response retains its employee `id` without email/phone.

The focused Playwright browser test did not complete in this workstation; Playwright browser inventory fails because its `.links` directory is missing. Full client lint remains failing with 130 errors and 11 warnings across the repository. Full UI/source and modified-diff review remains incomplete; see the P1 results report.

## Complete codebase review continuation — 2026-10-13

Current source audit remains PARTIAL / NO-GO. Refreshed client ESLint reports 130 errors and 11 warnings in 30 files (88 `no-explicit-any`, 42 `react-refresh/only-export-components`, 11 `react-hooks/incompatible-library`). `npm run build` passed. A selected database-independent Node test batch reported 23 pass / 1 loopback WebSocket failure under the restricted sandbox; the isolated Socket.IO test passed 2/2 when loopback networking was permitted. PostgreSQL, HTTP+DB integration, Playwright, GitHub Actions, and production protection settings were not verified in this pass.

New targeted P2 finding: public directory routes `server/routers/visitorRoutes.js:38-39` are not mounted behind a lookup rate limiter in `server/app.js`; response fields are minimized and SQL is organization-scoped, but public host enumeration remains unbounded. Socket session disconnect uses a process-local registry and requires shared revocation if backend instances are added. Twenty-six tracked visitor-photo artifacts remain unclassified; contents were not inspected. Current Git scope is 318 tracked + 96 untracked paths; no staging or history changes occurred. This addendum supersedes earlier statements in this report that the current audit was only at the prior snapshot; it does not certify full file or diff review.

## Batch 79 current verification correction — 2026-10-13

The current client lint command `npm run lint` exits 1 with 130 errors and 11 warnings across 30 files. Counts: 88 `@typescript-eslint/no-explicit-any`, 42 `react-refresh/only-export-components`, and 11 `react-hooks/incompatible-library` warnings. Corrected Git path normalization shows all 141 findings occur in tracked files that are not modified in the current worktree diff; none is attached to the current modified hunks. `no-explicit-any` is type-safety debt, Fast Refresh findings are development module-boundary issues, and the compiler warnings indicate memoization skips rather than hook-order violations. No runtime bug is proven by lint alone.

Current path inventory is 415 (318 tracked + 97 untracked), 114 modified tracked, 0 staged. The inventory contains all Git paths. The audit remains partial and NO-GO; no DB-backed HTTP, PostgreSQL, browser, GitHub Actions, or deployment-protection verification was run in this batch.

Rate-limit correction: public visitor directory routes at `server/routers/visitorRoutes.js:38-39` do pass through the shared global IP limiter at `server/app.js:44-52` (100 requests per 15 minutes). They have no dedicated route limiter. The prior wording “unbounded” is inaccurate; residual risk is the coarse shared cap and the `trust proxy`/client-IP deployment assumptions.
## Batch 82 — Analytics and reports workflow trace — 2026-10-13

Source-only cross-trace found missing analytics parameter validation/timezone consistency, NaN KPI percentages for zero-visit organizations, unbounded report date/row ranges, CSV formula interpretation risk, unbounded PDF photo-fetch concurrency/body buffering, and query-derived download filename construction needing validation. Tenant scoping, admin/user authorization, and report plan gating are present. The PDF path prefixes `BACKEND_URL`, so the prior possible SSRF statement is not established by visitor-controlled photo paths in the inspected implementation; resource exhaustion remains the supported finding. See Batch 82 for exact references. No tests, database, network fetch, or file export was run; audit remains partial/NO-GO.
## Batch 89 — Current status correction — 2026-10-13

The report sections above are earlier snapshots. Later source-review batches superseded the stale E2E undefined-variable, public host-contact disclosure, and public Google Calendar status-enumeration findings; public host response minimization and Socket.IO handshake session-version checks/local disconnects are present. These are source-level verifications only: real HTTP/browser/database execution, Socket.IO multi-instance revocation, and GitHub account protection settings remain unverified. Current repository review remains partial and **NO-GO**. See `FILE_REVIEW_PROGRESS.md` Batches 79–89 and `MASTER_AUDIT_REPORT.md` for current coverage and findings. Batch 89 made no application code changes and ran no tests.

## Batch 90 — Subscription API data minimization — 2026-10-13

The subscription page consumes plan/usage data from a tenant-scoped endpoint, but the endpoint also serializes the primary organization admin's name, email and phone to both admin and ordinary `user` roles. This is source-confirmed same-tenant overexposure, not cross-tenant access. No code or runtime tests changed; follow-up can use a minimal user-role response while preserving the admin settings contract. See Batch 90 in `FILE_REVIEW_PROGRESS.md`. Audit remains partial and **NO-GO**.
