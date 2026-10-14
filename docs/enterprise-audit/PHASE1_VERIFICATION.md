# Phase 1 — security and migration verification

**Date:** 2026-10-10
**Repository revision at start:** `c8a73959243371fff27f6fe1c747759dd8df672a`
**Scope:** local repository and disposable loopback PostgreSQL tests only. No production, live infrastructure, credentials, external account, or SQL dump row contents were accessed. Later performance/operations phases were not started.

## Worktree preservation

Pre-existing user work at start and end remains present and unchanged:

- Modified: `client/src/pages/settings/GoogleCalendarSettings.tsx`, `client/src/pages/settings/Settings.tsx`, `server/app.js` (pre-existing Google OAuth work was preserved while CSRF middleware was added).
- Untracked: `visitor-id-review-p1.png` and the existing `docs/enterprise-audit/` reports.
- No database dump rows or ignored environment-file contents were opened. Build output remains ignored.

## Findings reproduced and addressed

### 1. Migration parity

- **Verified before change:** `.github/workflows/deploy.yml` ran migration 005; `server/db/init.js` omitted it. Local initialization could therefore finish without validating appointment constraints.
- **Change:** init now applies 005 and new 006/007 migrations in the same transactional order as deployment, then applies concurrent indexes 002 outside the transaction. Migration parity has a regression test.
- **Database additions:** migration 006 creates a one-time appointment approval token table. Migration 007 adds same-tenant composite employee/user, employee/department and appointment/visitor constraints. Constraints are added `NOT VALID` to preserve legacy rows and are validated when existing data is clean; mismatches are left unchanged and reported as notices.
- **Risk:** migration 005 still intentionally fails if historical appointment data violates its required constraints. Migration 007 may leave a relationship constraint `NOT VALID` when legacy tenant mismatches exist. Preflight violation counts and catalog validation are still required before a production release. No production data was read or changed.

### 2. Appointment approval authorization

- **Verified before change:** public approve/reject POST accepted appointment ID plus caller-supplied organization slug. The slug was not proof of authorization; a recipient or anyone with an appointment ID could forge a decision request.
- **Change:** check-in email links now carry a 256-bit random token. Only its SHA-256 hash is stored. Each token is bound to one appointment, organization and decision, expires after 48 hours, and is atomically consumed in the same transaction as the appointment update. GET renders a confirmation form and does not mutate state. Referrer and cache headers are set on that page.
- **Compatibility:** previously issued approval links without a token no longer authorize a decision. New approval emails work with the new backend and migration 006. Authenticated receptionist decision endpoints are unchanged.
- **Residual risk:** the raw token is a query parameter in the email URL and could appear in proxy access logs. Its short expiry and one-time use limit exposure, but logging policy/redaction or a fragment-based frontend landing flow should be considered before enterprise launch. Audit/email delivery occurs after the decision transaction; an audit or SMTP failure can leave a completed decision while the response reports a failure. A durable notification outbox is deferred.

### 3. CSRF defenses

- **Verified before change:** cookie-authenticated unsafe API methods had no Origin validation.
- **Change:** a global middleware now checks unsafe methods against configured trusted origins, rejects `Sec-Fetch-Site: cross-site`, and rejects origin-less mutations when the VisitMI auth cookie is present. It runs after cookie parsing. Public browser mutations also reject an untrusted Origin; origin-less non-cookie API clients remain supported.
- **Compatibility:** browser API calls from configured origins continue to work; additional frontend origins must be listed in `ALLOWED_ORIGINS`/the existing origin configuration. Verify production origin values before deployment.

### 4. Public employee data exposure

- **Verified before change:** unauthenticated `/api/v1/admin/employee` search returned phone numbers and was not needed by the public preschedule screen; authenticated organization portal forms use it.
- **Change:** route now requires an authenticated `admin` or `user`, and controller checks the requested organization slug against the authenticated user’s tenant. Search length is bounded to 2–80 characters. Search response no longer includes staff phone; employee email remains because the organization portal uses it to route host verification/invitations. Client result typing/display was updated.
- **Compatibility:** unauthenticated consumers of this endpoint will receive 401; this is an intentional security correction. The existing organization portal uses cookie credentials and continues to receive the host email/name data it needs.

## Files changed in Phase 1

- `.github/workflows/deploy.yml`
- `client/src/components/EmployeeSearchSelect.tsx`
- `client/src/lib/features/employee/employeeApi.ts`
- `server/app.js`
- `server/contollers/employeeController.js`
- `server/contollers/org_superAdmin.controller.js`
- `server/db/init.js`
- `server/db/migrations/006_appointment_approval_tokens.sql` (new)
- `server/db/migrations/007_tenant_relationship_constraints.sql` (new)
- `server/middlewares/csrfProtection.js` (new)
- `server/routers/org_superAdminRoutes.js`
- `server/services/appointmentApproval.service.js` (new)
- `server/services/org_superAdmin.service.js`
- `server/services/visitorService.js`
- `server/tests/csrfProtection.test.js` (new)
- `server/tests/migrationParity.test.js` (new)
- `server/tests/securityMigration.integration.test.js`
- `server/tests/visitorTenant.integration.test.js`
- `docs/enterprise-audit/PHASE1_VERIFICATION.md` (this report)

The original eleven audit reports were not rewritten. `server/app.js` and the two Google settings files already had unrelated user modifications; those changes remain intact.

## Actual verification results

| Command/check | Result |
|---|---|
| Full `server` `npm test` | **PASS — 29 tests, 0 failed.** PostgreSQL integration tests used generated disposable databases on loopback and dropped them after completion. The server was PostgreSQL **18.1**, not 16. Tests cover existing OTP/crypto/photo/login/checkout behavior, migration reruns and parity, cross-tenant employee/visitor FK rejection, employee lookup minimization, approval expiry/binding/replay/concurrent use, and CSRF decisions. |
| `client` `npm run build` | **PASS.** TypeScript and Vite production build completed. Vite reports a 1.315 MB minified face-api chunk over the 1.2 MB warning threshold; optimization is deferred to a measured frontend phase. |
| `client` `npm run lint` | **FAIL — 197 errors, 14 warnings.** Counts match the previous audit: 149 `no-explicit-any`, 47 `react-refresh/only-export-components`, 1 `react-hooks/set-state-in-effect`, and 14 `react-hooks/incompatible-library` warnings. No lint rules were suppressed. |
| `node --check` on changed backend JS files | **PASS** (no syntax errors reported). |
| `git diff --check` | **PASS** (no whitespace errors). |

The full backend suite initially revealed a failing synthetic fixture (missing appointment-state and visitor-user columns); the fixture was corrected, then the final 29-test run passed. An initial migration-parity assertion also incorrectly expected migration 002’s filename in init.js instead of the imported `applyConcurrentIndexes` runner; it was corrected to check each execution mechanism.

## Remaining risks and deferred work

- This is not production migration rehearsal. The local schema fixture validates the new constraint behavior, not every legacy production schema or historical record.
- PostgreSQL 16 rehearsal remains BLOCKED: this environment has PostgreSQL 18.1; local PostgreSQL 16 binaries, Docker and Podman are unavailable. PostgreSQL 18 results are not represented as PG16 compatibility evidence. Run these migrations/tests on PostgreSQL 16 before release.
- Existing emails sent before deployment contain no new approval capability. Recipients must request a fresh approval email if the old link is rejected.
- Database constraints are additive, but old code may not issue secure token links. Do not treat a code rollback as safe for the public approval route; the older route can reintroduce the authorization flaw. Follow the repository’s forward-recovery procedure and deploy a corrected compatible image.
- Root `visitmi.sql` remains tracked. Its contents/provenance were deliberately not inspected; classify it separately before any release packaging decision.
- GitHub Environment approvals, production `ALLOWED_ORIGINS`, production schema violations, backup restore, off-host backup, deployment readiness, SMTP retry, operational alerting and SLOs remain unverified or deferred.
- The user’s 1,000-user/10,000-visitor capacity goal has **not** been tested. No load stages or capacity figures are claimed.

## Phase 1 disposition

The identified source-level fixes are implemented and local tests/build pass, but release readiness remains **NO-GO pending production-schema-safe rehearsal, data-violation preflight, deployment-origin verification, backup/restore evidence, and review of this phase**. No production deployment or operation was performed. Stop here until Phase 1 is reviewed.
