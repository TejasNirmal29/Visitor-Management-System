# VisitMI Pre-Push Final Decision

**Decision date:** 2026-10-12
**Review scope:** comprehensive local source/workflow review requested by the repository owner. No code fixes, staging, commit, push, PR, merge, deployment, production access, or database mutation were performed in this review.

## Decision

| Gate | Decision | Basis |
|---|---|---|
| Push as a verified release candidate | **NO-GO** | Verification workflow has mutually impossible migration ledger expectations; full client lint has 127 errors; no actual PostgreSQL 16 or Playwright execution. |
| Production deployment | **NO-GO** | Prior staff-phone duplicate blocks migration 008 unless safely reconciled; check-in API accepts a missing photo despite client requirement; current DB schema, backup recovery, GitHub protection, and integration behavior are unverified. |
| Production database/server state | **UNCHANGED** | No connection or mutation was made. |

## Required blockers before reconsidering

### P0/P1

1. **Fix and test CI migration ledger assertions.** The workflow checks for 12 expected migration IDs and later expects the total ledger count to be 11. Make the count consistent with the exact expected set and test the workflow-level assertion.
2. **Resolve migration 008 duplicate precondition.** Run a masked, read-only preflight only against the explicitly approved target database. Confirm the product uniqueness rule. Obtain an explicit record-level resolution plan before any data change; migration execution must stop if duplicates remain.
3. **Enforce required photo server-side.** Reject a check-in request without a validated photo before persistence, if mandatory-photo policy is still intended; add a route-level test exercising a direct API request.
4. **Protect the last organization admin.** Ensure the final active admin cannot be deactivated without a validated replacement or recovery route; cover race/concurrent operation behavior.
5. **Verify fresh and upgrade PostgreSQL 16.15 paths.** Exercise baseline, 001–011 in dependency order (including concurrent-index migration boundaries), secret backfill, idempotent rerun, constraints, tenant isolation, runtime role, OTP/MFA, appointment decisions, and photo policy with synthetic data.

### P2 / release quality

- Make migration 010 detect and fail safely on same-name table/index definition drift.
- Align password-reset password policy with change-password policy or document a deliberate difference.
- Review production exception logging for SMTP/database details and personal data; redact secrets and credentials.
- Resolve changed-line lint issues and establish a bounded baseline for remaining lint errors. Do not suppress rules merely to pass.
- Run browser regression coverage with a real local Express + disposable PostgreSQL stack. Current Playwright discovery is not execution.
- Verify backup encryption/authentication, restore to a disposable PostgreSQL 16 database, uploads restoration, corruption rejection, failure cleanup, retention, and nonzero exit behavior on Linux.
- Verify GitHub Environment reviewers, prevent self-review, branch restrictions, environment secrets, and protected branch rules through authorized GitHub account access.
- Refresh `origin/production` after network access is restored before relying on ahead/behind or complete-file inventory conclusions.

## Tests and commands actually run

| Command / action | Result |
|---|---|
| `npm run build` (`client`) | Exit 0; Vite production build successful; oversized TensorFlow chunk warning. |
| `npm run lint` (`client`) | Exit 1; 127 errors, 11 warnings. |
| Targeted ESLint on changed/untracked TS/TSX | Exit 1; 22 errors, 2 warnings across 6 files. |
| `node --test tests/teamRules.test.js tests/passwordValidation.test.js tests/mailer.test.js tests/appointmentDecisionEmail.test.js` (`server`) | Exit 0; 9 tests passed. |
| `node --test tests/migrationParity.test.js` (`server`) | Exit 0; 1 static migration-order test passed; does not detect the workflow count contradiction. |
| `npx playwright test --list --reporter=list` (`client`) | Exit 0; 27 test cases discovered; not executed. |
| Playwright browser availability | BLOCKED; browser-link path was missing. |
| Read-only local PostgreSQL catalog connection | BLOCKED; connections to `::1:5432` and `127.0.0.1:5432` failed with EACCES. No SQL mutations occurred. |
| `git diff --check` | Exit 0; line-ending conversion notices only. |
| `git fetch --dry-run` | Failed (`getaddrinfo() thread failed to start`); local origin ref may be stale. |

No test was run against production. No successful GitHub Actions execution log was available, so none is claimed.

## Recommended changeset boundaries

Keep these independently reviewable and do not mix unrelated work:

1. **CI and migrations:** `.github/workflows/verify.yml`, `.github/workflows/deploy.yml`, `server/db/migrations/*`, migration parity/integration tests, migration/release documentation.
2. **Authentication/MFA/OTP:** auth routes/controllers/services, OTP/TOTP challenge helpers, session middleware/token code, auth validations, MFA migrations and focused auth tests.
3. **Visitor/check-in/appointments:** visitor route/controller/service, appointment approval/pass ID/email, photo validation and access, related APIs and integration tests.
4. **Teams/vehicles:** employee/admin/vehicle routes, controllers, services, schemas/validators, team/vehicle UI and tests.
5. **Settings/platform administration:** organization settings and platform admin APIs/pages/services, role tests, settings/password validation.
6. **UI/UX and notification behavior:** Sonner/toast, design system, appointment/dashboard/forms/navigation and Playwright tests.
7. **Review/documentation artifacts:** enterprise, QA, database, security, UI/UX, and review reports. Verify claims against execution evidence before treating reports as release evidence.

The worktree has 97 modified tracked paths and 50 untracked paths at the initial inventory snapshot, no staged paths, and one local commit ahead of the locally available origin ref. The tracked commit is not being changed by this review. Network fetch failed, so the remote comparison is provisional. The exact baseline inventory is recorded in `COMPLETE_FILE_BY_FILE_REVIEW.md`.

## Deployment stop conditions

Do not begin deployment until all of the following are evidenced: deterministic CI passes on PostgreSQL 16.15; migration preflight is clean and data effects approved; missing-photo policy is enforced; last-admin invariant is covered; browser critical journeys pass against a disposable backend/database; Linux backup restore is demonstrated; GitHub production Environment and branch protections are confirmed; and an authorized operator separately approves the release and maintenance window. Any migration error, unexpected schema drift, unvalidated constraint, failed backup/restore, or tenant-isolation failure must stop the release. Database rollback must not be assumed; use a reviewed forward-recovery procedure unless a separately approved restore is required.
