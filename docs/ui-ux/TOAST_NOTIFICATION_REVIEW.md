# VisitMI Toast Notification Review

## Scope and root cause

The app mounted a bare Sonner toaster from `main.tsx`, leaving the existing styled toaster wrapper unused. The shared RTK Query base query generated a toast for every query error and for any successful response containing a `message`. That made background refetch failures visible as popups and duplicated success feedback already owned by feature components. Error extraction also forwarded server text directly, which could expose database diagnostics.

## Changes implemented

- Mounted the existing Sonner wrapper once, at the top right, with a visible dismiss control and a three-toast limit. The existing responsive styles place the stack at the top center on narrow screens.
- Added the typed `notify` API (`success`, `error`, `warning`, `info`, `loading`, `promise`, and `dismiss`) with semantic durations and stable content-derived IDs to collapse repeated identical notifications.
- Applied VisitMI semantic success, error, warning, info/loading colors and icons, dark-mode colors, rounded cards, and Times New Roman to the portal-rendered toast elements.
- Changed RTK Query behavior: queries remain quiet; successful mutations no longer emit generic server-message toasts; a mutation error gets one safe fallback toast unless the endpoint opts out with `skipToast` because its screen owns feedback.
- Sanitized the shared fallback error message. SQL/PostgreSQL diagnostics, server errors, oversized text, and stack-like output are replaced with safe user-facing wording. No request payloads or secrets are logged.
- Routed existing active toast calls through the shared `notify` wrapper without changing their business messages.
- Extended the mocked appointment API failure browser test to assert that query errors are shown inline without a global toast. Existing mocked approval/settings tests assert exactly one toast for their successful operation.

## Files touched for toast behavior

- `client/src/main.tsx`
- `client/src/components/ui/sonner.tsx`
- `client/src/index.css`
- `client/src/lib/features/baseQuery.ts`
- `client/src/lib/utils/toasts.ts`
- `client/e2e/critical-journeys.spec.ts`
- Toast imports in `client/src/components/appointment/AppointmentTable.tsx`, `client/src/components/appointment/PrescheduleForm.tsx`, `client/src/components/saas/OrgPublicLinks.tsx`, `client/src/components/saas/admin-table/column.tsx`, `client/src/components/team/AddOrgAdminModal.tsx`, `client/src/components/team/EditOrgAdminModal.tsx`, `client/src/components/team/EmployeeForm.tsx`, `client/src/components/team/table/TeamActionsCell.tsx`, `client/src/components/visitor/VisitorForm.tsx`, `client/src/pages/Auth.tsx`, `client/src/pages/admin-check-in/CheckIn.tsx`, `client/src/pages/settings/ChangePassword.tsx`, `client/src/pages/settings/OrganizationSettings.tsx`, `client/src/pages/settings/Profile.tsx`, and `client/src/pages/vehicles/VehicleManagement.tsx`.

These paths already had unrelated worktree edits. Those changes were preserved; no backend or database files were changed for this task.

## Verification actually run

- `npm run build` in `client`: **PASS**, exit code 0. TypeScript and Vite production build completed. Vite emitted its existing large-chunk advisory.
- Targeted ESLint across toast consumers and the E2E spec: **FAIL**, exit code 1 with 11 findings in three files: one Fast Refresh export finding in `OrgPublicLinks.tsx`, eight `any` findings in `saas/admin-table/column.tsx`, and two `any` findings in `settings/Profile.tsx`. These are unrelated to the toast wiring and were not suppressed or refactored here. Core toast files and other selected consumers produced no findings.
- Targeted ESLint on the shared notification utility, base query, toaster wrapper, entrypoint, and core visitor/appointment/team/auth/settings toast consumers: **PASS**, exit code 0.
- `npx playwright test --list`: **PASS**, enumerated 22 mocked browser tests.
- `npm run test:e2e`: **BLOCKED before test execution**. The configured Chromium executable path did not exist (`chromium.executablePath()` returned a path for which `fs.existsSync` was false). The run was stopped; no browser tests are claimed as passed.
- `git diff --check` on the primary toast files: **PASS**, exit code 0. Git reported only expected line-ending normalization notices.

## Remaining limitations

- The isolated Chrome harness verified card colors and portal typography. It did not validate placement at a mobile viewport or the complete production app workflow.
- The current UX suite uses mocked API fixtures. It does not prove server-side behavior.
- The shared generic fallback is limited to user-initiated mutation failures. Endpoints with local feedback must continue to set `skipToast: true` to maintain single ownership.
- No `next-themes` `ThemeProvider` or application theme switch was found in `client/src`; the wrapper defaults Sonner to `system`, which follows the operating-system color scheme. If app-controlled theme switching is added later, it should provide a `ThemeProvider` so toast and page themes stay synchronized.

## Recommendation

Toast card colors are verified in an actual browser. Full Playwright workflow and mobile-position verification remain outstanding. No production action was performed.

## Black toast remediation — 2026-10-12

### Root cause

The mounted wrapper did not enable Sonner `richColors`, so Sonner's supported typed styles were disabled. It also assigned `--normal-bg: var(--popover)` directly to the toaster; that token is a dark surface in dark theme. This made the default/neutral card background black-like and made semantic colors depend on manually overriding Sonner's injected stylesheet. The notification API itself was already using native typed methods (`toast.success`, `toast.error`, `toast.warning`, `toast.info`, and `toast.loading`), and the single wrapper was mounted. The app did not force dark mode: the wrapper defaults to `system`, and Sonner emits `data-sonner-theme="light"` or `"dark"` based on the OS scheme.

### Fix

- Enabled Sonner `richColors` on the mounted wrapper and provided explicit semantic variables on the toaster for light and dark themes. Sonner now styles its typed card background, border, and text using its own supported selectors.
- Removed the explicit popover mapping for Sonner's normal background. Loading toasts receive an intentionally neutral light/dark surface.
- Added explicit per-type class names for icon color and higher-specificity selectors for card shape, shadow, padding, font, and mobile positioning. Removed fragile `!important` declarations from toast styling.
- Kept the one mounted wrapper, native notification methods, stable deduplication IDs, single notification ownership, sanitized API errors, close button, three-toast limit, and Times New Roman font.

### Actual browser computed-style verification

Used the temporary Vite harness with Playwright controlling installed Google Chrome **155.0.8059.39**. Triggered each real Sonner notification type in light and dark mode, read `getComputedStyle` from the rendered `[data-sonner-toast]` element and icon, then removed the harness and stopped the local server.

| Type | Light background / border / text / icon | Dark background / border / text / icon |
|---|---|---|
| Success | `rgb(240, 253, 244)` / `rgb(134, 239, 172)` / `rgb(22, 101, 52)` / `rgb(22, 163, 74)` | `rgb(5, 46, 22)` / `rgb(21, 128, 61)` / `rgb(187, 247, 208)` / `rgb(74, 222, 128)` |
| Error | `rgb(254, 242, 242)` / `rgb(252, 165, 165)` / `rgb(153, 27, 27)` / `rgb(220, 38, 38)` | `rgb(69, 10, 10)` / `rgb(185, 28, 28)` / `rgb(254, 202, 202)` / `rgb(248, 113, 113)` |
| Warning | `rgb(255, 251, 235)` / `rgb(252, 211, 77)` / `rgb(146, 64, 14)` / `rgb(217, 119, 6)` | `rgb(66, 32, 6)` / `rgb(161, 98, 7)` / `rgb(253, 230, 138)` / `rgb(251, 191, 36)` |
| Info | `rgb(239, 246, 255)` / `rgb(147, 197, 253)` / `rgb(30, 64, 175)` / `rgb(37, 99, 235)` | `rgb(23, 37, 84)` / `rgb(29, 78, 216)` / `rgb(191, 219, 254)` / `rgb(96, 165, 250)` |
| Loading | `rgb(244, 244, 245)` / `rgb(212, 212, 216)` / `rgb(63, 63, 70)` / `rgb(63, 63, 70)` | `rgb(39, 39, 42)` / `rgb(82, 82, 91)` / `rgb(228, 228, 231)` / `rgb(228, 228, 231)` |

Computed font was `"Times New Roman", Times, serif` for all ten rendered samples. Every sample had the correct native `data-type` and toaster theme attribute. The light values match the requested palette exactly.

### Remediation verification

- `npm run build`: **PASS**, exit code 0; Vite retains its large-chunk advisory.
- `npx eslint src/components/ui/sonner.tsx src/lib/utils/toasts.ts src/lib/features/baseQuery.ts src/main.tsx`: **PASS**, exit code 0.
- `git diff --check` on toast implementation files: **PASS**, exit code 0.
- Playwright rendered-style harness using installed Chrome: **PASS**, all five types in both themes; computed colors recorded above.
- Full repository Playwright suite was not run in this remediation. Its configured Playwright-managed Chromium binary remains unavailable; the direct Chrome run verified the rendered toast styles, not all app journeys.

### Files changed in this remediation

- `client/src/components/ui/sonner.tsx`
- `client/src/index.css`
- `docs/ui-ux/TOAST_NOTIFICATION_REVIEW.md`

The temporary test HTML, TSX harness, and verification script were deleted after the browser run.

## White toast-card preference

The latest UI preference is a white card in both light and dark themes. All five notification types now use a white background; semantic text, borders, and icons distinguish success, error, warning, and info, while loading uses neutral gray text and spinner. This intentionally keeps the toast white even when the application/OS theme is dark.
