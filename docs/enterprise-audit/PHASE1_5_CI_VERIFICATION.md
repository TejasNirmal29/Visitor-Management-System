# VisitMI Phase 1.6 — CI Execution Verification

**Decision: NO-GO for production.** No GitHub Actions run could be triggered or inspected: the local `gh` CLI is unavailable. Current local `HEAD` is `c8a73959243371fff27f6fe1c747759dd8df672a`, branch `production`, but the workflow and test changes are uncommitted, so this SHA does not identify the reviewed files. There is no workflow run URL or CI job outcome to report. Production was not accessed, changed, or deployed.

## Verified findings

- The deployment workflow now consumes the same reusable verification workflow used by pull requests. On a pull request targeting `production`, only `.github/workflows/verify.yml` is triggered; it has no deploy job, production environment, SSH settings, or production secret references.
- The deployment workflow triggers on pushes to `production` and manual dispatch. Its deploy job additionally requires `github.ref == 'refs/heads/production'` and the `production` GitHub Environment. The `verify` reusable workflow must pass first.
- `server/db/init.js` already refuses migration/runtime role reuse and checks the migration and app roles. This change adds a test-only `VISITMI_SCHEMA_FILE` seam; it fails closed unless `NODE_ENV=test`.
- The migration integration tests now exercise a synthetic legacy database, migration reruns, tenant constraints, and audit operations as a restricted non-superuser runtime login. Those PostgreSQL-dependent tests were not executed locally because this workstation has no PostgreSQL client/service, Docker, or Podman.
- Playwright's initial run exposed four failures: post-login `auth/me` was still mocked as unauthenticated, labels and appointment response shape did not match the UI/API contract, and required visit purpose was missing. The fixtures/selectors were corrected. The final run passes all five browser tests.
- Review found the PostgreSQL workflow did not invoke the encrypted-secret backfill. `server/tests/securityMigration.integration.test.js` now invokes the real `server/scripts/backfillEncryptedSecrets.js` using synthetic legacy TOTP and Google credentials, checks that plaintext fields are cleared and secrets decrypt, and verifies rerunning is idempotent. This PostgreSQL test has not run locally or in CI.
- The backup workflow now explicitly asserts non-empty encrypted database/upload artifacts and their HMAC sidecars before restore.

## Changes made for this phase

- `.github/workflows/verify.yml`: added isolated jobs for PostgreSQL 16.15 migration/security verification, mocked browser journeys, and encrypted backup/restore verification using only synthetic data and credentials.
- `.github/workflows/deploy.yml`: removed duplicated verification/deployment configuration and made deployment depend on the reusable verification workflow.
- `server/db/init.js`: added a test-only schema fixture override, with production guard.
- `server/tests/fixtures/minimal-fresh-schema.sql`: added a safe synthetic baseline sentinel so the CI test does not read the unclassified tracked SQL snapshot.
- `server/tests/securityMigration.integration.test.js`: added disposable legacy-schema and restricted-role integration coverage, plus actual encrypted-secret backfill and repeat-run assertions.
- `.github/workflows/verify.yml`: asserts both encrypted artifacts and authentication sidecars exist before attempting restore.
- `client/package.json`, `client/package-lock.json`: added Playwright and `test:e2e` script.
- `client/playwright.config.ts`, `client/e2e/critical-journeys.spec.ts`: added browser runner and tests for sign-in, appointment approval-token confirmation, prescheduling, visitor check-in, and checkout. API calls are fixture-backed; external browser requests are blocked. No SMTP or OAuth provider credentials are supplied.
- `client/src/pages/admin-check-in/CheckIn.tsx`: exposes the form in the E2E build mode to avoid camera hardware dependency. This condition is disabled in normal development/production modes.

Existing unrelated worktree changes and untracked files were preserved.

## CI workflow safety analysis

| Check | Result | Evidence |
| --- | --- | --- |
| PR workflow deploys | PASS (source review) | `verify.yml` contains verification jobs only. `deploy.yml` has no `pull_request` trigger. |
| PR workflow can reach production host | PASS (source review) | No SSH host/key, production URLs, or deployment commands are present in `verify.yml`; all database services are per-job `postgres:16.15` containers. |
| PR workflow receives production secrets | PASS (source review) | No `${{ secrets.* }}` expressions or production `environment` in `verify.yml`. OTP and backup keys are synthetic literals. Workflow permission is `contents: read`. |
| Deploy ordering and gating | PASS (source review) | Reusable `verify` is a dependency of `deploy`; deployment requires production ref and the `production` Environment. Concurrency has `cancel-in-progress: false`. |
| Workflow syntax | PASS | `python -c "import yaml,pathlib; paths=['.github/workflows/verify.yml','.github/workflows/deploy.yml']; [(yaml.safe_load(pathlib.Path(p).read_text(encoding='utf-8')),print(p+': YAML parse PASS')) for p in paths]` — exit 0. |
| GitHub production Environment settings | BLOCKED | No authenticated `gh` CLI/account access was available. Required reviewers, self-review prevention, deployment branch restriction, environment-scoped secrets, and branch ruleset cannot be confirmed from repository YAML. |
| GitHub Actions run | BLOCKED | No Actions run logs were available. Workflow configuration is not proof the CI jobs pass. |
| Exact run URL / run SHA | BLOCKED | No run exists or could be inspected. Local `HEAD` above predates the uncommitted verification changes and must not be treated as their test SHA. |

### GitHub Actions outcomes

| Workflow job | Actual outcome | Evidence |
| --- | --- | --- |
| `Build and Validate` (PostgreSQL 16.15 + backend suite) | NOT RUN / unavailable | No GitHub Actions run ID, URL, or log. |
| `Browser critical journeys (mocked services)` | NOT RUN in GitHub Actions | Local Playwright run passed 5/5; this is not a GitHub job result. |
| `Linux encrypted backup and restore` | NOT RUN / unavailable | No GitHub Actions run ID, URL, or log. |

## Actual local verification

Environment: Windows workstation; Node.js `v22.18.0`, npm `10.2.5`, Playwright `1.64.0`. Local PostgreSQL tools and containers were unavailable (`psql`, `pg_isready`, `docker`, `podman` not found). The workflow pins PostgreSQL `16.15` but that container has not run locally or in GitHub Actions during this phase.

| Command | Result |
| --- | --- |
| `node --test tests/csrfProtection.test.js tests/migrationParity.test.js` (from `server/`) | PASS — 4 tests, 4 passed, 0 failed, 0 skipped; exit 0. |
| `node --check tests/securityMigration.integration.test.js` (from `server/`) | PASS — syntax only; it does not execute database tests. |
| `npx playwright test e2e/critical-journeys.spec.ts --workers=1 --retries=0` (from `client/`) | PASS — 5 tests passed; exit 0. Runs against local Vite preview with API fixtures and external origins blocked. |
| `npm run build -- --mode e2e` (from `client/`) | PASS — TypeScript and Vite build succeeded; 5,287 modules transformed. Vite reports the existing large face-api chunk warning. |
| PowerShell loop running `node --check` over server JavaScript files excluding `node_modules` | PASS — 77 files checked; exit 0. |
| YAML parse for `verify.yml` and `deploy.yml` | PASS — both parsed; exit 0. |
| `git diff --check` | PASS — no whitespace errors. Git emitted line-ending normalization warnings for pre-existing modified files. |

The Playwright tests validate browser workflow behavior against deterministic mock responses, not server authentication, database transactions, OTP validation, notification delivery, or OAuth integration.

## PostgreSQL 16 results

**BLOCKED — CI run required.** The PostgreSQL 16.15 verification job is configured but no GitHub Actions log is available. The job creates a dedicated container, installs Node dependencies, initializes and reruns the schema/migrations on a synthetic fresh schema, checks migration ledger entries, required constraints and indexes in PostgreSQL catalogs, and tests runtime audit/schema-change permissions with explicit SQLSTATE `42501` denial assertions. The backend test step asserts a nonzero TAP test count, zero failures, and zero skips.

The backend suite includes OTP/MFA tests, tenant isolation tests, migration fixture tests, and the new invocation of the encrypted-secret backfill script. None of those database-backed tests have actual PostgreSQL 16 execution results yet. The CI job outcome is **not run / unavailable**, not pass or fail.

Local evidence is limited to the four non-database CSRF/migration-parity tests above. No local claim is made for fresh schema initialization, legacy integration fixtures, PostgreSQL 16 compatibility, catalog validation, or restricted role behavior.

## Browser E2E results

**Local PASS — 5/5.** The suite covers:

1. Authentication to the organization portal using a synthetic API fixture.
2. Confirmation of the appointment approval page and submission of its one-time token.
3. Host-email verification and visitor prescheduling.
4. Visitor email verification and walk-in appointment creation.
5. Checkout of a checked-in appointment.

These are **mocked browser journeys**, not full end-to-end tests. The harness blocks every external origin, mocks application APIs, and configures no mail or OAuth account. The current suite does not run an Express server or connect to PostgreSQL. Server-backed browser coverage still required includes authentication cookies and CSRF behavior; actual approval token issuance/authorization; preschedule OTP and persistence; visitor OTP, repeat-visitor data, upload/storage and tenant isolation; and checkout authorization, database state transitions, and Socket.IO updates. CI browser execution is also unverified.

## Backup/restore results

**BLOCKED — CI run required.** The Linux job in `verify.yml` uses a separate PostgreSQL 16.15 service, a synthetic database and upload fixture, and a per-job temporary backup directory. It invokes `infra/scripts/run-backup.sh` and `infra/scripts/verify-backup-restore.sh` and asserts encrypted database/upload artifacts and HMAC sidecars, authenticated restore/schema/record/file checks, missing/corrupt HMAC rejection, missing-database failure, partial-output cleanup on injected archive failure, and retention of authenticated old backups while preserving legacy artifacts. No local Linux run or GitHub Actions log is available; these checks are configured but have no actual pass/fail outcome.

## Remaining blockers and release decision

- Obtain a successful GitHub Actions run for all PostgreSQL 16, browser, and backup jobs; resolve any failures without skipping security or integration checks.
- Review the encrypted-secret backfill integration test results after CI runs on PostgreSQL 16.
- Verify production Environment reviewers, prevention of self-approval, deployment branches, environment-scoped secrets, and the production branch ruleset using authorized GitHub account access.
- Use an authenticated GitHub CLI/account, create a feature branch and PR, then obtain user approval for the exact commit contents before pushing. Review CI logs and migration/backup evidence from that run.
- In GitHub, manually inspect **Settings → Environments → production** for required reviewers, prevent self-review, deployment branch restrictions, and environment-scoped secrets; inspect **Settings → Rules → Rulesets** (or branch protection settings) for protection on `production`.
- Perform no deployment from this report. No performance tests or launch capacity claims were made.

### Steps to obtain CI evidence

GitHub CLI is not installed on the current workstation. After installing it and authenticating, preserve this worktree and create a feature branch. Review and present the exact staged file list and diff for approval before any push:

```powershell
winget install --id GitHub.cli
gh auth login --hostname github.com --git-protocol https --web
gh auth status
git switch -c codex/phase-1-6-ci
git status --short
```

After the user approves the exact commit contents and the approved changes are pushed in a PR targeting `production`, retrieve the real run and logs with:

```powershell
gh run list --repo manjusha-0103/Visitor-Management-System --workflow verify.yml --branch codex/phase-1-6-ci
gh run watch <run-id> --repo manjusha-0103/Visitor-Management-System --exit-status
gh run view <run-id> --repo manjusha-0103/Visitor-Management-System --log
```

Record the PR head SHA and workflow run URL, then update this report with each job's actual conclusion and TAP test counts. Do not infer GitHub Environment settings from the workflow file.

**Final recommendation: NO-GO.** Local focused tests and browser tests pass, but the mandatory PostgreSQL 16 integration, Linux backup restore, CI execution logs, and GitHub protection settings remain unverified.
