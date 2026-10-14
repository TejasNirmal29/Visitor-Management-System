# VisitMI Final Release Safety Review

**Review date:** 2026-10-13
**Recommendation: NO-GO**

## Executive result

The actual `visitmi.sql` DDL and the ordered initializer/migration path through 012 passed twice on a disposable PostgreSQL 18.1 database. To honor the synthetic-data-only boundary, the snapshot's three seed `INSERT`s for Plans, Organizations, and Users were omitted from a temporary copy; one synthetic organization and visitor inserted between initializer runs were preserved. The database and temporary login roles were dropped.

The rehearsal exposed and fixed a migration-008 rerun defect: PostgreSQL's index catalog includes explicit `::role_types` casts in the valid staff-phone predicate, which the prior drift normalizer did not account for. The check now strips that specific cast and still fails safely on a valid mismatched index. Full ordered rerun and migration drift tests pass on PostgreSQL 18.1.

The Linux encrypted backup/restore scripts could not be executed on this Windows host: Docker, Podman, PostgreSQL command-line tools, and a usable WSL/Linux shell are unavailable. Backup recovery, permissions after restore, PostgreSQL 16.15, GitHub account protection settings, and active-visit business approval remain release gates.

No production system or pre-existing database was modified. No backup, credential, or source snapshot row value was copied into the report.

## Fresh schema and migrations

### Snapshot DDL rehearsal

The schema file contains data inserts for three tables (`Plans`, `Organizations`, `Users`). Since those seed records are not certified synthetic, the rehearsal did **not** execute those inserts. A temporary SQL file was generated from the checked-in `server/db/init/visitmi.sql` by removing only those three `INSERT` statements. Its DDL was passed through the actual `server/db/init.js` code path, followed by the normal idempotent baseline migration and ordered migrations.

The command executed twice by the disposable harness was:

```powershell
node db/init.js
```

Environment for both invocations: `NODE_ENV=test`, `VISITMI_SCHEMA_FILE=<temporary sanitized snapshot DDL>`, random disposable `DB_NAME`/`POSTGRES_DB`, and random temporary migration/runtime login roles. No credential values are recorded here.

After the first run, the harness inserted one synthetic organization and one synthetic visitor with `.invalid` email, then reran the initializer. Results:

- DDL path and ordered initializer, first run: **PASS**.
- DDL path and ordered initializer, rerun: **PASS**.
- Synthetic organization preserved: **1**.
- Synthetic visitor preserved: **1**.
- Migration ledger: **13/13** expected IDs, exactly once (baseline plus migrations 001–012).
- Six required tenant/appointment constraints: **validated**.
- Five required indexes, including the tenant staff-phone unique index: **valid**.
- PostgreSQL: **18.1**.
- Disposable database and temporary roles: **removed**.

This verifies the checked-in snapshot DDL without importing its seed data. It is not a verbatim `visitmi.sql` data-seed rehearsal. The three omitted statements need a separate classification/review before any request to execute the snapshot including its seeds.

### Migration order, roles, and upgrade fixtures

The initializer order is baseline `visitmi_migration.sql`, migration 001, migrations 003–012, then migration 002's concurrent indexes outside a transaction. Deployment source uses the same logical ordering: baseline, 001, 003–012, then 002. The full initializer was rerun successfully after the 008 fix.

The disposable full-chain runtime role was a non-superuser member of `visitmi_app`. It could use required runtime tables; audit `UPDATE`, audit `DELETE`, and schema `CREATE` failed with **SQLSTATE 42501**. The synthetic migration role completed the actual initializer without superuser attributes, with the required ownership/membership and schema grants.

Representative existing legacy fixture coverage ran using:

```powershell
node --test tests/securityMigration.integration.test.js tests/migrationParity.test.js tests/receptionistMigration012.integration.test.js tests/receptionistHttp.integration.test.js
```

Result after migration 008 correction: **23 passed, 0 failed, 0 skipped**. It exercises synthetic legacy employee backfill/OTP invalidation, migration ordering, migration 008 mismatch preservation/interrupted-index recovery, and migration 012 fresh/011-ledger/rerun/expiry/drift/permission cases. A single populated old-schema database representing every supported historical deployment shape was not available or reconstructed; broader old-schema compatibility remains unproven.

Relevant appointment lifecycle checks ran using:

```powershell
node --test tests/visitorTenant.integration.test.js
```

Result: **15 passed, 0 failed, 0 skipped**, including approval/rejection token security, pass preservation, rejected/ineligible arrival, concurrent arrival, tenant isolation, and checkout scoping.

The preceding broader check-in regression command also completed with **49 passed, 0 failed, 0 skipped** before the migration 008 fix. The post-fix 23-test set explicitly includes the migration drift test, and the 15-test lifecycle set was rerun afterward.

## Backup and restore review

### Procedure reviewed

Files reviewed: `infra/scripts/run-backup.sh`, `infra/scripts/verify-backup-restore.sh`, `infra/scripts/backup-scheduler.sh`, and the `backup_restore` job in `.github/workflows/verify.yml`.

Source-level observations:

- The backup script runs `pg_dump`, gzip, AES-256-CBC with PBKDF2 (1,000,000 iterations), then HMAC-authenticates each encrypted database/upload archive. Restore verifies the sidecar HMAC before decrypting.
- Backup paths are restricted with directory mode 700 and temporary files with mode 600/umask 077. A failed invocation removes only artifacts it created. Retention removes expired new-format encrypted artifacts only when their HMAC sidecar is present; unauthenticated historical files are retained.
- Restore refuses non-local database hosts, refuses a pre-existing target database, requires a `visitmi_test_restore_` name, verifies archive paths against traversal, and extracts uploads under a temporary directory. It does not copy restored uploads over a live uploads mount.
- The CI job uses synthetic PostgreSQL rows and a synthetic upload fixture, checks encrypted files and sidecars, performs a disposable restore, exercises missing/corrupt HMAC, failed database backup, partial upload-archive failure cleanup, and retention behavior.
- The current CI upload fixture is `fixture.txt`, not an image-format visitor photo. The archive mechanism is file-agnostic, but a photo-specific fixture would better prove the visitor-photo use case.
- The database dump uses `pg_dump --no-owner --no-privileges`. Role definitions and grants are therefore not part of the dump; a restored database needs separately provisioned roles and the approved schema/runtime grant procedure. The restore script checks table existence and the CI adds row/table counts, but neither currently asserts restored constraints, indexes, or runtime permissions.
- The CI corruption check replaces the HMAC sidecar with an invalid value and separately tests a missing sidecar. It does not alter ciphertext while leaving the original HMAC in place; adding that case would explicitly verify tamper detection of encrypted bytes.

### Execution status

The actual Linux scripts were **not executed** here. Availability checks found `docker`, `podman`, `psql`, `pg_dump`, `createdb`, `dropdb`, `openssl`, `tar`, and `gzip` unavailable as shell commands. `wsl --list --quiet` and `bash --version` both failed with access denied (`Wsl/E_ACCESSDENIED` / `Bash/E_ACCESSDENIED`). The GitHub Actions backup job source was reviewed but no workflow run logs were available. Therefore encryption, HMAC, restore, upload extraction, failure cleanup, and retention are **BLOCKED for runtime verification**, not passed.

Recommended recovery sequence once a Linux PG18.1 runner is authorized and available:

1. Start with the CI's synthetic-only database and upload root; never select an existing database or production backup path.
2. Run `sh infra/scripts/run-backup.sh` with synthetic local connection values and a random test key.
3. Confirm both encrypted artifacts and `.hmac` sidecars exist; verify artifact mode/size and no plaintext marker is present in ciphertext.
4. Run `sh infra/scripts/verify-backup-restore.sh` with a unique `visitmi_test_restore_*` target and expected synthetic upload filename/content.
5. Compare synthetic row counts and catalog constraints/indexes; separately provision the expected roles/grants because the dump excludes ACL/ownership.
6. Alter a copy of ciphertext without updating HMAC and require restore failure before DB creation; test missing sidecar, partial backup cleanup, and retention; confirm failure exit codes and disposable DB cleanup.
7. Drop only the disposable restore database and erase only the temporary fixture/key workspace.

## Migration privilege review

The deployment workflow requires `DB_MIGRATION_USER` to equal `POSTGRES_USER`, verifies that identity is a superuser, and uses it to bootstrap/reconfigure capability roles and the runtime login. This is why the current deployment requires the database administrator credential: the job performs role creation/alteration, membership grants/revokes, runtime password activation, and schema migration in the same workflow.

A separate restricted migration identity is feasible in principle and has passed locally on PostgreSQL 18.1. `server/db/init.js` already accepts a non-superuser migration identity when it has the required `public` schema `CREATE`, is a member of `visitmi_audit_owner`, can act on/owns existing public relations, and the capability roles are pre-provisioned. The complete local initializer succeeded under such a role.

Recommended change plan (not applied):

1. Use a one-time controlled DBA bootstrap to provision `visitmi_app`, `visitmi_audit_owner`, `visitmi_audit_maintenance`, a login `visitmi_migrator`, and a separate login `visitmi_runtime`; grant only required memberships and database/schema connectivity. Do not give the migration login `CREATEDB`, `CREATEROLE`, `BYPASSRLS`, or superuser.
2. Make the deployment workflow validate role attributes, membership, schema `CREATE`, and ownership/capability over existing migration-owned objects. Fail before stopping the backend if checks do not pass.
3. Keep role bootstrap/password changes in a separately approved DBA step. Migration jobs should not create roles, change login passwords, revoke arbitrary memberships, or receive the cluster administrator password.
4. Give the migration role ownership/controlled DDL capability only over application schema objects, including the audit-owner handoff required by migration 001. Preserve append-only audit restrictions and keep the maintenance role restricted to the retention function.
5. Test all migration files and repeat runs using the deployed privilege layout on disposable PostgreSQL 18.1 and 16.15 before changing deployment. Check ownership of existing objects and extension availability; avoid blanket ownership changes without inventory.
6. Keep runtime on `visitmi_app`, separate from migration and DBA credentials. Verify runtime cannot modify audit history or perform schema DDL after restore and after new migrations.

Required PostgreSQL operations include schema/table/type/index/function DDL for migrations, selected grants, and ownership transfer/role membership for audit protections. `CREATE ROLE`, `ALTER ROLE`, and arbitrary `GRANT/REVOKE ROLE` are provisioning operations, not intrinsic requirements for each schema migration; moving them to a one-time DBA bootstrap permits the recurring migration login to be narrower. The exact owner model must be rehearsed because current migrations assume object-owner/capability-role relationships.

## Workflow protection review

Verified from repository workflow source:

- `.github/workflows/verify.yml` runs on pull requests targeting `production` and `workflow_call`, uses read-only `contents` permission, a synthetic PostgreSQL service, and synthetic backup credentials/data. Its source contains no production SSH deployment step or production environment binding.
- `.github/workflows/deploy.yml` triggers from pushes to `production` or manual dispatch, requires `verify`, then additionally gates the deployment job to `github.ref == refs/heads/production`. It declares the `production` Environment and a fixed concurrency group with `cancel-in-progress: false`.
- Deployment source uses secrets for SSH and production values; because the job declares the production Environment, environment-scoped secrets can be used, but workflow text cannot reveal whether each configured secret is actually scoped to that Environment or inherited at repository/org level.
- Migrations run after an authenticated pre-deployment backup and backend stop, before the new backend image starts; concurrent indexes run after transactional migrations. After migrations begin, deployment is forward-only and the old backend is not restarted automatically. A restore is an operator-approved recovery, not automatic rollback.

Not verifiable from repository files; requires authorized GitHub account settings access:

- Whether the production Environment has required reviewers and prevent-self-review enabled.
- Whether deployment branches are restricted to the intended protected branch/tag.
- Whether a production branch ruleset protects changes to workflows and requires checks/reviews.
- Whether deployment secrets are scoped to the production Environment and have appropriate access restrictions.
- Whether environment protection is active on the repository/plan and applies to this workflow.

These account-level gates remain **BLOCKED**. No settings were changed and no workflow/deployment was triggered.

## Active-visit policy for product-owner approval

Proposed policy text:

> A visitor may have multiple future appointments in an organization, but may have only one physically active visit there. Approval and physical arrival are separate states. An approved appointment is not physically active until an authorized arrival confirmation succeeds. Checkout closes that active visit. Rejection must not leave an active visit open; if rejection occurs after arrival, the workflow must explicitly close/resolve the physical visit and record who did so. Legacy ambiguous visits require manual review and must not be silently changed.

Current walk-in creation writes `Appointments.check_in` before host approval, while prescheduled appointments write it only on receptionist arrival. Therefore the existing `check_in` field conflates a walk-in request/arrival time with confirmed physical arrival. No constraint or semantic change was made. Before implementation, product must decide whether reception can confirm arrival before host approval and how an already-present visitor is handled if the host rejects them. Then add an explicit additive state, dual-read/write for compatibility, preflight ambiguous `check_in IS NOT NULL AND check_out IS NULL` records by approval/rejection/preschedule state, manually review ambiguous rows, and only later enforce one-active-visit with transactional locking and a partial unique index after duplicate preflight.

## Final gate table

| Gate | Status | Evidence / required next step |
|---|---|---|
| PostgreSQL 18.1 actual snapshot DDL + migrations 001–012 | **PASS with seed omission** | DDL copied from `visitmi.sql` with its three non-certified seed inserts removed; actual initializer twice; 13/13 ledger, six validated constraints, five valid indexes; synthetic org/visitor preserved. |
| Verbatim `visitmi.sql` seed path | **BLOCKED** | Seed `Organizations`/`Users` statements are not verified synthetic. Classify or sanitize those rows before running verbatim. |
| Full ordered migration rerun | **PASS** | Fixed 008 enum-cast catalog normalization; second `db:init` succeeded; 008 drift test preserves valid mismatched index. |
| Representative legacy migration fixtures | **PASS, limited** | 23 targeted tests include synthetic legacy backfill/OTP and migration 012 011-ledger path; exhaustive supported old-schema variants not represented. |
| Runtime/migration role checks | **PASS locally / production BLOCKED** | Synthetic least-privilege runtime denies writes/schema DDL (`42501`); deployment still uses configured DB administrator for migration and role provisioning. |
| Backup encryption/HMAC/restore/upload recovery | **BLOCKED** | Linux tools/runner inaccessible; source reviewed only. Restore CI should additionally assert constraints/grants and use a synthetic photo fixture plus tampered-ciphertext case. |
| Deployment order and rollback source review | **PASS, source only** | Backup → stop → migrations 001,003–012 → 002 → secret backfill → start/health checks; forward-only after first migration. No execution. |
| GitHub Environment/branch protections | **BLOCKED** | Must inspect required reviewers, prevent self-review, protected branch/rulesets, and environment secret scope in GitHub settings. |
| Active-visit invariant | **BLOCKED pending product approval** | Approve policy, define reject-after-arrival behavior, and manually classify legacy open check-ins before any new constraint. |
| PostgreSQL 16.15 | **Not tested by scope** | Explicitly excluded from this task; obtain separate PG16.15 evidence later. |
| Production data/role preflight and release authorization | **BLOCKED** | Requires explicit authorization and operator review; not performed. |

**Final recommendation: NO-GO.** PostgreSQL 18.1 evidence supports the checked DDL/migration path with snapshot seed data omitted, but backup restore was not executed, verbatim seed data is unclassified, and active-visit, production-role, GitHub-protection, and production release gates remain unresolved.

No production connection, deployment command, existing database mutation, Git staging, commit, push, or merge was performed.
