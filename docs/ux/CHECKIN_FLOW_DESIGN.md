# Check-in workflow design

## Principles

- Preserve one check-in API and the existing React/Express/PostgreSQL architecture.
- Email OTP remains mandatory for the public check-in path; it is tenant- and purpose-scoped and consumed atomically with the appointment write.
- A signed upload photo remains mandatory for every check-in under the current application policy. Camera capture and file selection are both available; file signatures and size are checked server-side.
- Reuse the organization-scoped visitor profile, but keep equipment/vehicle declarations and the pass ID visit-specific.
- Public check-in must not silently edit a saved profile. Profile correction is an explicit opt-in after successful email verification.

## New visitor

1. Select a host and enter a purpose when desired.
2. Capture or choose the required photo.
3. Enter name, phone, email and verify the email OTP.
4. Enter required company details and optional position.
5. Declare laptop/vehicle details for this visit.
6. Submit once. The backend consumes the OTP and transactionally creates/reuses the visitor profile and creates the appointment. The appointment is then handled under the existing approval process.

## Returning visitor

1. Select a host and capture/choose the required current photo.
2. Verify the email with the existing organization-scoped `visitor_check_in` OTP.
3. The server returns only the matching tenant's saved profile after OTP verification. The form shows a masked-phone summary and requires an explicit “this profile is mine” confirmation.
4. Name, phone and email remain locked by default. If the saved profile has company data, the company step is skipped. Prior laptop and vehicle selections are cleared because they describe an individual visit.
5. A separate opt-in allows the visitor to edit name, phone, company or position and save those corrections to their own email-verified profile. Without opt-in, the backend leaves profile identity and contact fields unchanged; visit company/position still belongs to the appointment.
6. The server reuses the profile and creates a new appointment. The newly captured photo and current equipment declarations belong to this appointment.

## Prescheduled visitor

Prescheduling remains on the current separate appointment/invitation endpoints and its `employee_preschedule` OTP purpose. This change does not add a QR scanner or a new appointment-matching check-in endpoint. A receptionist express path needs a tenant-scoped appointment lookup contract and explicit transition rules before implementation; do not infer a visitor match from phone number alone.

## Identifier language

- Visitor profile (`visitor_id`): reused for repeat visits within the organization when the verified email matches.
- Visit pass (`pass_id`): per appointment, assigned/generated after approval; it is not a person-level identifier.

## Compatibility and data

- No database schema change or migration is required.
- Existing check-in API route and required fields remain. A backward-compatible multipart field `update_visitor_profile` defaults to false when omitted.
- The existing React Query tags and appointment notification/approval flow remain.
- Current required company and photo rules remain. No `pass_id` is generated for a rejected appointment.

## Performance goals and measurement

The returning flow skips one form page when a verified profile has a company value and requires no profile correction. This is a reduction in UI steps, not a measured 15–30 second result. No completion-time, API-count, or production concurrency measurements were collected in this change.
