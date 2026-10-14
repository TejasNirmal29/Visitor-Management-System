# Vehicle and Teams QA Fix Report

## Summary

Fixed the verified organization-admin authorization mismatch, staff/vehicle validation gaps, duplicate staff phone acceptance, and vehicle-dialog feedback/state issues. Organization staff phone uniqueness is enforced within each tenant; identical numbers remain valid across organizations and for visitor records. Production was not accessed or changed.

## Findings and fixes

| QA finding | Root cause | Fix |
|---|---|---|
| Organization admin add/edit/delete returned permission denied | Teams dialogs called `/api/v1/super-admin/*`, whose routes correctly require `super_admin`; organization administrators cannot use those routes. | Added authenticated `/api/v1/admin/organization-admins` create/update/deactivate routes guarded by the existing admin role and scoped to the actor's organization. Platform-super-admin routes remain restricted. UI now calls the organization-scoped endpoints. |
| Names accepted digits/special characters and edit was inconsistent | Client schemas did not share a strict name rule, and the server employee update path did not consistently validate/normalize names. | Shared Zod name/phone/registration validators on the client and shared server validators on create, update, bulk import, and vehicle creation paths. Names accept Unicode letters, spaces, apostrophes and hyphens; digit-only/punctuation-only names are rejected. |
| Duplicate staff phone could be submitted | Staff phone was not protected by a tenant-scoped database uniqueness rule. | Normalize Indian phone numbers and enforce a partial unique index on `(organization_id, phone)` for staff roles. Same phone across tenants and visitor phone reuse remain allowed. Migration 008 fails with an actionable error if legacy duplicate groups exist; it does not alter data. |
| Invalid vehicle number was reported only after employee submission | Vehicle registration validation was missing before queuing/saving employee-associated vehicle details. | Shared registration validation runs client-side before queue/submit and server-side before persistence. Invalid values show beside the vehicle registration field. |
| Vehicle saved/queued feedback was unclear | Employee form queued vehicle details for the employee submission but the dialog could close without clear confirmation. | Dialog says the vehicle is queued and will save with the employee. Save closes after persisting the draft; Save & Add Another persists and clears the fields while keeping the dialog open. |
| Cancel/reopen left pending vehicle messages or data | Dialog draft and queued-vehicle state had a longer lifetime than the open form. | Cancel/reset clears draft state; EmployeeForm is mounted only while open, so closing/reopening create/edit starts from the selected employee's actual saved vehicles and no stale pending message. Vehicle page dialog also resets on cancel/reopen. |
| Vehicle page header differed from internal pages | Vehicle content's max-width wrapper also constrained the shared header. | Moved the shared header outside the content-width wrapper for consistent alignment. |
| Duplicate submissions / missing feedback | Mutation buttons did not consistently disable during requests or report API failures. | Pending state disables repeat submissions and close actions; success/error feedback is visible. Server uniqueness remains authoritative against races. |

## Files changed for this work

- Backend authorization and API: `server/middlewares/organizationAdminOnly.js`, `server/routers/org_superAdminRoutes.js`, `server/contollers/org_superAdmin.controller.js`, `server/services/org_superAdmin.service.js`, `server/validations/superAdminValidations.js`.
- Backend validation/migration: `server/utils/staffValidation.js`, `server/utils/employeeVehicleValidation.js`, `server/contollers/vehicleController.js`, `server/db/migrations/008_tenant_staff_phone_uniqueness.sql`, `server/db/init.js`.
- Client forms/API: `client/src/schema/staffFields.ts`, `client/src/schema/employeeSchema.ts`, `client/src/schema/orgAdminSchema.ts`, `client/src/lib/features/employee/employeeApi.ts`, `client/src/components/team/AddOrgAdminModal.tsx`, `client/src/components/team/EditOrgAdminModal.tsx`, `client/src/components/team/EmployeeForm.tsx`, `client/src/components/team/ManageTeam.tsx`, `client/src/components/team/TeamFilter.tsx`, `client/src/components/team/table/column.tsx`, `client/src/components/team/table/TeamActionsCell.tsx`, `client/src/pages/vehicles/VehicleManagement.tsx`.
- Regression coverage/workflow migration order: `server/tests/teamRules.test.js`, `server/tests/teamManagement.integration.test.js`, `server/tests/securityMigration.integration.test.js`, `server/tests/migrationParity.test.js`, `.github/workflows/deploy.yml`, `.github/workflows/verify.yml`, `client/e2e/critical-journeys.spec.ts`.

Other pre-existing worktree changes were preserved and are not part of this report's implementation scope.

## Test results

- Backend: `npm test` in `server` — **39 passed, 0 failed, 0 skipped**. Integration tests create disposable local databases, use synthetic tenants/records, and refuse non-local PostgreSQL. New org-admin and employee/vehicle integration cases passed. SMTP in those tests is pointed to `127.0.0.1:1`; expected connection-refused logs confirm no live mail was sent.
- Frontend lint: targeted ESLint run for the changed Team/Vehicle components and shared validation — **passed, 0 findings**.
- Frontend build: `npm run build` in `client` — **passed** (`tsc -b` and Vite production build). Vite reports the existing large face-api chunk warning (about 1.3 MB); build succeeds.
- Browser E2E: attempted the focused Playwright selection from `client`, but the runner produced no test result before becoming unresponsive; it was interrupted. **No browser test pass is claimed.** The newly added Playwright cases still need execution in a working browser environment.
- PostgreSQL version parity: local backend integration tests passed against the configured localhost PostgreSQL instance, but this run did not establish PostgreSQL 16 specifically. **PostgreSQL 16 verification remains blocked/unconfirmed.**
- Production: no connection, query, migration, or change was made.

## Migration compatibility and remaining risks

Migration 008 is additive and transactional. It does not rewrite staff data. Before rollout, operators must run a read-only duplicate-group preflight on each target tenant database; if duplicates exist, the migration intentionally stops until they are reconciled through an explicitly reviewed data plan. Existing migration ordering was updated so transactional migration 008 runs before concurrent-index migration 002.

The exact intended phone rule is tenant-scoped across admin, employee, user and receptionist staff roles. If the business intends a narrower set of staff roles, adjust both the index predicate and service preflight consistently before release. The migration and new routes have only local synthetic-database evidence; PostgreSQL 16 and deployed-data compatibility are not certified here. Focused Playwright execution is still needed to prove modal behavior in a real browser.

**Release recommendation: NO-GO for production until PostgreSQL 16 rehearsal, focused Playwright execution, and the target-database duplicate-phone preflight are reviewed.**
