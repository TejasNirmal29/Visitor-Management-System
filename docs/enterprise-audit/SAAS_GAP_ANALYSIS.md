# SaaS gap analysis

| Capability | Current state | Priority / decision |
|---|---|---|
| Tenant model and isolation | Organization IDs, role checks and query predicates exist; DB-level coverage is incomplete. | Essential. Strengthen composite constraints and tenant regression tests before advanced features. |
| Multiple offices / locations | No location entity or location-scoped workflows found. | P1 only if target customers operate multiple sites; otherwise defer. |
| Location-specific receptionist permissions | Role-level admin/user/receptionist roles exist; configurable scope does not. | P2; define location ownership before adding. |
| Visitor pre-registration / invitations | Public and portal prescheduling, OTP and host selection exist. | Core feature; improve link token lifetime/recipient binding and automated journey tests. |
| QR check-in | QR generation/organization check-in path exists. | Implemented baseline; monitor scan reliability and kiosk abuse, test offline fallback if needed. |
| Visitor badge / ID printing | Printable visitor card components exist. | Useful and implemented in baseline; standardize label sizes and printing tests. |
| Host notifications | Email and Socket.IO notifications exist in source. | Core; durable retries and delivery status are P1. |
| Approval workflows | Appointment approval/rejection exists. | Core; capability token hardening and immutable decision audit are P1. |
| Emergency evacuation list | No dedicated live muster/evacuation view found. | P1 for safety-oriented customers; build only with real-time on-site status and tested exports. |
| Visitor watchlist / blocklist | No feature found. | P2, privacy/legal review required; not essential for initial SaaS. |
| Privacy notice / consent | No configurable policy/consent lifecycle found in inspected pages/schema. | P1 for privacy operations; determine applicable obligations, retention and proof needs with counsel. |
| Retention and deletion policy | Audit pruning function exists; broader visitor/photo retention automation not found. | P1; tenant-configurable policy, deletion workflow and evidence. |
| Custom visitor forms | Fixed visitor schema/fields dominate. | P2; add only for validated enterprise demand, with field-level data retention controls. |
| Visitor document collection | No dedicated document workflow found. | P3; increases sensitive-file security and storage requirements. |
| Analytics | Tenant dashboards, reports and charts exist. | Partial; clarify metric definitions and bound large exports. |
| SSO / SAML / OIDC | Google Calendar OAuth is integration, not organization SSO. No enterprise SSO implementation found. | P1 for enterprise sales; add only after tenant domain, role mapping, JIT provisioning and account linking policy. |
| Audit export | Audit UI exists; formal downloadable immutable export not found. | P2; include filter, signed export and access audit. |
| Configurable RBAC | Fixed role set and route authorization. | P2; current fixed roles are simpler and safer until customer requirements justify permission management. |
| Tenant branding | Organization name/logo-related setup appears limited; full theme/brand workflow not established. | P3 unless white-label market is a priority. |
| Webhooks / public API | Versioned `/api/v1` exists internally; public API keys/webhooks not found. | P2; require scopes, signing, rotation, replay controls and delivery retries. |
| SLA / monitoring | CI health endpoints and operations docs exist; no evidence of SLO dashboard, alerting, incident metrics. | P1 before enterprise commitments. |
| Billing and renewal | Plans/limits and active flags exist; no payment, invoice, trial or renewal workflow found. | P1 if commercial self-service is expected; otherwise use manual contract operations documented outside app. |
| Usage metering | User/admin/visitor/storage checks exist; storage relies on counter. | P1 to reconcile and meter accurately before charging by usage. |
| Regional residency | No region partitioning or tenant residency controls found. | P3/contract-driven; defer until markets require it. |

## Prioritization

Prioritize operational trust (backup/restore, release controls, audit/retention), tenant integrity, consent/privacy, notification delivery and proven invitation journeys before building broad feature surface. SSO, locations and billing become P1 when a signed enterprise/customer requirement makes them revenue-critical. Watchlists and document collection add sensitive-data obligations and should not be built by default.
