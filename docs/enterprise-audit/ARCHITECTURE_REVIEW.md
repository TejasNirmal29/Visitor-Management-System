# Architecture review

## Current shape (verified from source)

```text
Browser (React/Vite, RTK Query, React Router)
        │ HTTPS / cookie JWT / Socket.IO
Nginx ──┼── static frontend
        ├── Express API (Node.js)
        └── visitor photo / uploads proxy
                 │
          PostgreSQL 16 + local persistent upload/backup volumes
          SMTP / Google OAuth & Calendar / Supabase config
```

Frontend pages are split by platform, organization, employee/visitor, check-in and settings. React Router lazy-loads most route pages (client/src/router.tsx:7-47). Express mounts feature routers from server/app.js:137-145. Routers, controllers, services and SQL are grouped under server/routers, server/contollers, server/services and server/db. The architecture is a conventional modular monolith; no evidence supports a microservices rewrite.

## Main request/data flows

1. Cookie JWT is verified by server/middlewares/authmiddleware.js and the current user, organization and plan are reloaded; route middleware checks roles.
2. Tenant pages call `/api/v1` routes; services generally include organization predicates and use tagged postgres queries.
3. Visitor email OTP is issued and consumed by services/emailOtp.service.js with purpose and organization scope; check-in transaction creates or reuses tenant visitor and appointment.
4. Photo bytes are validated, stored on mounted filesystem, then photo reads resolve record ownership by organization.
5. Socket.IO authenticates cookie JWT and joins user/org rooms. Daily jobs are registered in the same process.
6. Deployment builds images on the server, verifies protected paths/config, backs up, stops backend, applies ordered migrations, encrypts secrets, recreates stack and checks HTTP health.

## Coupling and reliability limits

- `server/app.js` owns Express middleware, routes, Google OAuth callback and health endpoints; OAuth persistence mixed into composition root increases review burden.
- `server/config/socket.js` combines Socket.IO setup with scheduled business work. Multiple backend replicas can each execute the cron.
- Services use SQL directly rather than a distinct repository abstraction. This is viable at current scale but makes cross-cutting tenant and transaction rules dependent on query discipline.
- `server/db/init.js` combines environment parsing, baseline selection, multiple migrations, role checks and index runner. Its migration sequence differs from deployment (workflow runs migration 005; init script does not), so two setup paths may produce different schema validation state.
- Express rate limiting uses default memory storage. It is not shared among processes or replicas.
- File and backup data are mounted local volumes; no object storage or offsite copy is configured by the inspected source.
- Cron and email are direct application concerns; no queue/outbox/retry worker is present.

## Scaling scenarios (assumptions, not capacity claims)

Assume each organization has 10–100 employee accounts, 1–5 reception operators, 1–20 daily visits per user, and a visitor record averaging under 1 KB excluding photos. These assumptions are illustrative; no benchmark was executed.

| Tenant count | Assessment and likely next constraint | Evidence required before increasing load |
|---:|---|---|
| 10 | A single backend and PostgreSQL can plausibly serve normal moderate traffic, but no measured capacity claim is justified. Watch database pool saturation, file volume and SMTP errors. | Load test representative check-in/search/report flows; observe p95 latency, pool wait, CPU, disk and memory. |
| 100 | Query plan/index health, rate-limit consistency, backup transfer and local storage growth become operational concerns. | Tenant-size skew tests, concurrent OTP/check-in, DB connection budget and restore drill. |
| 1,000 | Single host and local uploads/backups create material availability and capacity concentration. In-process cron and rate-limit behavior need coordinated execution. | Multi-instance test, shared rate-limit store, object storage migration design, job deduplication, tested failover and DB sizing. |
| 10,000 | No evidence supports this scale. Platform operations, tenant provisioning, data lifecycle, query isolation, storage, observability and support tooling need explicit design/measurement. | Capacity plan plus staged benchmark with synthetic tenant distributions; database and file-service architecture validated against SLOs. |

No Redis/Kafka/Kubernetes recommendation is necessary now. Introduce shared coordination only when a second API instance is required or when measured rate-limit/cron inconsistencies matter. Move photos to object storage when local-volume growth, restore times or multi-host deployment become a bottleneck.

## Architecture actions

1. Establish one canonical migration runner and have local init and deployment execute the same ordered set, including migration 005; record versions/checksums and test rerun.
2. Keep modular monolith; extract OAuth callback, file lifecycle and scheduled work into isolated modules with explicit interfaces.
3. Centralize tenant-scoped query helpers and add DB composite keys where they naturally match ownership relationships. Consider RLS only after defining transaction-local tenant context, connection pool reset behavior, bypass needs and admin policy; with current app-level organization filters and broad runtime DML, RLS could improve defense in depth but adds operational complexity and is not a drop-in fix.
4. Add a transactional outbox or durable job queue if email delivery or notifications must survive process restarts.
5. Define readiness separately from liveness: readiness should verify DB connectivity and essential startup configuration without exposing details.
