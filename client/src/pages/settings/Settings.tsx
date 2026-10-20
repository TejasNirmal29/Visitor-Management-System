import {
  User,
  Lock,
  CalendarDays,
  Building2,
  CreditCard,
  ShieldCheck,
  GitBranch,
} from "lucide-react";
import { useMemo, useState, lazy, Suspense } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";

const Profile = lazy(() => import("./Profile"));
const ChangePassword = lazy(() => import("./ChangePassword"));
const GoogleCalendarSettings = lazy(() => import("./GoogleCalendarSettings"));
const OrganizationSettings = lazy(() => import("./OrganizationSettings"));
const BranchManagement = lazy(() => import("./BranchManagement"));
const AuthenticatorSettings = lazy(() => import("./AuthenticatorSettings"));
const SubscriptionPage = lazy(() => import("@/pages/org/SubscriptionPage"));

import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { selectUser } from "@/lib/features/auth/authSlice";

type SectionKey =
  | "profile"
  | "organization"
  | "branches"
  | "password"
  | "calendar"
  | "security"
  | "subscription";

type NavItem = {
  key: SectionKey;
  label: string;
  icon: typeof User;
};

export default function Settings() {
  const user = useSelector(selectUser);
  const [searchParams] = useSearchParams();
  const role = user?.role;
  const isOrgAdmin = role === "admin";
  const isSuperAdmin = role === "super_admin";

  const NAV_ITEMS = useMemo((): NavItem[] => {
    // Platform super_admin: Profile + Password only
    if (isSuperAdmin) {
      return [
        { key: "profile", label: "Profile", icon: User },
        { key: "password", label: "Password", icon: Lock },
        { key: "security", label: "Authentication", icon: ShieldCheck },
      ];
    }

    // Org admin: Organization first, then Profile, Password, Google Calendar
    if (isOrgAdmin) {
      return [
        { key: "organization", label: "Organization", icon: Building2 },
        { key: "branches", label: "Branches & gates", icon: GitBranch },
        { key: "profile", label: "Profile", icon: User },
        { key: "password", label: "Password", icon: Lock },
        { key: "security", label: "Authentication", icon: ShieldCheck },
        { key: "calendar", label: "Google Calendar", icon: CalendarDays },
        { key: "subscription", label: "Subscription", icon: CreditCard },
      ];
    }

    // Organization staff can view branch assignments and manage locations when permitted.
    return [
      { key: "branches", label: "Branches & gates", icon: GitBranch },
      { key: "profile", label: "Profile", icon: User },
      { key: "password", label: "Password", icon: Lock },
      { key: "security", label: "Authentication", icon: ShieldCheck },
      { key: "calendar", label: "Google Calendar", icon: CalendarDays },
    ];
  }, [isOrgAdmin, isSuperAdmin]);

  const SECTION_MAP: Record<SectionKey, React.ReactNode> = {
    organization: <OrganizationSettings />,
    branches: <BranchManagement />,
    profile: <Profile />,
    password: <ChangePassword />,
    calendar: <GoogleCalendarSettings />,
    security: <AuthenticatorSettings />,
    subscription: <SubscriptionPage embedded />,
  };

  const [active, setActive] = useState<SectionKey>(
    searchParams.has("status")
      ? "calendar"
      : isOrgAdmin
        ? "organization"
        : "profile",
  );

  return (
    <section>
      <AdminSubHeader
        showBack
        to={user?.role === "super_admin" ? "/admin" : user?.role === "admin" ? "/org" : "/user"}
        heading="Settings"
        subh={isOrgAdmin
          ? "Manage your account and organization settings."
          : isSuperAdmin
            ? "Manage your account and platform settings."
            : "Manage your account settings."}
      />

      <div className="flex flex-col gap-4 sm:gap-6 mt-8 px-4 sm:px-6 lg:px-10">
        <aside className="w-full min-w-0">
          <nav
            aria-label="Settings sections"
            className="flex w-full flex-row gap-2 overflow-x-auto pb-2 scrollbar-hide"
          >
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const isActive = active === key;

              return (
                <button
                  key={key}
                  onClick={() => setActive(key)}
                  className={`
                      flex shrink-0 items-center justify-center gap-2
                      px-4 py-2.5 rounded-lg text-sm text-left whitespace-nowrap
                      transition-all
                      ${
                        isActive
                          ? "bg-maroon text-white font-medium shadow-sm"
                          : "text-gray-600 hover:bg-gray-100"
                      }
                  `}
                >
                  <Icon size={14} className="shrink-0" />
                  {label}
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 min-w-0 pb-10">
          <Suspense
            fallback={
              <div className="text-sm text-gray-500">Loading settings…</div>
            }
          >
            {SECTION_MAP[active]}
          </Suspense>
        </main>
      </div>
    </section>
  );
}
