# DevOps and CI/CD Audit

Status: source review only; no workflow run and no production access.

## Verification workflow
.github/workflows/verify.yml triggers on PRs targeting production and workflow_call; top-level permission is contents: read. Source scan found no SSH/deploy host references, production secret expressions, or production Environment declaration in this workflow. PostgreSQL service uses synthetic credentials and postgres:16.15. Jobs cover client build, migration/security checks, mocked browser journeys, and backup/restore.

Caveat: current client build fails at critical-journeys.spec.ts:351. GitHub Actions was not triggered; no run URL or job results exist.

## Deployment workflow
Source shows push-to-production and manual-dispatch triggers, deployment concurrency with cancel-in-progress false, reusable verification dependency, production-ref guard, and environment: production. This is source evidence only. Reviewer requirements, self-review prevention, deployment branch restrictions, environment secrets and branch rulesets require account settings.

No commit, push, PR, merge or deploy was performed. gh is unavailable.

## Runtime and infrastructure
- Compose binds backend/frontend/storage host ports to loopback and PostgreSQL stays on internal network; source inspection only.
- server/db/init.js requires distinct migration/runtime identities; operational provisioning compatibility needs complete runbook review.
- Nginx has an authenticated visitor-photo proxy; generic upload storage is exposed by storage service and needs full path/content review.
- Backup CI is configured but did not run here. Prior report marks Linux restore blocked on this workstation.

## Blockers
Actual Actions run, GitHub protection settings, production secret scope, Linux restore, migration role operations and recovery execution remain unverified.

## Complete codebase review continuation — 2026-10-13

Current source audit remains PARTIAL / NO-GO. Refreshed client ESLint reports 130 errors and 11 warnings in 30 files (88 `no-explicit-any`, 42 `react-refresh/only-export-components`, 11 `react-hooks/incompatible-library`). `npm run build` passed. A selected database-independent Node test batch reported 23 pass / 1 loopback WebSocket failure under the restricted sandbox; the isolated Socket.IO test passed 2/2 when loopback networking was permitted. PostgreSQL, HTTP+DB integration, Playwright, GitHub Actions, and production protection settings were not verified in this pass.

New targeted P2 finding: public directory routes `server/routers/visitorRoutes.js:38-39` are not mounted behind a lookup rate limiter in `server/app.js`; response fields are minimized and SQL is organization-scoped, but public host enumeration remains unbounded. Socket session disconnect uses a process-local registry and requires shared revocation if backend instances are added. Twenty-six tracked visitor-photo artifacts remain unclassified; contents were not inspected. Current Git scope is 318 tracked + 96 untracked paths; no staging or history changes occurred. This addendum supersedes earlier statements in this report that the current audit was only at the prior snapshot; it does not certify full file or diff review.
