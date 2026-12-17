# Account recovery

## User flows

Forgot Password accepts the primary email or a verified recovery email. A 15-minute link is sent to the address entered. Responses are identical for unknown, inactive, ambiguous and throttled accounts. Resetting a password revokes all sessions and preserves authenticator MFA.

In Settings → Recover your account, enter the current password and, when enabled, a current authenticator code. Verify the new address with the emailed code. The previous verified address remains active until verification succeeds and receives an alert when replaced. Recovery email also receives account security alerts. It is never used for routine visitor notifications or as proof to remove MFA.

Settings → Authentication shows backup codes immediately after MFA enrollment. Save them securely. Existing MFA users can generate codes there using their password and a fresh authenticator code. Each code is single-use and regenerating invalidates the previous set.

## Assisted MFA recovery

After entering the correct password, choose **Lost authenticator?** on the MFA screen. The request lasts 24 hours. Contact VisitMi support and complete independent identity verification using the organization's approved process. A platform super administrator with MFA must review the request in Settings → Authenticator recovery, record the external case reference, attest to verification, and reauthenticate with password and TOTP. The application records the approver, time and reference. Never accept possession of an email address alone as identity proof. Do not put identity documents or sensitive evidence into the reference field.

Approval revokes sessions, invalidates codes and links, and requires enrollment at the next sign-in before normal access. Suspended organizations and disabled users cannot be restored through recovery. Platform super administrators cannot approve their own or another platform super administrator's recovery through this workflow. Use the organization's separately controlled privileged-access procedure with independent verification and a second authorized operator.

## Temporary lockouts

Repeated incorrect authenticator codes lock authenticator verification for five minutes. Wait for the lock to expire, use a saved backup code, or request assisted recovery. Password reset does not clear MFA or reactivate disabled accounts. There is no email-only unlock for an administrative suspension.

If email sign-in verification is enabled, its codes still go to the primary email. Loss of that mailbox may require the organization's verified support process to update the primary address.

## Operations

Apply migration 059 before starting the updated server. It adds the enrollment flag, recovery token and challenge tables, backup codes, recovery requests, attempt budgets and the security notification outbox. Initialization and deployment workflows include the migration. Existing MFA users must generate backup codes in settings. Existing verified recovery emails remain in place. Review historical verification records according to your security policy.

Set a unique, random OTP_SECRET of at least 32 bytes. APP_ENCRYPTION_KEY must be at least 32 bytes for encrypted authenticator secrets. Retain the existing JWT_SECRET and encryption key across deployments. Configure APP_URL as the trusted HTTPS frontend origin and configure SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS and SMTP_FROM. EMAIL_* aliases supported by the existing mailer continue to work. The server retries security alerts from the database outbox every 30 seconds with backoff. Monitor delivery failures and the pending outbox. Sent alerts are retained for 90 days. Expired transient records are cleaned hourly after a one-day grace period.

Security alerts cover password changes and resets, MFA enable/disable/reset, recovery email changes and repeated invalid authenticator attempts that cause a temporary lockout. Delivery is at least once and may be duplicated after a worker interruption. The application does not infer suspicious activity from changes in IP address alone.

## Verification

Run the server test suite against an explicitly named disposable local PostgreSQL database initialized with the migrations. The recovery lifecycle test accepts only a local visitmi_fresh_ci_* or visitmi_recovery_test database with NODE_ENV=test. Run npm run build in client. Never point tests or initialization at a production database.
