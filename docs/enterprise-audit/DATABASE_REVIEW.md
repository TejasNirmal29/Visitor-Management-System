# PostgreSQL database review

## Schema inventory

Baseline (`server/db/init/visitmi.sql`) defines Plans, Organizations, Users, Departments, Employee, Receptionist, Visitors, Appointments, Notifications, Audits and EmailOtp. Security migration 001 adds OTP state/encryption fields, tenant constraints, audit role enforcement and FileAssets. Migration 003 adds EmployeeVehicles. `SchemaMigrations` is defined by the compatibility bootstrap (`visitmi_migration.sql`). Verify schema drift before changing any existing tenant database; a tracked root `visitmi.sql` is a separate dump-style artifact and is not the canonical schema source.

## Strengths

- UUID organization ownership is represented on major entities; appointment and employee relationship integrity has composite key support in migrations.
- Core appointment, dashboard and analytics query paths include organization predicates and joins that pair on tenant ID.
- Migrations 001/003/004/005 exist; 002 runs concurrent indexes outside a transaction and inspects PostgreSQL catalogs before removing invalid index remnants.
- OTP row locking and transactional use of protected actions prevent concurrent replay; service tests verify it.
- DB role design separates runtime capability role and audit ownership/maintenance; security migration integration test asserts audit modification denial.

## Findings and risks

1. **Canonical migration path differs:** `.github/workflows/deploy.yml` applies baseline, 001, 003, 004, 005, then 002. `server/db/init.js` applies baseline conditionally, compatibility SQL, grants, 001, 003, 004 and `applyConcurrentIndexes`; it does not execute 005. Ensure both entry points converge and migration ledger records the same version state.
2. **Application-level tenant checks remain essential:** no RLS policies found. Composite tenant constraints protect selected links, but not every relation such as department/user/visitor ownership. Audit all FKs against actual expected tenant relationships and add composite constraints where valid historical rows permit it.
3. **Migration 005 is a deliberate release gate:** it validates employee-org FK, approval/rejection conflict and check-in/checkout ordering. Historical invalid rows will stop validation rather than be silently rewritten. Do not infer a clean production catalog from source; data-level checks must be approved and read-only.
4. **Indexes:** 002’s intended set covers active walk-ins, pending review, FileAssets storage and OTP lookups. No EXPLAIN or production index inventory was run here. Confirm predicates/order and actual query plans from representative synthetic data before more indexes; avoid index proliferation.
5. **FileAssets integration gap:** table and index exist, but runtime path observed updates Organizations.storage_used based on uploaded file size. FileAssets was not found in runtime services. Deletion/replacement reconciliation, quota correctness and file lifecycle are therefore NOT VERIFIED and can drift.
6. **Growth/retention:** audit pruning function supports 365-day deletion but no scheduled caller was found. Appointments, visitor profiles, OTP rows and file rows need documented retention and deletion jobs. Avoid partitioning until measured volume/query pressure justifies it.
7. **Transaction safety:** visitor upsert uses advisory transaction lock and scoped transaction. Other operations need concurrency review (e.g. role/user capacity locks); no database stress or deadlock test was run in this audit.
8. **Schema constraints vs legacy data:** migration uses NOT VALID then later validation. This is a safe staged method, but requires explicit violation counts and approved remediation for any historical anomalies before validation.

## Required checks before schema release

- Use disposable PostgreSQL 16 matching production major version; apply canonical baseline + all migrations twice and compare catalogs.
- Test valid/invalid historical appointment records and ensure validation succeeds only after controlled synthetic cleanup.
- Compare `pg_constraint.convalidated`, index `pg_index.indisvalid/indisready`, table/sequence grants, owner and tenant-relationship coverage.
- Run application integration tests using restricted runtime role; verify it cannot create/alter/drop schema objects or update/delete/truncate Audits.
- Verify encrypted TOTP and OAuth fields are decryptable with correct row-bound context, reject tampering and preserve rollback limitations.
- Add automated migration workflow equivalence test so db:init and deployment cannot drift.

No database connection or migration was run in this audit. Refer to the prior task context only as historical report; this deliverable’s evidence is current source inspection.
