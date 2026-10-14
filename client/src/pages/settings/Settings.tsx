import {
  ArrowLeft,
  User,
  Lock,
  CalendarDays,
  Building2,
  CreditCard,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useMemo, useState, lazy, Suspense } from "react";

const Profile = lazy(() => import("./Profile"));
const ChangePassword = lazy(() => import("./ChangePassword"));
const GoogleCalendarSettings = lazy(() => import("./GoogleCalendarSettings"));
const OrganizationSettings = lazy(() => import("./OrganizationSettings"));
const AuthenticatorSettings = lazy(() => import("./AuthenticatorSettings"));
const SubscriptionPage = lazy(() => import("@/pages/org/SubscriptionPage"));

import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { selectUser } from "@/lib/features/auth/authSlice";
import { homePathForRole } from "@/contants";

type SectionKey =
  | "profile"
  | "organization"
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
        { key: "profile", label: "Profile", icon: User },
        { key: "password", label: "Password", icon: Lock },
        { key: "security", label: "Authentication", icon: ShieldCheck },
        { key: "calendar", label: "Google Calendar", icon: CalendarDays },
        { key: "subscription", label: "Subscription", icon: CreditCard },
      ];
    }

    // Other roles (e.g. receptionist): Profile, Password, Google Calendar
    return [
      { key: "profile", label: "Profile", icon: User },
      { key: "password", label: "Password", icon: Lock },
      { key: "security", label: "Authentication", icon: ShieldCheck },
      { key: "calendar", label: "Google Calendar", icon: CalendarDays },
    ];
  }, [isOrgAdmin, isSuperAdmin]);

  const SECTION_MAP: Record<SectionKey, React.ReactNode> = {
    organization: <OrganizationSettings />,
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
      <div className="h-auto sm:h-18 px-4 sm:px-10 py-3 sm:py-0 flex gap-3 sm:gap-4 items-center shadow-md">
        <Link
          to={homePathForRole(user?.role)}
          className="bg-gold hover:bg-gold-dark p-2 rounded-full shrink-0"
        >
          <ArrowLeft size={18} className="text-maroon" />
        </Link>

        <div className="-space-y-1 min-w-0">
          <h1 className="text-base sm:text-lg truncate">Settings</h1>

          <p className="text-xs sm:text-sm text-gray-500 leading-tight">
            {isOrgAdmin
              ? "Manage your account and organization settings."
              : isSuperAdmin
                ? "Manage your account and platform settings."
                : "Manage your account settings."}
          </p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 sm:gap-6 mt-8 px-4 sm:px-6 lg:px-10">
        <aside className="w-full lg:w-64 shrink-0">
          <nav className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-visible pb-2 scrollbar-hide">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const isActive = active === key;

              return (
                <button
                  key={key}
                  onClick={() => setActive(key)}
                  className={`
                      flex items-center justify-center lg:justify-start gap-2 lg:gap-3
                      px-4 py-2.5 rounded-lg text-sm text-left whitespace-nowrap
                      lg:w-full transition-all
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
