# Database Audit

Status: PARTIAL; no database was modified or connected to in this audit pass.

## Migration source review
Targeted review covered the ordered initializer and migrations 002 and 008–012. The initializer records transactional migrations through 012 and runs concurrent-index migration 002 separately after transactional migrations. server/tests/migrationParity.test.js asserts this ordering and canonical ledger count. This is source/test review, not a current live rehearsal.

### Migration 008
The migration checks duplicate staff-phone groups and fails before enforcing organization-scoped uniqueness. Existing report docs/reviews/PRE_PUSH_REMEDIATION_REPORT.md records two duplicate groups/four active local staff records and says migration 008 was not run against the existing local database. That record was not refreshed in this pass. Do not apply migration 008 to an existing database until duplicates are rechecked and an approved resolution exists.

### Migration rehearsal evidence
docs/qa/FINAL_RELEASE_SAFETY_REVIEW.md records a prior disposable PostgreSQL 18.1 rehearsal of snapshot DDL (unclassified seed INSERTs omitted), baseline and migrations 001–012, migration rerun, synthetic record preservation, six validated constraints, five valid indexes, and restricted-role denials. This is existing evidence, not a rehearsal executed during this audit. PostgreSQL 16.15 remains unverified.

The SQL snapshots/dumps were not opened for row data. No existing local or production database was contacted.

## Risks
- Migration 008 remains data-dependent and can fail on duplicate staff phones.
- Full supported historical upgrade-shape coverage is not established by this pass.
- PG18.1 evidence does not certify PG16.15.
- Runtime grants/audit denials were previously exercised on disposable PG18.1 per the prior report; not rerun here.
- Active-visit uniqueness semantics still require product approval and legacy classification.
- Current database schema/ledger state is unknown because no database was accessed.

## Verification
The database-independent test command recorded in TEST_COVERAGE_AUDIT.md passed 19/19. This is not migration rehearsal.

Database readiness: NO-GO/BLOCKED pending PG16.15 disposable rehearsal, approved duplicate handling, supported legacy upgrade matrix, and separately authorized production preflight.

## Complete codebase review continuation — 2026-10-13

Current source audit remains PARTIAL / NO-GO. Refreshed client ESLint reports 130 errors and 11 warnings in 30 files (88 `no-explicit-any`, 42 `react-refresh/only-export-components`, 11 `react-hooks/incompatible-library`). `npm run build` passed. A selected database-independent Node test batch reported 23 pass / 1 loopback WebSocket failure under the restricted sandbox; the isolated Socket.IO test passed 2/2 when loopback networking was permitted. PostgreSQL, HTTP+DB integration, Playwright, GitHub Actions, and production protection settings were not verified in this pass.

New targeted P2 finding: public directory routes `server/routers/visitorRoutes.js:38-39` are not mounted behind a lookup rate limiter in `server/app.js`; response fields are minimized and SQL is organization-scoped, but public host enumeration remains unbounded. Socket session disconnect uses a process-local registry and requires shared revocation if backend instances are added. Twenty-six tracked visitor-photo artifacts remain unclassified; contents were not inspected. Current Git scope is 318 tracked + 96 untracked paths; no staging or history changes occurred. This addendum supersedes earlier statements in this report that the current audit was only at the prior snapshot; it does not certify full file or diff review.
