# VisitMI UI/UX Audit — Phase A

**Status:** Audit complete; implementation has not started.
**Scope:** Route-level React screens, role guards/navigation, shared UI primitives, receptionist check-in, appointment management, key forms, analytics, organization/platform administration, settings, visitor-facing flows, and their frontend API bindings.
**Method:** Static source inspection of `client/src`, `client/package.json`, router definitions and API feature modules. The Vite dev server started successfully, but this environment denied connecting to its localhost socket, so rendered visual inspection and screenshots were not possible. This report distinguishes verified code behavior from visual/accessibility items that still require browser review.

## Executive summary

The application has useful foundations: React Router lazy-loads route pages, React Hook Form/Zod handle many forms, the existing shadcn/Radix-based primitives cover dialogs, tables, selects and inputs, and the appointment list uses server pagination and debounced search. Role-based route groups are explicit for platform administrators, organization administrators and receptionists.

The largest usability cost is that routine work is split across a launcher-style home page and screens without persistent primary navigation. The receptionist's frequent lookup/check-in/checkout work needs a direct, state-aware workspace. Appointment failures also have misleading feedback: query errors can look like an empty result, while failed approval/rejection/checkout operations are only written to the developer console. The visual system is inconsistent (including a global Times New Roman font, maroon gradients and several unrelated local styles), and touch/mobile behavior needs browser verification.

No business rules, API contracts, authentication, OTP/MFA, CSRF, tenant checks or backend code were changed during this audit.

## Page and workflow inventory

| Audience | Route(s) | Screen / workflow | Source-verified UX notes |
|---|---|---|---|
| Public visitor | `/visitor-check-in/:slug` | Organization landing, QR, camera/photo, visitor form, success | The process begins with a camera/photo step after Start Check-In and then runs a multi-step visitor form. Photo capture and OTP verification can both interrupt completion. Camera/model failure handling and the claimed “less than a minute” estimate need real-device testing. |
| Public visitor / host | `/employee/:slug` | Self-service prescheduling | Preschedule form includes host selection, date/time, visitor details and OTP. This is a separate workflow from the organization receptionist check-in. |
| All signed-out roles | `/` | Login, email-code or authenticator MFA | Sign-in is a staged flow (password, OTP or authenticator). OTP controls have six separate inputs; accessible names, paste behavior and screen-reader announcements need verification. |
| Signed-out user | `/forget-password` | Password recovery, verification, reset | Multi-stage flow with OTP and authenticator branches; source contains legacy commented logic and several stages needing explicit state/step feedback review. |
| Platform super admin | `/admin` | Platform home | Currently a role-specific shortcut grid rather than an actionable metrics dashboard. |
| Platform super admin | `/admin/organizations`, `/admin/organizations/new`, `/admin/organizations/:id`, `/admin/organizations/:id/edit` | Organization list, create, detail, edit | Separate pages support the core organization lifecycle. Table filtering/actions and destructive confirmation behavior should be checked at tablet/mobile widths. |
| Platform super admin | `/admin/plans`, `/admin/plans/new`, `/admin/plans/:id/edit` | Plan list, create, edit | Plan management screens exist; form consistency and field explanations need a focused follow-up. |
| Platform super admin | `/admin/admins`, `/admin/admins/new`, `/admin/admins/:id/edit` | Platform administrator list, create, edit | Role-restricted routes; list filters and active-state actions exist. Small-screen table behavior remains to verify. |
| Platform super admin | `/admin/overview` | Platform metrics | A data-backed overview page exists, but its shortcut is commented out in `PLATFORM_SUPER_ADMIN_TASKS`, making it hard to discover from platform home. |
| Organization admin | `/org` | Organization home | Shortcut grid is the primary launch surface; no persistent section navigation is rendered by the shared header. |
| Receptionist | `/user` | Reception home | The shortcut grid contains Vehicles, Visitors, Check In and Settings. The repeated check-in flow is not surfaced as a persistent primary action or active-visitor summary. |
| Organization admin / receptionist | `/org/visitors`, `/user/visitors` | Visitor/appointment management | One shared appointment screen has All, Pre Scheduled and Past tabs, search, date filtering and report download. The “All” tab loads walk-ins using today's date by default; empty, loading and error states need consistent distinction. |
| Organization admin / receptionist | `/org/check-in`, `/user/check-in` | Staff-assisted check-in / appointment creation | One large check-in page serves the roles. The source has a large commented-out prior implementation followed by the active implementation, raising maintenance and review cost. The active flow supports returning-visitor autofill and email verification; verify the practical number of interactions with reception staff. |
| Organization admin | `/org/team` | Team and department management | Team table, filters and employee forms exist; this route is not available to receptionists, consistent with current route policy. Responsive table and add/edit form behavior need hands-on review. |
| Organization admin / receptionist | `/org/vehicles`, `/user/vehicles` | Employee and visitor vehicle search/management | Both vehicle groups are presented on one page with independent paginated results. The source uses wide tables with `min-w-[820px]`, so narrow screens require horizontal scrolling. |
| Organization admin | `/org/analytics` | Visitor analytics | Data-backed summary and charts exist. A failed query replaces the page with a generic error and full reload action; some raw data is logged to the console. Receptionists do not have this route. |
| Organization admin | `/org/audit` | Audit history | Admin-only route with filters and a tabular event view. Data-dense table needs a narrow-screen and keyboard review. |
| Organization admin / receptionist | `/org/settings`, `/user/settings` | Role-dependent settings sections | Settings are tabs inside one page. Org admins get Organization/Profile/Password/Authentication/Calendar/Subscription; receptionists get Profile/Password/Authentication/Calendar. Mobile tabs form a horizontal scroller. |
| Organization admin / receptionist / platform admin | `/org/profile`, `/user/profile`, `/admin/profile` | Profile | Shared profile editor; role-specific fields are controlled in the screen. Save/error and unsaved-change behavior need workflow verification. |
| Organization admin / receptionist / platform admin | `/org/change-password`, `/user/change-password`, `/admin/change-password` | Password change | Shared security form. Password guidance and success/error state should be checked as part of an auth-focused pass. |
| Organization admin / receptionist | Settings → Authentication | Authenticator/MFA setup | Settings subsection, role-specific policy appears in the page logic. Ensure setup and recovery wording is clear without weakening MFA. |
| Organization admin / receptionist | Settings → Google Calendar | Calendar connection/status | Settings subsection with status/error notices; the connection is external and must remain separate from mocked UI checks. |
| Organization admin | `/org/subscription`; platform admin | `/admin/subscription` | Current subscription and usage are rendered from API data. Platform route also exists, though subscription context and edit permissions need role-aware review. |
| Any unmatched path | `/404`, `*` | Not found | Dedicated not-found screen exists. |
| Route failure | Router `errorElement` | Route error | Dedicated route error page exists. |

## Findings by severity

Severity describes user impact, not security severity. Security and business rules remain outside this UI-only phase.

### High — address first

1. **No persistent primary navigation after the role home page.** `AdminLayout` renders only `Header` and the current route outlet. The header has branding and a profile/logout menu, but no route navigation. Most pages depend on a back link to the home shortcut grid. Frequent receptionist navigation therefore requires repeated trips to the launcher and makes active location less visible. Evidence: `client/src/layouts/AdminLayout.tsx`, `client/src/components/header/Header.tsx`, `client/src/tasks.tsx`.

2. **Appointment API failures can be presented as “No appointments found.”** `AppointmentTable` reads `data`, `isLoading` and `isFetching`, but not `isError`/`error`; it defaults absent data to `[]`. `AppointmentDataTable` then renders the same empty message it uses for a real zero-result response. Operators cannot tell whether there are no appointments or the service failed. Evidence: `client/src/components/appointment/AppointmentTable.tsx`, `client/src/components/appointment/table/data-table.tsx`.

3. **Appointment decisions and checkout fail silently in the interface.** `handleApprove`, `handleReject` and `handleCheckOut` catch errors and only call `console.error`; there is no visible success/error notice in these handlers. A receptionist/admin can retry or assume completion without clear feedback. Evidence: `client/src/components/appointment/table/column.tsx`.

4. **Reception workflow has no at-a-glance operational state.** The receptionist home is only four navigation cards; it does not surface currently-inside visitors, today's appointments or a direct active-visitor checkout queue. These are core high-frequency tasks called out in the product brief. First confirm which summary data APIs expose before adding metrics. Evidence: `client/src/components/dash/DashHome.tsx`, `client/src/components/dash/DashHomeCard.tsx`, `client/src/tasks.tsx`, `client/src/pages/appointment/ManageAppointment.tsx`.

5. **Camera/face-detection failure has no clear visitor recovery path in the inspected component.** `FaceCapture` loads TensorFlow/face models asynchronously and catches failures with console output; capture is gated on `faceInside`. A blocked camera, missing model or unsupported device can leave a visitor unable to proceed without an obvious skip/upload fallback or actionable explanation. Do not remove photo requirements; design a compliant recovery path after confirming policy and backend requirements. Evidence: `client/src/components/visitor/FaceCapture.tsx`, `client/src/components/visitor/VisitorCheckIn.tsx`.

### Medium — consistency and task efficiency

6. **One global serif font conflicts with enterprise form/table density.** The design tokens point to Times New Roman while Inter Variable is listed as a dependency and commented out. Repeated pages also use locally hard-coded maroon values and gradients. Establish one deliberate typography and semantic color system, then migrate incrementally. Evidence: `client/src/index.css`, `client/src/App.css`, `client/src/pages/analytics/AnalyticsPage.tsx`, `client/src/components/header/Header.tsx`.

7. **Dashboard hierarchy is mostly decorative shortcut cards.** `DashHome` has no page heading (only role subtitle), while its task grid uses repeated large icon tiles. The platform overview has real summary metrics but its home-card entry is commented out. Put the role's common actions and API-backed operational summaries in a consistent hierarchy; do not invent values. Evidence: `client/src/components/dash/DashHome.tsx`, `client/src/components/dash/DashHomeCard.tsx`, `client/src/tasks.tsx`, `client/src/pages/platform/OverviewPage.tsx`.

8. **Wide data tables depend on horizontal scrolling at small sizes.** Vehicle tables set an 820px minimum width; shared table UI wraps content in horizontal overflow. For reception tablet/mobile views, test whether key identifiers and the next action remain discoverable, then prefer a compact responsive row/card presentation where it improves task completion. Evidence: `client/src/pages/vehicles/VehicleManagement.tsx`, `client/src/components/ui/table.tsx`.

9. **Appointment list communicates status but action controls are icon-only.** Pending approve/reject buttons contain only check and X icons, with no visible text labels; accessible names and confirmation semantics are not explicit in the inspected code. Add concise accessible labels and guard against misclicks while preserving the existing server decision rules. Evidence: `client/src/components/appointment/table/column.tsx`.

10. **Login OTP inputs need accessible and paste-friendly behavior verification.** Six individual inputs use numeric mode and one-time-code autocomplete, but the inspected controls have no per-digit accessible label or group description, and the implementation handles one character per field. Verify full-code paste, arrow/backspace behavior, focus visibility and announcements for errors. Evidence: `client/src/components/OTPVerification.tsx`.

11. **Shared form required indicators may not match actual validation.** `CustomInputField` defaults `required` to `true`; several optional fields do not explicitly pass `required={false}`, while validation comes from separate Zod/RHF rules. Audit visible asterisks against actual schema/API requirements to prevent false expectations. Evidence: `client/src/components/form/FormFields.tsx`, `client/src/schema/visitorSchema.ts`, `client/src/components/visitor/VisitorForm.tsx`.

12. **Analytics error recovery loses page context.** On error, `AnalyticsPage` returns a generic standalone panel and reloads the entire browser page on retry. Prefer retaining the page title/filter context and retrying only the failed queries. Evidence: `client/src/pages/analytics/AnalyticsPage.tsx`.

13. **The public visitor flow's time promise is unverified.** The entry screen says “Takes less than a minute,” but the flow includes camera/photo capture, several form steps, OTP verification and host selection. Measure actual task time and drop-off before making a promise; if needed, set realistic expectations and show progress. Evidence: `client/src/components/visitor/VisitorCheckIn.tsx`, `client/src/components/visitor/VisitorForm.tsx`.

### Low — maintainability / polish

14. **Large commented legacy blocks obscure active workflows.** The active check-in page starts after hundreds of lines of commented-out prior code; similar remnants appear in prescheduling/report screens. Remove only after confirming there are no intentionally retained references and reviewing diffs. Evidence: `client/src/pages/admin-check-in/CheckIn.tsx`, `client/src/components/appointment/PrescheduleForm.tsx`, `client/src/components/appointment/AppointmentReportDownload.tsx`.

15. **Some screens emit application data/debug details to browser console.** Analytics logs returned aggregates; visitor check-in logs validation errors; OTP logs pathname. This creates noise and may expose unnecessary values during support sessions. Remove or route intentional diagnostics through a safe development-only logger. Evidence: `client/src/pages/analytics/AnalyticsPage.tsx`, `client/src/components/visitor/VisitorForm.tsx`, `client/src/components/OTPVerification.tsx`, `client/src/pages/admin-check-in/CheckIn.tsx`.

## Design-system and architecture observations

- Existing stack: Tailwind CSS v4, shadcn styling, Radix primitives, lucide icons, TanStack React Table, React Hook Form, Zod, Sonner and Recharts. No second component library is justified by this inspection.
- Existing shared primitives include buttons, cards, input, label, select, dialog, sheet, tabs, table, badge, popover, textarea, spinner and toast. The opportunity is to standardize their variants/tokens and adoption rather than add a library.
- Typography currently conflicts with the installed Inter Variable package and defaults to Times New Roman. Color tokens define maroon/gold, but screens also use direct hex values, gray palette classes and custom gradients.
- Route-level pages are mostly lazy-loaded. `FaceCapture` and settings sections also use dynamic imports; preserve this to avoid putting camera/model dependencies in the initial application bundle.
- `client/src/lib/features/*` contains separate RTK Query modules for authentication, appointments, employee search, visitor check-in, analytics, audit, platform, users and API configuration. This audit did not alter request/response contracts.
- Role visibility is defined by guarded route groups in `router.tsx`; home shortcuts are role-specific in `tasks.tsx`. The organization admin can access team, analytics and audit; the receptionist cannot access those routes, while visitor/vehicle/check-in/settings routes are shared.

## Accessibility and responsive review status

**Not certified.** Source review found positive foundations (real form labels in shared fields, Radix controls, semantic route/page sections, numeric OTP inputs, and button focus variants), but no automated WCAG audit or manual keyboard/screen-reader session was performed. The 360/390/768/1024/1440 viewport matrix was not run because the localhost browser socket was inaccessible in this environment.

Phase G should verify, at minimum: keyboard-only path through each critical journey; focus order/return for dialog and sheet; accessible names for icon actions and OTP digits; error association and live announcements; color contrast; reduced motion; zoom/reflow; no horizontal page overflow; touch target sizes; and camera/OTP recovery at 360px, 390px, 768px, 1024px and 1440px.

## Recommended implementation order

1. **Phase B — Design system foundations:** agree on typography, semantic tokens, spacing and shared action/status/form conventions; do not bulk-redesign pages.
2. **Phase C — Receptionist first:** direct check-in entry and active-inside/checkout visibility using existing API data; improve check-in feedback, camera recovery and repeated visitor path without bypassing OTP/photo/business policy.
3. **Phase D — Appointments and visitors:** distinguish query error/loading/empty states; make decision/checkout outcomes visible; clarify status and action names; retain server pagination.
4. **Phase E — Navigation and dashboards:** role-specific persistent nav with compact/mobile behavior; actionable home hierarchy and verified API-backed metrics.
5. **Phase F — Admin/settings:** unify team, vehicle, organization, subscription and platform management patterns.
6. **Phase G — Accessibility/responsive validation:** perform browser-based viewport and keyboard testing, then fix measured issues.
7. **Phase H — Regression:** extend mocked Playwright journeys for UI behavior; keep real-backend tests separately labeled and preserve security checks.

## Measurement plan

Capture a baseline before changing the receptionist flow: task steps and completion time for existing visitor lookup, new visitor creation, successful OTP, OTP retry, check-in, active visitor search and checkout; count validation failures, duplicate submissions and camera/OTP abandonment. Repeat with the same synthetic scenarios after implementation. No reduction in clicks, task duration, error rate or production adoption is claimed by this source audit.

## Phase A boundary and next review

This report is the Phase A deliverable only. The only new file from this UI/UX task is `docs/ui-ux/UI_UX_AUDIT.md`; no UI implementation, tests, screenshots or design-system files were added. The CI/security work committed earlier and remaining unrelated worktree modifications are preserved. Review this audit before starting Phase B and Phase C.
