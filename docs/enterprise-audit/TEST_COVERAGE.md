# Test coverage review

## Existing test inventory (source verified)

`server/package.json` runs Node's built-in test runner over `server/tests/*.test.js` and `*.integration.test.js`.

| Test file | Tests | Coverage |
|---|---:|---|
| tests/cryptoSecrets.test.js | 3 | Authenticated/versioned encryption, row binding, legacy compatibility, tamper/version failures. |
| tests/imageSignature.test.js | 1 | Image MIME/signature matching. |
| tests/emailOtp.integration.test.js | 10 | HMAC storage, scope, attempts, expiry, concurrent consume, resend, rollback action, TOTP replay, migration-002 catalog behavior. |
| tests/securityMigration.integration.test.js | 4 | Least-privilege migration and audit denial, TOTP schema, retention function, index rerun validity. |
| tests/visitorTenant.integration.test.js | 4 | Repeat visitor scoping, login password behavior, tenant-scoped checkout, tenant photo access. |
| **Total** | **22** | As enumerated from test declarations; not executed during this audit. |

## Execution status

This audit turn did not execute `npm test`, lint, build, database migrations or restore scripts. Test source is not equivalent to passing test output. The 22 count is source inventory, not a pass claim. Prior audit context reports a lint run of 197 errors and 14 warnings; see FRONTEND_REVIEW.md and AUDIT_EVIDENCE.md.

## Missing critical journeys

- HTTP login with cookies, password reset, email OTP, TOTP enrollment/step-up/disable, logout and role changes.
- Public check-in end-to-end: organization slug, OTP, repeat visitor autofill, photo upload, appointment creation, notifications and cleanup on failure.
- Approval URL scanner GET safety, token replay/expiry, recipient mismatch and concurrent approve/reject.
- Preschedule employee selection, alternate host, user/admin allowed flows and email recipient.
- OAuth state/nonce tampering, callback, tenant binding, refresh token rotation and provider outage.
- Employee CRUD/import, department access, vehicle multi-tenant search and storage quota enforcement.
- Photo HTTP authorization, path traversal, malformed image, file-size boundary, delete/replace and tenant denial.
- Socket.IO unauthorized room join, cross-tenant event isolation, reconnect and multi-instance adapter behavior.
- Email provider failure/retry, export authorization, audit maintenance role and retention scheduler.
- Full baseline + migrations 001–005 + concurrent 002 rerun against PostgreSQL 16; current integration tests use targeted synthetic schemas rather than proving every supported legacy schema.
- Browser accessibility, mobile layouts, print/badge behavior, load tests, failover and restore drills.

## Proposed minimum release gates

1. Unit: crypto, validation, domain decisions, error mapping.
2. DB integration: clean baseline, representative legacy schema, all migrations in deployment order twice, catalog/grant checks and synthetic tenant invariants.
3. API integration using restricted runtime role: login/MFA, visitor repeat visit/check-in/checkout, appointment decision, upload/photo access and export.
4. Browser E2E: org admin create employee, schedule, approve, public visitor check-in, reception checkout; test mobile and email-link scanner behavior.
5. Security regression: cross-tenant IDs, role escalation, CSRF, OTP replay, rate limit, photo authorization, upload parser and audit immutability.
6. Recovery/operations: authenticated backup+files restore, corruption rejection, failure exit code, deployment stop points and readiness dependencies.
7. Performance smoke with realistic tenant skew; publish p95, DB pool waits, storage and error budget. Do not attach an unsupported user-capacity number.

Use synthetic data only in test environments. CI should state PostgreSQL version and fail if integration tests silently skip because local DB variables are missing.
