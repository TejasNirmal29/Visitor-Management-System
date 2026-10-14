# Codebase Audit Inventory and Progress Ledger

Snapshot: 2026-10-13; branch codex/phase-1-7-ci-execution; HEAD 45ad9ae7a73480b163847f1247ba2c10c3e8884c.
Audit status: IN PROGRESS, NOT COMPLETE. Refreshed Git inventory is 318 tracked paths, 114 modified tracked paths, 97 untracked paths, 0 staged paths (415 current paths). Batch-by-batch full-review statuses are recorded below; earlier targeted labels are not full-review evidence.

## Git state at start of audit

- Tracked paths: 318
- Modified tracked paths: 114
- Staged paths: 0
- Untracked, non-ignored paths: 97
- git diff --check: pass (line-ending conversion notices only).
- Baseline: current HEAD; all tracked worktree changes are compared to this commit. Untracked files have no tracked baseline.
- Sensitive handling: no environment-file values or SQL dump/snapshot rows were opened or reported.

## File-by-file status

| Path | Git state | Review status |
|---|---|---|
| .github/workflows/deploy.yml | modified | fully reviewed — Batch 6; full diff |
| .github/workflows/verify.yml | modified | fully reviewed — Batch 6; full diff |
| .gitignore | tracked | fully reviewed — Batch 9 |
| DEPLOY.md | tracked | fully reviewed — Batch 37 |
| client/.dockerignore | tracked | fully reviewed — Batch 9 |
| client/.gitignore | tracked | fully reviewed — Batch 9 |
| client/.vite/deps/_metadata.json | tracked | generated cache metadata only |
| client/.vite/deps/package.json | tracked | generated cache metadata only |
| client/Dockerfile | tracked | fully reviewed — Batch 9 |
| client/README.md | tracked | fully reviewed — Batch 33 |
| client/components.json | tracked | fully reviewed — Batch 33 |
| client/e2e/critical-journeys.spec.ts | modified | full source and complete diff reviewed in Batch 41; one assertion defect recorded |
| client/eslint.config.js | tracked | fully reviewed — Batch 33 |
| client/index.html | tracked | fully reviewed — Batch 33 |
| client/nginx.conf | tracked | fully reviewed — Batch 33 |
| client/package-lock.json | tracked | fully reviewed — Batch 33 (entire JSON parsed and dependency roots compared) |
| client/package.json | tracked | fully reviewed — Batch 33 |
| client/playwright.config.ts | modified | fully reviewed — Batch 33; complete diff reviewed |
| client/public/app.png | tracked | binary asset; metadata-only classification — Batch 33 |
| client/public/favicon.svg | tracked | fully reviewed — Batch 33 |
| client/public/icons.svg | tracked | fully reviewed — Batch 33 (XML parsed; symbols and external/script references checked) |
| client/public/iravya-favicon.png | tracked | binary asset; metadata-only classification — Batch 33 |
| client/public/iravya-logo.png | tracked | binary asset; metadata-only classification — Batch 33 |
| client/public/iravya-logo1.jpg | tracked | binary asset; metadata-only classification — Batch 33 |
| client/public/logo.png | tracked | binary asset; metadata-only classification — Batch 33 |
| client/public/models/tiny_face_detector_model-shard1 | tracked | model binary; metadata-only classification — Batch 33 |
| client/public/models/tiny_face_detector_model-weights_manifest.json | tracked | fully reviewed — Batch 33 (JSON parsed; shard path checked) |
| client/public/vendor/face-api.min.js | tracked | vendored minified third-party bundle; classified, source not reviewed — Batch 33 |
| client/src/App.css | tracked | fully reviewed — Batch 33 |
| client/src/App.tsx | tracked | fully reviewed — Batch 18; legacy/unmounted |
| client/src/AuthLoader.tsx | tracked | fully reviewed — Batch 18 |
| client/src/ProtectedRoute.tsx | tracked | fully reviewed — Batch 18 |
| client/src/PublicRoute.tsx | tracked | fully reviewed — Batch 18 |
| client/src/assets/Racca-Logo.avif | tracked | binary asset; metadata-only classification — Batch 33 |
| client/src/assets/hero.png | tracked | binary asset; metadata-only classification — Batch 33 |
| client/src/assets/react.svg | tracked | fully reviewed — Batch 33 |
| client/src/assets/vite.svg | tracked | fully reviewed — Batch 33 |
| client/src/components/AdminSubHeader.tsx | modified | fully reviewed with complete diff — Batch 32 |
| client/src/components/DeleteModal.tsx | tracked | fully reviewed — Batch 32 |
| client/src/components/EmployeeSearchSelect.tsx | tracked | fully reviewed — Batch 13 |
| client/src/components/LoadinSpinner.tsx | tracked | fully reviewed — Batch 32 |
| client/src/components/OTPVerification.tsx | modified | fully reviewed — Batch 22; full diff |
| client/src/components/OTPVerification/index.tsx | tracked | fully reviewed — Batch 22 |
| client/src/components/RequireValidOrgSlug.tsx | tracked | fully reviewed — Batch 32 |
| client/src/components/analytics/MetricCard.tsx | tracked | fully reviewed — Batch 31 |
| client/src/components/analytics/SectionLabel.tsx | tracked | fully reviewed — Batch 31 |
| client/src/components/analytics/analyticsData.ts | tracked | fully reviewed — Batch 31 |
| client/src/components/appointment/AppointmentDetailSheet.tsx | modified | fully reviewed — Batch 17; full diff |
| client/src/components/appointment/AppointmentFilters.tsx | tracked | fully reviewed — Batch 15 |
| client/src/components/appointment/AppointmentForm.tsx | tracked | fully reviewed — Batch 15 |
| client/src/components/appointment/AppointmentReportDownload.tsx | tracked | fully reviewed — Batch 15 |
| client/src/components/appointment/AppointmentTable.tsx | modified | fully reviewed — Batch 16; full diff |
| client/src/components/appointment/CheckInForm.tsx | modified | fully reviewed — Batch 14; full diff |
| client/src/components/appointment/PrescheduleForm.tsx | modified | fully reviewed — Batch 12; full diff |
| client/src/components/appointment/SetPassIdDialog.tsx | modified | fully reviewed — Batch 17; full diff |
| client/src/components/appointment/table/column.tsx | modified | fully reviewed — Batch 16; full diff |
| client/src/components/appointment/table/data-table.tsx | modified | fully reviewed — Batch 16; full diff |
| client/src/components/audit/AuditFilters.tsx | tracked | fully reviewed — Batch 30 |
| client/src/components/audit/AuditTable.tsx | tracked | fully reviewed — Batch 30 |
| client/src/components/audit/table/column.tsx | modified | fully reviewed with complete diff — Batch 30 |
| client/src/components/audit/table/data-table.tsx | tracked | fully reviewed — Batch 30 |
| client/src/components/dash/DashHome.tsx | modified | fully reviewed — Batch 19; full diff |
| client/src/components/dash/DashHomeCard.tsx | tracked | fully reviewed — Batch 19 |
| client/src/components/form/FormFields.tsx | modified | fully reviewed — Batch 23; full diff |
| client/src/components/header/Header.tsx | modified | fully reviewed — Batch 20; full diff |
| client/src/components/lib/utils.ts | tracked | fully reviewed — Batch 32 |
| client/src/components/saas/AdminFilters.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/AdminsTable.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/DeactivateOrgModal.tsx | modified | fully reviewed with complete diff — Batch 27 |
| client/src/components/saas/OrgPublicLinks.tsx | modified | fully reviewed with complete diff — Batch 27 |
| client/src/components/saas/OrganizationFilters.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/OrganizationsTable.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/PlanFilters.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/PlanFormFields.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/PlansTable.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/UsageMeter.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/admin-table/column.tsx | modified | fully reviewed with complete diff — Batch 27 |
| client/src/components/saas/admin-table/data-table.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/plan-table/column.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/plan-table/data-table.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/table/column.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/saas/table/data-table.tsx | tracked | fully reviewed — Batch 27 |
| client/src/components/team/AddOrgAdminModal.tsx | modified | fully reviewed — Batch 25; full diff |
| client/src/components/team/DepartmentForm.tsx | tracked | fully reviewed — Batch 25 |
| client/src/components/team/EditOrgAdminModal.tsx | modified | fully reviewed — Batch 25; full diff |
| client/src/components/team/EmployeeForm.tsx | modified | fully reviewed — Batch 25; full diff |
| client/src/components/team/ImportEmployeesDialog.tsx | tracked | fully reviewed — Batch 25 |
| client/src/components/team/ManageTeam.tsx | modified | fully reviewed — Batch 25; full diff |
| client/src/components/team/TeamFilter.tsx | modified | fully reviewed — Batch 25; full diff |
| client/src/components/team/TeamTable.tsx | tracked | fully reviewed — Batch 25 |
| client/src/components/team/table/column.tsx | modified | fully reviewed — Batch 25; full diff |
| client/src/components/team/table/data-table.tsx | tracked | fully reviewed — Batch 25 |
| client/src/components/ui/avatar.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/badge.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/button.tsx | modified | fully reviewed with complete diff — Batch 28 |
| client/src/components/ui/calendar.tsx | modified | fully reviewed with complete diff — Batch 28 |
| client/src/components/ui/card.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/dialog.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/dropdown-menu.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/field.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/input-group.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/input.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/label.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/popover.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/select.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/separator.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/sheet.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/sonner.tsx | modified | fully reviewed with complete diff — Batch 28 |
| client/src/components/ui/spinner.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/table.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/tabs.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/ui/textarea.tsx | tracked | fully reviewed — Batch 28 |
| client/src/components/visitor/CheckInQRCode.tsx | tracked | fully reviewed — Batch 29 |
| client/src/components/visitor/FaceCapture.tsx | modified | fully reviewed with complete diff — Batch 29 |
| client/src/components/visitor/VisitBookSuccess.tsx | modified | fully reviewed with complete diff — Batch 29 |
| client/src/components/visitor/VisitorCheckIn.tsx | tracked | fully reviewed — Batch 29 |
| client/src/components/visitor/VisitorForm.tsx | modified | fully reviewed with complete diff — Batch 29 |
| client/src/contants.ts | tracked | fully reviewed — Batch 18 |
| client/src/data/saasModels.ts | tracked | fully reviewed — Batch 32 |
| client/src/index.css | modified | fully reviewed — Batch 33; complete diff reviewed |
| client/src/layouts/AdminLayout.tsx | modified | fully reviewed — Batch 19; full diff |
| client/src/layouts/AuthLayout.tsx | tracked | fully reviewed — Batch 22 |
| client/src/lib/features/analytics/analyticsApi.ts | tracked | fully reviewed — Batch 31 |
| client/src/lib/features/api.ts | tracked | fully reviewed — Batch 18 |
| client/src/lib/features/appointment/appointmentApi.ts | modified | fully reviewed — Batch 18; full diff |
| client/src/lib/features/audit/auditApi.ts | tracked | fully reviewed — Batch 30 |
| client/src/lib/features/auth/authApi.ts | modified | fully reviewed — Batch 20; full diff |
| client/src/lib/features/auth/authSlice.ts | tracked | fully reviewed — Batch 18 |
| client/src/lib/features/baseQuery.ts | modified | fully reviewed — Batch 18; full diff |
| client/src/lib/features/employee/employeeApi.ts | modified | fully reviewed — Batch 13; full diff |
| client/src/lib/features/platform/platformApi.ts | modified | fully reviewed — Batch 24; full diff |
| client/src/lib/features/users/usersApi.ts | tracked | fully reviewed — Batch 24 |
| client/src/lib/features/visitor-check-in/visitorApi.ts | modified | fully reviewed — Batch 12; full diff |
| client/src/lib/store.ts | tracked | fully reviewed — Batch 18 |
| client/src/lib/utils/helperFunctions.ts | tracked | fully reviewed — Batch 32 |
| client/src/lib/utils/socket.ts | tracked | fully reviewed — Batch 20 |
| client/src/lib/utils/toasts.ts | modified | fully reviewed with complete diff — Batch 32 |
| client/src/lib/utils/urlConfig.ts | tracked | fully reviewed — Batch 32 |
| client/src/main.tsx | modified | fully reviewed — Batch 18; full diff |
| client/src/pages/Auth.tsx | modified | fully reviewed — Batch 22; full diff |
| client/src/pages/ForgetPassword.tsx | modified | fully reviewed — Batch 22; full diff |
| client/src/pages/NotFoundPage.tsx | tracked | fully reviewed — Batch 32 |
| client/src/pages/RouteErrorPage.tsx | tracked | fully reviewed — Batch 32 |
| client/src/pages/admin-check-in/CheckIn.tsx | modified | fully reviewed — Batch 14; full diff |
| client/src/pages/analytics/AnalyticsPage.tsx | tracked | fully reviewed — Batch 31 |
| client/src/pages/analytics/DummyAnalytics.tsx | tracked | fully reviewed — Batch 31; unmounted static demo |
| client/src/pages/appointment/ManageAppointment.tsx | modified | fully reviewed — Batch 19; full diff |
| client/src/pages/audit/Audit.tsx | tracked | fully reviewed — Batch 30 |
| client/src/pages/employee/PreSchedule.tsx | modified | fully reviewed — Batch 12; full diff |
| client/src/pages/employee/VisitorCard.tsx | tracked | fully reviewed — Batch 29 |
| client/src/pages/org/SubscriptionPage.tsx | tracked | fully reviewed — Batch 32 |
| client/src/pages/platform/AdminsPage.tsx | tracked | fully reviewed — Batch 26 |
| client/src/pages/platform/CreateAdminPage.tsx | tracked | fully reviewed — Batch 26 |
| client/src/pages/platform/CreateOrganizationPage.tsx | tracked | fully reviewed — Batch 26 |
| client/src/pages/platform/CreatePlanPage.tsx | tracked | fully reviewed — Batch 26 |
| client/src/pages/platform/EditAdminPage.tsx | modified | fully reviewed — Batch 26; full diff |
| client/src/pages/platform/EditOrganizationPage.tsx | modified | fully reviewed — Batch 26; full diff |
| client/src/pages/platform/EditPlanPage.tsx | tracked | fully reviewed — Batch 26 |
| client/src/pages/platform/OrganizationDetailPage.tsx | modified | fully reviewed — Batch 26; full diff |
| client/src/pages/platform/OrganizationsPage.tsx | modified | fully reviewed — Batch 26; full diff |
| client/src/pages/platform/OverviewPage.tsx | tracked | fully reviewed — Batch 26 |
| client/src/pages/platform/PlansPage.tsx | tracked | fully reviewed — Batch 26 |
| client/src/pages/settings/AuthenticatorSettings.tsx | modified | fully reviewed — Batch 21; full diff |
| client/src/pages/settings/ChangePassword.tsx | modified | fully reviewed — Batch 22; full diff |
| client/src/pages/settings/GoogleCalendarSettings.tsx | modified | fully reviewed — Batch 24; full diff |
| client/src/pages/settings/OrganizationSettings.tsx | modified | fully reviewed — Batch 24; full diff |
| client/src/pages/settings/Profile.tsx | modified | fully reviewed — Batch 24; full diff |
| client/src/pages/settings/Settings.tsx | modified | fully reviewed — Batch 24; full diff |
| client/src/pages/vehicles/VehicleManagement.tsx | modified | fully reviewed with complete diff — Batch 29 |
| client/src/router.tsx | modified | fully reviewed — Batch 18; full diff |
| client/src/schema/createOrganizationSchema.ts | modified | fully reviewed — Batch 23; full diff |
| client/src/schema/employeeSchema.ts | modified | fully reviewed — Batch 23; full diff |
| client/src/schema/orgAdminSchema.ts | modified | fully reviewed — Batch 23; full diff |
| client/src/schema/planSchema.ts | tracked | fully reviewed — Batch 23 |
| client/src/schema/platformAdminSchema.ts | modified | fully reviewed — Batch 23; full diff |
| client/src/schema/signInSchema.ts | tracked | fully reviewed — Batch 23 |
| client/src/schema/userSchema.ts | tracked | fully reviewed — Batch 23 |
| client/src/schema/visitorSchema.ts | modified | fully reviewed — Batch 23; full diff |
| client/src/tasks.tsx | tracked | fully reviewed — Batch 19 |
| client/src/types.ts | modified | fully reviewed — Batch 20; full diff |
| client/src/vite-env.d.ts | tracked | fully reviewed — Batch 33 |
| client/tsconfig.app.json | tracked | fully reviewed — Batch 33 |
| client/tsconfig.json | tracked | fully reviewed — Batch 33 |
| client/tsconfig.node.json | tracked | fully reviewed — Batch 33 |
| client/vite.config.ts | tracked | fully reviewed — Batch 33 |
| compose.yaml | tracked | fully reviewed — Batch 3 |
| docs/enterprise-audit/PHASE1_5_CI_VERIFICATION.md | tracked | fully reviewed in Batch 44; historical evidence, not rerun |
| infra/DATABASE_ROLES.md | tracked | fully reviewed — Batch 37 |
| infra/FIRST_DEPLOY.md | tracked | fully reviewed — Batch 37 |
| infra/FORWARD_RECOVERY.md | tracked | fully reviewed — Batch 37 |
| infra/constraint-violations-readonly.sql | tracked | fully reviewed — Batch 37 (read as text only, not executed) |
| infra/nginx/nginx.conf | tracked | fully reviewed — Batch 3 |
| infra/nginx/sites-available/visitmi.conf | tracked | fully reviewed — Batch 3 |
| infra/scripts/backup-scheduler.sh | tracked | fully reviewed — Batch 6 |
| infra/scripts/run-backup.sh | tracked | fully reviewed — Batch 6 |
| infra/scripts/verify-backup-restore.sh | tracked | fully reviewed — Batch 6 |
| server/.dockerignore | modified | fully reviewed — Batch 3; full diff |
| server/Dockerfile | tracked | fully reviewed — Batch 3 |
| server/README.Docker.md | tracked | fully reviewed — Batch 34 |
| server/Seed/seed.js | modified | fully reviewed — Batch 34; complete diff reviewed |
| server/app.js | modified | full source reviewed Batch 1; complete current diff reviewed Batch 78 |
| server/config/firebase.js | tracked | fully reviewed — Batch 34 |
| server/config/googleCalender.js | modified | fully reviewed — Batch 3; full diff |
| server/config/runtimeUrls.js | tracked | fully reviewed — Batch 3 |
| server/config/socket.js | modified | full source reviewed Batch 1; complete current diff reviewed Batch 73 |
| server/config/supabase.js | tracked | fully reviewed — Batch 34 |
| server/config/uploadFile.js | tracked | fully reviewed — Batch 3 |
| server/contollers/analyticsController.js | tracked | fully reviewed — Batch 34 |
| server/contollers/appointmentController.js | modified | fully reviewed — Batch 10; full diff |
| server/contollers/authController.js | modified | full source reviewed Batch 1; complete current diff reviewed Batch 74 |
| server/contollers/dashboardController.js | tracked | fully reviewed — Batch 34 |
| server/contollers/employeeController.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 72 |
| server/contollers/notificationController.js | tracked | fully reviewed — Batch 34 |
| server/contollers/org_superAdmin.controller.js | modified | fully reviewed — Batch 8; full diff |
| server/contollers/receptionistController.js | modified | fully reviewed — Batch 11; full diff |
| server/contollers/superAdminController.js | modified | fully reviewed — Batch 8; full diff |
| server/contollers/vehicleController.js | modified | fully reviewed — Batch 11; full diff |
| server/contollers/visitorController.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 78 |
| server/db/database.js | tracked | fully reviewed — Batch 3 |
| server/db/init.js | modified | fully reviewed — Batch 3; full diff |
| server/db/init/init.sql | modified | fully reviewed — Batch 5; full diff |
| server/db/init/visitmi.sql | modified | fully reviewed — Batch 5; full diff |
| server/db/init/visitmi_migration.sql | modified | fully reviewed — Batch 5; full diff |
| server/db/migrations/001_security_and_constraints.sql | tracked | fully reviewed — Batch 4 |
| server/db/migrations/002_concurrent_indexes.sql | tracked | fully reviewed — Batch 4 |
| server/db/migrations/003_employee_vehicles.sql | tracked | fully reviewed — Batch 4 |
| server/db/migrations/004_employee_tenant_backfill.sql | tracked | fully reviewed — Batch 4 |
| server/db/migrations/005_validate_appointment_constraints.sql | tracked | fully reviewed — Batch 4 |
| server/db/migrations/006_appointment_approval_tokens.sql | tracked | fully reviewed — Batch 4 |
| server/db/migrations/007_tenant_relationship_constraints.sql | tracked | fully reviewed — Batch 4 |
| server/db/migrations/applyConcurrentIndexes.js | tracked | fully reviewed — Batch 4 |
| server/index.js | modified | fully reviewed — Batch 3; full diff |
| server/middlewares/authmiddleware.js | modified | full source reviewed Batch 1; complete current diff reviewed Batch 78 |
| server/middlewares/authoriseRoleMiddleware.js | tracked | fully reviewed — Batch 1 |
| server/middlewares/csrfProtection.js | tracked | fully reviewed — Batch 1 |
| server/middlewares/globalErrorHandler.js | modified | full source and complete diff reviewed in Batch 68 |
| server/middlewares/requirePlanFeature.js | tracked | fully reviewed — Batch 23 |
| server/middlewares/upload.middleware.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 78 |
| server/middlewares/validate.js | tracked | fully reviewed — Batch 23 |
| server/package-lock.json | tracked | fully reviewed — Batch 39 (entire JSON parsed; root dependencies compared) |
| server/package.json | tracked | fully reviewed — Batch 3 |
| server/public/html_templates/checkInApproval.html | tracked | fully reviewed — Batch 39 |
| server/routers/analyticsRoutes.js | tracked | fully reviewed — Batch 34 |
| server/routers/appointmentRoutes.js | modified | fully reviewed — Batch 10; full diff |
| server/routers/authRoutes.js | modified | full source reviewed Batch 1; complete current diff reviewed Batch 78 |
| server/routers/dashboardRoutes.js | tracked | fully reviewed — Batch 34 |
| server/routers/employeeRoutes.js | tracked | fully reviewed — Batch 2 |
| server/routers/org_superAdminRoutes.js | modified | fully reviewed — Batch 8; full diff |
| server/routers/receptionistRoutes.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 78 |
| server/routers/superAdminsRoutes.js | modified | fully reviewed — Batch 8; full diff |
| server/routers/visitorRoutes.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 78 |
| server/scripts/backfillEncryptedSecrets.js | modified | fully reviewed — Batch 35; complete diff reviewed |
| server/scripts/restoreLegacySecrets.js | tracked | fully reviewed — Batch 35 |
| server/services/analytics.service.js | modified | fully reviewed — Batch 35; complete diff reviewed |
| server/services/appointmentApproval.service.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 78 |
| server/services/appointmentDecisionEmail.service.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 78 |
| server/services/appointmentService.js | modified | fully reviewed — Batch 10; full diff |
| server/services/audit.service.js | tracked | fully reviewed — Batch 36 |
| server/services/auth.service.js | modified | full source reviewed Batch 1; complete current diff reviewed Batch 78 |
| server/services/dashboard.service.js | modified | fully reviewed — Batch 35; entire 2,413-line file and complete diff reviewed |
| server/services/emailOtp.service.js | modified | full source reviewed Batch 1; complete current diff reviewed Batch 78 |
| server/services/employeeServices.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 76 |
| server/services/notification.service.js | tracked | fully reviewed — Batch 36 |
| server/services/org_superAdmin.service.js | modified | fully reviewed — Batch 7; full diff |
| server/services/receptionist.service.js | modified | fully reviewed — Batch 11; full diff |
| server/services/superAdmin.service.js | modified | fully reviewed — Batch 7; full diff |
| server/services/token.service.js | modified | full source reviewed Batch 1; complete current diff reviewed Batch 78 |
| server/services/visitorService.js | modified | full source reviewed Batch 2; complete current diff reviewed Batch 71 |
| server/sockets/appointments.socket.js | tracked | fully reviewed — Batch 36 (inactive/comment-only handler) |
| server/sockets/notify.socket.js | tracked | fully reviewed — Batch 36 |
| server/tests/cryptoSecrets.test.js | tracked | fully reviewed in Batch 42 |
| server/tests/csrfProtection.test.js | tracked | fully reviewed in Batch 42 |
| server/tests/emailOtp.integration.test.js | modified | fully reviewed — Batch 38; complete diff reviewed |
| server/tests/fixtures/minimal-fresh-schema.sql | tracked | fully reviewed — Batch 38 |
| server/tests/imageSignature.test.js | tracked | fully reviewed in Batch 42 |
| server/tests/migrationParity.test.js | modified | full source and complete diff reviewed in Batch 42 |
| server/tests/securityMigration.integration.test.js | modified | fully reviewed — Batch 38; complete diff reviewed |
| server/tests/socketSessionRevocation.test.js | untracked | fully reviewed — Batch 1 |
| server/tests/visitorTenant.integration.test.js | modified | fully reviewed — Batch 38; complete diff reviewed |
| server/uploads/visitor_photos/1785219029455-734707339.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1785220824546-228836617.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1785230998509-371032441.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1785231084171-829312522.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1785231109033-131994848.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1785231504197-449117250.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1785234050461-797105221.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1785319430130-37297978.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790233066522-370689939.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790233169016-347413893.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790233239611-348256314.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790233457999-372964786.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790233648791-764399196.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790233720755-697579036.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790233763623-29777072.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790233918164-221623716.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790235052198-801725852.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790235224817-653467407.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790235244145-200012362.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790236181433-620339420.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790236355623-88444302.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790236384461-165382732.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790236592796-765385703.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790236997899-209845333.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790237335861-975791726.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/uploads/visitor_photos/1790237469276-456834598.jpg | tracked | metadata only — visitor-photo content not inspected |
| server/utils/ApiError.js | tracked | fully reviewed — Batch 23 |
| server/utils/ApiResponse.js | tracked | fully reviewed — Batch 23 |
| server/utils/asyncHandler.js | tracked | fully reviewed — Batch 23 |
| server/utils/cryptoSecrets.js | tracked | fully reviewed — Batch 1 |
| server/utils/escapeHtml.js | tracked | fully reviewed — Batch 23 |
| server/utils/imageSignature.js | tracked | fully reviewed — Batch 2 |
| server/utils/mailer.js | modified | fully reviewed — Batch 36; complete diff reviewed |
| server/utils/sendResponse.js | tracked | fully reviewed — Batch 23 |
| server/utils/upload.js | tracked | fully reviewed — Batch 2 |
| server/validations/authValidations.js | modified | fully reviewed — Batch 23; full diff |
| server/validations/superAdminValidations.js | modified | fully reviewed — Batch 23; full diff |
| server/validations/visitorValidations.js | modified | fully reviewed — Batch 23; full diff |
| visitmi-database-schema.svg | tracked | fully reviewed in Batch 66; ERD is stale/inaccurate relative to current schema controls |
| visitmi.sql | tracked | excluded from content review; metadata only in Batch 67 because SQL dump rows may contain private data |
| client/src/components/appointment/ReceptionistQuickCheckIn.tsx | untracked | fully reviewed — Batch 13 |
| client/src/components/appointment/VisitorPassCard.tsx | untracked | fully reviewed — Batch 17 |
| client/src/components/appointment/table/appointment-cells.tsx | untracked | fully reviewed — Batch 16 |
| client/src/components/team/table/TeamActionsCell.tsx | untracked | fully reviewed — Batch 25 |
| client/src/components/ui/button-variants.ts | untracked | fully reviewed — Batch 28 |
| client/src/pages/appointment/AppointmentDetailsPage.tsx | untracked | fully reviewed — Batch 17 |
| client/src/schema/passwordSchema.ts | untracked | fully reviewed — Batch 23 |
| client/src/schema/staffFields.ts | untracked | fully reviewed — Batch 23 |
| docs/database/LOCAL_MIGRATION_RECONCILIATION.md | untracked | fully reviewed in Batch 50; historical local catalog, not rerun |
| docs/enterprise-audit/ARCHITECTURE_REVIEW.md | untracked | fully reviewed in Batch 43; historical snapshot |
| docs/enterprise-audit/AUDIT_EVIDENCE.md | untracked | fully reviewed in Batch 43; historical snapshot |
| docs/enterprise-audit/DATABASE_REVIEW.md | untracked | fully reviewed in Batch 43; historical snapshot |
| docs/enterprise-audit/EXECUTIVE_SUMMARY.md | untracked | fully reviewed in Batch 43; historical snapshot |
| docs/enterprise-audit/FEATURE_INVENTORY.md | untracked | fully reviewed in Batch 43; historical snapshot |
| docs/enterprise-audit/FRONTEND_REVIEW.md | untracked | fully reviewed in Batch 43; historical snapshot |
| docs/enterprise-audit/PHASE1_VERIFICATION.md | untracked | fully reviewed in Batch 43; historical verification evidence, not rerun |
| docs/enterprise-audit/ROADMAP.md | untracked | fully reviewed in Batch 43; historical priorities |
| docs/enterprise-audit/SAAS_GAP_ANALYSIS.md | untracked | fully reviewed in Batch 43; historical snapshot |
| docs/enterprise-audit/SECURITY_REVIEW.md | untracked | fully reviewed in Batch 43; historical snapshot |
| docs/enterprise-audit/TECHNICAL_DEBT.md | untracked | fully reviewed in Batch 44; historical snapshot |
| docs/enterprise-audit/TEST_COVERAGE.md | untracked | fully reviewed in Batch 44; historical snapshot |
| docs/qa/CHECKIN_FLOW_TEST_RESULTS.md | untracked | fully reviewed in Batch 45; historical results, not rerun |
| docs/qa/CHECKIN_VISITOR_SUPERADMIN_ORGANIZATION_FIX_REPORT.md | untracked | fully reviewed in Batch 47; historical results, not rerun |
| docs/qa/FINAL_RELEASE_SAFETY_REVIEW.md | untracked | fully reviewed in Batch 46; evidence is report-asserted, not rerun |
| docs/qa/MIGRATION_AND_ACTIVE_VISIT_READINESS.md | untracked | fully reviewed in Batch 46; evidence is report-asserted, not rerun |
| docs/qa/QA_FIX_REPORT.md | untracked | fully reviewed in Batch 45; historical results, not rerun |
| docs/qa/RECEPTIONIST_FULL_STACK_VERIFICATION.md | untracked | fully reviewed in Batch 47; report results not rerun |
| docs/qa/RECEPTIONIST_QUICK_CHECKIN_RESULTS.md | untracked | fully reviewed in Batch 47; historical results, superseded by later full-stack report |
| docs/qa/VEHICLE_TEAMS_FIX_REPORT.md | untracked | fully reviewed in Batch 45; historical results, not rerun |
| docs/reviews/COMPLETE_FILE_BY_FILE_REVIEW.md | untracked | fully reviewed in Batch 51; historical 2026-10-12 report, claims not rerun |
| docs/reviews/FEATURE_AND_QA_REVIEW.md | untracked | fully reviewed in Batch 48; historical snapshot |
| docs/reviews/PRE_PUSH_BLOCKER_FIXES.md | untracked | fully reviewed in Batch 48; historical evidence, not rerun |
| docs/reviews/PRE_PUSH_FINAL_DECISION.md | untracked | fully reviewed in Batch 48; historical snapshot |
| docs/reviews/PRE_PUSH_REMEDIATION_REPORT.md | untracked | fully reviewed in Batch 49; historical evidence, not rerun |
| docs/reviews/PRE_PUSH_REVIEW.md | untracked | fully reviewed in Batch 52; historical 2026-10-12 review, claims not rerun |
| docs/reviews/STAFF_PHONE_DUPLICATE_PREFLIGHT.md | untracked | fully reviewed in Batch 49; read-only findings are historical |
| docs/security/EMAIL_DELIVERABILITY.md | untracked | fully reviewed in Batch 53; configuration guidance only, delivery not verified |
| docs/security/MFA_AUTHENTICATOR_AUDIT.md | untracked | fully reviewed in Batch 54; historical findings reconciled with later remediation report |
| docs/security/MFA_REMEDIATION_RESULTS.md | untracked | fully reviewed in Batch 55; historical test claims not rerun |
| docs/security/PASSWORD_POLICY.md | untracked | fully reviewed in Batch 56; policy statement, implementation not runtime tested here |
| docs/security/VISITOR_PASS_QR_FORMAT.md | untracked | fully reviewed in Batch 57; design contract only, scanner not implemented |
| docs/ui-ux/DESIGN_SYSTEM.md | untracked | fully reviewed in Batch 58; stale relative to later Times New Roman and navigation changes |
| docs/ui-ux/IMPLEMENTATION_PLAN.md | untracked | fully reviewed in Batch 59; historical implementation snapshot, later UI requests supersede parts |
| docs/ui-ux/TOAST_NOTIFICATION_REVIEW.md | untracked | fully reviewed in Batch 60; historical computed styles predate white-card preference verification |
| docs/ui-ux/UI_UX_AUDIT.md | untracked | fully reviewed in Batch 61; original Phase A audit, superseded by later implementation and typography requests |
| docs/ui-ux/UX_TEST_RESULTS.md | untracked | fully reviewed in Batch 62; historical results dated 2026-10-11, not rerun |
| docs/ux/CHECKIN_FLOW_DESIGN.md | untracked | fully reviewed in Batch 63; design document, no measured performance claim |
| docs/ux/CHECKIN_WORKFLOW_AUDIT.md | untracked | fully reviewed in Batch 64; pre-change snapshot has conflict with later missing-photo finding |
| docs/ux/RECEPTIONIST_QUICK_CHECKIN_DESIGN.md | untracked | fully reviewed in Batch 65; design contract, migration 012 deployment prerequisite and policy blockers documented |
| server/contollers/receptionistCheckIn.controller.js | untracked | fully reviewed — Batch 2 |
| server/db/migrations/008_tenant_staff_phone_uniqueness.sql | untracked | fully reviewed — Batch 4 |
| server/db/migrations/009_mfa_session_hardening.sql | untracked | fully reviewed — Batch 1 |
| server/db/migrations/010_totp_login_challenges.sql | untracked | fully reviewed — Batch 1 |
| server/db/migrations/011_organization_admin_audit_actions.sql | untracked | fully reviewed — Batch 39 |
| server/db/migrations/012_checkin_idempotency.sql | untracked | fully reviewed — Batch 2 |
| server/middlewares/organizationAdminOnly.js | untracked | fully reviewed — Batch 1 |
| server/services/receptionistCheckIn.service.js | untracked | fully reviewed — Batch 2 |
| server/services/totpLoginChallenge.service.js | untracked | fully reviewed — Batch 1 |
| server/sockets/sessionRegistry.js | untracked | fully reviewed — Batch 1 |
| server/sockets/socketAuth.js | untracked | fully reviewed — Batch 1 |
| server/tests/appointmentDecisionEmail.test.js | untracked | fully reviewed — Batch 38 |
| server/tests/appointmentOrdering.integration.test.js | untracked | fully reviewed — Batch 38 |
| server/tests/auditTypeMigration.integration.test.js | untracked | fully reviewed — Batch 38 |
| server/tests/emailLoginChallenge.routes.test.js | untracked | fully reviewed — Batch 1 |
| server/tests/mailer.test.js | untracked | fully reviewed — Batch 39 |
| server/tests/passwordChange.integration.test.js | untracked | fully reviewed — Batch 39 |
| server/tests/passwordValidation.test.js | untracked | fully reviewed — Batch 39 |
| server/tests/publicLookupMinimization.test.js | untracked | fully reviewed — Batch 39 |
| server/tests/receptionistCheckIn.routes.test.js | untracked | fully reviewed — Batch 2 |
| server/tests/receptionistHttp.integration.test.js | untracked | fully reviewed in Batch 40; integration test source only, not executed |
| server/tests/receptionistMigration012.integration.test.js | untracked | fully reviewed — Batch 2 |
| server/tests/receptionistPassId.integration.test.js | untracked | fully reviewed in Batch 40; integration test source only, not executed |
| server/tests/safeLogger.test.js | untracked | fully reviewed — Batch 39 |
| server/tests/teamManagement.integration.test.js | untracked | fully reviewed in Batch 40; integration test source only, not executed |
| server/tests/teamRules.test.js | untracked | fully reviewed — Batch 39 |
| server/tests/totpLoginMigration.integration.test.js | untracked | fully reviewed — Batch 1 |
| server/tests/visitorPhotoRequired.test.js | untracked | fully reviewed — Batch 39 |
| server/utils/checkInIdempotency.js | untracked | fully reviewed — Batch 2 |
| server/utils/emailLoginChallenge.js | untracked | fully reviewed — Batch 1 |
| server/utils/employeeVehicleValidation.js | untracked | full source reviewed in Batch 68 |
| server/utils/passwordPolicy.js | untracked | full source reviewed in Batch 68 |
| server/utils/safeLogger.js | untracked | fully reviewed — Batch 1 |
| server/utils/staffValidation.js | untracked | full source reviewed in Batch 68 |

## Coverage totals

- Current Git paths after Batch 79 reconciliation: 415 (318 tracked + 97 untracked); 0 staged.
- Current modified tracked paths: 114. The batch ledger now has complete-diff evidence for all 114 modified tracked files.
- Unique paths with documented full-content review: 365. Batch 79 added no unique content-reviewed paths.
- An extension/status reconciliation found no eligible code/config inventory row lacking a full-review marker; this does not establish full repository coverage because protected/generated/binary/vendor artifacts and partial historical/report records remain, and important end-to-end workflow verification is incomplete.
- Full content review across all current paths: NO. Twenty-six tracked visitor-photo artifacts and the `visitmi.sql` dump remain content-protected; generated/binary/vendor files remain metadata/classification-only where noted. Do not inspect or expose their contents without separate authorization.
## Phase P1 remediation review ledger — 2026-10-13

Targeted content review and remediation completed for the following paths only (the original inventory snapshot above remains unchanged):

| Path | Current review status |
|---|---|
| `client/e2e/critical-journeys.spec.ts` | Earlier targeted note superseded: full source and complete current diff reviewed in Batch 41; see P2 assertion finding |
| `client/src/pages/employee/PreSchedule.tsx` | Full current source and diff re-reviewed in Batch 69; public host probe removal and OTP workflow inspected |
| `client/src/lib/features/visitor-check-in/visitorApi.ts` | Full current source and complete diff reviewed in Batch 70; API contracts inspected statically |
| `server/services/visitorService.js` | Full current source and complete diff reviewed in Batch 71; host response minimized and tenant predicates inspected |
| `server/contollers/employeeController.js` | Full current source and complete diff reviewed in Batch 72; OTP, public status, approval paths inspected |
| `server/config/socket.js` | Full current source and complete diff re-reviewed in Batch 73; process-local revocation boundary recorded |
| `server/sockets/socketAuth.js` | Full current source re-reviewed in Batch 73; legacy missing-version compatibility risk recorded |
| `server/sockets/sessionRegistry.js` | Full current source re-reviewed in Batch 73; single-instance-only revocation confirmed |
| `server/contollers/authController.js` | Full current source and complete diff reviewed in Batch 74; auth/session/error-order findings recorded |
| `server/contollers/org_superAdmin.controller.js` | Full current source/diff was reviewed earlier; deactivation path rechecked in Batch 75 |
| `server/contollers/superAdminController.js` | Full current source/diff was reviewed earlier; platform-admin org-admin deactivation path rechecked in Batch 75 |
| `server/.dockerignore` | Full content/diff rechecked in Batch 77; runtime upload paths ignored in image context |
| `server/tests/socketSessionRevocation.test.js` | Full source re-reviewed in Batch 73; historical loopback result not rerun; lifecycle assertions are static |
| `server/tests/publicLookupMinimization.test.js` | Full source reviewed in Batch 39 and rechecked in Batch 77; static source assertions only, not rerun |
| `server/tests/visitorTenant.integration.test.js` | Full source/diff reviewed in Batch 38; host minimization test is service-level and remains unexecuted |

At remediation close, `git status --porcelain` reported 176 paths and zero staged paths. This includes the pre-existing broad worktree; no unrelated change was discarded. The changed files above overlap with pre-existing modifications, so only the reviewed hunks are covered. The other audit inventory rows, the full modified-file diffs, and all other untracked source files remain outstanding. Do not mark this audit complete.

The audit reports in this directory preserve this progress. Continue from the inventory-only paths without repeating the targeted files, then update each row only after actual content review.

## Complete-review continuation — 2026-10-13

Current Git enumeration after adding `COMPLETE_CODEBASE_REVIEW_RESULTS.md`: 318 tracked paths, 114 modified tracked paths, 96 untracked files, and 0 staged paths (414 total paths). `git status --short` compactly groups untracked directories; use `git status --short -uall` for a file-level count. The original inventory snapshot had 399 paths / 81 untracked. Twelve current audit-report paths were not individual rows in the snapshot; the old generated `client/test-results/.last-run.json` entry is not in the current non-ignored path list. The net path increase is 15.

### Audit-report paths added to current inventory

| Path | Git state | Review status |
|---|---|---|
| docs/audit/ALL_CODE_CHANGES_REVIEW.md | untracked | read in full; report coverage remains partial |
| docs/audit/BACKEND_AUDIT.md | untracked | read in full; report coverage remains partial |
| docs/audit/CODEBASE_AUDIT_INVENTORY.md | untracked | read in sections; ledger updated; remaining inventory unresolved |
| docs/audit/COMPLETE_CODEBASE_REVIEW_RESULTS.md | untracked | authored in this pass; audit conclusion is partial |
| docs/audit/DATABASE_AUDIT.md | untracked | read in full; report coverage remains partial |
| docs/audit/DEVOPS_CICD_AUDIT.md | untracked | read in full; report coverage remains partial |
| docs/audit/FILE_REVIEW_PROGRESS.md | untracked | review progress log authored; not a source-code review |
| docs/audit/FRONTEND_AUDIT.md | untracked | read in full; report coverage remains partial |
| docs/audit/MASTER_AUDIT_REPORT.md | untracked | read in full; current addendum appended |
| docs/audit/P1_REMEDIATION_RESULTS.md | untracked | read in full; current addendum appended |
| docs/audit/SECURITY_AUDIT.md | untracked | read in full; current addendum appended |
| docs/audit/TEST_COVERAGE_AUDIT.md | untracked | read in full; current addendum appended |
| docs/audit/WORKFLOW_AUDIT.md | untracked | read in full; current addendum appended |

The audit reports in this directory, including `P1_REMEDIATION_RESULTS.md`, were read. Additional full-file reads in this continuation include `server/sockets/socketAuth.js`, `server/sockets/sessionRegistry.js`, `server/services/totpLoginChallenge.service.js`, `server/utils/checkInIdempotency.js`, `server/utils/emailLoginChallenge.js`, `server/utils/passwordPolicy.js`, `server/utils/staffValidation.js`, `server/utils/employeeVehicleValidation.js`, and `server/middlewares/organizationAdminOnly.js`. Other inspected files were excerpts or targeted paths and are not upgraded to “fully reviewed” here. No inventory-only row should be promoted solely from this summary.

### New targeted finding

`server/routers/visitorRoutes.js:38-39` exposes public department and employee host lookup. Employee data is minimized and tenant-scoped. The endpoint lacks a dedicated directory limiter, but `server/app.js:44-52` applies a global IP limit of 100 requests per 15 minutes before routes. Therefore the prior “unbounded” label was incorrect. Residual question: whether that coarse limiter and its client-IP identity are adequate behind the configured proxy; no code change was made in this audit-only task. See Batch 2/3 in `docs/audit/FILE_REVIEW_PROGRESS.md`.

### Current lint evidence

Full client ESLint was rerun. It reports 130 errors and 11 warnings across 30 files: 88 `@typescript-eslint/no-explicit-any`, 42 `react-refresh/only-export-components`, and 11 `react-hooks/incompatible-library`. The latter are compiler-skip warnings at React Hook Form `watch()` and TanStack Table hooks, not hook-order violations by themselves. The lint run does not report unused-code, accessibility, or formatting rules; that is not a claim those concerns are absent. Per-file counts are in `docs/audit/COMPLETE_CODEBASE_REVIEW_RESULTS.md`.

### Coverage status

Audit remains IN PROGRESS / PARTIAL. The old 318 inventory-only count predates this continuation; the status labels are mixed and do not provide a reliable count of fully reviewed current files. Some “targeted review” statuses refer to excerpts, not full-file review or complete Git diffs. The 12 audit-report paths above are now individually represented; other changed/new files still need inventory reconciliation. No 100% coverage claim is made. No private visitor-photo content, database, production host, or GitHub account was accessed.

## Current Git inventory reconciliation and Batch 1 — 2026-10-13

Live comparison used `git ls-files`, `git diff --name-only`, and `git ls-files --others --exclude-standard`: 318 tracked, 114 modified tracked, 96 untracked, 0 staged. The prior table had one stale generated path (`client/test-results/.last-run.json`) and omitted four current untracked paths; the two socket source files and public lookup test are now individually listed, and the remaining absent path is recorded in the progress ledger reconciliation. The generated path is no longer part of the active Git inventory.

Batch 1 completed full-content and, for every modified tracked file, complete HEAD-diff review of 22 security-priority files. See `docs/audit/FILE_REVIEW_PROGRESS.md` for exact paths and findings. Audit remains partial; do not promote any other row based on earlier targeted-review notes.
