# Visitor pass QR format

The visitor pass QR code is an identifier for a future authenticated scanner. It is not a bearer credential and does not authorize check-in or checkout.

## Version 1 payload

The QR code contains JSON with only these fields:

```json
{
  "version": 1,
  "type": "visitmi_visitor_pass",
  "organization_id": "<organization UUID>",
  "pass_id": "<appointment-specific visit pass ID>"
}
```

Do not add names, email addresses, phone numbers, photos, JWTs, approval tokens, or other personal/authentication data to the QR payload. The printed/email pass can display visitor details separately.

## Future scanner requirements

Scanner support is not implemented. Before enabling it, the scanner must authenticate the receptionist/device and enforce organization scope on the server. The QR contents must be treated as untrusted input. The server must load the appointment by both organization ID and pass ID, then verify the appointment is approved, not rejected, and matches the requested operation.

## Identifier terminology

- `Visitors.id` / API `visitor_id` identifies a visitor profile within an organization. Repeat check-ins are matched by normalized email within that organization and reuse the profile when found.
- `Appointments.pass_id` / API `pass_id` identifies one approved appointment's visit pass. It is generated per appointment and may differ for each visit by the same person.
- User-facing screens, emails, and printed passes call `pass_id` the **Visit pass ID**. They must not label it as the visitor's permanent profile ID.
- The existing database and API field names remain unchanged for compatibility.

Check-in and checkout must run transactionally with a row lock, prevent duplicate transitions, and create an audit event. A pass ID alone must never permit a state change. The server should validate the appointment's schedule against the organization's timezone and a configured check-in window. No grace period is assumed until the product defines that setting. Checkout should require a prior check-in and reject an already completed checkout.

## Email delivery

Approval and later pass-assignment emails include the QR as a CID-attached PNG. Rejection emails never include a pass QR. If the QR cannot be generated, delivery falls back to the existing text and visit pass ID details and records a sanitized operational error.
