# Audit evidence and limitations

## Evidence labels

- **VERIFIED:** directly inspected in the local repository or counted by a read-only command.
- **INFERRED:** architectural or risk conclusion based on verified source, not a demonstrated runtime exploit or production condition.
- **NOT VERIFIED:** requires tests, external account/server access or runtime evidence not obtained.

## Repository state

- Revision: `c8a73959243371fff27f6fe1c747759dd8df672a`; branch `production`.
- Existing worktree preserved at audit start and end: modified `client/src/pages/settings/GoogleCalendarSettings.tsx`, `client/src/pages/settings/Settings.tsx`, `server/app.js`; untracked `visitor-id-review-p1.png`. None was edited by this audit.
- New files created by this task are only the 11 Markdown reports under `docs/enterprise-audit/`.
- `.env.production` exists locally and is ignored by `.gitignore`; its contents were not read. No secrets were printed.
- Root `visitmi.sql` is tracked despite ignore entry, 25,012 bytes, and has 11 COPY sections. Row contents were not inspected; sensitivity and provenance NOT VERIFIED. Do not treat it as sanitized based on this audit.

## Commands executed during this audit

- Read attached task text from the user-provided attachment path.
- `git status --short`, `git rev-parse HEAD`, `git ls-files visitmi.sql`, `git check-ignore -v .env.production`.
- Read-only searches of route, page, migration, SQL, security, deployment, backup and infrastructure source using `rg`, `Get-Content`, `Get-ChildItem`, and file-size/COPY-section counts.
- Created `docs/enterprise-audit/` and these documentation files.
- No application tests, lint, build, database, migration, backup restore, dependency scan or deployment command was executed during this audit.

## Historical evidence imported cautiously

The immediately preceding audit context records an actual `client` lint execution with exit 1: 197 errors and 14 warnings across 39 files. Breakdown recorded there: 149 no-explicit-any, 47 react-refresh/only-export-components, 1 react-hooks/set-state-in-effect in EmployeeForm.tsx:179, and 14 react-hooks/incompatible-library warnings. This audit did not rerun it; rerun before using as current release evidence.

The repository test source contains 22 test declarations in five test files. This count was inspected; none was executed during this audit. Prior conversation reports about PostgreSQL 16 rehearsal and role tests are not re-certified by this document.

## Files and systems inspected

- `server/app.js`, `server/routers/*`, `server/contollers/*`, `server/services/*`, `server/middlewares/*`, `server/config/*`, `server/utils/*`.
- `server/db/init/*`, `server/db/migrations/*`, `server/tests/*`, server package manifest.
- `client/src/router.tsx`, page/component/feature modules, client package manifest.
- `.github/workflows/deploy.yml`, `compose.yaml`, `infra/nginx/*`, `infra/scripts/*`, `infra/FORWARD_RECOVERY.md`, `infra/DATABASE_ROLES.md`.
- Full report findings cite source paths; line numbers for high-risk control points are included where material. Use current line numbers from the stated revision when verifying.

## Not accessed / not verified

- No production SSH, database records, production schema catalog, backup inventory, server logs or external URL.
- No GitHub account settings, Environment reviewers, deployment branch rules, secrets or branch protection state.
- No package vulnerability database, SBOM, container scan, live OAuth/SMTP test, browser test, performance test, restore test or incident telemetry.
- No claim that tests pass, migration is production compatible, backup is recoverable, or production is secure/available.

## Boundaries

Audit-only scope was honored: no app code, database, server, credential, infrastructure or deployment configuration was modified. The only repository additions are this audit documentation. The prior user worktree changes were preserved. No production connection was attempted.
