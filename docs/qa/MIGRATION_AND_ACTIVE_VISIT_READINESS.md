# Migration and Active-Visit Readiness Review

**Review date:** 2026-10-13
**Release decision:** **NO-GO**

## Summary

The full local initialization and migration sequence through 012 was rehearsed twice on disposable PostgreSQL 18.1 databases, including the separately executed concurrent-index step. The first fresh run succeeded, but the second run exposed a PostgreSQL catalog-format mismatch in migration 008. The migration was corrected to ignore only the explicit enum cast emitted by `pg_get_expr`; the full ordered rerun then passed. Synthetic migration, HTTP, browser, tenant, OTP, photo, idempotency, approval, and checkout checks passed on PostgreSQL 18.1.

PostgreSQL 16.15 was intentionally not run or provisioned in this task. Production remains unmodified. Release remains NO-GO pending PostgreSQL 16.15 evidence, backup restore verification, external GitHub Environment protection verification, the approved active-visit policy, and production data/role preflights.

## Migration rehearsal evidence

Environment: local PostgreSQL **18.1**, Node.js **22.18.0**. The rehearsal used a random database name, synthetic schema sentinel, random temporary migration/runtime login roles, and no application visitor records. The database and temporary roles were removed after the test.

The actual `server/db/init.js` initializer was run twice with `NODE_ENV=test` and `VISITMI_SCHEMA_FILE=tests/fixtures/minimal-fresh-schema.sql`. The initializer applied `visitmi_migration.sql`, migrations 001 and 003–012, then migration 002's concurrent indexes outside the transactional migrations. The CI fixture deliberately provides a `Plans` sentinel, so this path skips the separate `visitmi.sql` schema snapshot to avoid treating that snapshot as a classified migration. The rehearsal verifies the migration initializer path, but does not certify the snapshot-specific fresh-install path.

Results after the second run:

- Fresh initialization: **PASS**.
- Complete initializer rerun: **PASS**.
- Ledger: **13 of 13** expected IDs present exactly once, including baseline and 001–012.
- Six required tenant/appointment constraints: **all validated**.
- Five checked indexes (the four migration 002 indexes and migration 008 staff-phone index): **all valid**.
- Runtime login: non-superuser, no database/role creation or bypass-RLS attributes, member of `visitmi_app`.
- Runtime audit `UPDATE`, audit `DELETE`, and schema creation: denied with **SQLSTATE 42501**.
- Migration 002 remained after transactional migration 012 in the initializer and ran outside a transaction.
- Migration 012's fresh, synthetic 011-upgrade, rerun, expiry, permission, foreign-key and drift checks: **5 tests passed** on PostgreSQL 18.1.

### Rerun defect found and corrected

The initial second `db:init` failed in migration 008 with `P0001`: the valid `Users_org_staff_phone_key` created on the first run was reported as drift. PostgreSQL 18.1 catalog output includes explicit `::role_types` casts on the predicate's enum literals; migration 008 normalized varchar/text casts but not this enum cast. The migration now normalizes that specific `role_types` catalog cast before comparing the predicate. It still compares target table, uniqueness, key columns/count, expression absence, and predicate, and it still preserves a valid mismatched index. The second full initialization and migration 008 mismatch-preservation regression test passed after this fix.

The fresh full-chain fixture is synthetic and contains no real user rows. A separate migration 012 test applies 012 to a synthetic 011 ledger/schema. Neither establishes compatibility with every historical production schema variant or production data condition; the `visitmi.sql` snapshot path also remains unverified here.

## Commands executed

From `server/`, after the migration 008 correction:

```powershell
node --test tests/securityMigration.integration.test.js tests/migrationParity.test.js tests/receptionistMigration012.integration.test.js tests/receptionistHttp.integration.test.js
```

Result: **23 passed, 0 failed, 0 skipped** (including migration parity, migration 012 fresh/upgrade/rerun/drift checks, real HTTP/Playwright cases, least-privilege migration checks, and legacy synthetic-row constraints).

```powershell
node --test tests/visitorTenant.integration.test.js
```

Result: **15 passed, 0 failed, 0 skipped**. Includes visitor/profile reuse, appointment approval and rejection token behavior, cross-tenant checks, concurrent prescheduled arrival, pass-ID preservation, rejected/ineligible states, and tenant-scoped checkout.

The broader receptionist regression command was also executed during this review:

```powershell
node --test tests/visitorTenant.integration.test.js tests/migrationParity.test.js tests/receptionistCheckIn.routes.test.js tests/visitorPhotoRequired.test.js tests/emailOtp.integration.test.js tests/receptionistHttp.integration.test.js tests/receptionistMigration012.integration.test.js
```

Result before the migration 008 correction: **49 passed, 0 failed, 0 skipped**. The post-correction focused commands above cover migration 008 and the critical appointment lifecycle tests.

The actual browser scenario is part of `receptionistHttp.integration.test.js`: local Vite and Chromium call the real Express app and disposable PostgreSQL database, with SMTP delivered to a loopback sink and external requests blocked. It covers New Visitor, Returning Visitor, and Prescheduled Visitor, shared-phone disambiguation, OTP, required photo, pass preservation, duplicate click protection, ineligible repeat arrival, tablet width, keyboard navigation, and success feedback. The separate pre-existing Playwright command uses mocked API responses and is not described as full-stack verification.

No PostgreSQL 16.15 command was executed. The environment lacks local PG16 binaries and container tooling; the PostgreSQL 16.15 GitHub Actions job was inspected as configuration only and was not triggered. No load or capacity test was run. Test-suite duration is not a latency/capacity measurement.

## Appointment lifecycle and active-visit policy

The proposed rule is reasonable as an eventual invariant: one physically active visit per visitor and organization; future appointments remain unrestricted; arrival opens a physical visit; checkout closes it; rejected appointments cannot be active. No database constraint or visit-semantic change was introduced in this review.

Current behavior does not meet that definition consistently:

- Public/walk-in `checkInService` creates an appointment with `check_in` populated before a host decision; new appointments default to pending approval. Thus `check_in` currently represents a submitted walk-in/arrival request for this path, not reliably an approved physical arrival.
- Prescheduled appointments remain without `check_in` until the authorized receptionist arrival transition. That transition requires approved, non-rejected, not-yet-arrived, not-checked-out state and updates transactionally with its idempotency receipt.
- Approval is a separate state. Approval can mint a pass ID; rejection does not mint one. Existing one-time decision tokens are tested for decision binding, expiry/replay and concurrent use.
- Checkout is tenant-scoped, requires an approved appointment and a pass ID, and only updates appointments with no prior checkout. It does not itself establish whether a pending walk-in timestamp represented physical presence.
- There is no dedicated cancellation state. Legacy rows may have `check_in IS NOT NULL AND check_out IS NULL`, including pending or later-rejected walk-ins. Treating all such rows as active would produce false positives; clearing them automatically would lose history.

### Safe implementation plan after business approval

1. Confirm who can attest physical arrival, whether arrival may precede host approval, and how a host rejection after arrival is closed/audited. Define cancellation behavior too.
2. Add an explicit arrival/visit state with additive schema/API changes. Keep current `check_in` reads/writes compatible during a transition; do not reinterpret the legacy column in-place. A possible model is `arrival_requested_at` plus an authoritative `arrived_at`/`checked_out_at`, with rejection unable to leave an open active visit. Final field/state design depends on the decisions in step 1.
3. Roll out code that writes both old-compatible fields and the new explicit state, then update appointment, dashboard, checkout, export, and notification consumers. Preserve old-client behavior until the compatibility window ends.
4. Run read-only, tenant-scoped preflight counts for open check-ins grouped by approval/rejection/preschedule state and age. Produce a masked report and have an operator resolve each ambiguous legacy group. Do not auto-close, approve, reject, or reclassify records.
5. Backfill only records with an approved deterministic mapping, transactionally and with before/after counts plus an audit trail. Leave ambiguous rows quarantined for explicit review.
6. Enforce the active-visit rule first in a transaction using row/advisory locking. Once data is clean and all writers use the new state, consider a partial unique index on visitor + organization for open physical visits. Build concurrently after a duplicate preflight. Keep multiple future appointments unrestricted.
7. Test simultaneous arrival through both walk-in and preschedule paths, checkout/re-entry, rejection races, legacy rows, tenant isolation, and old-client compatibility before considering enforcement.

## Deployment readiness review

Source review of `.github/workflows/verify.yml` and `.github/workflows/deploy.yml` found:

- Deployment requires the verification workflow to succeed, is limited by its job condition to the production branch, names the `production` GitHub Environment, and uses non-cancelling deployment concurrency.
- The production workflow stops the backend, creates an authenticated encrypted pre-deploy backup, applies baseline and migrations 001, 003–012, and then migration 002's concurrent indexes before running encrypted-secret backfill and starting the selected backend image. It waits for backend, frontend, and Nginx health checks.
- After migrations begin, the workflow deliberately refuses automatic old-backend/database rollback because the previous backend is incompatible with HMAC-only OTP storage. Recovery is forward-only; restoring a database must be an explicitly approved operation.
- Runtime login is validated as a restricted member of `visitmi_app`; however, the workflow currently requires `DB_MIGRATION_USER` to equal the configured `POSTGRES_USER` administrator and requires administrator/superuser readiness for role provisioning. This is a production security/operations prerequisite and does not demonstrate least-privilege migration login in production.
- The workflow runs the authenticated backup before migration, but the production workflow itself does not demonstrate a restore. Backup restore readiness remains unverified by this task.
- YAML source declares a PostgreSQL 16.15 service in verification, but no Actions execution evidence was collected here. GitHub Environment reviewers, prevent-self-review, protected deployment branches, secret scoping, and branch rulesets cannot be established from checked-in source; account settings remain **BLOCKED**.

## Remaining blockers and release gates

| Gate | Status | Evidence / next action |
|---|---|---|
| PostgreSQL 18.1 full fresh migration chain and rerun | PASS | Actual `db:init` twice; 13/13 ledger, six validated constraints, five valid indexes; disposable DB removed. |
| Migration 012 upgrade from synthetic 011 state | PASS | Direct migration integration test passed; this is a synthetic predecessor fixture. |
| Migration 008 index rerun/drift | PASS after fix | Enum-cast catalog normalization; full rerun plus valid mismatch preservation test passed. |
| Runtime role permissions | PASS locally | Synthetic runtime role denied audit UPDATE/DELETE and schema CREATE (`42501`). |
| HTTP receptionist security and concurrency | PASS on PG18.1 | Auth/tenant, OTP/photo, receipt idempotency, concurrent arrival and pass preservation tests. |
| Approval/rejection and checkout | PASS at integration/service layer | Decision token replay/concurrency/rejection and tenant-scoped checkout tests. Dedicated browser-level approval/checkout journey is not included. |
| Browser check-in journeys | PASS locally | Real Chromium + Express + PostgreSQL for new/returning/prescheduled check-in; mocked journeys are separately labeled. |
| PostgreSQL 16.15 compatibility | BLOCKED | Not run by explicit scope; obtain isolated PG16.15 execution evidence in a later task. |
| `visitmi.sql` snapshot fresh-install path and full old-schema upgrade rehearsal | BLOCKED | The CI synthetic fresh-schema initializer path and direct 011→012 were tested. Exercise snapshot-specific initialization plus representative supported legacy schemas/data before release. |
| Active-visit semantics | BLOCKED | Business decisions and masked legacy preflight/reconciliation are required before changing semantics or adding uniqueness. |
| Production migration identity | BLOCKED / high risk | Deployment currently uses the configured database administrator as migration user. Decide/approve this model or revise and rehearse least-privilege migration provisioning. |
| Backup restore demonstration | BLOCKED | Verify authenticated encrypted database and upload restore into disposable PostgreSQL before release. |
| GitHub production protections | BLOCKED | Verify required reviewers, prevent self-review, branch restrictions/rulesets, and environment-scoped secrets in GitHub settings. |
| Production data/role preflight and release approval | BLOCKED | Requires separate authorization and operator review; none was performed here. |

## Files changed in this review

- `server/db/migrations/008_tenant_staff_phone_uniqueness.sql` — normalize PostgreSQL's explicit enum cast when checking the existing index predicate, while retaining strict drift rejection.
- `docs/qa/MIGRATION_AND_ACTIVE_VISIT_READINESS.md` — this report.

Integration test harnesses and migration 012 changes cited above were already present in the worktree from the preceding verification work. No existing local database or production system was modified. No changes were staged, committed, pushed, merged, or deployed.

**Final recommendation: NO-GO.** PostgreSQL 18.1 synthetic evidence is materially stronger after the full-chain rerun, but it does not substitute for PostgreSQL 16.15 verification, restore demonstration, production protection/role verification, or approved active-visit semantics.
