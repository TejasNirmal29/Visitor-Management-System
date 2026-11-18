import {
  Building2,
  CalendarClock,
  CarFront,
  ChartNoAxesCombined,
  Laptop,
  Layers,
  MessageSquareText,
  Search,
  UserRound,
  UsersRound,
} from "lucide-react";

/** Platform SaaS operator (super_admin) */
export const PLATFORM_SUPER_ADMIN_TASKS = [
  {
    key: "organizations",
    label: "Organizations",
    icon: Building2,
    bg: "bg-violet-600 shadow-lg shadow-violet-600/40",
    path: "/admin/organizations",
  },
  {
    key: "plans",
    label: "Plans",
    icon: Layers,
    bg: "bg-amber-700 shadow-lg shadow-amber-700/40",
    path: "/admin/plans",
  },
  {
    key: "admins",
    label: "Admins",
    icon: UsersRound,
    bg: "bg-rose-700 shadow-lg shadow-rose-700/40",
    path: "/admin/admins",
  },
  {
    key: "feedback",
    label: "Feedback & Reviews",
    icon: MessageSquareText,
    bg: "bg-emerald-700 shadow-lg shadow-emerald-700/40",
    path: "/admin/feedback",
  },
  // {
  //   key: "overview",
  //   label: "Overview",
  //   icon: LayoutDashboard,
  //   bg: "bg-cyan-700 shadow-lg shadow-cyan-700/40",
  //   path: "/admin/overview",
  // },
  // {
  //   key: "settings",
  //   label: "Settings",
  //   icon: Settings,
  //   bg: "bg-green-500 shadow-lg shadow-green-500/40",
  //   path: "/admin/settings",
  // },
] as const;

/** Organization admin (former super_admin ops dashboard) */
export const ORG_ADMIN_TASKS = [
  {
    key: "visitor",
    label: "Visitors",
    icon: UserRound,
    bg: "bg-violet-600 shadow-lg shadow-violet-600/40",
    path: "/org/visitors",
  },
  {
    key: "check-in",
    label: "Check In",
    icon: CalendarClock,
    bg: "bg-cyan-700 shadow-lg shadow-cyan-700/40",
    path: "/org/check-in",
  },
  {
    key: "team",
    label: "Team",
    icon: UsersRound,
    bg: "bg-amber-700 shadow-lg shadow-amber-700/40",
    path: "/org/team",
  },
  {
    key: "vehicles",
    label: "Vehicles",
    icon: CarFront,
    bg: "bg-emerald-700 shadow-lg shadow-emerald-700/40",
    path: "/org/vehicles",
  },
  {
    key: "assets",
    label: "Assets",
    icon: Laptop,
    bg: "bg-indigo-700 shadow-lg shadow-indigo-700/40",
    path: "/org/assets",
  },
  {
    key: "analytics",
    label: "Analytics",
    icon: ChartNoAxesCombined,
    bg: "bg-yellow-700 shadow-lg shadow-yellow-700/40",
    path: "/org/analytics",
  },
  {
    key: "audit",
    label: "Audit",
    icon: Search,
    bg: "bg-violet-600 shadow-lg shadow-violet-600/40",
    path: "/org/audit",
  },
  // {
  //   key: "settings",
  //   label: "Settings",
  //   icon: Settings,
  //   bg: "bg-green-500 shadow-lg shadow-green-500/40",
  //   path: "/org/settings",
  // },
] as const;

/** @deprecated use ORG_ADMIN_TASKS — kept for any lingering imports */
export const SUPER_ADMIN_TASKS = ORG_ADMIN_TASKS;

export const RECEPTIONIST_TASKS = [
  {
    key: "vehicles",
    label: "Vehicles",
    icon: CarFront,
    bg: "bg-emerald-700 shadow-lg shadow-emerald-700/40",
    path: "/user/vehicles",
  },
  {
    key: "assets",
    label: "Assets",
    icon: Laptop,
    bg: "bg-indigo-700 shadow-lg shadow-indigo-700/40",
    path: "/user/assets",
  },
  {
    key: "visitors",
    label: "Visitors",
    icon: UserRound,
    bg: "bg-amber-700 shadow-lg shadow-amber-700/40",
    path: "/user/visitors",
  },
  {
    key: "check-in",
    label: "Check In",
    icon: CalendarClock,
    bg: "bg-cyan-700 shadow-lg shadow-cyan-700/40",
    path: "/user/check-in",
  },
  // {
  //   key: "settings",
  //   label: "Settings",
  //   icon: Settings,
  //   bg: "bg-green-500 shadow-lg shadow-green-500/40",
  //   path: "/user/settings",
  // },
] as const;
