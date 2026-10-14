# Technical debt register

Effort scale: S ≤ several days, M roughly 1–3 weeks, L >3 weeks; actual estimates depend on team and test environment.

| ID | Rank | Debt / evidence | Impact | Effort | Recommended treatment |
|---|---|---|---|---|---|
| TD-01 | P1 | Migration logic duplicated across deploy workflow and server/db/init.js; init omits migration 005 validation. | Schema drift, failed/partial setup, operator uncertainty. | M | One canonical ordered migration runner; test both fresh and existing schema reruns. |
| TD-02 | P1 | Tenant safety mostly encoded in handwritten SQL; no RLS and incomplete composite constraints. | Regression can become cross-tenant data disclosure. | M/L | Inventory ownership graph, add valid composite constraints and route/service tests. |
| TD-03 | P1 | Email approvals rely on appointment ID + slug bearer link; no expiry was found. | Forwarded/leaked capability can change appointment. | M | Purpose-bound random action token, hash at rest, expiry, one-time state, recipient binding. |
| TD-04 | P1 | In-memory rate limit state. server/app.js:86-120 | Horizontal replicas weaken limits and brute-force controls. | S/M | Shared store only when multiple instances or threat model requires it; test distributed limits. |
| TD-05 | P1 | Per-process cron task in config/socket.js:77-94. | Duplicate notifications under replicas/restarts. | S/M | Idempotent job key and singleton scheduler or durable queue. |
| TD-06 | P1 | 22 backend tests, no browser end-to-end suite. | Regressions in most important user journeys can ship unnoticed. | M | Add API integration and Playwright journeys in layers; do not test only helpers. |
| TD-07 | P1 | Backup scripts target local mounted volumes; offsite copy/recovery evidence absent. | Host loss can destroy app, DB backup and files together. | M | Encrypted off-host replication, retention policy, restore drill, documented RPO/RTO. |
| TD-08 | P2 | Audit prune function exists but no scheduler observed; visitor/photo retention unclear. | Unbounded storage and privacy deletion gaps. | M | Define retention, run restricted maintenance task, log completed deletion counts. |
| TD-09 | P2 | FileAssets metadata not consumed by upload/delete runtime path. | Quota drift and orphaned storage; poor auditability. | M | Make file lifecycle transactional/reconciled or remove unused metadata schema after migration review. |
| TD-10 | P2 | Frontend lint: 197 errors/14 warnings from prior actual run. | Lower type confidence and hook/module maintainability. | L | Fix hooks first, then API `any`, then refresh boundaries; no rule suppression. |
| TD-11 | P2 | OAuth callback, app setup and jobs concentrated in app/config modules. | Harder isolated testing and ownership. | M | Extract testable modules while retaining monolith. |
| TD-12 | P2 | Error/observability evidence: no request correlation ID or structured metrics found in inspected path. | Incident diagnosis and SLO reporting are weak. | M | Add correlation IDs, structured logs with PII redaction, DB/mail/job metrics and alerts. |
| TD-13 | P2 | Public employee search exposes contact details and can be enumerated. | Privacy and unwanted contact risk. | S/M | Minimize response, consent, search guard and abuse telemetry. |
| TD-14 | P2 | sameSite=None cookie and no evident CSRF token/Origin check. | Cross-site request risk if browser sends auth cookie. | S/M | Verify topology, set appropriate cookie policy and test CSRF protections. |
| TD-15 | P3 | Legacy commented/dead code and inconsistent names (`contollers`, `chek`, `downlaod`) in source. | Developer onboarding and review cost. | M | Remove only after reference checks; rename in separate compatibility-safe refactor. |
| TD-16 | P3 | Face detection and spreadsheet import dependencies can increase bundle/parser attack surface. | Initial load and file parsing risk. | S/M | Measure bundle; lazy-load models; constrain import rows/columns and parser resources. |

### Do not do

Do not split into microservices, adopt Kubernetes, or add Kafka/Redis without measured need. Keep refactoring incremental and attach tests to each behavioral boundary.
