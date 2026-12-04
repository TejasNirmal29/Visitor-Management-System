import { createBrowserRouter } from "react-router-dom";
import { lazy } from "react";
import { ROLES } from "./contants";
import ProtectedRoute from "./ProtectedRoute";
import PublicRoute from "./PublicRoute";

const Auth = lazy(() => import("@/pages/Auth"));
const CreateAccountPage = lazy(() => import("@/pages/CreateAccountPage"));
const AuthLayout = lazy(() => import("@/layouts/AuthLayout"));
const AdminLayout = lazy(() => import("@/layouts/AdminLayout"));
const DashHome = lazy(() => import("@/components/dash/DashHome"));
const AnalyticsPage = lazy(() => import("@/pages/analytics/AnalyticsPage"));
const ManageAppointment = lazy(
  () => import("@/pages/appointment/ManageAppointment"),
);
const AppointmentDetailsPage = lazy(
  () => import("@/pages/appointment/AppointmentDetailsPage"),
);
const VisitorCheckIn = lazy(
  () => import("@/components/visitor/VisitorCheckIn"),
);
const ForgetPassword = lazy(()=> import("@/pages/ForgetPassword"))
const PreSchedule = lazy(() => import("@/pages/employee/PreSchedule"));
const ManageTeam = lazy(() => import("@/components/team/ManageTeam"));
const VehicleManagement = lazy(() => import("@/pages/vehicles/VehicleManagement"));
const AssetManagement = lazy(() => import("@/pages/assets/AssetManagement"));
const ChangePassword = lazy(() => import("@/pages/settings/ChangePassword"));
const Profile = lazy(() => import("@/pages/settings/Profile"));
const CheckIn = lazy(() => import("@/pages/admin-check-in/CheckIn"));
const Settings = lazy(() => import("@/pages/settings/Settings"));
const HelpGuidelinesPage = lazy(() => import("@/pages/help/HelpGuidelinesPage"));
const Audit = lazy(() => import("@/pages/audit/Audit"));
const OrganizationsPage = lazy(
  () => import("@/pages/platform/OrganizationsPage"),
);
const CreateOrganizationPage = lazy(
  () => import("@/pages/platform/CreateOrganizationPage"),
);
const EditOrganizationPage = lazy(
  () => import("@/pages/platform/EditOrganizationPage"),
);
const OrganizationDetailPage = lazy(
  () => import("@/pages/platform/OrganizationDetailPage"),
);
const PlansPage = lazy(() => import("@/pages/platform/PlansPage"));
const CreatePlanPage = lazy(() => import("@/pages/platform/CreatePlanPage"));
const EditPlanPage = lazy(() => import("@/pages/platform/EditPlanPage"));
const EnterpriseOfferFormPage = lazy(() => import("@/pages/platform/EnterpriseOfferFormPage"));
const OverviewPage = lazy(() => import("@/pages/platform/OverviewPage"));
const AdminsPage = lazy(() => import("@/pages/platform/AdminsPage"));
const CreateAdminPage = lazy(() => import("@/pages/platform/CreateAdminPage"));
const EditAdminPage = lazy(() => import("@/pages/platform/EditAdminPage"));
const FeedbackPage = lazy(() => import("@/pages/platform/FeedbackPage"));
const SubscriptionPage = lazy(() => import("@/pages/org/SubscriptionPage"));
const TermsOfServicePage = lazy(() => import("@/pages/legal/TermsOfServicePage"));
const PrivacyPolicyPage = lazy(() => import("@/pages/legal/PrivacyPolicyPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));
const RouteErrorPage = lazy(() => import("@/pages/RouteErrorPage"));

const orgOpsChildren = [
  { index: true, element: <DashHome /> },
  { path: "visitors", element: <ManageAppointment /> },
  { path: "visitors/:appointmentId", element: <AppointmentDetailsPage /> },
  { path: "team", element: <ManageTeam /> },
  { path: "vehicles", element: <VehicleManagement /> },
  { path: "assets", element: <AssetManagement /> },
  { path: "audit", element: <Audit /> },
  { path: "settings", element: <Settings /> },
  { path: "upgrade", element: <SubscriptionPage view="upgrade" /> },
  { path: "help", element: <HelpGuidelinesPage /> },
  { path: "check-in", element: <CheckIn /> },
  { path: "analytics", element: <AnalyticsPage /> },
  { path: "change-password", element: <ChangePassword /> },
  { path: "profile", element: <Profile /> },
  { path: "subscription", element: <SubscriptionPage /> },
];

const router = createBrowserRouter([
  {
    element: <PublicRoute />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: "/",
        element: <AuthLayout />,
        children: [
          {
            index: true,
            element: <Auth />,
          },
          { path: "create-account", element: <CreateAccountPage /> },
          { path: "forget-password",
            element: <ForgetPassword/>
          }
        ],
      },
    ],
  },

  // Public Legal Pages (accessible to both logged-out and logged-in users)
  {
    path: "/terms",
    element: <TermsOfServicePage />,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "/privacy",
    element: <PrivacyPolicyPage />,
    errorElement: <RouteErrorPage />,
  },

  // Platform Super Admin (SaaS)
  {
    element: <ProtectedRoute allowedRoles={[ROLES.super_admin.role]} />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: "/admin",
        element: <AdminLayout />,
        children: [
          { index: true, element: <DashHome /> },
          { path: "organizations", element: <OrganizationsPage /> },
          { path: "organizations/new", element: <CreateOrganizationPage /> },
          { path: "organizations/:id/edit", element: <EditOrganizationPage /> },
          { path: "organizations/:id", element: <OrganizationDetailPage /> },
          { path: "plans", element: <PlansPage /> },
          { path: "plans/new", element: <CreatePlanPage /> },
          { path: "plans/:id/edit", element: <EditPlanPage /> },
          { path: "enterprise-offers/new", element: <EnterpriseOfferFormPage /> },
          { path: "enterprise-offers/:id/edit", element: <EnterpriseOfferFormPage /> },
          { path: "admins", element: <AdminsPage /> },
          { path: "admins/new", element: <CreateAdminPage /> },
          { path: "admins/:id/edit", element: <EditAdminPage /> },
          { path: "feedback", element: <FeedbackPage /> },
          { path: "overview", element: <OverviewPage /> },
          { path: "settings", element: <Settings /> },
          { path: "change-password", element: <ChangePassword /> },
          { path: "profile", element: <Profile /> },
          { path: "subscription", element: <SubscriptionPage /> },
        ],
      },
    ],
  },

  // Org Admin
  {
    element: <ProtectedRoute allowedRoles={[ROLES.admin.role]} />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: "/org",
        element: <AdminLayout />,
        children: orgOpsChildren,
      },
    ],
  },

  // Receptionist
  {
    element: <ProtectedRoute allowedRoles={[ROLES.user.role]} />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: "/user",
        element: <AdminLayout />,
        children: [
          { index: true, element: <DashHome /> },
          { path: "visitors", element: <ManageAppointment /> },
          { path: "visitors/:appointmentId", element: <AppointmentDetailsPage /> },
          { path: "vehicles", element: <VehicleManagement /> },
          { path: "assets", element: <AssetManagement /> },
          { path: "check-in", element: <CheckIn /> },
          {
            element: <ProtectedRoute requiredBranchAccessRole="branch_admin" />,
            children: [
              { path: "team", element: <ManageTeam /> },
              { path: "analytics", element: <AnalyticsPage /> },
            ],
          },
          { path: "change-password", element: <ChangePassword /> },
          { path: "profile", element: <Profile /> },
          { path: "settings", element: <Settings /> },
          { path: "help", element: <HelpGuidelinesPage /> },
        ],
      },
    ],
  },
  {
    path: "visitor-check-in/:slug",
    element: <VisitorCheckIn />,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "employee/:slug",
    element: <PreSchedule />,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "404",
    element: <NotFoundPage />,
  },
  {
    path: "*",
    element: <NotFoundPage />,
  },
]);

export default router;
