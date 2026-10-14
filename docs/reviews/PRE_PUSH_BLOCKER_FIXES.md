# Pre-Push Blocker Fixes

**Recommendation: NO-GO for production release.** The targeted fixes and local backend verification are complete. PostgreSQL 16.15 and real browser execution have not been demonstrated in this environment, and GitHub Actions has not been run for this changeset.

## Fixes completed

### TOTP login challenges

- Replaced the signed, reusable TOTP login JWT with a 32-byte cryptographically random opaque challenge ID. Only its SHA-256 digest is stored.
- Bound the stored challenge to its user, `totp_login` purpose, current `session_version`, and a five-minute expiry.
- Verify the TOTP and consume the challenge in the existing locked TOTP transaction. The conditional database update allows only one concurrent request to consume a challenge; existing attempt limits and time-step replay protection remain active.
- The authentication cookie is created only after the challenge and TOTP verification return successfully. Legacy JWT-shaped values are rejected by the login verification route.
- Added additive migration 010 for challenge storage and the runtime-role grants.

### Migration 008 index drift

- The migration now checks that the named object is an ordinary index on `public."Users"`, is unique, has exactly the expected key columns and predicate, and is valid, ready, and live.
- A valid mismatched index is preserved and causes an explicit migration failure. An unattached invalid index left by an interrupted concurrent build may be removed and recreated. An invalid index attached to a constraint fails for manual reconciliation.
- The initial rerun test exposed a normalization bug: the expected predicate retained parentheses that had been stripped from the catalog predicate. Both sides now use the same normalized form.
- The integration test exercises a fresh/repeated run, valid drift preservation, and recovery from an invalid index left by a failed concurrent unique-index build.

### Migration 009/010 CI checks

- Verification targets the `postgres:16.15` service and checks the server major version.
- CI runs initialization twice and checks the full expected 11-entry migration ledger, including 009 and 010; the `session_version`, pending MFA secret/expiry, and challenge columns; and the validity of the staff-phone and challenge-expiry indexes.
- CI connects as the restricted runtime role and checks challenge-table access while retaining the existing denials for audit mutation and schema changes.
- Follow-up on the reported `u.session_version does not exist` error found that migration 009 added the column but did not record `009-mfa-session-hardening-v1`. Added the idempotent ledger insert and a regression assertion. Applied migrations 009 and 010 to the verified local `visitmi` database only; `session_version`, the TOTP challenge table, and both ledger entries were verified.

### Test-driven migration/backfill corrections

- Updated disposable PostgreSQL fixtures for `session_version` and the MFA state used by the new code paths.
- Full-suite execution exposed an ambiguous nullable SQL parameter in the encrypted-secret backfill. Explicitly casting that parameter to `text` resolves PostgreSQL error `42P18` without changing the backfill behavior.

## Files changed for this remediation

- `.github/workflows/verify.yml`
- `.github/workflows/deploy.yml`
- `server/contollers/authController.js`
- `server/services/emailOtp.service.js`
- `server/services/totpLoginChallenge.service.js` (new)
- `server/db/init.js`
- `server/db/migrations/008_tenant_staff_phone_uniqueness.sql` (new in worktree)
- `server/db/migrations/009_mfa_session_hardening.sql` (existing worktree migration, now records its ledger ID)
- `server/db/migrations/010_totp_login_challenges.sql` (new)
- `server/scripts/backfillEncryptedSecrets.js`
- `server/tests/emailLoginChallenge.routes.test.js` (new)
- `server/tests/emailOtp.integration.test.js`
- `server/tests/migrationParity.test.js`
- `server/tests/securityMigration.integration.test.js`
- `server/tests/teamManagement.integration.test.js`
- `server/tests/visitorTenant.integration.test.js`

Migration 009 and the broader authentication, UI, teams/vehicles, settings, and QA changes were already present in the worktree; they were preserved. No frontend source was changed as part of this remediation.

## Verification executed

| Type | Command / evidence | Result |
|---|---|---|
| Backend full suite, including unit, Express route, and disposable-PostgreSQL integration tests | `server: npm test` | **PASS — 54 passed, 0 failed, 0 skipped**. Includes TOTP first/replay/concurrent/expiry/session-version checks, route rejection of legacy TOTP tokens, migration 008 drift and interrupted-index tests, migration reruns, and encrypted-secret backfill. |
| Frontend production build | `client: npm run build` | **PASS** — TypeScript and Vite build completed. Existing large-chunk warning remains. |
| Browser test inventory | `client: npx playwright test --list` | **PASS — discovered 22 tests**; this is discovery only. |
| Browser execution | `client: npm run test:e2e` | **BLOCKED** — the Playwright Chromium executable is missing. The run produced no test results and was stopped; no browser pass is claimed. |
| JavaScript syntax and whitespace checks | `node --check` on changed server JS; `git diff --check` | **PASS**. |
| PostgreSQL 16.15 / GitHub Actions | Not run | **BLOCKED** — local integration suite passed against the disposable local PostgreSQL service, but its server version could not be read back. CI configuration points to 16.15; there is no Actions run evidence for this worktree. |

The database integration tests use disposable databases and synthetic records, and explicitly refuse non-local hosts. No production database or infrastructure was accessed. The test database version is not reported as PostgreSQL 16.

## Remaining blockers and compatibility

- Run the verification workflow on a PR and retain its PostgreSQL 16.15 job output before claiming 16.15 migration compatibility.
- Install/use Chromium in an isolated environment and run all 22 mocked Playwright cases. Those mocked API tests do not establish full browser-to-Express-to-PostgreSQL coverage.
- Migration 008 intentionally fails on duplicate staff phone groups or valid index drift. Reconcile those conditions explicitly before a production migration; the migration will not repair a valid mismatched index or alter staff data automatically.
- Migration 010 is additive, but must be applied before deploying code that uses the challenge service. It grants the existing `visitmi_app` role challenge-table CRUD. Confirm that role exists and that the deployed runtime login inherits it.
- Old backend versions cannot verify the new opaque challenge value as a JWT. Do not roll back the backend after issuing new TOTP challenges without first expiring outstanding challenges or deploying a compatible forward fix. No schema rollback is proposed.
- GitHub Environment protections and production approval settings were not checked or changed.

## Recommended changeset boundaries

1. **CI and migrations:** verify workflow, deploy migration ordering, migration 008/010, database initializer, migration parity and integration coverage.
2. **Authentication/MFA:** TOTP challenge service, controller and shared TOTP verification transaction, route/integration tests. Keep migration 010 in the same release unit.
3. **Frontend/UI/UX:** existing UI, typography, navigation and Playwright changes; separate from this server blocker fix.
4. **Teams and vehicles:** existing validation, authorization and vehicle changes; separate from this blocker fix.
5. **Settings and QA:** existing settings/password changes and reports; separate from this blocker fix.

## Worktree and release handling

Current branch: `codex/phase-1-7-ci-execution`. HEAD: `45ad9ae7a73480b163847f1247ba2c10c3e8884c`. No files are staged. The worktree contains changes across all five areas above, plus existing audit documents; keep those unrelated edits out of the blocker changeset. No commit, push, merge, deployment, or production operation was performed.

**Final decision: NO-GO** until PostgreSQL 16.15 CI and browser execution evidence are available and migration 008 preflight conditions are confirmed for the target database.
