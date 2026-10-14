# Frontend review

## Architecture and UX foundation

React 19, TypeScript 6, Vite 8, React Router, Redux Toolkit/RTK Query, React Hook Form, Zod, Tailwind and Radix are declared in `client/package.json`. `client/src/router.tsx:7-47` lazy-loads most major route pages and defines distinct `/admin`, `/org`, `/user`, visitor check-in and employee preschedule areas. Route-level error elements exist. Forms use RHF/Zod in parts of the app. This is a workable foundation.

## Verified quality issues

- Existing ESLint output from the immediately preceding audit run: **197 errors and 14 warnings across 39 files**. Breakdown: 149 `@typescript-eslint/no-explicit-any`, 47 `react-refresh/only-export-components`, one `react-hooks/set-state-in-effect`, and 14 `react-hooks/incompatible-library` warnings. These are lint results, not a production build failure claim.
- The React Hooks lint issue is `client/src/components/team/EmployeeForm.tsx:179`, where an effect synchronously calls `setPendingVehicles([])`, causing an unnecessary render and potentially obscuring state transitions. Refactor state derivation/reset deliberately and add a component test.
- Fourteen React Hook Form watch compatibility warnings indicate integration patterns that lint cannot prove safe; investigate performance, but do not blanket-suppress.
- `any` usage reduces API/UI boundary safety, especially for appointment, report and platform data. Replace with inferred API response types incrementally.
- `react-refresh/only-export-components` violations affect Fast Refresh and module boundaries; generally maintainability/developer feedback, not necessarily runtime defects.
- `client/src/pages/analytics/DummyAnalytics.tsx` exists alongside AnalyticsPage; verify it is not exposed as production-facing placeholder.

## Performance and bundle

- Route pages are lazy-loaded, a positive baseline.
- `@tensorflow/tfjs` and `@vladmandic/face-api` are large dependencies. The face capture model/dependency loading path should be route-level lazy and measured with bundle analyzer; source shows FaceCapture-related UI, but this audit did not run a fresh build or inspect generated bundle size.
- Charts, spreadsheet parsing and QR/badge features should be split only when route-level bundle reports show impact. Avoid generic optimization absent measurement.
- Employee/team and appointment tables need checked server pagination/virtualization for large tenant histories; no browser performance/load test was run.

## Security and accessibility review limits

- Frontend role routes improve navigation but are not authorization; backend middleware is authoritative.
- Auth uses cookie credentials. Ensure mutation requests have CSRF protections consistent with the production cookie mode (see SECURITY_REVIEW.md).
- No systematic WCAG audit or automated accessibility run occurred. Validate focus management in modals/drawers, labels/errors, keyboard table use, reduced motion, contrast and mobile print flows.
- App-level error boundaries exist via route error elements; global API retry/toast/error consistency and offline behavior were not demonstrated.
- Google Calendar settings and app.js have uncommitted changes at audit time. They were not edited; review those diffs before committing/release.

## Practical frontend priorities

1. Fix the single hooks violation and add test coverage for EmployeeForm reset/edit-vehicle state.
2. Resolve type-safety errors by replacing `any` in API contracts and form payloads.
3. Separate refresh-only component exports from shared hooks/constants.
4. Measure production bundle; lazy-load face models only when the capture workflow opens.
5. Add browser tests for login/MFA, check-in, approval, print ID, mobile email layout and tenant navigation.

No lint/build/test command was executed in this audit turn. The lint counts above are recorded from the previous audit’s actual output and need rerunning before acting.
