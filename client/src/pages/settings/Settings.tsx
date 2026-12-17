import {
  User,
  Lock,
  CalendarDays,
  Building2,
  CreditCard,
  ReceiptText,
  ChevronRight,
  MessageSquareText,
  ShieldCheck,
  Laptop,
  GitBranch,
  CircleHelp,
  Video,
  Headset,
  ShieldAlert,
  UserCog,
  KeyRound,
} from "lucide-react";
import { useEffect, useMemo, useState, lazy, Suspense } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";

const Profile = lazy(() => import("./Profile"));
const RecoveryAccountSettings = lazy(() => import("./RecoveryAccountSettings"));
const ChangePassword = lazy(() => import("./ChangePassword"));
const GoogleCalendarSettings = lazy(() => import("./GoogleCalendarSettings"));
const OrganizationSettings = lazy(() => import("./OrganizationSettings"));
const DepartmentsSettings = lazy(() => import("./DepartmentsSettings"));
const AdminsSettings = lazy(() => import("./AdminsSettings"));
const CheckInRulesPage = lazy(() => import("./CheckInRulesPage"));
const BranchManagement = lazy(() => import("./BranchManagement"));
const AuthenticatorSettings = lazy(() => import("./AuthenticatorSettings"));
const MfaRecoveryRequests = lazy(() => import("./MfaRecoveryRequests"));
const DeviceSessionsSettings = lazy(() => import("./DeviceSessionsSettings"));
const FeedbackReviewsPage = lazy(() => import("./FeedbackReviewsPage"));
const YouTubeVideosPage = lazy(() => import("./YouTubeVideosPage"));
const FaqPage = lazy(() => import("./FaqPage"));
const TalkToExpertPage = lazy(() => import("./TalkToExpertPage"));
const SubscriptionPage = lazy(() => import("@/pages/org/SubscriptionPage"));

import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { selectUser } from "@/lib/features/auth/authSlice";

type SectionKey =
  | "profile"
  | "recovery"
  | "organization"
  | "departments"
  | "admins"
  | "checkin"
  | "branches"
  | "password"
  | "calendar"
  | "authentication"
  | "mfa-recovery"
  | "devices"
  | "billing"
  | "usage"
  | "upgrade"
  | "feedback"
  | "videos"
  | "faq"
  | "expert";

type NavItem = {
  key: SectionKey;
  label: string;
  icon: typeof User;
  badge?: string;
};

type SettingsGroup = {
  label: string;
  items: NavItem[];
};

export default function Settings() {
  const user = useSelector(selectUser);
  const [searchParams, setSearchParams] = useSearchParams();
  const role = user?.role;
  const isOrgAdmin = role === "admin";
  const isSuperAdmin = role === "super_admin";
  const isBranchManager = role === "user" && user?.branch_access_role === "branch_admin";
  const isBillingOnly = isOrgAdmin && user?.billing_only === true && !user?.mfa_enrollment_required;

  const settingsGroups = useMemo((): SettingsGroup[] => {
    const groups: SettingsGroup[] = [];

    if (!isSuperAdmin) {
      const organizationItems: NavItem[] = isOrgAdmin
        ? isBillingOnly
          ? [
              { key: "billing", label: "Billing", icon: CreditCard },
            ]
          : [
              { key: "organization" as const, label: "Organization", icon: Building2 },
              { key: "departments" as const, label: "Departments", icon: Building2 },
              { key: "admins" as const, label: "Admins", icon: UserCog },
              { key: "checkin" as const, label: "Check-in rules", icon: ShieldAlert },
              { key: "branches" as const, label: "Branches & gates", icon: GitBranch },
              { key: "billing" as const, label: "Billing", icon: CreditCard },
              { key: "usage" as const, label: "Usage", icon: ReceiptText },
            ]
        : [
            ...(isBranchManager ? [{ key: "departments" as const, label: "Departments", icon: Building2 }] : []),
            ...(user?.branch_id
              ? [{ key: "branches" as const, label: isBranchManager ? "Branch & gates" : "Branch details", icon: GitBranch }]
              : []),
          ];

      if (organizationItems.length > 0) {
        groups.push({ label: "My organization", items: organizationItems });
      }
    }

    if (!isBillingOnly) {
      const isAdminPersona = isOrgAdmin || isBranchManager;
      const mandatePending = Boolean(isAdminPersona && user?.recovery_mandate_pending);
      groups.push({
        label: "My account",
        items: [
          { key: "profile", label: "Profile", icon: User },
          {
            key: "recovery",
            label: "Recover your account",
            icon: KeyRound,
            badge: mandatePending ? "Required" : undefined,
          },
        ],
      });
    }

    if (!isBillingOnly) {
      const securityItems: NavItem[] = [
        { key: "password", label: "Password", icon: Lock },
        { key: "authentication", label: "Authentication", icon: ShieldCheck },
        { key: "devices", label: "Devices & sessions", icon: Laptop },
      ];
      if (!isSuperAdmin) {
        securityItems.push({ key: "calendar", label: "Google Calendar", icon: CalendarDays });
      } else {
        securityItems.push({ key: "mfa-recovery", label: "Authenticator recovery", icon: ShieldAlert });
      }
      groups.push({
        label: isSuperAdmin ? "Security" : "Security & connections",
        items: securityItems,
      });
    }

    if (!isSuperAdmin) {
      const helpItems: NavItem[] = [
        { key: "feedback", label: "Feedback & Reviews", icon: MessageSquareText },
        { key: "videos", label: "YouTube Videos", icon: Video },
        { key: "faq", label: "FAQ", icon: CircleHelp },
        { key: "expert", label: "Talk to an Expert", icon: Headset },
      ];
      groups.push({ label: "Help & support", items: helpItems });
    }

    return groups;
  }, [isBillingOnly, isBranchManager, isOrgAdmin, isSuperAdmin, user?.branch_id]);

  const initialSection = user?.mfa_enrollment_required ? "authentication" : isBillingOnly
    ? "billing"
    : searchParams.get("section") === "upgrade" && isOrgAdmin
      ? "upgrade"
    : searchParams.get("section") === "billing" && isOrgAdmin
      ? "billing"
      : searchParams.has("status") && !isSuperAdmin
        ? "calendar"
        : settingsGroups.find((group) => group.items.length > 0)?.items[0]?.key ?? "profile";
  const [active, setActive] = useState<SectionKey>(initialSection);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  useEffect(() => {
    const requestedSection = searchParams.get("section") as SectionKey | null;
    if (requestedSection === "upgrade" && isOrgAdmin) {
      setActive("upgrade");
    } else if (requestedSection && settingsGroups.some((group) => group.items.some((item) => item.key === requestedSection))) {
      setActive(requestedSection);
    }
  }, [searchParams, settingsGroups, isOrgAdmin]);
  const activeGroup = settingsGroups.find((group) => group.items.some((item) => item.key === active))?.label;

  const SECTION_MAP: Record<SectionKey, React.ReactNode> = {
    organization: <OrganizationSettings />,
    departments: <DepartmentsSettings />,
    admins: <AdminsSettings />,
    checkin: <CheckInRulesPage />,
    branches: <BranchManagement />,
    profile: <Profile />,
    recovery: <RecoveryAccountSettings />,
    password: <ChangePassword />,
    calendar: <GoogleCalendarSettings />,
    authentication: <AuthenticatorSettings />,
    "mfa-recovery": <MfaRecoveryRequests />,
    devices: <DeviceSessionsSettings />,
    billing: <SubscriptionPage embedded view="billing" onUpgradeClick={() => { setActive("upgrade"); setSearchParams({ section: "upgrade" }); }} />,
    usage: <SubscriptionPage embedded view="usage" onUpgradeClick={() => { setActive("upgrade"); setSearchParams({ section: "upgrade" }); }} />,
    upgrade: <SubscriptionPage embedded view="upgrade" />,
    feedback: <FeedbackReviewsPage />,
    videos: <YouTubeVideosPage />,
    faq: <FaqPage />,
    expert: <TalkToExpertPage />,
  };

  return (
    <section>
      <AdminSubHeader
        showBack={!isBillingOnly}
        to={user?.role === "super_admin" ? "/admin" : user?.role === "admin" ? "/org" : "/user"}
        heading="Settings"
        subh={isOrgAdmin
          ? "Manage your account and organization settings."
          : isSuperAdmin
            ? "Manage your account and platform settings."
            : "Manage your account settings."}
      />

      <div className="grid grid-cols-1 gap-5 px-4 pb-10 pt-6 sm:px-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-8 lg:px-10">
        <div className="sticky top-18 z-20 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur lg:hidden">
          <label htmlFor="mobile-settings-section" className="mb-1.5 block text-xs font-medium text-slate-500">Jump to settings</label>
          <select
            id="mobile-settings-section"
            value={active}
            onChange={(event) => {
              const section = event.target.value as SectionKey;
              setActive(section);
              setSearchParams({ section });
            }}
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-maroon focus:ring-2 focus:ring-maroon/20"
          >
            {settingsGroups.map((group) => group.items.length > 0 && (
              <optgroup key={group.label} label={group.label}>
                {group.items.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </optgroup>
            ))}
          </select>
        </div>

        <nav
          aria-label="Settings categories"
          onKeyDown={(event) => { if (event.key === "Escape") setOpenGroup(null); }}
          className="relative z-20 hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm lg:sticky lg:top-24 lg:block"
        >
          <div className="flex flex-col gap-1">
            {settingsGroups.map((group) => {
              const isOpen = openGroup === group.label;
              const isActiveGroup = activeGroup === group.label;
              return (
                <div
                  key={group.label}
                  className="group relative"
                  onMouseEnter={() => setOpenGroup(group.label)}
                  onMouseLeave={() => setOpenGroup((current) => current === group.label ? null : current)}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenGroup(isOpen ? null : group.label)}
                    onFocus={() => setOpenGroup(group.label)}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/40 ${isActiveGroup || isOpen ? "bg-maroon text-white shadow-sm" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
                  >
                    <span>{group.label}</span>
                    <ChevronRight className={`size-4 shrink-0 transition-transform`} aria-hidden="true" />
                  </button>
                  {isOpen && (
                    <div className="absolute left-0 top-full z-30 w-max min-w-full max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg lg:left-full lg:top-0">
                      {group.items.length > 0 ? (
                        <div className="space-y-1">
                          {group.items.map(({ key, label, icon: Icon, badge }) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => { setActive(key); setOpenGroup(null); setSearchParams({ section: key }); }}
                              aria-current={active === key ? "page" : undefined}
                              className={`flex w-full items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/40 ${active === key ? "bg-maroon/5 font-semibold text-maroon" : "text-slate-700 hover:bg-gray-200"}`}
                            >
                              <Icon className="size-4 shrink-0" aria-hidden="true" />
                              <span className="flex-1">{label}</span>
                              {badge && (
                                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
                                  {badge}
                                </span>
                              )}
                              {active === key && <ChevronRight className="ml-1 size-4 shrink-0" aria-hidden="true" />}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="px-3 py-2 text-sm text-slate-500">No settings available for this role.</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        <main className="min-w-0 pb-4">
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
