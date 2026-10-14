# VisitMI P1 Remediation Results

Review date: 2026-10-13
Repository: `J:/Iravya/Visitor-Management-System`
Baseline: branch `codex/phase-1-7-ci-execution`, HEAD `45ad9ae7a73480b163847f1247ba2c10c3e8884c`
Release recommendation: **NO-GO**

This report covers the confirmed P1 items and targeted source review only. It does not certify the full codebase: 399 paths were inventoried in the earlier snapshot, 113 tracked diffs and many untracked sources remain incompletely reviewed. Production, existing local databases, Git history, and visitor-photo contents were not accessed or changed.

## Fixes and evidence

### P1-1 — Undefined E2E `calls`

**Root cause:** The approval-token browser test used the `calls` array without receiving it from `installApiMocks`.

**Fix:** `client/e2e/critical-journeys.spec.ts` now destructures both `calls` and `externalRequests`. The assertion still verifies the expected approval POST.

**Evidence:** `npm run build` in `client/` passed: TypeScript `tsc -b` and Vite production build both completed. Targeted ESLint passed. The focused Playwright test did not complete: local web-server startup stalled, and the run was interrupted. Playwright browser inventory separately failed because `ms-playwright/.links` is missing. No browser pass is claimed.

**Compatibility/risk:** No application API or runtime behavior changed. Browser-level behavior still needs CI/Chromium execution.

### P1-2 — Public employee contact disclosure

**Root cause:** The unauthenticated department employee lookup selected employee email and phone.

**Fix:** `server/services/visitorService.js` now returns only the existing employee `id`, display names, position, and department. Both the employee and department joins remain constrained to the organization selected by the public organization slug. `client/src/lib/features/visitor-check-in/visitorApi.ts` reflects the minimized public type. The original `id` is preserved for selection compatibility. Added a PostgreSQL-backed test for minimized keys and cross-organization department access in `server/tests/visitorTenant.integration.test.js`; added a runnable source-policy regression in `server/tests/publicLookupMinimization.test.js`.

**Evidence:** Source-policy test passed as part of the 22-test database-independent suite. The PostgreSQL-backed service test was not run because no PostgreSQL 18.1 CLI/container is available. No existing database was contacted.

**API compatibility/risk:** The public `email` and `phone` response fields are intentionally removed. Host display and employee-ID selection fields remain. The current public preschedule page uses its existing email OTP workflow; the public employee lookup is retained for other host-selection clients. Any consumer that used contact fields must migrate to an authorized server workflow.

### P1-3 — Socket.IO sessions outlive revocation

**Root cause:** Socket handshake verified JWT/account state but did not compare JWT `sessionVersion` with the live database `session_version`; existing sockets were not removed from rooms when version increments occurred.

**Fix:**

- `server/sockets/socketAuth.js` centralizes cookie JWT, account, organization/plan, and current-session validation.
- `server/config/socket.js` selects `session_version`, applies the middleware, and registers accepted sockets.
- `server/sockets/sessionRegistry.js` tracks local sockets per user and disconnects all of them after revocation.
- `server/contollers/authController.js` disconnects after logout, explicit session revocation, password change, password reset, MFA enable, and MFA disable.
- `server/contollers/org_superAdmin.controller.js` disconnects after user deletion and organization-admin deactivation.
- `server/contollers/superAdminController.js` disconnects after platform-admin deactivation/deletion.
- `server/tests/socketSessionRevocation.test.js` uses the real Socket.IO server/client and shared auth middleware with synthetic JWTs. It verifies stale handshake rejection, two live sockets disconnected for one user, and source wiring for security mutation handlers.

**Evidence:** `node --test tests/socketSessionRevocation.test.js` passed, 2 tests, 0 failures. The test bound an ephemeral loopback port and used only synthetic identities.

**Compatibility/database impact:** Migration 009 must have added `Users.session_version` before this backend starts; otherwise the socket handshake query fails. The in-memory registry covers this single Node process. If the service is scaled to multiple backend instances, a Socket.IO shared adapter or cross-instance revocation signal is required. The real test uses an injected synthetic user lookup, not PostgreSQL-backed HTTP mutation handlers; those integration tests remain blocked.

### P1-4 — Tracked visitor photos and future artifact exposure

**Investigation:** A metadata-only pass found 26 tracked `.jpg` files in the visitor-photo runtime directory, 518,073 bytes total. File metadata timestamps span 2026-07-28 through 2026-10-06 UTC. No filenames, image bytes, thumbnails, hashes, or personal contents were displayed or exported.

**Mitigation:** The root `.gitignore` already ignores `server/uploads`; `git check-ignore server/uploads/visitor_photos/future-runtime-upload.jpg` confirmed that a new runtime path is ignored. `server/.dockerignore` now excludes `uploads/`, nested uploads, and data upload paths from future Docker build contexts.

**Status/risk:** Existing tracked files remain tracked and were neither deleted nor untracked; old commits and previously built image layers are unaffected. Their synthetic/real status remains unknown. Data-owner classification and any removal/history incident response require separate approval. This remains a release blocker.

### P1-5 — Public Google Calendar state disclosure

**Root cause:** The anonymous status route accepted an email and distinguished an active host from a missing host, while exposing the connected-calendar boolean. Public prescheduling called this while the visitor typed.

**Fix:** `server/contollers/employeeController.js` no longer reads the email or calls the database status query and returns the same response for any host email: `google_calendar_connected: null` (unknown/not disclosed). `client/src/pages/employee/PreSchedule.tsx` no longer calls the public status API or displays account-existence/OAuth-state messages. A syntactically valid email can proceed; the existing OTP-send and scheduling endpoints remain authoritative for organization membership and deliver email verification.

**Evidence:** `publicLookupMinimization.test.js` verifies the source response and that prescheduling no longer calls the status query; it passed in the 22-test subset. No live endpoint was called.

**Compatibility/risk:** Response shape is preserved, but `google_calendar_connected` is now nullable and callers must treat `null` as unknown. This avoids reporting a false “disconnected” state. Google Calendar event creation in the existing backend scheduling flow was not changed. The OTP endpoint may still distinguish an invalid host through its own response; this remediation is scoped to the status endpoint.

## Exact files modified for this remediation

- `client/e2e/critical-journeys.spec.ts`
- `client/src/lib/features/visitor-check-in/visitorApi.ts`
- `client/src/pages/employee/PreSchedule.tsx`
- `server/.dockerignore`
- `server/config/socket.js`
- `server/contollers/authController.js`
- `server/contollers/employeeController.js`
- `server/contollers/org_superAdmin.controller.js`
- `server/contollers/superAdminController.js`
- `server/services/visitorService.js`
- `server/sockets/sessionRegistry.js` (new)
- `server/sockets/socketAuth.js` (new)
- `server/tests/publicLookupMinimization.test.js` (new)
- `server/tests/socketSessionRevocation.test.js` (new)
- `server/tests/visitorTenant.integration.test.js`
- `docs/audit/CODEBASE_AUDIT_INVENTORY.md`
- `docs/audit/ALL_CODE_CHANGES_REVIEW.md`
- `docs/audit/FRONTEND_AUDIT.md`
- `docs/audit/BACKEND_AUDIT.md`
- `docs/audit/SECURITY_AUDIT.md`
- `docs/audit/TEST_COVERAGE_AUDIT.md`
- `docs/audit/MASTER_AUDIT_REPORT.md`
- `docs/audit/P1_REMEDIATION_RESULTS.md` (new)

These paths already had unrelated worktree changes in several cases. Only the targeted changes described here were made; existing edits were preserved. No package manifests changed. Nothing was staged or committed.

## Commands actually executed

From `client/`:

```text
npm run build
npx eslint e2e/critical-journeys.spec.ts src/pages/employee/PreSchedule.tsx src/lib/features/visitor-check-in/visitorApi.ts
npx playwright test e2e/critical-journeys.spec.ts --grep "appointment approval confirmation submits its one-time token"
npx playwright install --list
```

Build and targeted lint passed. The Playwright test was interrupted after web-server startup stalled; browser inventory exited 1 with missing `ms-playwright/.links`.

From `server/`:

```text
node --test tests/csrfProtection.test.js tests/cryptoSecrets.test.js tests/imageSignature.test.js tests/migrationParity.test.js tests/mailer.test.js tests/passwordValidation.test.js tests/safeLogger.test.js tests/teamRules.test.js tests/publicLookupMinimization.test.js
node --test tests/socketSessionRevocation.test.js
```

Results: **22 passed, 0 failed, 0 skipped** for the database-independent set; **2 passed, 0 failed** for the real synthetic Socket.IO loopback test. The DB-backed visitor test was not included in execution.

Additional checks:

```text
npm run lint -- --no-warn-ignored        # client-wide; failed: 130 errors, 11 warnings
git diff --check                         # passed; line-ending notices only
node --check contollers/employeeController.js; node --check config/socket.js; node --check sockets/socketAuth.js; node --check sockets/sessionRegistry.js; node --check contollers/authController.js; node --check contollers/org_superAdmin.controller.js; node --check contollers/superAdminController.js; node --check services/visitorService.js; node --check tests/socketSessionRevocation.test.js; node --check tests/publicLookupMinimization.test.js
git check-ignore server/uploads/visitor_photos/future-runtime-upload.jpg
```

The syntax command passed for all 10 listed files.

Photo metadata was collected without emitting paths or opening contents:

```powershell
$tracked = @(git ls-files 'server/uploads/visitor_photos/*')
$items = @($tracked | ForEach-Object { Get-Item -LiteralPath $_ -ErrorAction SilentlyContinue })
[pscustomobject]@{
  TrackedCount = $tracked.Count
  ExistingCount = $items.Count
  TotalBytes = ($items | Measure-Object -Property Length -Sum).Sum
  Extensions = (($items | Group-Object Extension | ForEach-Object { "$($_.Name):$($_.Count)" }) -join ', ')
  EarliestWriteUtc = ($items | Measure-Object -Property LastWriteTimeUtc -Minimum).Minimum
  LatestWriteUtc = ($items | Measure-Object -Property LastWriteTimeUtc -Maximum).Maximum
} | ConvertTo-Json -Compress
```

`psql`, Docker, Podman, and GitHub CLI were unavailable. No PostgreSQL connection was made. No PostgreSQL 16 check was run. The complete backend suite, real HTTP/DB tests, and browser journey were not verified.

## Audit coverage and remaining findings

- The seven requested audit reports were updated with this remediation evidence.
- The P1-related code paths and new test files were inspected. Their surrounding files contain substantial earlier edits; this was not a complete diff review of those files.
- The audit inventory snapshot still has 399 paths, 113 modified tracked paths, and 81 untracked non-ignored paths. The current worktree status count was 176, with zero staged paths; unrelated changes remain intact.
- Every remaining inventory-only file, the full modified-file diff set, and other untracked source remain to be reviewed. No file is marked fully reviewed by this phase.
- Full client lint has existing/other violations; this task did not mass-refactor them.
- The photo artifacts' privacy classification is unresolved and is a release blocker.
- PostgreSQL 18.1-backed cross-tenant tests and real HTTP endpoint integration are blocked by missing local PostgreSQL tooling.
- Browser tests are blocked by missing Playwright browser installation/metadata.
- GitHub Environment protections and Actions execution were not checked; no GitHub account access was available.

## Production recommendation

**NO-GO.** Source fixes address the confirmed code findings, but the tracked photo data is unclassified, DB-backed tenant tests and browser journeys are unverified, full lint fails, GitHub protection settings are unknown, and the requested full file-by-file audit remains incomplete. No production or existing local database was modified, and no stage/commit/push/merge/deployment was performed.

## Complete codebase review continuation — 2026-10-13

Current source audit remains PARTIAL / NO-GO. Refreshed client ESLint reports 130 errors and 11 warnings in 30 files (88 `no-explicit-any`, 42 `react-refresh/only-export-components`, 11 `react-hooks/incompatible-library`). `npm run build` passed. A selected database-independent Node test batch reported 23 pass / 1 loopback WebSocket failure under the restricted sandbox; the isolated Socket.IO test passed 2/2 when loopback networking was permitted. PostgreSQL, HTTP+DB integration, Playwright, GitHub Actions, and production protection settings were not verified in this pass.

New targeted P2 finding: public directory routes `server/routers/visitorRoutes.js:38-39` are not mounted behind a lookup rate limiter in `server/app.js`; response fields are minimized and SQL is organization-scoped, but public host enumeration remains unbounded. Socket session disconnect uses a process-local registry and requires shared revocation if backend instances are added. Twenty-six tracked visitor-photo artifacts remain unclassified; contents were not inspected. Current Git scope is 318 tracked + 96 untracked paths; no staging or history changes occurred. This addendum supersedes earlier statements in this report that the current audit was only at the prior snapshot; it does not certify full file or diff review.
