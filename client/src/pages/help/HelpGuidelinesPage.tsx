import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CalendarCheck,
  CarFront,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  DoorOpen,
  Search,
  Settings,
  ShieldCheck,
  UsersRound,
  UserRoundCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useSelector } from "react-redux";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { selectUser } from "@/lib/features/auth/authSlice";

type Category = "Getting started" | "Check-in" | "Appointments" | "People & branches" | "Account & reports";
type Audience = "everyone" | "branch_manager" | "organization_admin";

type GuideStep = {
  text: string;
  link?: string;
  linkLabel?: string;
};

type Guide = {
  id: string;
  title: string;
  category: Category;
  audience: Audience;
  summary: string;
  icon: LucideIcon;
  steps: GuideStep[];
  tip?: string;
};

const categories = [
  "All topics",
  "Getting started",
  "Check-in",
  "Appointments",
  "People & branches",
  "Account & reports",
] as const;

const guides: Guide[] = [
  {
    id: "getting-started",
    title: "1. Sign in, dashboard and account roles",
    category: "Getting started",
    audience: "everyone",
    summary: "Find the right tools for your account and understand which visitor records you can access.",
    icon: CircleHelp,
    steps: [
      { text: "Sign in using the email and password issued for your account. Use Forgot password on the sign-in page if you cannot sign in.", link: "/", linkLabel: "Sign in" },
      { text: "Use the dashboard cards to open Check In, Visitors, Vehicles, and any other tools available to your role. Use the search box to find a card." },
      { text: "Organization admins work across the organization. A branch manager uses a user account with branch manager access and sees management tools for their branch. Other user accounts are for front-desk staff." },
      { text: "Branch staff see appointment and visitor activity for their assigned branch. Gate assignment records a usual gate; it does not limit the account to that gate." },
    ],
    tip: "If a card or action is missing, your account may not have that permission or your organization’s plan may not include the feature.",
  },
  {
    id: "walk-in-check-in",
    title: "2. Check in a new or returning visitor",
    category: "Check-in",
    audience: "everyone",
    summary: "Record a walk-in, verify visitor contact details, and finish check-in at the correct location.",
    icon: DoorOpen,
    steps: [
      { text: "Open Check In and choose New Visitor for someone who has not checked in before, or Returning Visitor to find an existing visitor profile.", link: "/check-in", linkLabel: "Open Check In" },
      { text: "Capture the visitor photo and enter their contact details, host, purpose of visit, and any required laptop or vehicle information." },
      { text: "For a returning visitor, confirm the visitor is the person in the profile and use their current email address for verification if it has changed." },
      { text: "Complete email verification when prompted. If the code expires, use Resend OTP; the form details should remain available." },
      { text: "If branch or gate selectors are shown, choose the actual branch and check-in gate. Branch users are limited to their assigned branch." },
      { text: "Submit the check-in and wait for the success message before moving to the next visitor." },
    ],
    tip: "Ask the visitor or host to confirm spelling and contact details before submitting. These details help the organization find the visit later.",
  },
  {
    id: "prescheduled-arrival",
    title: "3. Check in a prescheduled visitor",
    category: "Check-in",
    audience: "everyone",
    summary: "Match a visitor to an appointment that was arranged in advance, then record their arrival.",
    icon: CalendarCheck,
    steps: [
      { text: "Open Check In and select Prescheduled Visitor." , link: "/check-in", linkLabel: "Open Check In" },
      { text: "Search using the appointment reference or visitor details requested on screen, then confirm the appointment and host match the visitor." },
      { text: "Complete the visitor email OTP verification and declarations shown in the form." },
      { text: "Choose a gate when the form asks for one, take or confirm the visitor photo, and submit the arrival." },
      { text: "If no appointment is found, check the visitor’s details and ask the host or an administrator to confirm the appointment before creating a separate walk-in." },
    ],
    tip: "Prescheduling creates the visit record ahead of arrival; it does not check the visitor in. The gate staff still records arrival here.",
  },
  {
    id: "appointment-list",
    title: "4. Find and review appointments",
    category: "Appointments",
    audience: "everyone",
    summary: "Use the Visitors page to search visits and switch between walk-ins, prescheduled visits, and past visits.",
    icon: UserRoundCheck,
    steps: [
      { text: "Open Visitors. Use the tabs to switch between Walk-in, Prescheduled, and Past visits." , link: "/visitors", linkLabel: "Open Visitors" },
      { text: "Search or filter the list to find a visitor, host, or appointment. Open a row to see the visit details." },
      { text: "Review the appointment status and details before taking an action. Available actions depend on your role and the appointment status." },
      { text: "Branch staff see visits for their assigned branch; organization admins can work across branches." },
    ],
    tip: "If an appointment is not listed, check the selected tab, search filters, date, and branch scope.",
  },
  {
    id: "approve-pass-checkout",
    title: "5. Approvals, visit passes and checkout",
    category: "Appointments",
    audience: "everyone",
    summary: "Follow the appointment status from review through the visitor’s departure.",
    icon: ShieldCheck,
    steps: [
      { text: "Open the appointment from Visitors and review the visitor, host, purpose, and scheduled time." , link: "/visitors", linkLabel: "Review appointments" },
      { text: "If approval or rejection is available to your role, choose the correct action. Do not approve a visit until the details have been checked." },
      { text: "For an approved visit, issue or confirm the visit pass when required by your organization." },
      { text: "At departure, open the active visit and record checkout. This closes the visit and updates its status." },
    ],
    tip: "A visitor who has not checked out may continue to appear as currently on site.",
  },
  {
    id: "manage-team",
    title: "6. Add and manage team members",
    category: "People & branches",
    audience: "branch_manager",
    summary: "Add staff, choose account roles, and assign team members to the branch they work at.",
    icon: UsersRound,
    steps: [
      { text: "Open Team and use Add employee to create one account, or use the import option for a prepared employee list." , link: "team", linkLabel: "Open Team" },
      { text: "Choose the correct organization role. User accounts can sign in to the front-desk dashboard; employee records are for staff who do not need a VMS login." },
      { text: "When the organization has multiple branches, select the person’s branch. For a user account, select one or more usual gates when appropriate." },
      { text: "Use the Branches column and its filters to check where a team member is assigned. Edit the member to correct an assignment." },
      { text: "Branch managers can manage their branch’s team within their permissions. Only an organization admin can create branches or assign a different branch manager." },
    ],
    tip: "A usual gate assignment helps preselect a gate during check-in; it does not prevent the user from working at another gate in that branch.",
  },
  {
    id: "branches-gates-managers",
    title: "7. Configure branches, gates and branch managers",
    category: "People & branches",
    audience: "organization_admin",
    summary: "Set up locations first, then add gates and decide whether each branch has a separate manager.",
    icon: Building2,
    steps: [
      { text: "Open Settings and select Branches & gates. Create a branch with its name and address, then add its check-in gates." , link: "settings", linkLabel: "Open Settings" },
      { text: "Use Team to assign employees and front-desk user accounts to the right branch. Assign usual gates to user accounts where helpful." , link: "team", linkLabel: "Open Team" },
      { text: "In Branches & gates, use People at this branch to assign an existing user as the branch manager or create a manager account for that branch." , link: "settings", linkLabel: "Manage branches" },
      { text: "A branch manager signs in with a user-role account but receives branch management access. A receptionist or gatekeeper remains a regular user-role account without manager permissions." },
      { text: "Archive a branch that is no longer in use rather than deleting it, so its existing visit history remains available." },
    ],
    tip: "Visitor profiles belong to the organization, while appointments and check-in activity belong to a branch. This lets staff recognize returning visitors across locations.",
  },
  {
    id: "vehicles",
    title: "8. Find and manage vehicle records",
    category: "Appointments",
    audience: "everyone",
    summary: "Search vehicle records associated with employees and visitors.",
    icon: CarFront,
    steps: [
      { text: "Open Vehicles and choose Employee vehicles or Visitor vehicles." , link: "vehicles", linkLabel: "Open Vehicles" },
      { text: "Search by vehicle number or person name. Clear the search to return to the full list available to your role." },
      { text: "Open a result to review its details. Organization admins can manage employee vehicle records where the page provides those actions." },
    ],
  },
  {
    id: "analytics",
    title: "9. Read branch and organization analytics",
    category: "Account & reports",
    audience: "branch_manager",
    summary: "Use visit trends and status totals to understand visitor activity within your permitted scope.",
    icon: ChartNoAxesCombined,
    steps: [
      { text: "Open Analytics and select the period you want to review." , link: "analytics", linkLabel: "Open Analytics" },
      { text: "Compare walk-in and prescheduled activity, appointment outcomes, and department traffic." },
      { text: "A branch manager’s analytics are limited to their branch. Organization admins can view activity across the organization." },
    ],
    tip: "Use the appointment list when you need to investigate a specific visit; analytics summarize activity and are not a visitor record.",
  },
  {
    id: "settings-security",
    title: "10. Profile, password and sign-in security",
    category: "Account & reports",
    audience: "everyone",
    summary: "Keep your account details current and protect access to visitor information.",
    icon: Settings,
    steps: [
      { text: "Open Settings to update your profile, change your password, and configure the security options available to your account." , link: "settings", linkLabel: "Open Settings" },
      { text: "If two-factor authentication is available, set it up from Authentication settings and keep your recovery options safe." },
      { text: "Sign out when you leave a shared reception computer. Do not share your password or verification codes." },
    ],
  },
  {
    id: "reports-audit-subscription",
    title: "11. Audit history, reports and subscription",
    category: "Account & reports",
    audience: "organization_admin",
    summary: "Review organization activity, use plan-enabled reports, and monitor subscription limits.",
    icon: ShieldCheck,
    steps: [
      { text: "Open Audit to review recorded organization actions and investigate changes." , link: "audit", linkLabel: "Open Audit" },
      { text: "Use the Visitors report download when it is available on your plan. Choose the date range and export format shown on screen." , link: "visitors", linkLabel: "Open Visitors" },
      { text: "Open Subscription to review plan details, usage, and available limits." , link: "subscription", linkLabel: "Open Subscription" },
      { text: "If a feature or quota is unavailable, review the organization’s plan and active status before retrying." },
    ],
    tip: "Audit history is read-only for organization admins; use the original page to make a correction rather than editing audit records.",
  },
];

export default function HelpGuidelinesPage() {
  const user = useSelector(selectUser);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<(typeof categories)[number]>("All topics");
  const basePath = user?.role === "admin" ? "/org" : "/user";
  const isOrgAdmin = user?.role === "admin";
  const isBranchManager = user?.role === "user" && user.branch_access_role === "branch_admin";
  const roleLabel = isOrgAdmin ? "Organization admin" : isBranchManager ? "Branch manager" : "Receptionist / gatekeeper";

  const visibleGuides = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return guides.filter((guide) => {
      const permitted = guide.audience === "everyone"
        || (guide.audience === "branch_manager" && (isOrgAdmin || isBranchManager))
        || (guide.audience === "organization_admin" && isOrgAdmin);
      if (!permitted) return false;
      if (activeCategory !== "All topics" && guide.category !== activeCategory) return false;
      if (!query) return true;
      const searchable = [guide.title, guide.summary, guide.category, guide.tip, ...guide.steps.map((step) => step.text)].join(" ").toLocaleLowerCase();
      return searchable.includes(query);
    });
  }, [activeCategory, isBranchManager, isOrgAdmin, search]);

  const getGuidePath = (target?: string) => {
    if (!target) return undefined;
    if (target.startsWith("/")) return target;
    if (target === "subscription") return "/org/subscription";
    return `${basePath}/${target}`;
  };

  return (
    <section className="min-h-dvh bg-slate-50 pb-12">
      <AdminSubHeader
        showBack
        to={basePath}
        heading="Help & Guidelines"
        subh="Practical, step-by-step help for using Visit MI at your organization."
      />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-8 lg:px-10">
        <div className="rounded-2xl border border-maroon/10 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-maroon/10 text-maroon">
              <CircleHelp className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-slate-900">A quick guide to everyday tasks</h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                Find instructions for visitor check-in, appointments, team access, branches, and account settings. Each topic links to the relevant screen in your dashboard.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge className="border-sky-200 bg-sky-50 text-sky-800">How to</Badge>
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Check-in & visits</Badge>
                <Badge className="border-violet-200 bg-violet-50 text-violet-800">{roleLabel}</Badge>
                {user?.branch_name && <Badge variant="outline">{user.branch_name}</Badge>}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search help topics, such as OTP or branches"
              aria-label="Search help and guidelines"
              className="h-11 rounded-xl border-slate-200 bg-white pl-10"
            />
          </div>
          <p className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600">
            <UserRoundCheck className="size-4 text-maroon" aria-hidden="true" />
            Guides for <span className="font-medium text-slate-900">{roleLabel}</span>
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter help topics">
          {categories.map((category) => {
            const selected = category === activeCategory;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveCategory(category)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/50 ${selected ? "border-maroon bg-maroon text-white" : "border-slate-200 bg-white text-slate-600 hover:border-maroon/30 hover:text-maroon"}`}
              >
                {category}
              </button>
            );
          })}
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {visibleGuides.length ? visibleGuides.map((guide, index) => {
            const Icon = guide.icon;
            return (
              <details key={guide.id} className="group border-b border-slate-200 last:border-b-0" open={index === 0 && Boolean(search.trim())}>
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-maroon/50 sm:px-5 [&::-webkit-details-marker]:hidden">
                  <ChevronDown className="size-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-maroon/5 text-maroon">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">{guide.title}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-slate-500">{guide.summary}</span>
                  </span>
                </summary>
                <div className="border-t border-slate-100 bg-white px-4 py-4 sm:pl-[4.5rem] sm:pr-6">
                  <ol className="space-y-3 text-sm leading-6 text-slate-700">
                    {guide.steps.map((step, stepIndex) => (
                      <li key={`${guide.id}-${stepIndex}`} className="flex gap-2.5">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">{stepIndex + 1}</span>
                        <span>
                          {step.text}
                          {step.link && (
                            <Link to={getGuidePath(step.link)!} className="ml-1 inline-flex items-center gap-1 font-medium text-maroon underline-offset-4 hover:underline">
                              {step.linkLabel ?? "Open page"}<ArrowUpRight className="size-3.5" aria-hidden="true" />
                            </Link>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {guide.tip && (
                    <p className="mt-4 flex gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      <span>{guide.tip}</span>
                    </p>
                  )}
                </div>
              </details>
            );
          }) : (
            <div className="px-5 py-12 text-center">
              <Search className="mx-auto size-6 text-slate-400" aria-hidden="true" />
              <p className="mt-2 font-medium text-slate-800">No matching help topics</p>
              <p className="mt-1 text-sm text-slate-500">Try a different search or choose another topic filter.</p>
            </div>
          )}
        </div>

        <p className="flex items-start gap-2 px-1 text-xs leading-5 text-slate-500">
          <Settings className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Screens and actions can vary based on your role, branch assignment, organization settings, and subscription plan.
        </p>
      </main>
    </section>
  );
}
