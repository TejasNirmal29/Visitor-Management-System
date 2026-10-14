# VisitMI QA Fix Report — Vehicle/Teams and Toast/Visitors/Settings

## Current screenshot findings and fixes

| Issue | Verified cause | Fix |
|---|---|---|
| Duplicate notifications | One Sonner provider is mounted. Duplicates came from the RTK base query showing response/error toasts while components also showed operation-specific feedback. | Marked the appointment, auth, visitor, staff, employee-vehicle, password, profile, and organization-self-update endpoints that have component notifications with `skipToast`. Generic RTK notifications remain enabled for operations without their own feedback. Removed logging of raw base-query errors. Added a Playwright assertion for one approval success toast. |
| Past appointments in the wrong order | Backend pagination queried `ORDER BY a.date_time ASC`; frontend cannot safely reorder pages. | Past appointments now query `a.date_time DESC, a.id DESC`. Stored `timestamptz` values sort by absolute instant. The existing past filter still derives the business day in `Asia/Kolkata`; the UUID tie-break provides deterministic pagination when appointment times match. Added a synthetic PostgreSQL integration test spanning two pages and equal timestamps. |
| Edit Organization did not work for an org admin | Organization Settings called `/api/v1/super-admin/update-org/:id`, which intentionally requires `super_admin`. | Added `PUT /api/v1/admin/my-organization`, guarded by the existing `admin` authorization middleware. The organization ID comes only from the authenticated user; allowed editable fields are validated and the update query is tenant-scoped. Settings now calls the new route, invalidates organization cache data, and shows one success/error notification. Platform-admin route authorization was not weakened. |
| Settings subtitle mentioned notification preferences | Subtitle was hard-coded for every role. | Organization administrators see the requested “Manage your account and organization settings.” Platform administrators and other roles get appropriate account/platform wording. Times New Roman remains inherited from the existing global font rule. |
| Reusing the current password appeared as an incorrect current password | Backend verified the current password first, then compared the two submitted plaintext strings; client had no reuse check and swallowed API errors into the console. | After verifying the current password, the backend compares the proposed password against the stored bcrypt hash and returns a distinct reuse message. Client validation now flags reuse beside New Password; errors/success are shown once, and fields reset only after success. Server and client policy now agree on 8–128 characters, uppercase, number, and special character. Current-password failure remains a distinct message. Password values are not logged. Existing session behavior is preserved. |

Earlier Vehicle/Teams findings, their root causes and changes are documented in [VEHICLE_TEAMS_FIX_REPORT.md](VEHICLE_TEAMS_FIX_REPORT.md).

## Files changed for this increment

- `client/src/lib/features/appointment/appointmentApi.ts`
- `client/src/lib/features/auth/authApi.ts`
- `client/src/lib/features/employee/employeeApi.ts`
- `client/src/lib/features/platform/platformApi.ts`
- `client/src/lib/features/visitor-check-in/visitorApi.ts`
- `client/src/lib/utils/toasts.ts`
- `client/src/pages/settings/Settings.tsx`
- `client/src/pages/settings/OrganizationSettings.tsx`
- `client/src/pages/settings/ChangePassword.tsx`
- `client/src/schema/passwordSchema.ts`
- `client/e2e/critical-journeys.spec.ts`
- `server/contollers/org_superAdmin.controller.js`
- `server/routers/org_superAdminRoutes.js`
- `server/services/org_superAdmin.service.js`
- `server/services/auth.service.js`
- `server/services/appointmentService.js`
- `server/validations/authValidations.js`
- `server/validations/superAdminValidations.js`
- `server/tests/appointmentOrdering.integration.test.js`
- `server/tests/passwordChange.integration.test.js`
- `server/tests/passwordValidation.test.js`
- `server/tests/teamManagement.integration.test.js`

Unrelated existing worktree changes were preserved.

## Verification executed

- Backend: `npm test` — **45 passed, 0 failed, 0 skipped**. This includes disposable local PostgreSQL integration tests for past-appointment ordering across pages, tenant-scoped organization updates, wrong-current/reused/successful password changes, and server password policy validation. Integration fixtures use synthetic values and tests explicitly refuse non-local or production databases. Password tests do not print submitted values.
- Targeted ESLint for changed settings, API, schema and Playwright files — **passed, 0 findings**.
- Frontend production build: `npm run build` — **passed** (`tsc -b` and Vite). Vite retains its existing large face-api chunk size warning.
- JavaScript syntax checks for edited backend service/controller/router files — **passed**.
- Playwright was attempted for the new settings/password and existing approval notification cases, but the runner remained unresponsive before reporting test discovery/results and was interrupted. **Browser assertions are added but browser execution is BLOCKED in this environment; no E2E pass is claimed.**
- The database integration run used configured local PostgreSQL; PostgreSQL 16 specifically was not verified in this run.
- No production connection, data query, deployment or configuration change was made.

## Remaining risks

- Run the focused Playwright cases in a functioning Chromium runner to verify one toast, organization settings interaction, password form validation, and role behavior end-to-end in the browser.
- Rehearse the new organization-settings route and appointment query on PostgreSQL 16 before a production release. The current integration evidence is local and synthetic, not a PostgreSQL 16 certification.
- The API deliberately leaves session lifetime unchanged after password updates. If policy requires global session revocation after a password change, that must be designed and tested separately.

**Release recommendation: NO-GO for production until browser verification and PostgreSQL 16 rehearsal are complete.**
