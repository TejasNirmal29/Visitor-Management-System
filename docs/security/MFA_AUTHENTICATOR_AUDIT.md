# VisitMI MFA and Authenticator Security Audit

**Audit type:** Source and schema review only
**Date:** 2026-10-12
**Decision:** **NO-GO for production security sign-off** until the P0 authentication-policy gap is resolved and the listed integration checks are executed.

## Scope and evidence

Reviewed the current worktree implementation in the authentication controllers, services, Express routes and middleware, client login/recovery/settings forms, schema initialization SQL, migrations, crypto utilities, and existing OTP/migration tests. No application code was changed. No production database, production account, email provider, or live MFA credential was used. Tests were not executed in this audit; the evidence below is source/schema evidence, not runtime proof.

The worktree already contains numerous unrelated modified and untracked files. This report was added without staging or altering them.

## 1. Current authentication architecture

| Mechanism | Frontend | API route | Backend path | State/storage |
|---|---|---|---|---|
| Password login | `client/src/pages/Auth.tsx` | `POST /api/v1/auth/signin` | `authController.loginUser` → `loginUserService` | Password hash in `Users`; issues a 30-hour JWT cookie if no configured challenge is required |
| TOTP login | `Auth.tsx` authenticator step | `POST /api/v1/auth/login/verify` | `verifyAuthenticator` → `verifyAuthenticatorOtp` | Five-minute signed `loginToken`; encrypted TOTP secret; accepted time-step stored on `Users` |
| Email-code sign-in | `Auth.tsx`, `OTPVerification` | `POST /api/v1/auth/send-otp`, `POST /api/v1/auth/verify-otp` | `sendOtp`/`verifyOtp` → `issueEmailOtp`/`consumeEmailOtp` | HMAC code hash, purpose, organization, attempts, expiry, cooldown in `EmailOtp` |
| Authenticator enrollment | `AuthenticatorSettings.tsx` | `POST /api/v1/auth/2fa/setup`, `/2fa/enable` | `setupAuthenticatorService`, `verifySetupService` → `verifyAuthenticatorOtp` | Encrypted pending secret is represented by `totp_secret_enc` while `is_2fa_enabled=false` |
| Authenticator disable | `AuthenticatorSettings.tsx` dialog | `POST /api/v1/auth/mfa/disable` | `disableMFAService` → `verifyAuthenticatorOtp` | Requires current password and TOTP; clears enabled flag and both legacy/encrypted secret columns |
| Password reset | `ForgetPassword.tsx` | `POST /api/v1/auth/send-otp`, `POST /api/v1/auth/otp-verify`, `PUT /api/v1/auth/reset-password` | `resetPasswordService` → `consumeEmailOtp` and password update in one transaction | Email OTP purpose `password_reset`; reset does not clear TOTP settings |
| Email OTP setting | `AuthenticatorSettings.tsx` | `PATCH /api/v1/auth/set-authentication-ways/:user_id` | Controller self-ID check → `setAuthenticationWaysService` | `Users.is_otp_authentication_email` |
| Session check/logout | App shell and auth API | `GET /api/v1/auth/me`, `POST /api/v1/auth/signout` | `protect` loads active user; logout clears cookie | Stateless signed cookie; no refresh-token endpoint or server-side session registry found |
| Google OAuth | Calendar settings/integration | `/api/v1/auth/google` and callback | `server/app.js` Google Calendar OAuth handlers | Calendar OAuth only, protected initiation and signed state cookie; not a Google sign-in flow |

Relevant source: `server/routers/authRoutes.js`, `server/contollers/authController.js`, `server/services/auth.service.js`, `server/services/emailOtp.service.js`, `server/middlewares/authmiddleware.js`, `server/app.js`, `client/src/pages/Auth.tsx`, `client/src/pages/ForgetPassword.tsx`, and `client/src/pages/settings/AuthenticatorSettings.tsx`.

## 2. State-transition diagram

```mermaid
stateDiagram-v2
  [*] --> Unauthenticated
  Unauthenticated --> PasswordCheck: POST /signin
  PasswordCheck --> Unauthenticated: invalid credentials / inactive account
  PasswordCheck --> TOTPChallenge: is_2fa_enabled
  PasswordCheck --> EmailCodeChallenge: else if email OTP enabled
  PasswordCheck --> Authenticated: neither challenge enabled
  TOTPChallenge --> Authenticated: valid, unused TOTP + live 5m loginToken
  TOTPChallenge --> TOTPChallenge: invalid code under attempt limit
  TOTPChallenge --> Unauthenticated: expired challenge / lock / inactive account
  EmailCodeChallenge --> Authenticated: valid, unexpired email_login code
  EmailCodeChallenge --> EmailCodeChallenge: invalid code under attempt limit
  EmailCodeChallenge --> Unauthenticated: expired / consumed / locked code
  Authenticated --> PendingEnrollment: authenticated setup endpoint issues QR and secret
  PendingEnrollment --> AuthenticatedMFA: valid TOTP verifies; is_2fa_enabled becomes true
  PendingEnrollment --> PendingEnrollment: invalid TOTP; secret has no expiry
  PendingEnrollment --> Authenticated: UI cancel only; server pending secret remains
  AuthenticatedMFA --> Authenticated: password + valid current TOTP disables and clears secret
  AuthenticatedMFA --> AuthenticatedMFA: password reset via email; MFA flag remains
  Unauthenticated --> PasswordResetCode: request reset code
  PasswordResetCode --> Unauthenticated: verify and atomically consume code while changing password
  Authenticated --> Unauthenticated: logout clears this browser cookie
  Authenticated --> Unauthenticated: cookie expires / user or organization becomes inactive
```

**Important distinction:** the normal password login branch selects TOTP first. The email-code endpoints are independently callable and do not require the password login branch to have issued an email challenge. Therefore this diagram includes an email-code route into an authenticated session from `Unauthenticated`.

## 3. Authenticator enrollment

### Verified behavior

- `setupAuthenticatorService` generates the secret with `authenticator.generateSecret()`, encrypts it using `encryptSecret(secret, userId)`, clears the legacy plaintext column, and only updates accounts where `is_2fa_enabled=false`.
- The setup response contains the QR data URL and manual secret. `getMeService` and the ordinary profile response do not select either TOTP secret column.
- MFA becomes enabled only inside the successful `verifySetupService` callback after a valid TOTP is verified.
- The UI supports QR scan, manual key display/copy, numeric six-digit input and confirmation.
- The `mfa_security` plan feature is checked server-side for organization-backed accounts.

### Findings

1. **P1 — Enrollment has no recent-reauthentication requirement.** A valid 30-hour authenticated cookie is enough to create a new authenticator. A stolen active session can establish an attacker-controlled TOTP factor and enable it. Evidence: setup route uses `protect` and plan gate only; service does not verify password/current factor. Recommended fix: require current password or a recently issued, short-lived reauthentication proof before returning provisioning material; test stale session, wrong password and successful reauth.
2. **P1 — Platform Super Admin enrollment is inconsistent and blocked.** The settings UI explicitly allows `super_admin` (`mfaAllowed`), but `requirePlanFeature` rejects users without an organization, and both setup and enable routes apply it. A platform administrator can see an enabled setup control but receives 403. Recommended fix: define a platform-admin MFA policy and enforce it consistently in UI and API; test all roles.
3. **P2 — Pending enrollment does not expire or have an explicit server cancel operation.** The encrypted secret remains on the user row indefinitely when the UI is abandoned. A repeated setup replaces it. It is not accepted for login while `is_2fa_enabled=false`, but stale state and lifecycle are unclear. Recommended fix: persist pending state with an expiry and transactionally clear it on expiry/cancel; cover repeat and abandoned setup.
4. **P2 — Provisioning response lacks an explicit no-store policy.** The response contains a QR with the TOTP secret and the raw setup key. No cache-control header is set in the controller. Recommended fix: send `Cache-Control: no-store` for setup responses and ensure telemetry/errors never capture response bodies.
5. **P2 — Enrollment/disable UX hides failures.** Setup, enable and disable handlers catch errors and clear local values without presenting actionable API feedback. Users cannot reliably distinguish bad codes, plan denial, expiry or network failure. Recommended fix: show accessible field-level/API errors without echoing secrets.

## 4. Login, challenge, TOTP and email OTP

### TOTP behavior

- Login verifies the password first. If `is_2fa_enabled` is true, it returns `{ requires2FA, loginToken }` and does not set the auth cookie.
- The challenge is a JWT with `purpose: "2fa"` and `userId`, expiring after five minutes. Verification reloads the active user and organization/plan status before issuing the regular cookie.
- `verifyAuthenticatorOtp` locks the user row with `FOR UPDATE`, checks a six-digit authenticator code via the installed `otplib` authenticator, increments failed attempts, locks after five attempts for five minutes, and stores the accepted 30-second step. The stored step prevents reuse across login/setup/disable purposes and concurrent transactions.
- Installed `@otplib/preset-default` options are 30-second steps and zero-window drift tolerance. Standard six-digit authenticator apps are compatible, but users whose clocks are slightly skewed may be rejected. No clock-health monitoring was verified.
- `totp_secret_enc` is preferred and decrypted with account ID as authenticated-encryption context. A legacy plaintext fallback remains in `verifyAuthenticatorOtp`; production encryption completion cannot be inferred from source.

### P0 — Email OTP can bypass password and configured TOTP

`loginUser` prioritizes TOTP when `is_2fa_enabled=true`. However, public `POST /auth/send-otp` accepts an email and can issue an `email_login` code when email OTP is enabled; `POST /auth/verify-otp` only checks that email OTP is enabled, then consumes the code and issues an authenticated session. It does not require proof that the password was correct and does not reject accounts with TOTP enabled. Thus an account with both flags enabled can reach a session with mailbox access alone, bypassing both the password and the TOTP challenge. This is verified from route/controller/service logic; it was not exercised dynamically.

The settings describe these as selectable authentication methods, so the intended policy is ambiguous. The server's password flow treats TOTP as primary, while the email route acts as independent passwordless authentication. **Until the product owner explicitly defines email OTP as an approved passwordless alternative, treat this as a production blocker.** Recommended fix: either (a) bind email OTP to a successful password challenge and then require TOTP when enabled, or (b) explicitly define email OTP as a passwordless login mode, remove the claim that TOTP is mandatory when both are enabled, and require deliberate user/admin policy consent. Add endpoint-level tests proving the chosen invariant.

### Additional login findings

6. **P1 — MFA login challenge JWT is not one-time.** It is stateless and has no challenge record/consumed marker. TOTP replay prevention limits reuse of one code, but a valid challenge can be submitted with later valid codes during its five-minute lifetime to mint multiple sessions. Recommended fix: use a one-time challenge ID with atomic consumption, and test concurrent use and second use.
7. **P1 — Stateless sessions survive password reset and logout cannot revoke a copied cookie.** Auth cookies contain a 30-hour JWT (browser max-age is 24 hours). `protect` checks signature and current account/org activation, but no token version/session record. Password reset updates only the password. Logout clears the current browser cookie, not previously copied tokens. Recommended fix: add a session version or revocable session registry and invalidate sessions on password reset/security changes; test old-token rejection.
8. **P2 — Account/auth-method enumeration.** `POST /ask-auth-ways` returns account ID, email and enabled-method flags and distinguishes missing accounts. `/send-otp` has distinct unknown-account and disabled-method responses; password login also distinguishes unknown email from wrong password. Per-IP limits reduce but do not remove enumeration. Recommended fix: generic responses and avoid returning account IDs or flags before proof of control; test response equivalence.
9. **P2 — OTP uniqueness is email + organization, not purpose.** The database unique key and `issueEmailOtp` conflict target permit one active code per email/organization. Issuing another purpose replaces the old code and resets its attempts after cooldown. Verification is purpose-scoped, so this does not cross-use the code, but concurrent login/reset/visitor flows can invalidate each other. Decide whether this is intended; if independent flows are supported, add purpose to the unique key and migration with collision-safe backfill.
10. **P2 — Rate limiting is process-local.** Express limits are memory-backed per process (global 100/15m; login 10/15m; OTP send 5/15m; OTP verify 10/15m). OTP attempt and resend state is database-backed, but IP-level abuse controls do not coordinate across multiple replicas/restarts. A distributed deployment needs shared rate-limit storage or an explicit single-instance guarantee.

## 5. MFA disable, reset and recovery

- Disabling authenticator MFA requires both the account password and a fresh TOTP. The service operates only on `req.user.id`; there is no organization-admin target-user parameter or admin bypass. This prevents silent cross-user disable.
- Successful disable clears `is_2fa_enabled`, `totp_secret`, and `totp_secret_enc`; the transaction also records the accepted TOTP step. It does not clear any in-flight stateless login challenge, though those challenges will fail TOTP verification once the account flag is false.
- Password reset requires an email OTP scoped to `password_reset`, and code consumption plus password update occurs transactionally. It preserves the TOTP enabled flag and secret, so reset does not directly disable the authenticator.
- No recovery-code implementation was found. No secure lost-device/admin recovery workflow was found. Users who lose both password recovery access and the authenticator can be locked out; support must not be advised to directly flip the database flag without a controlled, audited recovery process.
- MFA enable/disable and authenticator login do not emit explicit audit events in the reviewed controller/service paths. Password/email login and logout have audit calls, but successful TOTP login and sensitive enrollment/disable changes do not. Recommended fix: append immutable audit events within the same transaction as the state transition, excluding OTPs/secrets; test event creation and denial paths.
- Resetting the password does not revoke current JWT sessions (finding 7).

### P1 — Forgot-password authenticator option is not functional

`client/src/pages/ForgetPassword.tsx` exposes an “MFA Verification” recovery option when `is_2fa_enabled` is true, but `handleMFAInitiation` assigns the literal `demo-login-token` and routes it to `POST /auth/login/verify`. The backend correctly rejects it as an invalid/expired JWT. This is a verified UI/API mismatch, not an MFA bypass. Remove the misleading option or implement a dedicated, policy-approved recovery process; do not use an email-only fallback to disable MFA.

## 6. Roles and authorization

| Role | Verified behavior | Assessment |
|---|---|---|
| Platform Super Admin | TOTP login is honored if enabled; UI allows setup, but plan middleware rejects setup/enable without an organization. Email OTP setting can be toggled because its controller only checks plan for organization users. | Inconsistent; see P1 enrollment finding. |
| Organization Admin | Self-service setup/enable is plan-gated; disable requires own password + TOTP. Cannot target another user through these endpoints. Email OTP is plan-gated when turning on. | API self-service boundaries are present. Email-only sign-in behavior remains a policy risk. |
| Receptionist/User/Employee | Same user-row flags and login logic; route plan gate applies to organization accounts, with no distinct role-based MFA policy. | MFA is optional per account; no organization-mandated MFA policy found. |

Backend checks are present; frontend route visibility is not relied on as the only authorization control for setup/disable. Account activity is checked when completing both TOTP and email OTP sign-in and on protected requests. A role change is loaded from the database on each protected request, while the JWT still includes a stale role claim that should not be used as the authorization source.

## 7. CSRF, secret storage, schema and OAuth

- Unsafe browser requests pass `createCsrfProtection` in `server/app.js`; cross-site `Sec-Fetch-Site`, untrusted/null origins, and cookie-authenticated unsafe requests without an Origin are rejected. MFA setup/enable/disable/settings routes use the auth cookie and pass this global middleware. This is source-level evidence only; no browser CSRF test was run here.
- TOTP secrets are encrypted with AES-256-GCM and account-ID AAD through `server/utils/cryptoSecrets.js`; key material comes from `APP_ENCRYPTION_KEY` (minimum 32 UTF-8 bytes, SHA-256-derived). Legacy plaintext fallback remains. `server/db/migrations/001_security_and_constraints.sql` adds encrypted-secret, attempt, lock and replay-step columns; `server/scripts/backfillEncryptedSecrets.js` migrates old columns and clears plaintext in a transaction. Migration execution and production key provisioning were not verified.
- `EmailOtp` stores an HMAC-SHA256 code hash using required `OTP_SECRET`, never the direct code in the current OTP service; comparison is timing-safe. Migration 001 invalidates old plaintext OTP rows. OTP attempts, expiry and purpose are persisted and row-locked.
- Login/profile queries reviewed do not return TOTP secrets. Setup intentionally returns the one-time enrollment secret and QR to the currently authenticated client.
- Google OAuth reviewed in `server/app.js` and `server/config/googleCalender.js` is Calendar integration, not Google authentication. The state cookie is signed and callback checks OAuth identity against the initiating account; token fields use the credential encryption helpers with legacy fallback. This audit did not call Google or inspect external configuration.

## 8. Existing test coverage and audit test status

Existing tests located:

- `server/tests/emailOtp.integration.test.js`: disposable local-database service tests cover HMAC storage/no plaintext, scope, attempt cap, expiration, concurrent consumption, resend serialization, replay, transactional consumption and TOTP concurrent replay/lockout.
- `server/tests/securityMigration.integration.test.js`: local disposable database migration and least-privilege/audit tests; not an auth-route or full login-flow suite.
- `server/tests/csrfProtection.test.js`: middleware-level CSRF tests.
- `client/e2e/critical-journeys.spec.ts`: current browser journeys primarily mock API behavior; it does not demonstrate MFA server security.

**Executed for this audit:** repository searches and source/schema inspection only. **Not executed:** backend tests, PostgreSQL integration, browser tests, email delivery, MFA setup/login route tests, Google OAuth, concurrency test execution, or production configuration checks. Therefore all dynamic verification is **BLOCKED / NOT RUN**, not passed.

### Required synthetic regression test matrix

| Area | Required cases |
|---|---|
| Enrollment | Valid setup; invalid code; setup requires recent reauth; expired pending setup; cancel cleanup; repeated setup; plan denied; Super Admin policy; setup QR no-store; secrets excluded from profile/logs |
| Password/TOTP login | Valid password + TOTP; wrong password; wrong TOTP; expired challenge; account/org inactive; no cookie before success; direct protected API before completion; replay; concurrent challenge/code use; challenge one-time consumption |
| Email OTP policy | Direct send without password; verify code without password; both TOTP and email enabled; TOTP enabled/email disabled; TOTP+email fallback attempt; email delivery failure; purpose overlap; send/verify limits across instances |
| Disable/reset | Wrong password; wrong TOTP; successful disable clears pending/active secrets; cannot disable another user; reset preserves MFA; reset revokes prior sessions; lost-device policy and audit evidence |
| Tenant/roles | Super Admin, org admin, receptionist/user; tenant-separated duplicate emails; disabled user; role changes; direct API authorization independent of frontend |
| CSRF/session | Untrusted origin rejected for setup/enable/disable/settings; trusted origin accepted; cookie omitted on pre-auth challenge; copied old cookie rejected after password reset/logout/session revocation |
| Recovery codes | Confirm no endpoint/table exists; if later introduced, hash-only storage, one-time atomic redemption, regeneration invalidation, rate limit and immutable audit |

Use synthetic identities and disposable PostgreSQL 16 only. Mock SMTP and OAuth providers. Do not use production accounts or live mail.

## 9. Prioritized findings and recommendations

| Priority | Finding | Evidence | Required fix/test |
|---|---|---|---|
| **P0** | Email OTP endpoints can authenticate without password and bypass TOTP when email-code sign-in is enabled. | `authController.js` `sendOtp`/`verifyOtp`; `authRoutes.js`; `emailOtp.service.js` | Define intended policy; bind OTP to password proof and still require TOTP, or explicitly approve/document mailbox-only passwordless sign-in. Route-level tests must prove policy. |
| **P1** | Authenticator enrollment requires no recent reauthentication. | `/2fa/setup` route and `setupAuthenticatorService` | Reauthenticate before provisioning; test stale/invalid proof. |
| **P1** | Super Admin UI offers enrollment that plan middleware always denies without org. | `AuthenticatorSettings.tsx`, `authRoutes.js`, `requirePlanFeature.js` | Platform-specific policy/gate; role matrix tests. |
| **P1** | Password reset and logout do not revoke already-issued JWTs; login JWT has no server-side session revocation. | `token.service.js`, `authmiddleware.js`, `resetPasswordService`, `logoutUser` | Add session version/revocation and invalidate on reset/security events; test old token rejection. |
| **P1** | Forgot-password “MFA Verification” uses a literal demo token and always fails. | `ForgetPassword.tsx` `handleMFAInitiation` | Remove or build approved recovery flow; UI/API test. |
| **P1** | No recovery codes or supported lost-authenticator process exists. | No recovery endpoint/table/service found; disable requires TOTP. | Define controlled recovery policy with identity proof, delay/notification and immutable audit; do not add email-only disable shortcut. |
| **P2** | MFA settings and TOTP login/disable transitions lack explicit audit events. | `authController.js` and `auth.service.js` paths | Transactionally record secret-free audit events; test append and immutable policy. |
| **P2** | Account/auth-method enumeration through public auth endpoints. | `askAuthenticationWaysService`, `sendOtp`, `loginUser` | Generic public response and no account metadata before proof; test equivalent responses. |
| **P2** | Pending TOTP enrollment does not expire or clear on UI cancel. | `setupAuthenticatorService` and settings component | Explicit pending lifecycle and expiry; abandoned/retry tests. |
| **P2** | Setup secret/QR response has no explicit no-store header; failure feedback is swallowed. | setup controller and `AuthenticatorSettings.tsx` catches | No-store and accessible non-sensitive error states; browser verification. |
| **P2** | OTP issuance allows one active code per email/org across purposes, causing cross-flow invalidation. | `EmailOtp_email_organization_key`, `issueEmailOtp` | Decide policy; purpose-aware uniqueness if concurrent purposes are required. |
| **P2** | Per-IP rate limits are in-memory and replica-local. | `server/app.js` rate limiter instances | Shared store or documented single-instance deployment; multi-instance abuse test. |

## 10. Recommended implementation order

1. Decide the authentication policy when TOTP and email OTP are both enabled; close the password/TOTP bypass accordingly.
2. Add MFA route-level integration tests using synthetic accounts in PostgreSQL 16 before modifying flow code.
3. Require recent reauthentication for enrollment and resolve the platform-admin plan/UI mismatch.
4. Replace stateless non-revocable sessions with a tested revocation mechanism; revoke on password reset and security-factor changes.
5. Remove the broken fake-token recovery option and define a documented lost-device process.
6. Add secret-free audit events, pending-enrollment expiry/no-store, accurate accessible errors and account-enumeration responses.
7. Validate shared rate limits and purpose-specific OTP behavior for the intended deployment topology.

## 11. Compatibility, risks and final assessment

- Do not run migrations or alter production as part of this audit.
- Existing email OTP records are invalidated by migration 001; users may need to request a fresh code after an approved rollout.
- Existing encrypted-secret backfill clears legacy plaintext columns. Older application code that only reads `totp_secret` may not support rollback after backfill; verify release compatibility before rollout.
- Do not restore or print any production MFA secret or OTP. If checking production encryption completion, query only null/non-null counts and migration metadata under separate read-only authorization.
- The biggest unresolved risk is whether mailbox-only email OTP is an intentionally approved passwordless method. Current APIs implement that behavior regardless of the password/TOTP branch and the UI describes it only as a verification method.

**Security assessment: NO-GO.** Source inspection verifies useful controls (encrypted new TOTP secrets, transactional OTP consumption, attempt limits, TOTP replay-step storage, active-user checks and CSRF origin checks), but also verifies the P0 email-code authentication bypass and multiple P1 lifecycle/recovery gaps. No dynamic authentication or PostgreSQL 16 integration tests were run for this audit, so successful behavior and production data state remain unverified.
