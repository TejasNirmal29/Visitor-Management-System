# Receptionist Quick Check-in Full-Stack Verification

## Decision

**NO-GO for production.** The receptionist flows passed real HTTP, PostgreSQL, and browser checks on local PostgreSQL 18.1 with synthetic data. PostgreSQL 16.15 parity was not verified, and the active-visit policy still needs a product decision before a cross-appointment uniqueness rule can be considered.

No production system was contacted. The application test fixtures created uniquely named local disposable databases and dropped them after each run. Browser email was delivered only to a loopback SMTP sink; external requests were blocked.

## Environment and commands

- Local database server: **PostgreSQL 18.1**. A read-only connection probe returned version, database identity, and the presence of `visitmi_app`; it did not read rows from the existing `visitmi` database.
- Node.js: **22.18.0**.
- Browser: installed local Playwright Chromium.
- PostgreSQL 16.15, `psql`, Docker, and Podman were unavailable in the local environment.

Final consolidated command, run from `server/`:

```powershell
node --test tests/visitorTenant.integration.test.js tests/migrationParity.test.js tests/receptionistCheckIn.routes.test.js tests/visitorPhotoRequired.test.js tests/emailOtp.integration.test.js tests/receptionistHttp.integration.test.js tests/receptionistMigration012.integration.test.js
```

**Result: 49 passed, 0 failed, 0 skipped.** Elapsed test time was about 11.8 seconds; this is test-suite runtime, not a service capacity or latency benchmark.

The existing mocked browser journey command, run from `client/`, was:

```powershell
npx playwright test -g "pre-schedule workflow|receptionist returning visitor search|approved prescheduled visitor check-in"
```

**Result: 3 passed.** These tests use mocked API responses. They are separate from the real-stack browser run below.

## Real HTTP and authorization results

`server/tests/receptionistHttp.integration.test.js` starts the actual Express app with its real cookies, JWT/session lookup, CSRF, role and tenant middleware, route validation, controllers, services, upload middleware, PostgreSQL, audit writes, and email sender. It seeds synthetic users and tenants in a fresh disposable database and runs a minimal SMTP receiver bound to loopback.

Verified over HTTP:

- No session: **401**. Admin, user, and receptionist roles can perform permitted check-in lookups; an employee role is denied with **403**.
- Organization inactive: **403**.
- Client-supplied `organization_id` is ignored; the session tenant controls results.
- Search with a shared phone returns both profiles separately and masks phone numbers; email/full phone are absent from search results.
- Cross-tenant visitor UUID, appointment UUID, and pass ID do not resolve. Cross-tenant OTP and check-in attempts return not-found responses and leave no uploaded files.
- Protected visitor photo: owner tenant can retrieve it; another tenant receives **404**; unauthenticated access receives **401**.
- OTP: correct, incorrect, expired, replayed, wrong visitor and wrong appointment cases were exercised. Simultaneous verification yielded one success and one replay rejection. Existing service tests also verify purpose/tenant scoping, attempt limits, concurrent consumption, and rollback with a failed protected action.
- Failed check-in caused by a synthetic storage-limit/database transaction error returned **400**, created no appointment, and retained the OTP. Retrying with the same request key after restoring the fixture limit succeeded.
- Photo multipart: missing file, invalid JPEG signature, unsupported MIME type, oversized file, and valid image were exercised. Invalid uploads returned **400** or **413**, left no temporary upload, and did not create appointment rows.
- Same idempotency key and same payload was submitted concurrently: both callers received the successful result (one replay), with one appointment only. Reusing the key with a changed payload returned **409**. A retry after OTP consumption returned the prior idempotent result.
- Two different keys concurrently targeting one approved appointment produced one successful arrival and one rejected request; exactly one check-in transition was persisted.
- Reusing the same idempotency key in two different organizations created separate tenant-scoped receipts, confirming the `(organization_id, idempotency_key)` scope.
- A second appointment lookup after arrival reports the appointment ineligible. Existing pass ID was unchanged.

## Migration 012

`server/tests/receptionistMigration012.integration.test.js` executes the actual migration SQL against a newly created local disposable PostgreSQL 18.1 database. The synthetic baseline includes the migration ledger and the required composite appointment key; it is not a complete replay of migrations 001–011.

Verified:

- Fresh baseline application records migration 012.
- Upgrade from a synthetic ledger containing the baseline and migrations 001–011 results in the expected 13 entries.
- Full migration rerun succeeds without duplicate ledger entries.
- The receipt default lifetime is 24 hours; expired receipts are rejected and deleted on lookup.
- Composite appointment/organization foreign key, delete behavior, primary key, valid nonunique expiry index, and expected `visitmi_app` table privileges are present.
- Existing wrong expiry-index column, wrong fingerprint type, missing fingerprint column, and wrong expiry default cause migration failure. The migration transaction rolls back and does not drop/recreate the unexpected index.

The migration was strengthened because `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` do not validate an already existing object's definition. It now checks catalog metadata before granting access and recording migration 012. **This was verified on PostgreSQL 18.1 only.** PostgreSQL 16.15 syntax and behavior remain BLOCKED pending an isolated 16.15 runner.

The grant requires the pre-provisioned `visitmi_app` role. The local synthetic test confirmed that role exists and can perform the required table operations; it did not validate production role provisioning.

## Real browser results

The full-stack Playwright case in `server/tests/receptionistHttp.integration.test.js` launches local Vite and Chromium and uses the real Express/PostgreSQL server—no API route mocks. The browser is restricted to those local origins, and OTP messages go to the local SMTP sink.

**Result: passed** for:

- New Visitor: real password login, photo selection, host search, email OTP, and appointment creation.
- Returning Visitor: shared-phone results remain distinct, identity confirmation, saved-email OTP, required photo guard, host selection, and check-in.
- Prescheduled Visitor: real pass lookup, identity confirmation, OTP, required photo, arrival transition, and existing pass preservation.
- Double-clicking the returning check-in action generated one HTTP POST.
- A fresh lookup after arrival showed the appointment blocked from another check-in.
- Tablet width **768 px** had no horizontal overflow; keyboard Tab reached a control.
- Success toasts appeared for the real operations. Existing separate mocked journeys cover responsive widths and additional status/error UI states; the real-stack browser run did not exercise every failure presentation at every viewport.

This is functional acceptance coverage, not an accessibility certification or load test.

## Verified defect and fix

An invalid image signature produced a plain `Error` carrying `statusCode = 400`. The global error handler treated it as an unexpected failure and returned **500**. The signature validator now forwards an operational `ApiError(400, ...)`; the direct HTTP test confirms the intended **400** response and temporary-file cleanup.

The real app imports the birthday cron module. That schedule is now disabled only when `NODE_ENV=test`, allowing the real-HTTP test worker to exit cleanly; production scheduling behavior is unchanged.

## Active-visit policy

No active-visit constraint was added. The existing data model does not cleanly separate approval from physical arrival: the current walk-in service writes `check_in` when creating the appointment, while approval is stored independently. Prescheduled appointments have `check_in` unset until arrival. A pending walk-in can therefore have a non-null check-in timestamp, and legacy rows may also be stale.

Proposed policy for product approval:

- Pending and approved future appointments without an arrival timestamp are not active visits.
- A visitor is physically present only after a successful arrival transition; that visit remains active until checkout.
- Rejected or explicitly cancelled appointments are not active. Cancellation is not currently represented by a dedicated state.
- A second visit for the same visitor and organization should be blocked while one visit is active, regardless of whether the active visit began as a walk-in or preschedule.
- Before enforcing this in the database, separate approval from arrival semantics or otherwise define how pending walk-ins are classified, and preflight legacy `check_in IS NOT NULL AND check_out IS NULL` rows for stale/rejected records.

This proposal needs business approval and legacy-data review before adding an application guard or partial unique index.

## Files changed for this verification

- `server/db/migrations/012_checkin_idempotency.sql` — validate pre-existing table, column/default, key, foreign-key, and index definitions without destructive repair.
- `server/middlewares/upload.middleware.js` — return the correct operational 400 for invalid photo signatures.
- `server/config/socket.js` — suppress the scheduled birthday task only in the test environment.
- `server/tests/receptionistHttp.integration.test.js` — new real Express/PostgreSQL/SMTP/Playwright synthetic integration suite.
- `server/tests/receptionistMigration012.integration.test.js` — new disposable migration 012 verification suite.
- `docs/qa/RECEPTIONIST_FULL_STACK_VERIFICATION.md` — this report.

The shared worktree already contained many unrelated user modifications; none were reset, staged, committed, pushed, merged, or deployed.

## Remaining blockers

1. Run this full integration and migration suite on PostgreSQL 16.15 using an isolated runner.
2. Rehearse the full real migration chain through 012 on a complete synthetic schema; the migration 012 fixture only provides its direct predecessor objects and ledger.
3. Approve the active-visit rule and classify legacy walk-in/check-in rows before introducing a cross-appointment uniqueness rule.
4. Production role provisioning, migration execution order, and production deployment compatibility remain unverified here.

**Final recommendation: NO-GO for production until these blockers are closed.** No performance capacity claim is made.
