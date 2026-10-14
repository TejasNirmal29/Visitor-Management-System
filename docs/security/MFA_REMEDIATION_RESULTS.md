# MFA Remediation Results

**Decision: NO-GO for production security sign-off.** The P0 email-code login bypass is closed in source and route-level regression tests pass. Database-backed lifecycle behavior has not been executed because this workstation has no PostgreSQL client/service, Docker, or Podman, and local database connections are denied by the execution environment. No production systems were accessed or changed.

## Findings and remediation

| Finding | Root cause | Remediation |
|---|---|---|
| Email OTP could create a session without password proof and could bypass TOTP | Public send/verify handlers accepted email and OTP without a password-authenticated challenge | Email-code login now requires a short-lived, purpose- and email-bound JWT issued only after password verification. TOTP-enabled accounts take the TOTP branch and are rejected by email-code handlers. OTP verification checks account, organization, subscription and session version before consuming a `email_login` OTP. |
| Public auth endpoints exposed account/auth-method state | `ask-auth-ways` returned user flags and password-reset responses differed for missing accounts | `ask-auth-ways` now gives a generic response; password-reset code requests do not return account-specific data; missing account/code verification uses generic recovery errors. The recovery UI no longer queries or displays authentication methods. |
| MFA enrollment did not require recent reauthentication or had no separate pending state | Setup wrote to the active encrypted-secret field and required only an existing session | Added a password reauthentication endpoint issuing a five-minute, session-version-bound setup proof. Setup requires that proof, stores the encrypted secret separately as pending, expires enrollment after ten minutes, and uses `Cache-Control: no-store`. Valid TOTP confirmation atomically promotes pending secret to active MFA; cancellation clears pending state. |
| Platform Super Admin could see MFA setup but was rejected by organization plan middleware | MFA routes always required an organization subscription | Super Admin is allowed by the MFA-specific gate. Organization users still require an active organization, plan and `mfa_security` feature. The client now mirrors that gate. |
| Password reset, password change, logout and MFA/security changes did not invalidate existing JWTs | Sessions were stateless and lacked a server-checked revocation value | Added additive `Users.session_version`; JWTs carry it and authenticated middleware compares it with the current database value. Password reset/change, logout, MFA enable/disable, account deactivation, and explicit session revocation increment it. Current sessions are reissued after password change, MFA enable/disable, and explicit revocation so the initiating user is not locked out. Explicit revocation requires the password and, when MFA is enabled, a current TOTP. |
| MFA recovery screen used a literal `demo-login-token` and exposed email OTP as another sign-in method | Forgot-password UX mixed password reset with login verification | Removed those paths. Email OTP on that screen can only verify and reset a password; it never creates an authenticated session or disables MFA. The reset updates `session_version`, invalidating old sessions. |
| MFA transitions lacked security audit events and UI errors were swallowed | MFA settings catches discarded server failures | Added secret-free audit events for successful MFA setup start/confirmation/cancel/disable, reauthentication, authenticator login, password reset and session revocation. MFA settings now shows accessible, actionable errors. No OTP, password or secret is written to these audit records. |

## Secure lost-authenticator recovery design

There is no email-only MFA disable or self-service recovery bypass. The current supported action requires both the account password and a live authenticator code. For a lost authenticator, the safe operational process is: verify identity using independent evidence and the organization’s authorized administrator; require two-person approval for platform accounts; notify the account’s previously verified channels; apply a documented waiting period; record an immutable, secret-free audit event; then revoke all sessions and require fresh MFA enrollment. Recovery codes are not implemented. A recovery-code feature should store only hashes, redeem atomically once, rate-limit attempts, invalidate the full set on regeneration, notify the account and produce immutable audit events. Until a staffed, approved recovery procedure exists, loss of the authenticator remains a support/security operations blocker.

## Files changed for this remediation

- `server/contollers/authController.js`
- `server/routers/authRoutes.js`
- `server/services/auth.service.js`
- `server/services/emailOtp.service.js`
- `server/services/token.service.js`
- `server/middlewares/authmiddleware.js`
- `server/utils/emailLoginChallenge.js`
- `server/scripts/backfillEncryptedSecrets.js`
- `server/db/migrations/009_mfa_session_hardening.sql`
- `server/db/init/visitmi.sql`
- `server/db/init/visitmi_migration.sql`
- `server/db/init.js`
- `.github/workflows/deploy.yml`
- `server/tests/emailLoginChallenge.routes.test.js`
- `server/tests/emailOtp.integration.test.js`
- `server/tests/passwordChange.integration.test.js`
- `server/tests/securityMigration.integration.test.js`
- `server/tests/migrationParity.test.js`
- `client/src/lib/features/auth/authApi.ts`
- `client/src/pages/Auth.tsx`
- `client/src/pages/ForgetPassword.tsx`
- `client/src/pages/settings/AuthenticatorSettings.tsx`

## Database and deployment compatibility

Migration `009_mfa_session_hardening.sql` is additive and idempotent. It adds pending encrypted-secret fields and a non-null `session_version` defaulting to zero. Existing inactive encrypted authenticator secrets are retained as expired pending values; active authenticator ciphertext is retained for enabled accounts. The legacy-secret backfill now stores secrets for disabled MFA accounts as expired pending ciphertext and leaves enabled accounts in the active encrypted field. Fresh schema, schema-only initialization and deployment migration ordering include migration 009 before application rollout and before concurrent-index migration 002.

The new backend expects migration 009 before requests use MFA enrollment or session-version checks. Older backend images do not enforce `session_version`; a rollback to them would accept JWTs invalidated by the new backend and is not a safe security rollback. If a release fails after migration, use a forward backend fix or an explicitly approved database recovery operation; do not assume automatic schema rollback.

The migration and backfill were not run against any real database during this work. The backfill can rewrite legacy TOTP/OAuth values and therefore must be rehearsed with synthetic data and verified encryption keys before an authorized release.

## Verification actually executed

- `node --check` on the changed authentication controller, auth service, OTP service, auth routes, secret backfill script, and changed integration test files: **PASS**.
- `node --test tests/emailLoginChallenge.routes.test.js tests/migrationParity.test.js tests/csrfProtection.test.js tests/passwordValidation.test.js`: **PASS, 7 tests, 0 failures**. This includes real Express-router handler tests for missing, forged, wrong-purpose and email-mismatched login challenges; CSRF middleware tests; migration-order assertions; and password policy validation. Route tests deliberately exercise rejection paths before database access; they do not prove successful login against PostgreSQL.
- `npm run build` in `client`: **PASS** (`tsc -b` and Vite production build). Vite emitted the existing large-chunk warning for the face-api bundle.
- `npx eslint src/pages/ForgetPassword.tsx src/pages/settings/AuthenticatorSettings.tsx src/lib/features/auth/authApi.ts`: **PASS, no findings**.
- `node --test tests/emailOtp.integration.test.js tests/passwordChange.integration.test.js`: **BLOCKED**. Test setup could not connect to its disposable local PostgreSQL database (`EACCES`); no test assertions ran. The integration tests refuse non-local database hosts.
- Environment inspection: `psql`, `pg_isready`, Docker and Podman are unavailable; `127.0.0.1:5432` is not reachable. PostgreSQL 16 verification is therefore **BLOCKED**. No GitHub Actions run was triggered, so no CI result is claimed.
- Playwright/browser MFA journeys and accessibility checks: **NOT RUN**. No authenticated browser/backend/PostgreSQL test environment was available.

## Remaining risks and release blockers

1. Execute the migration, OTP concurrency, enrollment expiration/promotion/cancel, session revocation, reset and restricted-role integration suites against isolated PostgreSQL 16. The tests are configured, but currently unexecuted.
2. Add/run route-level successful password→email OTP and password→TOTP flows with synthetic accounts, including organization inactive/plan inactive, stale session, replay and concurrent requests. Current route tests prove bypass rejection paths only.
3. Validate the deployment migration order, permissions, runtime image and encrypted-secret backfill in the authorized CI environment. GitHub workflow configuration was updated but not executed here.
4. Approve and operationalize lost-authenticator recovery; there are no hashed recovery codes or self-service process.
5. The session-version migration invalidates sessions only after new code is deployed. A rollback to an old backend weakens revocation enforcement; use forward recovery.
6. Existing `EmailOtp` uniqueness is still one active row per email/organization across purposes. Purpose checks prevent exchanging a reset code for a login code, but issuing one purpose can invalidate the other purpose’s outstanding code. This is an availability limitation, not a purpose bypass.
7. Rate limits remain in-memory and replica-local. Multi-instance abuse resistance has not been verified.

**Release recommendation: NO-GO.** Source-level P0 bypass fixes and non-database regressions pass. PostgreSQL 16 integration, success-path route tests, browser testing, recovery operations, and CI execution evidence remain outstanding. No commit, push, merge, deployment, production database access, or production configuration change was performed.
