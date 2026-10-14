# Receptionist Quick Check-in Results

## Summary

The authenticated Check-in page now exposes **New Visitor**, **Returning Visitor**, and **Prescheduled Visitor**. New Visitor continues using the existing check-in form. Returning Visitor and Prescheduled Visitor reuse the selected organization’s server records and require explicit identity confirmation, email OTP, and a current photo.

**Recommendation: NO-GO for production release from this task.** The local verification below passed on the available PostgreSQL environment, but it is not PostgreSQL 16 evidence and does not exercise the full HTTP stack against a real backend. Migration 012 must be applied before deploying code that references the idempotency table.

## Issues addressed

| Area | Fix and evidence |
| --- | --- |
| Receptionist access | Added explicit same-organization receptionist authorization for authenticated check-in, visitor search, host search, and prescheduled arrival. Approval, pass assignment, and checkout role gates remain unchanged. Route-chain test asserts authentication, role check, photo signature/required-photo, OTP validation, and limiter presence. |
| Returning visitor lookup | Added tenant-scoped, bounded search by name/phone/profile UUID, pagination, masked phones, minimum fields, and separate shared-phone matches. No phone-only authentication; server retrieves the selected visitor's email and profile identity. |
| Profile reuse | Profile UUID is validated inside the tenant; stored identity is injected server-side and profile mutation is disabled in this flow. Company is prefilled for the current visit. |
| Prescheduled arrival | Added exact appointment/pass lookup, tenant and preschedule checks, explicit approved/not-rejected/not-arrived state validation, OTP/photo gates, and atomic update of the existing appointment. Pass ID remains unchanged. Ambiguous duplicate pass IDs fail with `409` and require appointment UUID. |
| Duplicate/concurrent submission | Added organization/key-scoped idempotency receipts with request fingerprints and 24-hour expiry. Prescheduled transition and receipt share a transaction. Replaying the same completed returning-visitor request resolves to its original appointment. |
| Bounded lookup | Visitor pagination caps the page size at 20 and page number at 1,000, limiting results to the first 20,000 sorted matches per query. |
| State reset | Switching lookup text or selected visitor/appointment clears prior confirmation, OTP, photo, and current-visit data so verification from a different person/reference cannot carry over. |
| Rate and photo access | Search, OTP, and check-in receive rate limits. Existing photo upload type/size/signature checks and authenticated organization-scoped photo retrieval are reused. |

## API, schema, and compatibility

The exact endpoint list and payload/response summary are in [RECEPTIONIST_QUICK_CHECKIN_DESIGN.md](../ux/RECEPTIONIST_QUICK_CHECKIN_DESIGN.md#api-contracts). No existing public visitor API contract was removed. New endpoints preserve the existing route prefix and use the stored profile/appointment email for OTP. Existing appointment approval, rejection, checkout, and pass-ID operations keep their existing authorization.

Migration 012 adds the idempotency receipt table and is additive. No migration was executed against an existing database. Local initialization, deployment ordering, and CI migration expectations include 012. Deploying the application before that migration will cause check-in idempotency queries to fail.

## Exact files changed for this implementation

- `.github/workflows/deploy.yml`
- `.github/workflows/verify.yml`
- `client/e2e/critical-journeys.spec.ts`
- `client/src/pages/admin-check-in/CheckIn.tsx`
- `client/src/components/appointment/ReceptionistQuickCheckIn.tsx` (new)
- `client/src/lib/features/visitor-check-in/visitorApi.ts`
- `server/app.js`
- `server/contollers/receptionistCheckIn.controller.js` (new)
- `server/contollers/visitorController.js`
- `server/routers/org_superAdminRoutes.js`
- `server/routers/receptionistRoutes.js`
- `server/services/emailOtp.service.js`
- `server/services/receptionistCheckIn.service.js` (new)
- `server/services/visitorService.js`
- `server/utils/checkInIdempotency.js` (new)
- `server/db/init.js`
- `server/db/migrations/012_checkin_idempotency.sql` (new)
- `server/tests/migrationParity.test.js`
- `server/tests/receptionistCheckIn.routes.test.js` (new)
- `server/tests/visitorTenant.integration.test.js`
- `docs/ux/RECEPTIONIST_QUICK_CHECKIN_DESIGN.md` (new)
- `docs/qa/RECEPTIONIST_QUICK_CHECKIN_RESULTS.md` (new)

The shared worktree contains extensive earlier UI, database, security, and QA work. This list identifies files used or changed for the current receptionist check-in work, not a claim that these are the only dirty paths in the worktree.

## Tests actually executed

| Check | Result | Notes |
| --- | --- | --- |
| `node --test tests/visitorTenant.integration.test.js tests/migrationParity.test.js tests/receptionistCheckIn.routes.test.js tests/visitorPhotoRequired.test.js tests/emailOtp.integration.test.js` from `server/` | **PASS: 38 passed, 0 failed, 0 skipped** | Disposable synthetic PostgreSQL databases. Includes shared-phone/multiple-match pagination, tenant isolation, returning retry idempotency, appointment lookup, ambiguous pass-ID conflict, existing pass preservation, concurrent idempotent preschedule check-in, rejected/pending/already-arrived/checked-out refusal, route guards, migration parity, required photo, OTP purpose/attempt/replay/concurrency, and TOTP tests included by the OTP integration file. The locally available test database is PostgreSQL 18.1 per the prior verified check-in test report; PostgreSQL 16 is not available here. |
| `npm run build` from `client/` | **PASS** | TypeScript project build and Vite production build succeeded. Vite reports the existing large Face API/TensorFlow chunk warning. |
| Targeted ESLint for CheckIn page, quick check-in component, visitor API, and critical Playwright spec | **PASS: exit code 0** | Run after the E2E fixture/assertion corrections. |
| Mocked Playwright: `pre-schedule workflow`, `receptionist returning visitor search`, `approved prescheduled visitor check-in` | **PASS: 3 passed** | Chromium, local preview, synthetic API fixtures only; external requests are blocked. This is mocked browser coverage, not browser-to-Express-to-PostgreSQL integration. One shared-phone test verifies distinct profiles and OTP/photo requirement; the prescheduled journey verifies same appointment path and idempotency header. |
| Full backend HTTP + PostgreSQL receptionist journey | **NOT RUN** | Service/integration tests and route-chain checks ran; no full Express server was started with authenticated fixture sessions. |
| PostgreSQL 16 verification | **BLOCKED** | Only PostgreSQL 18.1 is available for local disposable integration tests. |
| Existing local DB / production migration | **NOT RUN** | No migration was applied; no production system was accessed. |

The Playwright suite initially found test fixture/assertion issues. OTP mock responses were moved into the shared API mock, the success assertion now targets the accessible status element rather than matching the toast too, and idempotency request verification reads the captured mock request. The final three targeted journeys passed after those corrections.

## Security verification and limitations

- Search, lookup, OTP, and arrival routes require an authenticated admin/user/receptionist and derive tenant ID from the session. Search result queries explicitly filter visitor organization; appointment lookup and mutations explicitly filter appointment organization.
- Email and full phone are not exposed by profile search. Search and pass IDs are locators only; OTP to the saved email and person confirmation remain required.
- OTP scopes include the selected profile or appointment UUID and organization through the existing OTP service. The successful appointment check-in consumes OTP in the same transaction as the state change.
- Current photo is required for both fast paths and validated by the existing upload middleware before service writes. Visitor profile photos are fetched through existing authenticated tenant-scoped photo access.
- Existing appointment state is checked atomically at update time. A rejected, pending, already checked-in, or checked-out appointment cannot be re-arrived through the new route.
- Same-key concurrent submissions are serialized by the idempotency primary key/row lock. The PostgreSQL integration test confirmed at most one successful preschedule transition.
- No cross-appointment active-visit uniqueness rule was introduced. The product must decide whether a new appointment can be checked in while a different visit for the same profile remains checked in. The system has no cancellation field/state, so cancelled-appointment behavior is not available to verify.
- Route tests assert middleware composition rather than making HTTP requests through a live Express stack. Cross-tenant PostgreSQL service checks passed; runtime JWT/session middleware was not exercised end-to-end in this run.

## Remaining blockers and next checks

1. Run the same integration suite on PostgreSQL 16.15 in isolated CI before release.
2. Review migration 012's runtime-role grant and confirm deployment creates/applies it before starting the new backend code. No migration has been run here.
3. Make a product decision on overlapping checked-in visits. Do not silently add a uniqueness constraint or block until pending/approved/walk-in semantics are agreed.
4. Add an explicit cancellation state only if canceled appointment lookup is a supported workflow.
5. Add authenticated HTTP integration tests with synthetic sessions for receptionist, cross-tenant denial, OTP send/consume, missing/invalid photo, and server rate-limit responses.
6. Measure real desk completion time and request latency in a controlled synthetic environment; none were collected here.

No commit, push, merge, deployment, production access, or existing database migration was performed.
