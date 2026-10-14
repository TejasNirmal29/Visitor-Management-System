# VisitMI Feature and QA Review

**Review date:** 2026-10-12
**Review mode:** source/configuration review plus safe local checks. No product code was edited during this review.

## Prior QA items: findings and status

| Area | Review result | Evidence and remaining work |
|---|---|---|
| Duplicate toast notifications | WARNING / not reproduced in browser | A centralized Sonner wrapper and typed notification helpers are present, with API error handling in `baseQuery`. Only one Toaster is mounted in the inspected app entry point. No browser execution was available to prove one operation produces exactly one visible notification across RTK lifecycle callbacks. |
| Past appointment ordering | WARNING / source path appears ordered server-side | Appointment service query uses date/time ordering with a deterministic tie-breaker for list flows. No PostgreSQL integration was available to prove ordering across pages or timezone edge cases. |
| Edit organization | WARNING / source authorization appears scoped | Organization-self update derives organization from authenticated context; platform organization update is on a separate super-admin route. Persistence, validation parity, cache refresh, and unauthorized-role behavior were not runtime-tested. |
| Settings subtitle | PASS / source text | Settings page uses “Manage your account and organization settings.” Role-specific wording is present where organization settings do not apply. |
| Change password errors | WARNING / frontend policy present | Client schema checks mismatch and reused password; backend checks current password and new password policy. Reset-password schema is weaker than change-password schema (minimum/policy mismatch), requiring policy alignment. No live route test ran. |
| Vehicle modal actions and validation | WARNING / source validation present | Save/Cancel/Save & Add Another flow and client/server vehicle registration validation exist. No browser or PostgreSQL tests ran for dialog reopen, stale pending state, duplicate submission, or vehicle persistence. |
| Teams permissions and validation | WARNING / source permission split present | Organization staff mutations use admin authorization; names/Indian phones are normalized server-side. Migration 008 is blocked by a previously reported duplicate group. Last active organization admin can be deactivated, risking lockout. |
| Appointment approval, rejection, pass ID and card | WARNING / source flow mostly coherent | Approval assigns a pass ID; rejection does not create one; pass ID is separate from visitor profile ID and appointment ID. Conditional assignment and tenant scope are present. Browser and database concurrency tests were not run. |
| Visitor check-in, OTP, photo | FAIL for required-photo policy | Client check-in requires photo and OTP, and photo signature/size validation is present. Server API path accepts an absent photo and persists a null photo URL; client validation cannot protect direct API callers. OTP backend verification remains authoritative in source, but route/integration tests were not run. |
| MFA / authenticator | WARNING / source controls present | Password-proven login challenges, purpose-scoped OTP, TOTP challenge consumption, session versioning and encrypted-secret migration paths are present. PostgreSQL 16 replay/concurrency/revocation tests were not executed. |
| Super-admin and organization-admin operations | WARNING | Platform routes use distinct super-admin authorization, and self-deactivation checks exist. Organization-admin delete lacks a last-active-admin guard. Runtime role tests were unavailable. |
| Google OAuth/calendar | BLOCKED | No live OAuth account/provider calls were made (correctly); token/credential access and callback workflow cannot be certified from mocked/source checks alone. |
| Toast visual colors and typography | BLOCKED for visual claim | Semantic Sonner styles and Times New Roman global tokens are present. No browser was launched, so computed styles, portals, dark mode, responsiveness, and toast duration were not visually verified. |
| File/photo access | WARNING | Upload limits/signature checks and authenticated organization-scoped photo access exist in source. Missing-photo submission remains a server policy defect. Cross-tenant file access was not tested against PostgreSQL. |
| Database migration parity | BLOCKED / release risk | Current local PostgreSQL could not be reached. Prior known migration state includes drift/gaps and a duplicate staff-phone group; current ledger/effects cannot be confirmed. CI also has a contradictory migration count assertion. |

## Security and SaaS boundaries

- Unsafe-method origin/CSRF checks are present in the Express app. The code rejects cross-site requests and untrusted/null origins, with cookie requests requiring an origin; actual browser exploit/regression coverage was not executed.
- Authentication middleware compares JWT session version with the current user version. TOTP login challenge persistence and atomic consumption are implemented in a service/migration; DB-backed replay and concurrent verification remain unverified.
- Tenant-scoped visitor/photo/appointment operations are present in the reviewed source. This is not equivalent to proving isolation with real database identities and adversarial cross-tenant fixtures.
- Visitor records are reused by organization plus normalized email in the relevant flow. Phone sharing/uniqueness is a separate rule and should be explicit; migration 008 constrains staff phone, not general visitor phone.
- Approval emails use decision-bound tokens. Legacy approval messages without those tokens are not sufficient for decisions; issue fresh messages after any future authorized rollout.
- Audit immutability relies on database migration/role setup. Since current DB roles and migration effects were unavailable, no production-style immutability claim is made.

## Verification actually executed

| Check | Result | Detail |
|---|---|---|
| Frontend production build | PASS | `npm run build` in `client`; TypeScript/Vite build succeeded. Vite reported a large TensorFlow-related chunk warning (>1200 KB). |
| Backend focused unit tests | PASS | `node --test tests/teamRules.test.js tests/passwordValidation.test.js tests/mailer.test.js tests/appointmentDecisionEmail.test.js` in `server`: 9 passed, 0 failed. |
| Migration parity static test | PASS, limited | `node --test tests/migrationParity.test.js`: 1 passed. This test does not validate the contradictory workflow total. |
| Full client lint | FAIL | `npm run lint`: 127 errors and 11 warnings. |
| Targeted changed TS/TSX lint | FAIL | 22 errors and 2 warnings across 6 files: audit/admin table `any`/Fast Refresh findings, OrgPublicLinks Fast Refresh export, Profile `any`, React Compiler warnings in appointment table and edit organization form. Findings on unchanged lines should be treated as baseline debt; changed-line ownership needs a diff-level follow-up. No lint rule was disabled. |
| Playwright test discovery | PASS, discovery only | `npx playwright test --list --reporter=list`: 27 tests listed. No browser tests executed. |
| Playwright browser availability | BLOCKED | Chromium browser install listing failed because the local Playwright browser-link path was absent. |
| PostgreSQL / API integration | BLOCKED | Read-only connection to local PostgreSQL at `::1:5432` and `127.0.0.1:5432` failed with EACCES. No migration/test SQL was run. |
| GitHub production settings | BLOCKED | No authenticated settings inspection. |
| GitHub fetch | BLOCKED | `git fetch --dry-run` could not resolve/start DNS worker (`getaddrinfo() thread failed to start`); origin ref may be stale. |
| `git diff --check` | PASS | No whitespace errors; line-ending conversion notices only. |

## Key unresolved defects

1. Correct `.github/workflows/verify.yml` migration ledger count inconsistency and run the actual PostgreSQL 16.15 workflow.
2. Reconcile migration 008's known duplicate phone group with an explicitly approved data decision; do not silently drop, merge, or rewrite staff records.
3. Enforce mandatory visitor-photo presence in the server check-in route/service if this remains policy.
4. Prevent deletion/deactivation of the final active organization admin or provide a controlled, tested recovery procedure.
5. Make migration 010 fail safely when same-name schema objects have incompatible definitions.
6. Align password reset and change-password policy or document a deliberate product/security exception.
7. Obtain real browser verification and PostgreSQL 16 route/integration evidence, including OTP/MFA, CSRF, tenant isolation, appointment decisions, check-in/checkout, uploads and settings authorization.

## Recommendation

**NO-GO for push as a verified release candidate**: the workflow contains a deterministic failure and important runtime gaps remain. **NO-GO for production**: data preflight, schema parity, PostgreSQL 16 integration, backup restore, browser coverage, and GitHub deployment protection are not evidenced. This review did not change application code, stage files, or perform any remote/production action.
