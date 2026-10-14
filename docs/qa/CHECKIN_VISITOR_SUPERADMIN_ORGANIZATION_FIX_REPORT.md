# Check-in, Visitor, Super Admin and Organization QA Fix Report

## Scope and safety

Reviewed the eight requested cases across the React forms, RTK Query, Express handlers, authorization, service SQL and current schema/migrations. No production access or changes were made. Existing worktree changes were preserved. No database migration or production-data mutation was performed.

## Findings and changes

### 1. “Other” host name and phone validation — fixed

- **Root cause:** The check-in Zod schema only required non-empty name/phone strings. The pre-schedule “Other” fields used component state and checked only presence plus optional email syntax. Backend check-in only required non-empty host name/phone, and the authenticated pre-schedule path only checked presence.
- **Fix:** Shared name and Indian phone schemas now validate both check-in forms and normalize whitespace/phone formatting. The pre-schedule form validates on blur and submit, shows field-level errors, and sends normalized values. Check-in service and both the pre-schedule controller and service validate again before persistence. Names allow Unicode letters, spaces, apostrophes, periods and hyphens; invalid phone characters and non-Indian mobile numbers are rejected.
- **Files:** `client/src/schema/staffFields.ts`, `client/src/schema/visitorSchema.ts`, `client/src/components/appointment/CheckInForm.tsx`, `client/src/components/appointment/PrescheduleForm.tsx`, `client/src/pages/employee/PreSchedule.tsx`, `server/utils/staffValidation.js`, `server/services/visitorService.js`, `server/services/employeeServices.js`, `server/contollers/employeeController.js`.
- **Database:** No schema change.

### 2. Duplicate visitor phone numbers — blocked pending product/data decision

- **Root cause:** Visitor profiles are reused within an organization by normalized email. Distinct emails with a shared phone can create separate visitor profiles; `Visitors.phone` has no uniqueness constraint. The repository documents staff phone uniqueness, but no documented visitor-phone uniqueness policy was found.
- **Decision:** The QA description alone does not settle whether a phone may be shared by family members, assistants, or a shared business line, nor whether uniqueness should be organization-scoped or global. I did not add a uniqueness constraint, reject existing visitors, or merge/delete records without that rule.
- **Preflight:** A read-only aggregate check was attempted against the configured loopback development database. The sandbox denied loopback PostgreSQL connections with `EACCES`; no visitor data was returned or changed. A preflight must be run in an authorized local DB environment before choosing a migration.
- **Remaining:** Confirm the business rule and scope, then run a masked duplicate preflight. If approved, add an organization-scoped normalized-phone constraint/index with a concurrency-safe service path and conflict response. Repeat-visit matching should remain based on visitor identity, not create another identity for an existing email.

### 3. Visitor ID card data — mapping corrected and verified in source

- **Finding:** The card uses the appointment’s `pass_id` (not `Visitors.id` or `Appointments.id`), and the appointment query already maps visitor name, email, phone, company, host and visit timestamps. A pre-scheduled appointment could lack a card photo even when the tenant’s visitor profile had one, because the query selected only `Appointments.visitor_img`.
- **Fix:** The appointment response now uses `COALESCE(Appointments.visitor_img, Visitors.photo)` and includes the owning organization name using an organization-scoped join. The card displays that organization separately from the visitor’s company. Existing rejected-appointment gating remains in place; purpose is not added to the compact pass, avoiding unnecessary disclosure on a physical card.
- **Files:** `server/services/appointmentService.js`, `client/src/types.ts`, `client/src/components/appointment/AppointmentDetailSheet.tsx`, `client/e2e/critical-journeys.spec.ts`, `server/tests/appointmentOrdering.integration.test.js` (fixture updated for the new query fields).
- **Database:** Read-only query change; no migration.

### 4. Super Admin form validation — fixed

- **Root cause:** Platform admin client validation accepted names with digits/symbols and phones based only on length. Signup API validation had similar gaps and permitted an empty phone.
- **Fix:** Platform admin create/edit forms now share the person-name and normalized Indian-mobile schemas used elsewhere. Signup validation applies the same server-side name pattern and phone normalization. Admin edits check duplicate email/phone and convert unique-key races to a safe `409` response.
- **Files:** `client/src/schema/platformAdminSchema.ts`, `server/validations/authValidations.js`, `server/validations/superAdminValidations.js`, `server/services/superAdmin.service.js`, `server/contollers/authController.js`, `server/contollers/superAdminController.js`.
- **Database:** Existing unique constraints remain authoritative; no constraint changed.

### 5. Edit Admin “Admin not found” — fixed

- **Root cause:** The Platform Admin screen lists `role = 'super_admin'`, while its update service searched and updated `role = 'admin'`, guaranteeing a false 404 for platform admins. The edit query also downloaded a capped list and searched it in the browser.
- **Fix:** The service now targets `super_admin`. Edit loads one admin by ID through a new protected Super Admin endpoint. Wrong-role/unknown IDs still return 404. Duplicate email/phone conflicts return safe 409s.
- **Files:** `client/src/lib/features/platform/platformApi.ts`, `server/routers/superAdminsRoutes.js`, `server/contollers/superAdminController.js`, `server/services/superAdmin.service.js`.
- **Database:** No migration.

### 6. Deactivate/reactivate Admin — fixed for the Platform Admin UI path

- **Root cause:** The UI uses the same update endpoint as editing, so the `role='admin'` mismatch caused the status mutation to report not found. The UI could also close the confirmation dialog after a failed callback.
- **Fix:** Status updates now target `super_admin`, increment `session_version` on deactivation, and reject self-deactivation server-side. Platform admin mutations use explicit one-toast ownership: the UI reports success; the central error handler is disabled for this mutation and the caller shows one safe error. The confirmation dialog remains open after a failed deactivation. RTK Query invalidates the admin list/detail caches.
- **Files:** `server/services/superAdmin.service.js`, `server/contollers/superAdminController.js`, `client/src/lib/features/platform/platformApi.ts`, `client/src/pages/platform/AdminsPage.tsx`, `client/src/components/saas/admin-table/column.tsx`, `client/src/components/saas/DeactivateOrgModal.tsx`, `client/src/pages/platform/EditAdminPage.tsx`.
- **Database:** Uses the existing `session_version` column; no migration added.

### 7. Edit Organization — request path verified; feedback and conflict handling improved

- **Trace:** Super Admin edit loads `/super-admin/get-org/:id`, submits `PUT /super-admin/update-org/:id`, passes through `authorize('super_admin')` and the organization validator, then maps `planId` to `Organizations.plan_id` and updates by the route organization ID. This is separate from organization-admin self-service (`/admin/my-organization`). The update query’s tenant target is the requested organization ID and the organization-specific RTK tags are invalidated.
- **Fix:** Database uniqueness conflicts now become a safe 409 instead of an opaque 500. Save success is announced only after the API confirms persistence; failures remain handled by the centralized sanitized mutation error toast. The form payload omits the immutable slug as intended.
- **Files:** `server/contollers/superAdminController.js`, `client/src/pages/platform/EditOrganizationPage.tsx`.
- **Database:** No migration. Actual persistence integration verification is blocked by loopback DB access (see tests).

### 8. Organization activation/deactivation toast — fixed

- **Root cause:** Organization status handlers awaited the API but emitted no operation-specific success toast. The shared mutation error handler already sanitizes server errors and emits semantic Sonner error notifications.
- **Fix:** List and detail actions show “Organization activated successfully.” or “Organization deactivated successfully.” only after the update succeeds. Failed operations continue through the centralized single error toast; the confirmation stays open. Edit success also reports only after persistence.
- **Files:** `client/src/pages/platform/OrganizationsPage.tsx`, `client/src/pages/platform/OrganizationDetailPage.tsx`, `client/src/pages/platform/EditOrganizationPage.tsx`.
- **Toast rendering:** Notifications use the centralized Sonner utility and mounted Toaster. Semantic color rendering was not visually verified in this run because Chromium was unavailable.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Frontend TypeScript and production build | **PASS** | `npm run build` in `client`; `tsc -b` and Vite completed. Existing large-chunk warning remains. |
| Focused backend unit tests | **PASS** | `node --test tests/teamRules.test.js` in `server`: 4 passed, 0 failed. |
| Backend syntax checks | **PASS** | `node --check` on changed controllers, services and validators. |
| Targeted ESLint | **PARTIAL** | No findings in changed validation/forms/pages/API files. Existing `no-explicit-any` errors remain in `client/src/components/saas/admin-table/column.tsx` (8 errors) and an existing React Compiler `watch()` warning remains in `EditOrganizationPage.tsx`. |
| PostgreSQL integration and migration tests | **BLOCKED** | `node --test tests/teamRules.test.js tests/teamManagement.integration.test.js` could not connect to loopback PostgreSQL (`EACCES`). The synthetic integration setup did not run. |
| Visitor duplicate-phone preflight | **BLOCKED** | Read-only aggregate query was refused by loopback network sandbox (`EACCES`); no rows or phone values were emitted. |
| Playwright/browser verification | **BLOCKED** | Chromium installation metadata is unavailable (`ENOENT` for the sandbox Playwright browser directory). Playwright produced no test results; no browser pass is claimed. |
| Production access/deployment | **NOT PERFORMED** | No production resources, data, credentials or settings were accessed or changed. |

## Remaining risks and release assessment

- Visitor phone uniqueness is unresolved until the product owner confirms whether it is required and whether its scope is organization-wide or global. The data preflight must precede any constraint migration.
- PostgreSQL integration tests added for platform-admin role targeting, session revocation and organization persistence have not executed because the local PostgreSQL connection was blocked.
- Browser flows, inline behavior, and actual toast colors need Playwright/browser verification in an environment with Chromium.
- No database migration was introduced. The platform-admin deactivation path relies on the already-required `session_version` schema.
- **Recommendation: NOT FULLY VERIFIED.** Source/build checks pass for the implemented fixes, but database-backed behavior and browser verification remain blocked; do not claim full QA sign-off yet.
