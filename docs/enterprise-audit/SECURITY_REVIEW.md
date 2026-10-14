# Security review

**Scope:** source review only; no production connection, external vulnerability scan or runtime penetration test. Severity reflects source risk and likelihood, not confirmed exploitation. Use VERIFIED / INFERRED / NOT VERIFIED as stated.

## Findings

### SEC-01 — Tracked dump-style SQL snapshot may contain sensitive records — P1 pending validation

**VERIFIED:** `visitmi.sql` is tracked, 25,012 bytes, and contains 11 PostgreSQL `COPY` sections. `.gitignore` lists `visitmi.sql`, but the file is already tracked. **NOT VERIFIED:** contents, provenance, whether rows are synthetic, and whether repository history is public. Row payload was intentionally not inspected. Confirm provenance and classification using an authorized process. If sensitive, treat as incident/data-handling issue and remove from future artifacts/history only through a separately reviewed history-rewrite plan; do not simply delete or rewrite shared history in this audit.

### SEC-02 — Approval link is a long-lived bearer capability — P1

`server/routers/employeeRoutes.js:20-21` exposes appointment decision GET/POST by appointment ID; service/controller resolves appointment plus organization context. GET appears read-only and POST performs decision, reducing email-scanner risk. No signed/expiring purpose-specific token or recipient binding was found. A forwarded or leaked URL can authorize a decision if its identifier and slug are sufficient. Use a random, hashed, expiring one-time action token bound to appointment, decision scope and intended recipient; keep GET read-only.

### SEC-03 — Cookie CSRF defense is unclear — P1

`server/contollers/authController.js:29-35` sets the production auth cookie `SameSite=None`; cookie is HttpOnly and Secure in production. No CSRF token or Origin/Fetch-Metadata middleware was found in the inspected API pipeline (`server/app.js:40-54`). If frontend/API are same-site, `Lax` may be viable after validating OAuth and deployment flows. Otherwise add explicit CSRF defenses and allowlisted origin checks for state-changing cookie-authenticated routes.

### SEC-04 — Public employee directory enables contact-data enumeration — P1/P2

`server/routers/org_superAdminRoutes.js:36` exposes unauthenticated `/employee`; `services/org_superAdmin.service.js` search uses organization slug/plan and returns employee contact fields. `server/app.js:114-120` applies an in-memory per-IP limiter, which can be bypassed/distributed and resets on restart. Return only necessary host-display fields, avoid email/phone unless required, add abuse monitoring and durable shared limits, and test enumeration resistance.

### SEC-05 — Tenant enforcement is application-centric — P1

Core service queries frequently filter on organization ID, and the schema includes some composite tenant FKs. However, no RLS policies were found, and all ownership relations do not have composite tenant constraints. A future omitted predicate or IDOR could expose another organization’s row. Add composite foreign keys/unique keys for relationships that require same-tenant ownership and expand API authorization tests. RLS is a possible second layer only after a safe tenant-context model is designed.

### SEC-06 — Security response headers not evident — P2

`server/app.js` has CORS and body parsing but no Helmet middleware. The inspected `infra/nginx/sites-available/visitmi.conf` sets proxy/TLS configuration but no HSTS, CSP, frame-ancestors, Referrer-Policy or nosniff header. Verify hosting-level headers, then add a compatible baseline and CSP report-only rollout; avoid breaking QR, OAuth or inline UI without browser tests.

### SEC-07 — Super-admin is a broad tenant support principal — P2

`routers/superAdminsRoutes.js` protects platform controls with `authorize("super_admin")`; platform routes can read organization/admin details. This is expected operationally, but no step-up MFA requirement, just-in-time elevation or support-access audit evidence was found. Require MFA/step-up for privileged actions, audit support access and minimize exposed fields.

### SEC-08 — Static export/upload mounts need artifact-level authorization review — P2

`server/app.js:54-66` mounts public static directories including `/export` and conditionally `/uploads`; the visitor photo route is protected separately. Determine whether sensitive report artifacts or private files are ever written beneath these mounts, and whether filenames are guessable. Keep tenant files behind authorization and use short-lived signed download links only if public transfer is needed.

### SEC-09 — DB schemas and migrations require explicit separation — P2

Migration 001 grants narrow audit table rights and makes audit ownership distinct (`server/db/migrations/001_security_and_constraints.sql:156-222`). Deployment also validates a non-superuser runtime role. This is strong source control. However, deployed role state and actual grants are NOT VERIFIED in this audit; init and deploy migration sequences differ. Rehearse with the actual restricted role and inspect catalog privileges before release.

### SEC-10 — Dependencies and container attack surface not scanned — NOT VERIFIED

No package audit, image scan, SBOM review or runtime container inspection was performed. `client/package.json` includes TensorFlow.js and face-api; server has XLSX, Supabase, Google and SMTP dependencies. Pinning and vulnerability status are not inferred from declared semver ranges. Add CI dependency/image scanning and review the spreadsheet parser threat model.

## Verified security controls

- Auth middleware verifies JWT and reloads current user/tenant/plan state (server/middlewares/authmiddleware.js:6-44); route authorization is explicit in routers.
- OTP code generation uses cryptographic randomness, HMAC storage, tenant/purpose scopes, bounded attempts, expiry, one-time consumption and transactional callbacks (services/emailOtp.service.js; 10 OTP tests listed in TEST_COVERAGE.md).
- TOTP secret and Google OAuth credential encryption has version/AAD behavior and tests (server/utils/cryptoSecrets.js, tests/cryptoSecrets.test.js). Legacy decrypt fallback exists for migration compatibility; restrict its use to controlled backfill period.
- Visitor photo upload validates content signature and size; the photo route requires role authentication and checks an organization-owned appointment/visitor path (visitorRoutes.js, visitorService.js, visitorController.js).
- Tagged SQL templates are used in inspected service queries, mitigating ordinary value injection; still audit dynamic identifiers/SQL fragments individually.
- CORS has an explicit configured origin resolver; production origins/configuration were not externally checked.

## OWASP/API review limits

No runtime XSS, SSRF, CSRF, brute-force, IDOR, SQL injection, dependency, container or TLS testing occurred. No finding here is proof of a vulnerability exploit. Refer to AUDIT_EVIDENCE.md and prioritize SEC-01 through SEC-05 in ROADMAP.md.
