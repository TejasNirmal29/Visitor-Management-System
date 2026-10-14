# Prioritized implementation roadmap

Complexity: S (days), M (weeks), L (multi-week). Acceptance and verification should use local/disposable environments; none of these items authorizes production changes.

## P0 — Critical security, correctness and data-loss issues

### P0.1 Determine tracked SQL dump provenance
- **Problem/evidence:** root `visitmi.sql` is tracked, 25 KB, dump-style with 11 COPY blocks; row contents intentionally uninspected and provenance unknown.
- **Solution/modules:** repository owner classifies source and history. If sensitive, use approved incident handling and separately reviewed repository-history remediation; prevent future dumps via ignore/tracking checks.
- **Effort/dependencies:** S for classification; M for coordinated history action; requires owner/security approval if sensitive.
- **Acceptance:** documented provenance and classification; CI/pre-commit blocks unapproved database dumps; no secret/row payload printed.
- **Verification:** `git ls-files`, secret/data artifact scan and repository-history review by authorized operator.

### P0.2 Preserve migration parity and test full idempotency
- **Problem/evidence:** deploy workflow runs migration 005; server/db/init.js omits it. Distinct migration paths can leave constraints unvalidated.
- **Solution/modules:** canonical runner for `server/db/init.js`, `server/db/migrations/*`, deployment workflow.
- **Effort/dependencies:** M; disposable PostgreSQL 16.
- **Acceptance:** fresh and legacy fixtures run baseline plus 001–005 and 002 in approved order twice; all constraints/indexes valid; data counts unchanged except documented backfills.
- **Verification:** CI PostgreSQL 16 migration integration test.

### P0.3 Close approval capability risk
- **Problem/evidence:** public POST decision keyed by appointment ID route; no expiry or recipient-bound token observed.
- **Solution/modules:** employeeRoutes/controller/service; add hash-stored random single-purpose token, expiration, one-time consume and recipient binding while preserving read-only GET.
- **Effort/dependencies:** M; migration and email template compatibility.
- **Acceptance:** expired, replayed, wrong-tenant and wrong-recipient tokens fail; scanner GET never changes appointment; concurrent decisions serialize.
- **Verification:** API integration tests and email browser link tests.

## P1 — Production reliability and essential SaaS capabilities

### P1.1 Confirm CSRF posture and response headers
- **Problem/evidence:** auth cookie SameSite=None; no evident CSRF token/Origin guard or Helmet; Nginx config lacks visible security headers.
- **Solution/modules:** authController.js, app.js, infra/nginx; topology-appropriate cookie and CSRF policy plus tested headers.
- **Effort/dependencies:** S/M; confirm domains/OAuth redirects.
- **Acceptance:** malicious cross-site state mutation rejected; production response header baseline verified without breaking OAuth, Socket.IO or public check-in.
- **Verification:** automated API/browser CSRF tests and header scan in staging/local deployment.

### P1.2 Minimize public employee data disclosure
- **Problem/evidence:** unauthenticated search route returns employee email/phone; in-memory rate limiter.
- **Solution/modules:** org_superAdminRoutes/service and app rate-limit middleware; only expose needed host label and implement enumeration-resistant search/shared limits.
- **Effort/dependencies:** S; product decision about visible fields.
- **Acceptance:** public response includes minimum approved fields; rate limit persists across instances; no unbounded search result.
- **Verification:** API contract and enumeration tests.

### P1.3 Prove backup recovery outside host
- **Problem/evidence:** backup encryption/authentication scripts exist, but same-host volume is visible in compose; this audit did not run restore.
- **Solution/modules:** infra backup scripts, volume/cloud operations; encrypted offsite copy and restore runbook with RPO/RTO.
- **Effort/dependencies:** M; storage/credential approval outside code.
- **Acceptance:** synthetic backup + DB + uploads restore passes on isolated Linux/PostgreSQL 16; corruption and partial backup fail closed; offsite artifact inventory alert exists.
- **Verification:** scheduled isolated restore drill, no production rows/keys in CI.

### P1.4 Add critical API and browser journeys
- **Problem/evidence:** 22 backend tests, no E2E suite found.
- **Solution/modules:** server/tests and client test infrastructure.
- **Effort/dependencies:** M/L; local disposable DB.
- **Acceptance:** login/MFA, preschedule/approval, repeat visitor, check-in/out, cross-tenant photo and OAuth callback state have automated coverage.
- **Verification:** CI report shows tests actually executed; no ignored failures.

### P1.5 Coordinate cron, rate limits and notification retry
- **Problem/evidence:** process-local limits and per-process daily cron; no queue/outbox found.
- **Solution/modules:** app.js, config/socket.js, notification services; idempotent daily job and durable retry mechanism scaled to measured need.
- **Effort/dependencies:** M; second-instance test harness.
- **Acceptance:** two API instances produce one job effect and shared limits; transient email failure is observable/retried safely.
- **Verification:** multi-process integration test and failure injection.

### P1.6 Define privacy and retention lifecycle
- **Problem/evidence:** only audit retention function seen; visitor/photo retention and consent workflow unclear.
- **Solution/modules:** visitor/settings schema, maintenance role and retention job.
- **Effort/dependencies:** M/L; privacy/legal and product requirements.
- **Acceptance:** documented data classes, consent evidence, retention periods, deletion/export process and auditable job.
- **Verification:** synthetic lifecycle test and maintenance-role permission test.

## P2 — Scalability, maintainability and operations

### P2.1 Enforce tenant relations in database
- **Problem/evidence:** app-level filters are broad, but no RLS and incomplete composite FKs.
- **Solution/modules:** schema migrations and services; add composite constraints for same-tenant ownership first. Evaluate RLS only with transaction-scoped tenant context and clear super-admin paths.
- **Effort/dependencies:** L; drift analysis and invalid historical rows.
- **Acceptance:** all tenant-owned relationship paths catalogued; cross-tenant FK fixtures rejected; route tests cover IDOR.
- **Verification:** PostgreSQL integration + schema catalog assertions.

### P2.2 Reconcile file metadata and quota accounting
- **Problem/evidence:** FileAssets migration exists but runtime usage was not found; counter increments on upload.
- **Solution/modules:** visitorService, file lifecycle and migration; transactional asset records and reconciliation job or simplify unused schema.
- **Effort/dependencies:** M; storage ownership policy.
- **Acceptance:** upload, replace, delete and failed check-in produce accurate bytes/count; orphan reconciliation is observable.
- **Verification:** filesystem/object fixture plus database quota tests.

### P2.3 Improve frontend lint/type quality
- **Problem/evidence:** prior run showed 197 errors/14 warnings; one hook state-in-effect issue.
- **Solution/modules:** client/src, API response types and shared component modules.
- **Effort/dependencies:** L; no suppressions.
- **Acceptance:** no React Hooks errors; explicit any steadily reduced; lint rules remain active; production build passes.
- **Verification:** lint, typecheck/build and targeted component tests.

### P2.4 Add observability and operational readiness
- **Problem/evidence:** no request correlation/metrics/alert configuration verified; health endpoint may be liveness only.
- **Solution/modules:** app middleware, DB/mail/backup/job instrumentation and deployment docs.
- **Effort/dependencies:** M; monitoring platform decision.
- **Acceptance:** request IDs, redacted structured logs, DB pool/error metrics, mail/job/backup alerts and readiness probe documented.
- **Verification:** controlled failure injection produces actionable alert without PII/secrets.

### P2.5 Improve database release discipline
- **Problem/evidence:** valid migration/index procedures exist but schema rehearsal and old-backend compatibility vary by release.
- **Solution/modules:** migration CI, release checklist, read-only query plans.
- **Effort/dependencies:** M.
- **Acceptance:** repeatable synthetic legacy fixtures, catalog validation, query plan baseline and rollback limitations documented per schema change.
- **Verification:** CI migration suite and reviewed release evidence.

## P3 — Optional enterprise enhancements

1. **SSO (OIDC/SAML), M/L:** deliver when enterprise customer requires it. Accept with tenant-scoped domain verification, role mapping, account linking and step-up admin policy; integration tests against mock IdP.
2. **Locations and scoped permissions, L:** build when multi-office demand is validated. New location entity, location-aware roles/queries, migration and tenant/location authorization tests required.
3. **Billing and subscription lifecycle, L:** add provider only when self-service billing is a business requirement; implement idempotent webhooks, invoice states, trials, cancellation and grace-period tests.
4. **Evacuation/muster dashboard, M/L:** safety-critical; real-time on-site membership and offline printable list with operational drill.
5. **Webhooks/public API, M/L:** only with integration demand; scoped keys, signing, replay protection, retries and audit.
6. **Custom forms, P3 M:** schema versioning, field privacy and retention before custom data collection.
7. **Watchlist/document collection, P3 L:** defer pending privacy/legal assessment and customer need.

## 30/60/90-day sequence

- **Days 0–30:** classify dump; unify/rehearse migrations; validate GitHub protection; implement approval-token fix; resolve CSRF/header policy; minimize public employee fields; run backup restore drill.
- **Days 31–60:** end-to-end critical journeys, privacy/retention specification, cross-tenant composite constraints, cron/rate-limit coordination, file quota lifecycle.
- **Days 61–90:** observability/alerts, performance baseline and capacity plan, finish high-value lint/type cleanup, then decide customer-driven SSO/location/billing priorities.

## Release must-fix vs can wait

Before next production release: resolve dump provenance, confirm workflow protections, reproduce migrations on disposable PostgreSQL 16, verify backup+upload restoration, close approval token and CSRF concerns, and run cross-tenant HTTP journeys. SSO, custom forms, webhooks, multi-location and watchlist can wait unless required by a signed customer or regulatory commitment.
