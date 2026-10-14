# Local PostgreSQL Migration Reconciliation

**Scope:** Read-only inventory of the local `visitmi` database and a proposed migration plan. No production connection was made. Migration 006 had already been applied locally before this inventory. No additional migration was executed for this report.

## Database identity and method

- PostgreSQL server version: **18.1**.
- Database: **`visitmi`**.
- Read-only inventory connection role: **`postgres`**. No password or connection string is recorded here.
- The connection configuration is loaded from the local `server/.env`; credentials were not printed.
- Catalog inventory covered public table columns, constraints, indexes, non-internal triggers, application functions, migration ledger, and counts for OTP/credential/tenant/duplicate-phone preflights. Personal rows, phone values, OTP values, credentials, and secret values were not displayed.
- Current catalog summary: 16 application tables, 117 constraints, and 40 indexes. All 40 indexes were valid and ready. One user trigger was found: `trg_audit_immutable` on `Audits`.
- This is PostgreSQL 18 evidence. It does not establish PostgreSQL 16 compatibility.

## Migration ledger

The complete local ledger contains:

```text
003-employee-vehicles-v1
004-employee-tenant-backfill-v1
006-appointment-approval-tokens-v1
009-mfa-session-hardening-v1
010-totp-login-challenges-v1
tenant-default-departments-v1
```

The baseline schema exists. Ledger entries for 001, 002, 005, 007 and 008 are absent. Do not infer from a missing ledger entry alone that no part of a migration ever ran: the catalog contains effects from some of these migrations. Conversely, do not insert missing ledger entries to conceal incomplete effects.

## Migration-by-migration status

| Migration | Status | Catalog/data evidence | Reconciliation note |
|---|---|---|---|
| 001 security and constraints | **Partially applied / ledger absent** | OTP security columns and check exist; `FileAssets` exists; encrypted-secret columns exist; `Appointments_employee_org_fkey` and appointment checks exist and are validated; audit immutability trigger/function exist. However, `visitmi_prune_audits()` is absent, `Audits` is owned by `postgres` rather than `visitmi_audit_owner`, and `visitmi_app` lacks SELECT/INSERT on `Audits`. One OTP row still has `purpose='legacy'`; there are zero plaintext OTP values. One inactive user has a plaintext TOTP secret and no encrypted active TOTP secret. | Do not rerun until the single legacy-purpose OTP row and TOTP backfill are explicitly accounted for. Migration 001 would expire/clear OTP material on that legacy row and changes audit ownership/grants/functions. Encryption backfill is a separate script and remains incomplete. |
| 002 concurrent indexes | **Partially applied / ledger absent** | Three expected indexes exist and are valid: active walk-ins, pending review, and FileAssets byte accounting. `EmailOtp_email_purpose_lookup_idx` is absent. No invalid/not-ready indexes were found. | Run only in psql autocommit mode, outside a transaction. The migration checks valid index definitions and only removes invalid named indexes. |
| 003 employee vehicles | **Applied and verified** | Ledger entry exists; `EmployeeVehicles`, its expected columns, tenant FK, and vehicle indexes exist and are valid. | No action proposed. |
| 004 employee tenant backfill | **Applied; two rows remain without organization** | Ledger entry exists. Two `Employee` rows have a user but no organization; both related users also have no organization, so migration 004 has no authoritative source value to copy. No employee rows with a known related user organization were left unbackfilled. | Preserve these rows. Do not guess or assign an organization. Their null tenant state is unresolved business/data cleanup, not a backfill candidate from current data. |
| 005 appointment constraint validation | **Schema present, ledger absent** | `Appointments_employee_org_fkey`, `chk_appointment_approve_reject_conflict`, and `chk_appointment_checkin_checkout_order` all exist and are validated. | Exact intended effects are present. The migration can be rerun after definition checks to verify and record its ledger entry; do not insert the ledger row manually. |
| 006 appointment approval tokens | **Applied and verified** | Ledger entry exists; `AppointmentApprovalTokens`, composite appointment index, expiry index, and tenant FK exist and are valid. | This is the fix for the reported local `42P01`. No further action proposed. |
| 007 tenant relationship constraints | **Partially applied / ledger absent** | `appointments_visitor_tenant_fkey` is present and validated; `Visitors_id_organization_id_key` exists and is valid. `Employee_user_tenant_fkey`, `Employee_department_tenant_fkey`, `Users_id_organization_id_key`, and `Departments_id_organization_id_key` are absent. Read-only mismatch counts were zero for employee→user, employee→department, and appointment→visitor. | Preflight is clean for observed non-null references. Run exact migration only after checking index-name drift and the rows with null tenant/user relationship. No existing rows should be rewritten by this migration. |
| 008 staff phone uniqueness | **Blocked by existing data / ledger absent** | Required index is absent. Read-only preflight found **1 duplicate group, 2 staff rows, in 1 organization; both rows are active**. Stored phone values match exactly; no formatting variants or canonical-format collision were found. Values and identities were not exposed. | The migration encodes uniqueness for staff phone per organization; it allows the same phone in another organization and does not include visitors. Repository QA requirements also call for duplicate staff phone rejection. The two existing active records require an explicit owner decision before creating the unique index. Do not delete, merge, or edit either record automatically. |
| 009 MFA session hardening | **Schema migration applied; secret backfill incomplete** | Ledger entry exists. `session_version`, `totp_pending_secret_enc`, and `totp_pending_expires_at` exist. There is one inactive plaintext TOTP secret and no encrypted active TOTP secret; one pending secret field is populated. No plaintext Google OAuth credentials were found; no encrypted Google OAuth rows were counted. | Migration 009's schema effects are present, but credential encryption is a separate backfill. Do not mark credential backfill complete until the reviewed script runs with the local encryption key and post-backfill counts show no plaintext. Never print or place the key in this report. |

Migration 010 is outside the requested 001–009 reconciliation but was inspected: its ledger entry, `TotpLoginChallenges` table, and expiry index exist and are valid.

## Migration 001 safety assessment

The exact SQL in `server/db/migrations/001_security_and_constraints.sql` is transactional (`BEGIN`/`COMMIT`, 3-second lock timeout, 15-second statement timeout). It adds OTP security fields and the attempts check; adds encrypted-secret/TOTP protection columns; backfills employee organization IDs only from linked users with an organization; creates/validates appointment constraints and `FileAssets`; transfers audit ownership; revokes runtime audit mutation rights; creates the append-only trigger and retention function; then inserts the ledger row.

The current OTP aggregate is four rows: zero plaintext codes, three hashed-code rows, and one `legacy` purpose row. The migration's `UPDATE` predicate would mutate **one** row because it has legacy purpose, even though no plaintext code remains. The row would remain present, but its code/hash would be cleared and its expiry/cooldown set to the current time. This may invalidate a local test/recovery fixture; preserve or explicitly retire that fixture before running 001. No row values were inspected or disclosed.

Secret counts confirm that encryption backfill is not complete: one inactive TOTP secret remains in the legacy plaintext column, with zero plaintext Google OAuth credential rows. The encrypted-secret backfill script locks and updates users/employees in a transaction, encrypts legacy fields, clears plaintext fields, and may convert an inactive TOTP secret to expired pending enrollment. Its data effects must be backed up and verified separately from migration 001. A successful schema migration is not proof of successful encryption or decryptability.

Audit state is also partial: the append-only trigger and trigger function exist, but the trigger function is owned by `postgres`; the expected retention function is absent; `Audits` is owned by `postgres`; and `visitmi_app` has neither SELECT nor INSERT privilege on `Audits`. The three capability roles exist as NOLOGIN roles. Migration 001 must be reconciled and permissions verified before claiming the intended audit policy is active. Current privilege checks were metadata-only; no mutation test was run.

## Migration 008 duplicate-phone investigation

Migration 008's SQL groups by `(organization_id, phone)` for staff roles `admin`, `employee`, `user`, and `receptionist`. The single group contains two active staff rows in the same organization. The database `phone` type is `bigint`; both stored values are exactly equal. Canonical digit normalization found no formatting collision. No phone value, staff name, email, or organization ID is included here.

The intended migration rule is one staff record per phone number within an organization; sharing across organizations and with visitors is permitted by its predicate. The application normalizes Indian phone inputs to ten digits before save. Existing data still requires an authorized business owner to decide which active record should retain the number or whether this organization uses a legitimate shared line. The reconciliation must be manual and preserve both staff records unless the owner authorizes a specific data change. Migration 008 must remain blocked until an explicit decision and a zero-duplicate preflight.

## Dependency-aware plan for 001–009

**Execution is not approved by this report.** Before each SQL operation, make a local database backup and verify the database name/server version/role again. Use the exact checked-in migration file; do not hand-edit the ledger. Each transactional migration can roll back its own transaction on failure, but earlier successful files remain committed. There is no automatic reverse migration. Recovery is forward-only: fix the cause, rerun the idempotent migration, or restore only from an explicitly approved local backup.

| Order | Proposed operation and prerequisites | Expected effects and data impact | Transaction boundary | Verification / recovery |
|---:|---|---|---|---|
| 1 — 001 | Verify roles (`visitmi_app`, `visitmi_audit_owner`, `visitmi_audit_maintenance`) and schema grants. Review the single legacy OTP row count and approve its invalidation. Verify `APP_ENCRYPTION_KEY` is provisioned locally without displaying it. Then run `psql "$LOCAL_VISITMI_DSN" -v ON_ERROR_STOP=1 -f server/db/migrations/001_security_and_constraints.sql`. | Completes OTP fields/check; adds missing secret protection columns/employee tenant column; creates missing constraints/FileAssets; assigns audit owner/grants/trigger/retention function; invalidates one `legacy` OTP row; may backfill employee organization only where linked user has an organization. | One SQL transaction; fails/rolls back as a unit. The separate secret encryption script is not part of this file. | Before/after compare counts only: OTP plaintext and legacy rows, employee organization-null counts, constraints, FileAssets, audit function owner and privileges. If error, transaction should roll back; inspect error, do not write a migration ledger row manually. |
| 2 — 003 | Already verified. If a future rerun is needed, require organization/Users tables and `visitmi_app`; run the exact migration file. | Creates employee vehicle table/FK/indexes/grants. Does not migrate visitor vehicle rows. | Transaction in file. | Compare expected table, FK, indexes and ledger. On failure, fix cause and rerun; retain existing table/data. |
| 3 — 004 | Already recorded. Recheck linked user organization counts. Run only if ledger/schema review approves. | Copies organization IDs only from linked Users with a non-null organization. Current two null-organization employee rows have linked users with null organization; they remain unchanged. | Transaction in file. | Compare number of eligible employee rows before/after and remaining null count. Do not invent tenant IDs. |
| 4 — 005 | Verify the three exact constraint definitions. Current three constraints are validated. Run exact file to validate/check and write the ledger entry only if output succeeds. | Validates appointment FK and two checks; no row updates/deletes. | Transaction in file with lock/statement timeouts. | Confirm all three `pg_constraint.convalidated=true`, then confirm ledger row. Failure rolls back this file; do not mark applied. |
| 5 — 006 | Already applied and verified. | Approval token table/index/FK and runtime grants; no existing appointment rows changed. | Transaction in file. | Check relation, FK/index definitions, runtime grants and ledger. No further execution planned. |
| 6 — 007 | Recheck duplicate composite keys/index-name definitions and zero tenant mismatch counts. Current mismatches are zero, but Users/Departments key indexes and two Employee FKs are missing. | Creates three composite unique indexes and tenant FKs. Validates FKs where data permits. No row updates/deletes; it may leave constraints NOT VALID and emit notices if future preflight finds drift. | Transaction in file. | Verify exact index definitions, all three tenant FKs and `convalidated`; verify ledger only after the file succeeds. If a legacy mismatch appears, stop and reconcile explicitly; do not modify rows automatically. |
| 7 — 008 | Blocked until an owner resolves the one duplicate group. Preflight must report zero duplicate `(organization_id, phone)` groups and index-name shape must be checked. | Adds tenant-scoped unique staff phone index; preserves all records. The current migration deliberately fails without cleanup. | Transaction in file. | Verify exact predicate/key/table, valid state and ledger. A duplicate failure rolls back this migration; do not drop valid indexes or edit staff data without approval. |
| 8 — 009 | Already recorded/schema verified. Verify a backup and review current plaintext TOTP aggregate before rerun. | Adds session/pending MFA fields if absent; moves inactive **encrypted** TOTP values to expired pending state. Does not encrypt plaintext itself. | Transaction in file. | Confirm all three columns, session version defaults, pending-state counts and ledger. For encryption, separately run the reviewed backfill and verify zero plaintext TOTP/OAuth rows plus decrypt compatibility without logging values. |
| Separate — 002 | After prerequisite tables/columns from 001 are verified, run the exact psql script with autocommit: `psql "$LOCAL_VISITMI_DSN" -X -v ON_ERROR_STOP=1 -f server/db/migrations/002_concurrent_indexes.sql`. Never wrap it in `BEGIN` or call it through a transaction. | Creates four indexes concurrently; current expected count is three of four, with the OTP lookup index missing. No application rows are changed. The script records its ledger entry after indexes finish. | Each concurrent index command runs outside a transaction; interrupted creates may leave invalid indexes. | Check all four definitions and `indisvalid/indisready`. The script removes only known invalid named indexes; valid drift causes a stop. Rerun after correcting the identified cause; never drop a valid index automatically. |

The code initializer's order is 001, 003, 004, 005, 006, 007, 008, 009, 010, then 002 concurrent indexes. A safe reconciliation should follow that dependency order, but **stop at 008** until the duplicate-phone decision is approved. Do not use `npm run db:init` as a shortcut before resolving the migration-008 blocker and the migration-001 data effect.

## Verification queries for an approved reconciliation

These are read-only checks to run against the explicitly confirmed local database after each approved phase. They do not expose rows:

```sql
-- Identity and ledger
SELECT current_setting('server_version'), current_database(), current_user;
SELECT id FROM public."SchemaMigrations" ORDER BY id;

-- Required relations and MFA columns
SELECT name, to_regclass(format('public.%I', name)) IS NOT NULL AS present
FROM unnest(ARRAY['AppointmentApprovalTokens','EmployeeVehicles','FileAssets',
                  'TotpLoginChallenges','EmailOtp']) AS x(name);
SELECT column_name FROM information_schema.columns
WHERE table_schema='public' AND table_name='Users'
  AND column_name IN ('session_version','totp_secret_enc',
                      'totp_pending_secret_enc','totp_pending_expires_at',
                      'google_access_token_enc','google_refresh_token_enc');

-- Constraint validation and index health
SELECT conname, convalidated FROM pg_constraint
WHERE conname IN ('Appointments_employee_org_fkey',
                  'chk_appointment_approve_reject_conflict',
                  'chk_appointment_checkin_checkout_order',
                  'Employee_user_tenant_fkey','Employee_department_tenant_fkey',
                  'appointments_visitor_tenant_fkey');
SELECT c.relname, i.indisvalid, i.indisready, pg_get_indexdef(i.indexrelid)
FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN
 ('Appointments_active_walkins_idx','Appointments_pending_review_idx',
  'FileAssets_org_active_bytes_idx','EmailOtp_email_purpose_lookup_idx',
  'Users_org_staff_phone_key');

-- OTP / secret backfill counts only; never select secret values
SELECT count(*) FILTER (WHERE otp IS NOT NULL) AS plaintext_otp_rows,
       count(*) FILTER (WHERE purpose='legacy') AS legacy_otp_rows
FROM public."EmailOtp";
SELECT count(*) FILTER (WHERE totp_secret IS NOT NULL) AS plaintext_totp_rows,
       count(*) FILTER (WHERE google_access_token IS NOT NULL OR google_refresh_token IS NOT NULL) AS plaintext_google_rows
FROM public."Users";

-- Duplicate phone count only; never select phone/name/email
SELECT count(*) AS duplicate_groups FROM (
  SELECT organization_id, phone FROM public."Users"
  WHERE organization_id IS NOT NULL AND phone IS NOT NULL
    AND role IN ('admin','employee','user','receptionist')
  GROUP BY organization_id, phone HAVING count(*) > 1
) d;
```

## Current blockers and stop conditions

1. **Do not execute more migrations yet.** This report is the approval checkpoint requested by the task.
2. Migration 001 would invalidate one legacy-purpose OTP record and the separate encryption backfill must handle one inactive plaintext TOTP secret. Confirm that local fixture/test data can be retired and that the local encryption key is recoverable before approval.
3. Migration 008 is blocked by two active staff records sharing one exact phone within one organization. Decide the intended owner of that phone; no personal data was printed or changed.
4. Migration 007 has zero observed tenant mismatches, but its supporting composite indexes and two employee tenant FKs are missing. Review index-name drift before execution.
5. Migration 004 leaves two rows with no authoritative organization because their linked users also lack one. Do not assign one automatically.
6. Audit protection is incomplete for the `visitmi_app` role: retention function absent, audit owner is `postgres`, and the role currently has no SELECT/INSERT grants. Reconcile and test these before treating runtime audit permissions as valid.
7. The DB is PostgreSQL 18.1. PostgreSQL 16 verification remains separate and is not established by this local inventory.

After explicit approval, execute the exact migrations in order, stop at the first error, preserve the before-migration backup, and verify each file's intended objects before continuing. Only after reconciliation and separate approval should tests run: migration parity, database integration, tenant isolation, appointment approval, MFA session, and duplicate phone suites.

## Tests

No tests were run for this inventory. It was catalog/read-only SQL only. No integration or migration-runner test is claimed.
