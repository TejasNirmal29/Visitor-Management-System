# VisitMI Password Policy

## Server-authoritative requirements

New passwords must be 8–128 characters and contain at least one uppercase ASCII letter, one digit, and one non-alphanumeric character. Passwords are verified as entered; validators do not trim or rewrite password strings.

The server implementation in `server/utils/passwordPolicy.js` is authoritative. Express validators and service-level assertions apply it to account registration, password reset, password change, and supplied organization/platform administrator initial passwords. Frontend Zod schemas mirror the same rules to provide immediate feedback; they do not replace server checks.

Sign-in continues to verify the existing stored hash and does not require a password-policy migration. Existing hashes are not rewritten or invalidated. A user must satisfy the policy when setting or changing a password.
