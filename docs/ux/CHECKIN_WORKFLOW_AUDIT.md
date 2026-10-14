# Visitor check-in workflow audit

## Scope and pre-change baseline

This audit records the public organization check-in flow and the existing organization-portal check-in entry point as inspected before the UX changes in this work. No production systems or existing local databases were accessed.

### Public new and returning visitor flow

1. `VisitorCheckIn.tsx` validates the organization slug and starts at the QR welcome screen on desktop or camera capture on mobile.
2. `FaceCapture.tsx` collects a visitor photo before the visitor form is submitted. `visitorRoutes.js` runs upload, signature validation, mandatory-photo validation, request validation, then `visitorController.checkIn`.
3. `VisitorForm.tsx` asks for host/purpose, visitor details, email OTP, company/position, and optional laptop/vehicle details. Employee search is debounced by 300 ms.
4. `POST /api/v1/visitors/send-otp` resolves the tenant from the public slug and issues a `visitor_check_in` OTP scoped to the organization. `POST /api/v1/visitors/verify-otp` verifies that purpose and tenant, then returns matching visitor profile details only after email verification.
5. The client fills the returned profile into the form. On final submission, it sends the same OTP plus photo and form data to `POST /api/v1/visitors/check-in/:slug`.
6. The controller consumes the OTP inside the check-in transaction. `checkInService` serializes profile lookup by organization and normalized email, reuses the matching visitor profile, and creates a new appointment for the visit. Before this work, it also overwrote saved profile fields from submitted form data on every returning check-in; the implementation now requires an explicit update choice for profile edits.
7. The controller sends approval notification, records an audit event, emits an organization-scoped appointment update, and returns the created visitor and appointment data.

### Prescheduled and organization-portal flow

- Public prescheduling and employee portal prescheduling use separate appointment endpoints and OTP purpose `employee_preschedule`; they do not use the public walk-in check-in endpoint.
- Organization portal `CheckIn.tsx` uses `CheckInForm.tsx` and the same visitor check-in mutation. It has role-gated host selection and its own appointment/check-in UI. The exact shared endpoint still enforces the visitor OTP, photo, tenant and validation rules.
- Approved appointments receive an appointment-specific `pass_id`. Rejection does not issue a pass. Checkout is organization-scoped and requires approval and an assigned pass ID.

## Verified gaps and risks

- Before this work, the returning visitor form did not ask for explicit confirmation of the OTP-matched profile. It now shows a masked-phone summary and requires confirmation.
- Before this work, laptop/vehicle details were repopulated from the visitor profile. The form now clears those choices because they are visit-specific.
- Before this work, `checkInService` updated the saved profile on every repeat check-in. It now leaves the profile unchanged by default and only updates selected identity fields after the visitor opts in following email verification.
- Before this work, returning visitors traversed the same company step even when saved company data existed. The form now skips that step when profile data is present and no profile edit was requested.
- The form requires company in the Zod and Express validation layers. This audit does not relax that rule because no product requirement authorizes doing so.
- The OTP is purpose-, tenant-, email-, expiry- and attempt-scoped and is consumed transactionally with appointment creation. The mandatory photo is checked in upload middleware and again in the service.
- Client submission locking prevents repeated clicks in one mounted form. OTP single-use protects a repeated request with the same code. There is no explicit idempotency-key contract for a retry using a newly issued OTP; duplicate-visit semantics beyond active checkout state need a product decision before adding a broad time-window rule.
- No authenticated visitor lookup by phone is present in the reviewed public check-in flow. Existing profile lookup is email-based after OTP verification. Host search is slug/tenant scoped.

## Identifier terminology

- `visitor_id` is the organization-scoped visitor profile foreign key and is reused for repeat visits matched by normalized email in that tenant.
- `pass_id` is attached to an appointment and identifies that visit's pass. It is not the reusable visitor profile ID.
- The existing database/API field names are retained for compatibility; user-facing copy should distinguish “Visitor profile” from “Visit pass ID.”

## Trace map

| Layer | Current implementation |
|---|---|
| Public UI | `client/src/components/visitor/VisitorCheckIn.tsx`, `VisitorForm.tsx`, `FaceCapture.tsx` |
| Portal UI | `client/src/pages/admin-check-in/CheckIn.tsx`, `client/src/components/appointment/CheckInForm.tsx` |
| API/cache | `client/src/lib/features/visitor-check-in/visitorApi.ts`; check-in invalidates `Appointments` and `Visitor` tags |
| Route | `server/routers/visitorRoutes.js`: upload/signature/photo/validation/controller middleware sequence |
| Controller | `server/contollers/visitorController.js`: tenant lookup, OTP consumption, service transaction, notification/audit/socket |
| Service | `server/services/visitorService.js`: tenant+email profile reuse and appointment creation |
| OTP | `server/services/emailOtp.service.js`: purpose/tenant/email-scoped, expiring, attempt-limited and single-use verification |
| Data | `Visitors` profile; `Appointments.visitor_id` FK and per-appointment `pass_id` |

## No production or local migration activity

This work does not run migrations against an existing database. Any required schema change will be documented and tested only in a disposable database.
