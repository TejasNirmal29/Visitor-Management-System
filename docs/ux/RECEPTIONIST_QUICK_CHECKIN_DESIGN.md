# Receptionist Quick Check-in Design

## Purpose and scope

Authenticated staff now have three entry choices on the existing Check-in page: **New Visitor**, **Returning Visitor**, and **Prescheduled Visitor**. The new returning and prescheduled paths are organization-scoped and preserve the existing visitor email OTP and required current photo controls. The existing new visitor form remains the established workflow.

This is a UI/API implementation, not production deployment. No existing or production database was migrated.

## Existing and updated flows

| Entry | Existing behavior | Updated behavior |
| --- | --- | --- |
| New Visitor | Existing authenticated check-in form creates a walk-in appointment under the existing approval/visit behavior. | Kept as the first option. The current authenticated receptionist role is admitted to the same-organization check-in route; OTP, photo, host, validation, and service rules remain in the existing path. |
| Returning Visitor | Staff had no authenticated, tenant-scoped profile search and fast reuse path. | Search by visitor name, phone digits, or exact visitor profile UUID; select one result, confirm the person, verify the saved email by OTP, capture a current photo, and enter current-visit/host declarations. The server injects the selected profile identity and keeps profile updates disabled. |
| Prescheduled Visitor | Staff had no arrival lookup that transitioned an already approved appointment. | Find a prescheduled appointment by its appointment UUID or pass ID, confirm identity, verify the saved email by OTP, capture a current photo, and update the existing appointment in place. Existing pass ID is preserved. |

Shared phone numbers return separate paginated matches; a receptionist must select the correct person. Search never treats a phone match as authentication and does not return the email or full phone number.

## API contracts

All new endpoints are mounted below `/api/v1/receptionist`. Each route runs `protect` and the explicit `admin`, `user`, or `receptionist` role gate. The service constrains reads and writes by `req.user.organization_id`; inactive organization/plan and plan-feature checks remain in place.

| Method and path | Purpose and response |
| --- | --- |
| `GET /visitors/search?search=&page=1&limit=10` | Bounded, paginated profile matches. Limit is capped at 20. Response fields are visitor UUID, name, masked phone, company, position, protected photo path, last visit timestamp, and last appointment status. Minimum term: 2 name characters or 7 phone digits; UUID is exact. |
| `POST /visitors/:visitor_id/otp/send` | Sends a code to the tenant-owned profile email; response confirms only that it was sent, without disclosing the address. |
| `POST /visitors/:visitor_id/otp/verify` | Verifies a code scoped to organization and `receptionist_visitor_check_in:<visitor UUID>`. |
| `POST /visitors/:visitor_id/check-in` | Multipart current photo, OTP and current visit details; requires `Idempotency-Key` UUID. Reuses exactly the selected tenant-owned profile and creates a visit through the existing check-in service. |
| `GET /appointments/lookup?reference=` | Looks up a tenant-owned prescheduled appointment by appointment UUID or pass ID. Returns an eligibility flag and masked visitor phone. Ambiguous duplicate pass IDs return `409`; use the exact appointment UUID. |
| `POST /appointments/:appointment_id/otp/send` and `/otp/verify` | Send/verify OTP for an eligible appointment; purpose is scoped to `receptionist_appointment_check_in:<appointment UUID>`. |
| `POST /appointments/:appointment_id/check-in` | Multipart photo, OTP, and current equipment declarations; requires `Idempotency-Key`. Atomically checks approval/state and updates the existing appointment arrival fields. |

Search, OTP send/verify, and check-in paths use existing rate-limit middleware. Existing checkout, approval, pass-ID, and public check-in API contracts were not widened by these routes.

## Identity, verification, and transition rules

- Profile UUID, appointment UUID, and `pass_id` are distinct identifiers. A profile is reusable within an organization; a pass belongs to one appointment.
- The visitor must confirm that the selected saved profile/appointment matches the person present. Search data alone never authenticates the visitor.
- OTP is delivered to the email fetched server-side from the selected same-tenant record. A code for one profile or appointment cannot be used for another. The check-in transaction consumes the OTP.
- A current photo is mandatory. Upload middleware checks JPEG/PNG/WebP type, 5 MB maximum, and file signature before a record transition. Visitor-photo retrieval remains authenticated and organization-scoped.
- Prescheduled arrival is allowed only while the appointment is approved, not rejected, not checked in, and not checked out. `pending`, `rejected`, already checked-in, and checked-out appointments cannot transition through this endpoint. Updates preserve the existing pass ID.
- The schema has no cancellation status/field and no separate invitation-reference field. This lookup therefore supports appointment UUID and pass ID only; a canceled invitation cannot be tested as a state until the application models cancellation.
- Same-key retries with the same request fingerprint return the prior result; reusing a key for changed details returns `409`. Concurrent prescheduled arrival is atomic and at most one state transition succeeds.
- No database uniqueness rule for “one active visit per person” was added. Existing behavior permits distinct appointments for repeat visits; pending/approved appointments can represent separate visits, and the correct rule for a second not-yet-checked-out walk-in has not been settled. Per-appointment duplicate arrival is blocked, but a different appointment/key for the same profile can still create another visit. Decide this business rule before adding a cross-appointment block.

## Database impact

Migration `server/db/migrations/012_checkin_idempotency.sql` additively creates `VisitorCheckInIdempotency`, keyed by organization and idempotency UUID, with a request fingerprint, optional composite appointment/organization FK, expiry, and expiry index. It grants the existing runtime role access and records migration ID `012-checkin-idempotency-v1`.

The migration is included in local initialization/deployment ordering and verification configuration. It has **not** been applied to any existing local database or production. A deployment of the new application code requires migration 012 first; deploying only the backend/UI code would fail at idempotency-table access. There is no row backfill or change to existing visitor/appointment rows.

## Reusable implementation files

- `client/src/pages/admin-check-in/CheckIn.tsx`
- `client/src/components/appointment/ReceptionistQuickCheckIn.tsx`
- `client/src/lib/features/visitor-check-in/visitorApi.ts`
- `client/e2e/critical-journeys.spec.ts`
- `server/app.js`
- `server/contollers/receptionistCheckIn.controller.js`
- `server/contollers/visitorController.js`
- `server/routers/receptionistRoutes.js`
- `server/routers/org_superAdminRoutes.js`
- `server/services/receptionistCheckIn.service.js`
- `server/services/visitorService.js`
- `server/services/emailOtp.service.js`
- `server/utils/checkInIdempotency.js`
- `server/db/migrations/012_checkin_idempotency.sql`
- `server/db/init.js`
- `.github/workflows/deploy.yml`
- `.github/workflows/verify.yml`
- `server/tests/receptionistCheckIn.routes.test.js`
- `server/tests/visitorTenant.integration.test.js`
- `server/tests/migrationParity.test.js`

## Completion steps and measurements

The interaction sequences remove repeat identity/company typing for an existing profile and avoid creating a duplicate appointment for an approved scheduled visit. They still require a search/selection or appointment lookup, person confirmation, OTP, photo, current visit declarations where applicable, and submission. No receptionist completion-time or production request-latency measurement was collected; no seconds-saved claim is made.

## Remaining design decisions

1. Decide whether one checked-in/not-checked-out visitor profile may have a second distinct active appointment, especially since legacy walk-in creation may set `check_in` at record creation while approval status is separate.
2. Model cancellation explicitly if staff must distinguish canceled appointments from other ineligible states.
3. Add a separately scoped invitation reference only if the product needs a stable reference distinct from appointment UUID and pass ID.
