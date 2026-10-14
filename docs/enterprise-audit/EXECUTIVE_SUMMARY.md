# VisitMI enterprise SaaS audit — executive summary

**Audit type:** repository-only, read-only source review. **Revision:** `c8a73959243371fff27f6fe1c747759dd8df672a`. **Date:** 2026-10-10. **Decision:** source review only; this is not a production readiness certification.

## Overall assessment

VisitMI is a functioning, organization-scoped visitor management application with meaningful security engineering: centralized OTP verification, encrypted credential fields, explicit tenant filters in many core queries, capability-role migrations, photo ownership checks, and deployment backup/forward-recovery gates. It is a credible single-product SaaS foundation, but the code and operational evidence do not establish enterprise-grade maturity. Most important gaps are incomplete tenant integrity at the database layer, unverified external deployment protections and recovery evidence, no billing lifecycle, unbounded/instance-local operational components, and thin end-to-end coverage.

Ratings use 0–5, where 3 means substantial capability with material gaps, 5 means mature and independently evidenced. A score is not a claim of uptime or capacity.

| Area | Score | Evidence-based rationale |
|---|---:|---|
| Architecture | 2.5 | Clear React/Express/PostgreSQL split and feature routes, but service/repository boundaries and workflow orchestration are inconsistent. |
| Security | 2.5 | Strong OTP/MFA/encryption and upload controls in source; CSRF posture, security headers, public enumeration and production configuration need attention. |
| Multi-tenancy | 3.0 | Organization predicates and scoped photo reads appear throughout core services; no RLS and incomplete composite tenant constraints leave defense-in-depth gaps. |
| Backend quality | 2.5 | Parameterized postgres tagged queries and transactions exist; legacy controller/service structure, uneven pagination and runtime DB initialization complexity remain. |
| Frontend quality | 2.5 | Router lazy-loads pages and uses typed RTK Query/form tooling; lint currently has substantial errors and some large dependencies. |
| Database design | 3.0 | Explicit schema, tenant fields, migrations and useful indexes; legacy compatibility layers and data-integrity coverage need continued validation. |
| SaaS functionality | 2.0 | Plans and limits are enforced for selected features; no billing, trial, renewal, invoicing or payment lifecycle found. |
| Reliability | 2.0 | Health endpoints, backups, deployment stop points and forward recovery exist; single-host design and recovery evidence limit confidence. |
| Scalability | 1.5 | No benchmarks; memory-backed throttles and per-process cron are not horizontally coordinated, while file storage is local-volume based. |
| Testing | 2.5 | 22 backend tests cover OTP, migration, crypto and selected tenant cases; there is no browser end-to-end or full critical-journey suite. |
| DevOps | 3.0 | CI gates, PostgreSQL 16 checks, environment deployment job, ordered migrations and backups are present; account settings and artifact pinning are unverified. |
| Enterprise readiness | 2.0 | Useful core workflows but no proven SSO, locations, evacuation, customizable RBAC, contractual SLA evidence or billing. |

## Strengths verified in source

- Organization ID is checked from the current database user record in authentication middleware; role checks are applied at route boundaries. Key visitor, appointment, dashboard, analytics and vehicle queries filter by organization.
- Email OTPs are HMAC-stored, scoped by email, organization and purpose, rate/attempt limited, expiring and transactionally consumed. TOTP verification also has bounded/replay-aware handling. See server/services/emailOtp.service.js and server/tests/emailOtp.integration.test.js.
- Uploaded visitor photos are size/MIME/signature checked and served through an authenticated organization-ownership check. See server/utils and server/services/visitorService.js.
- Migrations define capability roles and immutable audit-table permissions; workflow includes backup before migration, a forward-only migration window and health checks.
- Tests explicitly cover same-tenant visitor reuse, cross-tenant distinction, checkout scoping, photo visibility and selected DB constraints.

## Top 10 findings

1. **P1, potentially critical pending provenance check:** tracked root visitmi.sql is a 25,012-byte dump-style file with 11 COPY sections. Row contents were intentionally not inspected. Its provenance and sanitization are unknown; verify whether it contains personal or production data and handle through an approved repository-history process.
2. **P1:** production GitHub Environment reviewers, self-review prevention, branch restriction, environment secrets and branch rules are outside repository evidence and remain NOT VERIFIED.
3. **P1:** no composite foreign keys enforce every cross-tenant relationship; current application predicates are not an independent DB isolation boundary.
4. **P1:** email approval decision endpoints use appointment ID plus tenant slug as a bearer capability; source shows no expiry/signature mechanism. GET appears read-only, which mitigates scanner-triggered decisions, but stolen/forwarded links remain relevant.
5. **P1:** production auth cookie is SameSite=None in authController.js while no CSRF token or Origin/Fetch Metadata enforcement was found in the inspected request pipeline.
6. **P1:** the public employee-search route returns names, email and phone and is searchable under an organization slug; rate limiting exists, but repeated enumeration remains possible.
7. **P1:** only 22 backend tests exist and no browser E2E suite was found; major email approval, OAuth callback, user-facing MFA, upload workflow and notification paths lack end-to-end proof.
8. **P1:** backups are encrypted/authenticated in source, but the configured backup volume is on the same host; offsite replication and tested production recovery are not evidenced here.
9. **P2:** rate limits use express-rate-limit default process memory store; limits reset across replicas/restarts.
10. **P2:** daily cron runs in each backend process; no singleton/leader or idempotency guard was found for birthday notifications.

## Release posture

This audit did not run tests, build, migrations, database queries, production inspection or GitHub account checks. Existing prior lint evidence is 197 errors and 14 warnings, including one React state update in an effect; see FRONTEND_REVIEW.md. Therefore this audit cannot declare GO. Before the next production release, verify root dump provenance, validate deployment protection and backup recovery, run the full local PostgreSQL 16 suite plus critical HTTP journeys, and resolve security findings 3–6 according to product architecture.

See ROADMAP.md for P0–P3 actions and 30/60/90-day sequencing; AUDIT_EVIDENCE.md defines limits and evidence labels.
