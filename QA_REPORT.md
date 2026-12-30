# Visit MI — Full-Stack & Browser QA Report

- **Date:** December 29, 2026
- **Repository Revision:** `d1228c9` (plus QA bug fixes applied locally; not committed/pushed)
- **Test Environment:**
  - **Frontend:** `http://127.0.0.1:5179` (`vite --port 5179 --strictPort`, `VITE_API_BASE_URL=http://127.0.0.1:5055`)
  - **Backend:** `http://127.0.0.1:5055` (isolated launcher with `NODE_ENV=test`, `APP_URL=http://127.0.0.1:5179`, `ALLOWED_ORIGINS=http://127.0.0.1:5179,http://localhost:5179`)
  - **Database:** Isolated PostgreSQL database `visitmi_qa_test` (base schema + `001`–`060` migrations + concurrent indexes + synthetic seed data)
  - **Email Sink:** Local SMTP capture server on `127.0.0.1:2525` (`emails.jsonl`)
  - **Excluded / Untouched Ports:** Ports `5173` and `5000` (`bidmi`) and the `vms` dev/production databases were left completely untouched.
  - **Scope Exclusions:** Razorpay, billing, and subscription management flows were excluded per test instructions.

---

## 1. Synthetic QA Accounts Used

| Role | Email | Organization / Branch | Password |
| :--- | :--- | :--- | :--- |
| **Platform Super Admin** | `qa-superadmin@visitmi.local` | Platform-wide (`super_admin`) | `QaPass@123` |
| **Organization Admin (Alpha)** | `qa-admin-alpha@visitmi.local` | QA Alpha Corp (`qa-alpha`, `admin`) | `QaPass@123` |
| **User / Receptionist (Alpha)** | `qa-reception-alpha@visitmi.local` | QA Alpha Corp — Main Branch (`user`, `staff`) | `QaPass@123` |
| **Branch Manager (Alpha)** | `qa-bm-alpha@visitmi.local` | QA Alpha Corp — West Branch (`user`, `branch_admin`) | `QaPass@123` |
| **Employee / Host (Alpha Main)** | `qa-host-asha@visitmi.local` | QA Alpha Corp — Main Branch (`employee`) | `QaPass@123` |
| **Employee / Host (Alpha West)** | `qa-host-vikram@visitmi.local` | QA Alpha Corp — West Branch (`employee`) | `QaPass@123` |
| **Organization Admin (Beta)** | `qa-admin-beta@visitmi.local` | QA Beta Ltd (`qa-beta`, `admin`) | `QaPass@123` |

*(Additional synthetic entities created during browser testing: `QA Gamma Corp` / `qa-gamma`, `qa-super2@visitmi.local`, `QA New Employee` / `qa-emp-new@visitmi.local`, `Sam Public` / `sam.public@visitmi.local`, `Liam Prescheduled` / `VIS-F81B1AAFA27144F6`, `Nina Guest` / `VIS-CE48898A70DA442C`, `Owen NoEmail`, `Paul AdminHost` / `VIS-76D794ECF71443A4`.)*

---

## 2. Test Method Classification

| Method | What Was Verified |
| :--- | :--- |
| **Real-Backend Browser QA** | End-to-end UI workflows in Chromium webview against live `http://127.0.0.1:5055` + `visitmi_qa_test` + local SMTP sink (`127.0.0.1:2525`) across all 6 roles. |
| **Backend Automated Suite** | `npm --prefix server test` (`node --test`): **347 / 348 passed** (1 pre-existing failure in `recoveryContacts.test.js` requiring an explicitly named disposable database). |
| **Frontend Build Check** | `npm --prefix client run build` (`tsc -b && vite build`): **Passed** after all fixes. |
| **Excluded / Hardware-Limited** | Razorpay/billing/subscription flows (excluded). Physical-device camera hardware (webview used simulated/optional photo fallback on retest after verifying live face-detector UI alignment on initial pass). |

---

## 3. Role-by-Role & Module-by-Module Coverage

### 3.1 Platform Super Admin (`/admin`)

| Module / Route | Actions Tested | Result | Notes |
| :--- | :--- | :--- | :--- |
| **Login & Home** (`/`, `/admin`) | Sign in, dashboard tiles (`Organizations`, `Plans`, `Admins`, `Feedback & Reviews`) | **Pass** | Clean redirect, 0 console errors |
| **Organizations** (`/admin/organizations`, `/new`, `/:id`, `/:id/edit`) | Search, empty state, clear filter, required-field validation, create `QA Gamma Corp`, view details, edit & persist after reload | **Pass** | Minor horizontal overflow at `1280px` |
| **Admins** (`/admin/admins`, `/new`) | List admins, field validation, create `qa-super2@visitmi.local`, verify persistence after reload | **Pass** | Fixed password helper text mismatch (`6` -> `8` chars) & retested |
| **Feedback & Reviews** (`/admin/feedback`) | Page load, search, Type / Rating / Status filter popovers | **Pass** | `0 submissions` empty state verified |
| **Overview** (`/admin/overview`) | Platform KPIs & capacity summary (`GET /api/v1/super-admin/overview` `200 OK`) | **Pass** | All KPI cards rendered cleanly |
| **Settings, Profile, Change Password** (`/admin/settings`, `/profile`, `/change-password`) | Profile tabs, empty/mismatch/wrong-current-password validation (`400 Old password is incorrect`) | **Pass** | Minor UX: left-aligned card & toast overlapping top-right navbar |
| **Plans** (`/admin/plans`) | Read-only catalog load (billing/checkout excluded) | **Pass** | Horizontal table overflow at `1280px` |
| **Role Isolation** | Direct navigation to `/org` and `/user` as `super_admin` | **Pass** | Immediately redirected to `/admin` |

### 3.2 Organization Admin (`/org`)

| Module / Route | Actions Tested | Result | Notes |
| :--- | :--- | :--- | :--- |
| **Login & Home** (`/org`) | Sign in, 8 dashboard tiles, Trial Welcome modal dismissal | **Pass** | Welcome modal close icon did not dismiss; CTA button dismissed cleanly |
| **Check In — Walk-In** (`/org/check-in`) | Photo capture, 1-char host search (`"a"`), host selection, optional-email check-in (`Owen NoEmail`), mandatory-email validation | **Pass** | Fixed 1-char search `400` & optional-email `400` mismatch; retested |
| **Check In — Prescheduled** (`/org/check-in?tab=preschedule`) | Pass lookup (`VIS-F81B1AAFA27144F6`), visitor OTP verification (`126378`), photo, Terms acceptance, arrival check-in, future appointment with Org Admin host (`Alpha Admin`) | **Pass** | Fixed Org Admin host `404` in `preschedule/portal/:slug`; retested |
| **Visitors & Details** (`/org/visitors`, `/org/visitors/:id`) | Search, empty state, Visitor/Status/Date filters, Approve, Assign Pass ID, Print Pass (`window.print()`), Check Out (`204`), Blacklist / Unblacklist, Entry Decision (`Allow` / `Deny`), Pass-print block when blacklisted | **Pass** | Fixed missing Entry Decision UI & unblocked Print Pass for blacklisted visitors; retested. Note: `Checked out` future-dated preschedule remains in `Pre Scheduled` tab; Blacklist events are stored in `VisitorBlacklistEvents` rather than `/org/audit` |
| **Team** (`/org/team`) | Search, role/dept/branch filters, Import Employees modal validation, add department (`QA Assurance`), add & edit employee (`QA New Employee`), persistence after reload | **Pass** | Note: no active/inactive toggle in Edit Employee UI |
| **Vehicles & Assets** (`/org/vehicles`, `/org/assets`) | Employee & Visitor tabs, add vehicle (`MH12QA1001`), add asset (`SN-QA-001`), search, filters, mark asset `Returned`, Export | **Pass** | All actions persisted |
| **Analytics** (`/org/analytics`) | KPIs, charts, Year/Month filter, Branch switcher (`All Branches`, `Main Branch`, `West Branch`) | **Pass** | Branch counts accurate (`1` Main, `0` West) |
| **Audit** (`/org/audit`) | Audit log pagination, detail modal, action & date filters, CSV/XLSX/PDF exports (`200 OK`) | **Pass** | Fixed Redux non-serializable `Blob` console error on export; retested |
| **Settings & Help** (`/org/settings`, `/org/help`) | Org profile edit & reload persistence, Check-In Rules toggle & reload persistence, Branches & Gates (`QA Test Gate`), Help articles | **Pass** | Billing tab excluded |
| **Role & Tenant Isolation** | Direct `/admin`, `/user` as Alpha Admin; Beta Admin (`qa-admin-beta`) viewing `/org/visitors` and direct `/org/visitors/<alpha_id>` | **Pass** | Redirected to `/org`; Beta saw 0 Alpha records and `404` on direct ID |

### 3.3 User / Receptionist (`/user`, `qa-reception-alpha@visitmi.local`, Main Branch)

| Module / Route | Actions Tested | Result | Notes |
| :--- | :--- | :--- | :--- |
| **Home & Nav** (`/user`) | Visible tiles (`Check In`, `Visitors`, `Vehicles`, `Assets`, `Help & Guidelines`) | **Pass** | `Team` & `Analytics` hidden |
| **Visitors, Vehicles, Assets, Check-In, Settings, Help** | Main Branch records visible (`Liam Prescheduled`, `MH12QA1001`, `SN-QA-001`), search/filter/detail, account settings, receptionist help guides | **Pass** | Clean behavior |
| **Route & Role Isolation** | Direct navigation to `/user/team`, `/user/analytics`, `/org`, `/admin` | **Pass** | All redirected back to `/user` |

### 3.4 Branch Manager (`/user`, `qa-bm-alpha@visitmi.local`, West Branch)

| Module / Route | Actions Tested | Result | Notes |
| :--- | :--- | :--- | :--- |
| **Home & Nav** (`/user`) | Visible tiles include `Team` and `Analytics`; header shows `West Branch` | **Pass** | Clean |
| **Team** (`/user/team`) | Only West Branch members (`Vikram Host`, `West Manager`) visible; Main Branch members excluded; Add Employee locked to `West Branch` | **Pass** | Strict branch scoping |
| **Analytics** (`/user/analytics`) | Scoped to West Branch (`0` Main Branch visits leaked) | **Pass** | Strict branch scoping |
| **Visitors, Vehicles, Assets, Check-In** | Empty West Branch lists; direct `/user/visitors/<main_branch_id>` -> `404`; lookup of Main Branch pass `VIS-F81B1AAFA27144F6` blocked | **Pass** | Strict branch scoping |
| **Role Isolation** | Direct navigation to `/org` and `/admin` | **Pass** | Redirected back to `/user` |

### 3.5 Public Visitor & Employee / Host (`/visitor-check-in/qa-alpha`, `/employee/qa-alpha`)

| Flow | Actions Tested | Result | Notes |
| :--- | :--- | :--- | :--- |
| **Public New Visitor** (`/visitor-check-in/qa-alpha`) | Photo capture + face alignment, Host/Purpose, Personal Info, Email OTP (`236887`), Visit MI Terms & Conditions modal (`v1.0`), submit (`200 OK`) | **Pass** | Note: if a Branch Manager session cookie for another branch is active in the same browser, `/check-in/:slug` enforces that staff branch scope (`403`) |
| **Public Returning Visitor** (`/visitor-check-in/qa-alpha`) | OTP (`366957`), saved profile recognition (`Sam Public`), prefilled details, Terms consent, submit (`200 OK`) | **Pass** | Reused existing visitor ID cleanly |
| **Legal Pages** (`/terms`, `/privacy`) | Direct load and content verification | **Pass** | Rendered cleanly |
| **Employee / Host Pre-Schedule** (`/employee/qa-alpha`) | Email validation, invalid/other-branch email `404`, host OTP (`129516`), submit `Nina Guest` (`VIS-CE48898A70DA442C`) | **Pass** | Appeared as `Approved` in `/org/visitors?tab=prescheduled` |
| **Host Email Approval Capability Links** | Invalid token (`403`), valid Approve link (`200 OK` confirm page -> approved), reused Approve link (`403`) | **Pass** | Note: sibling Reject link on an already-approved appointment still renders the Reject confirm page before submission |

---

## 4. Defects Found, Fixes Implemented & Retest Results

| ID | Severity | Issue Description | Root Cause & Fix | Retest Result |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-1** | **High** | When `Email Address` was set to `Optional` in Check-In Rules, `/org/check-in` enabled submit without email, but `POST /api/v1/visitors/check-in/:slug` failed with `400 "Valid email and verification purpose are required"`. | [visitorController.js](file:///c:/i-do-development-here/Visitor-Management-System/server/contollers/visitorController.js#L183-L202) unconditionally called `consumeVerifiedEmailOtp`. Bypassed OTP consumption when `require_email === false && !email`. | **Pass** (`200 OK` for `Owen NoEmail`) |
| **BUG-2** | **High** | `AppointmentDetailsPage` lacked Entry Decision controls (`pending`/`allowed`/`denied`) and both list & detail views allowed `Print Pass` while a visitor was blacklisted. | Added `setAppointmentEntryDecision` in [visitorBlacklist.service.js](file:///c:/i-do-development-here/Visitor-Management-System/server/services/visitorBlacklist.service.js#L85-L106), route in [appointmentRoutes.js](file:///c:/i-do-development-here/Visitor-Management-System/server/routers/appointmentRoutes.js#L20-L22), mutation in [appointmentApi.ts](file:///c:/i-do-development-here/Visitor-Management-System/client/src/lib/features/appointment/appointmentApi.ts#L75-L82), and UI controls/guards in [AppointmentDetailsPage.tsx](file:///c:/i-do-development-here/Visitor-Management-System/client/src/pages/appointment/AppointmentDetailsPage.tsx#L61-L157) and [appointment-cells.tsx](file:///c:/i-do-development-here/Visitor-Management-System/client/src/components/appointment/table/appointment-cells.tsx#L103). | **Pass** (Print blocked while blacklisted/denied, unlocked on `Allow entry`) |
| **BUG-3** | **Medium** | Selecting an Org Admin (`Alpha Admin`) as host in `Create a future appointment` failed with `404 "Host account not found in this organization"`. | [employeeServices.js](file:///c:/i-do-development-here/Visitor-Management-System/server/services/employeeServices.js#L240-L249) required a `"BranchMemberships"` row even for org-wide `admin` users. Added `u.role = 'admin' OR ...`. | **Pass** (`200 OK`, `VIS-76D794ECF71443A4`) |
| **BUG-4** | **Medium** | Typing a single character (e.g. `"a"`) in `Whom To Meet` triggered `GET /api/v1/admin/employee?search=a` -> `400 Bad Request`. | [CheckInForm.tsx](file:///c:/i-do-development-here/Visitor-Management-System/client/src/components/appointment/CheckInForm.tsx#L166-L171) and [PrescheduleForm.tsx](file:///c:/i-do-development-here/Visitor-Management-System/client/src/components/appointment/PrescheduleForm.tsx#L148-L153) skipped only empty search. Updated both to `skip: debounced.trim().length < 2`. | **Pass** (`0` 400 errors on 1-char input) |
| **BUG-5** | **Low** | Exporting audits on `/org/audit` emitted Redux `non-serializable value` console errors for `Blob`. | Updated [auditApi.ts](file:///c:/i-do-development-here/Visitor-Management-System/client/src/lib/features/audit/auditApi.ts#L72-L90) and [AuditReportDownload.tsx](file:///c:/i-do-development-here/Visitor-Management-System/client/src/components/audit/AuditReportDownload.tsx#L44-L52) to trigger file download in `responseHandler` and return `{ ok: true, filename }`. | **Pass** (`200 OK`, `0` console errors) |
| **BUG-6** | **Low** | Password helper text on `/admin/admins/new` and `/admin/organizations/new` said `At least 6 characters` while Zod enforced `Minimum 8 characters`. | Updated helper copy in [CreateAdminPage.tsx](file:///c:/i-do-development-here/Visitor-Management-System/client/src/pages/platform/CreateAdminPage.tsx#L118-L122) and [CreateOrganizationPage.tsx](file:///c:/i-do-development-here/Visitor-Management-System/client/src/pages/platform/CreateOrganizationPage.tsx#L269-L273) to `At least 8 characters`. | **Pass** |

### Remaining Low-Severity UX / Non-Blocking Notes
1. **Horizontal table overflow at 1280px** on `/admin/organizations` and `/admin/plans` action columns.
2. **Change Password layout & toast overlap** on `/admin/change-password`.
3. **Trial Welcome Modal close control** on `/org` required clicking the trial CTA button rather than the top-right close button.
4. **Blacklist Audit Trail Visibility**: Blacklist/unblacklist events are logged in `"VisitorBlacklistEvents"` rather than appearing in `/org/audit`.
5. **Reject Email Link UI**: Opening the sibling Reject capability link on an already-approved appointment renders the Reject confirmation page before submission.

---

## 5. Verification Command Results

- **Frontend Production Build:**
  `npm --prefix client run build` -> **Passed** (`tsc -b && vite build` completed cleanly in `5.96s`).
- **Backend Unit & Integration Suite:**
  `npm --prefix server test` -> **347 / 348 passed** (`recoveryContacts.test.js` failed due to its requirement for an explicitly named disposable database).
- **Browser Retest Suite:**
  All 6 fixed bugs retested in Chromium against `http://127.0.0.1:5179` + `http://127.0.0.1:5055` (`visitmi_qa_test`) -> **6 / 6 Passed**.
