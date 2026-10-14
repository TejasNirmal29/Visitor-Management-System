# Business Workflow Audit

Status: PARTIAL. The full end-to-end workflow list has not been traced.

## Traced in this pass

### Public preschedule host selection
Public department and employee endpoints resolve active organization/plan. Employee query is tenant-scoped but returns email and phone. Tenant scoping does not remove privacy concern; see BE-001.

### Public appointment approval
Source spot-check found random approval tokens stored as SHA-256 digests, bound to appointment, organization and decision, with expiry and transactional consumption. The same transaction updates decision and generates/preserves pass ID. No current real HTTP regression test was run in this pass.

### Visitor photo retrieval
App and production Nginx site route visitor-photo requests to an authenticated API handler that checks organization ownership and sends private/no-store. Tracked-photo repository risk remains separate.

### Session revocation/realtime
HTTP sessions check version; Socket.IO handshakes omit it and active room memberships are not revoked, creating SEC-002.

## Incomplete workflows
Super Admin lifecycle, org create/edit, admin/user/receptionist/employee management, all visitor check-in variants, OTP/MFA, host lookup, approval/rejection retries, pass print/email, checkout, analytics/reports, notifications, OAuth refresh, settings, deactivation, and plan gates need end-to-end tracing. Existing QA docs are not proof of current code unless rerun.

Workflow status: NO-GO / audit incomplete.

## Complete codebase review continuation — 2026-10-13

Current source audit remains PARTIAL / NO-GO. Refreshed client ESLint reports 130 errors and 11 warnings in 30 files (88 `no-explicit-any`, 42 `react-refresh/only-export-components`, 11 `react-hooks/incompatible-library`). `npm run build` passed. A selected database-independent Node test batch reported 23 pass / 1 loopback WebSocket failure under the restricted sandbox; the isolated Socket.IO test passed 2/2 when loopback networking was permitted. PostgreSQL, HTTP+DB integration, Playwright, GitHub Actions, and production protection settings were not verified in this pass.

New targeted P2 finding: public directory routes `server/routers/visitorRoutes.js:38-39` are not mounted behind a lookup rate limiter in `server/app.js`; response fields are minimized and SQL is organization-scoped, but public host enumeration remains unbounded. Socket session disconnect uses a process-local registry and requires shared revocation if backend instances are added. Twenty-six tracked visitor-photo artifacts remain unclassified; contents were not inspected. Current Git scope is 318 tracked + 96 untracked paths; no staging or history changes occurred. This addendum supersedes earlier statements in this report that the current audit was only at the prior snapshot; it does not certify full file or diff review.
