# VisitMI UI/UX implementation plan

## Completed in this increment

### Phase B — Foundations

- Standardized the client’s default typography on the already-installed Inter Variable package.
- Set semantic brand, state and focus colors; normalized shared button shape and page heading treatment.
- Kept changes limited to shared shell, appointment and check-in components.

### Phase C1 — Appointment feedback

- Added distinct first-load, empty and error states, retry, and a stale-data warning after failed refreshes.
- Added accessible names for approve/reject/checkout icon actions, disabled states, duplicate-action locking, and confirmation dialogs for decisions and checkout.
- Added visible success and actionable failure toasts for decisions and checkout.
- Preserved existing API calls, server pagination, filters and authorization flow.

### Phase C2 — Receptionist workspace

- Added a prominent New check-in action, visitor search deep link, active visitor preview and today’s scheduled visit preview.
- Each preview has loading/error/retry/empty handling and links to the existing appointment page for full details and checkout.
- Data is sourced from the existing appointment endpoint; no new metric or API was introduced.

### Phase C3 — Check-in usability

- Improved OTP instructions, status feedback, code paste and return-visitor feedback.
- Prevented duplicate check-in submissions and surfaced send/verify/resend/check-in outcomes.
- Added camera/model error guidance, retry controls and a constrained photo-file fallback. Photo capture/upload and OTP verification remain mandatory.
- Replaced icon-only wizard navigation with labeled actions and visible pending text.

### Phase E1 — Navigation

- Added role-specific desktop navigation and a mobile navigation sheet using existing route/task definitions.
- Added active-route indication, a persistent check-in entry and consistent VisitMI shell branding.
- Route guards and route URLs are unchanged.

## Next reviewable increments

1. Review this increment and feedback from the mocked browser journey.
2. Apply the foundations to the next highest-traffic pages (team/employee management and settings) in separate changes.
3. Add backend-backed browser integration only when a disposable API/database environment is available; current browser fixtures do not certify API behavior.
4. Revisit dashboard completeness and organization timezone handling alongside the backend pagination/timezone contracts.

## Known limitations

- Dashboard cards are previews of the first page returned by the existing endpoint (up to 50 records fetched, up to five displayed); they are not aggregate counts or a complete inventory. Use View all for the paginated list.
- “Today” follows the existing appointment service’s Asia/Kolkata date boundary because that is its current server contract. Per-organization time zones require a separate product/API decision.
- Visitor file fallback checks MIME and 5 MB in the UI, while actual signature/path authorization remains server-side.
- This increment did not change backend behavior, API contracts, route guards, OTP policy, photo requirements or tenant permissions.
