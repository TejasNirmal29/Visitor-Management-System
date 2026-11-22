import type { User } from "@/types";
import {
  Building2,
  CalendarClock,
  CarFront,
  ChartNoAxesCombined,
  Laptop,
  Search,
  UserRound,
  UsersRound,
  ShieldAlert,
  GitBranch,
  CreditCard,
  ReceiptText,
  CalendarDays,
  ShieldCheck,
  Smartphone,
  Lock,
  User as UserIcon,
  Layers,
  MessageSquareText,
  Video,
  Headset,
  CircleHelp,
  FileCheck,
  History,
  UserCheck,
  TrendingUp,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavigationSearchItem {
  id: string;
  title: string;
  category: string;
  description: string;
  path: string;
  icon: LucideIcon;
  keywords: string[];
}

export function getNavigationSearchIndex(user: User | null): NavigationSearchItem[] {
  if (!user) return [];

  const role = user.role;

  // ─── Platform Super Admin ──────────────────────────────────────────────────
  if (role === "super_admin") {
    return [
      {
        id: "saas-orgs",
        title: "Organizations",
        category: "Platform",
        description: "View and manage onboarded client organizations and tenants",
        path: "/admin/organizations",
        icon: Building2,
        keywords: ["organizations", "tenants", "clients", "companies", "view orgs", "subscribers"],
      },
      {
        id: "saas-new-org",
        title: "Create Organization",
        category: "Platform",
        description: "Onboard and register a new organization account",
        path: "/admin/organizations/new",
        icon: Building2,
        keywords: ["create organization", "new organization", "add org", "onboard client"],
      },
      {
        id: "saas-plans",
        title: "Subscription Plans",
        category: "Platform",
        description: "Configure pricing tiers, visitor quotas, and feature entitlements",
        path: "/admin/plans",
        icon: Layers,
        keywords: ["plans", "pricing", "subscriptions", "tiers", "packages", "pricing tiers"],
      },
      {
        id: "saas-new-plan",
        title: "Create Plan",
        category: "Platform",
        description: "Add a new subscription plan tier with custom visitor limits",
        path: "/admin/plans/new",
        icon: Layers,
        keywords: ["new plan", "create plan", "add tier", "new pricing"],
      },
      {
        id: "saas-enterprise",
        title: "Enterprise Custom Offers",
        category: "Platform",
        description: "Draft customized enterprise proposals and contracts",
        path: "/admin/enterprise-offers/new",
        icon: TrendingUp,
        keywords: ["enterprise offers", "custom deal", "enterprise quotes", "contract"],
      },
      {
        id: "saas-admins",
        title: "Platform Administrators",
        category: "Platform",
        description: "Manage platform super administrators and operational staff",
        path: "/admin/admins",
        icon: UsersRound,
        keywords: ["admins", "super admins", "platform admins", "staff", "operators"],
      },
      {
        id: "saas-feedback",
        title: "Customer Feedback & Reviews",
        category: "Platform",
        description: "Review client ratings, NPS, and customer feedback submissions",
        path: "/admin/feedback",
        icon: MessageSquareText,
        keywords: ["feedback", "reviews", "ratings", "customer satisfaction", "tickets"],
      },
      {
        id: "saas-2fa",
        title: "Two-Factor Authentication",
        category: "Security",
        description: "Set up authenticator TOTP or email OTP login verification",
        path: "/admin/settings?section=authentication",
        icon: ShieldCheck,
        keywords: ["2fa", "mfa", "authenticator", "totp", "two factor", "security"],
      },
      {
        id: "saas-devices",
        title: "Device Sessions",
        category: "Security",
        description: "Manage active device sessions and revoke unrecognized logins",
        path: "/admin/settings?section=devices",
        icon: Smartphone,
        keywords: ["sessions", "devices", "active logins", "log out devices", "revoke session"],
      },
      {
        id: "saas-password",
        title: "Change Password",
        category: "Account",
        description: "Update your administrator login password",
        path: "/admin/settings?section=password",
        icon: Lock,
        keywords: ["password", "change password", "reset password", "security credentials"],
      },
      {
        id: "saas-profile",
        title: "Account Profile",
        category: "Account",
        description: "View and edit administrator personal profile",
        path: "/admin/settings?section=profile",
        icon: UserIcon,
        keywords: ["profile", "account", "personal info", "name", "email", "phone"],
      },
    ];
  }

  // ─── Organization Admin, Branch Manager & Receptionist ────────────────────
  const isOrgAdmin = role === "admin";
  const isBranchManager = role === "user" && user.branch_access_role === "branch_admin";
  const isBillingOnly = isOrgAdmin && user.billing_only === true;
  const canPreschedule = Boolean(user.features?.pre_schedule_check_in);
  const canWalkIn = user.features?.walk_in_check_in !== false;
  const canSmartReports = Boolean(user.features?.smart_reports);
  const canAuditLogs = Boolean(user.features?.audit_logs);
  const basePath = isOrgAdmin ? "/org" : "/user";

  const items: NavigationSearchItem[] = [];

  // 1. Visitors Module
  items.push({
    id: "nav-visitors-all",
    title: "All Visitors (Active Visits)",
    category: "Visitors",
    description: "Monitor checked-in visitors, visit passes, and status approvals",
    path: `${basePath}/visitors?tab=walkin`,
    icon: UserRound,
    keywords: ["visitors", "all visitors", "active visits", "checked in", "passes", "walkin", "guest list"],
  });

  if (canPreschedule) {
    items.push({
      id: "nav-visitors-prescheduled",
      title: "Pre-Scheduled Appointments",
      category: "Visitors",
      description: "Upcoming scheduled appointments, calendar bookings, and host invitations",
      path: `${basePath}/visitors?tab=prescheduled`,
      icon: CalendarClock,
      keywords: ["prescheduled", "scheduled visits", "upcoming appointments", "invitations", "bookings", "calendar"],
    });
  }

  items.push({
    id: "nav-visitors-past",
    title: "Past Visits History",
    category: "Visitors",
    description: "Browse completed, expired, and historical visitor check-in records",
    path: `${basePath}/visitors?tab=past`,
    icon: History,
    keywords: ["past visits", "history", "previous appointments", "checked out", "archive", "log"],
  });

  // 2. Check In Module
  if (canWalkIn || canPreschedule) {
    if (canWalkIn) {
      items.push({
        id: "nav-checkin-walkin",
        title: "Walk-In Visitor Check-In",
        category: "Check In",
        description: "Register a new walk-in guest with photo capture and verification",
        path: `${basePath}/check-in?tab=walkin`,
        icon: CalendarClock,
        keywords: ["walk-in", "new visitor", "register visitor", "check in visitor", "badge", "camera photo"],
      });
    }

    items.push({
      id: "nav-checkin-returning",
      title: "Returning Visitor Check-In",
      category: "Check In",
      description: "Quick check-in for repeat visitors by looking up existing profile",
      path: `${basePath}/check-in?tab=returning`,
      icon: UserCheck,
      keywords: ["returning visitor", "quick check-in", "repeat visitor", "lookup visitor", "receptionist check-in"],
    });

    if (canPreschedule) {
      items.push({
        id: "nav-checkin-prescheduled",
        title: "Prescheduled Visitor Arrival",
        category: "Check In",
        description: "Confirm arrival and check in prescheduled guests by reference or code",
        path: `${basePath}/check-in?tab=preschedule`,
        icon: FileCheck,
        keywords: ["prescheduled arrival", "appointment arrival", "confirm arrival", "scheduled check-in"],
      });
    }
  }

  // 3. Team Module
  if (isOrgAdmin || isBranchManager) {
    items.push({
      id: "nav-team-manage",
      title: "Manage Team & Employees",
      category: "Team",
      description: "Staff directory, employee host assignments, and CSV import",
      path: `${basePath}/team`,
      icon: UsersRound,
      keywords: ["team", "employees", "staff", "manage employees", "hosts", "add employee", "import team"],
    });
  }

  // 4. Vehicles Module
  items.push(
    {
      id: "nav-vehicles-employees",
      title: "Employee Vehicles",
      category: "Vehicles",
      description: "Staff vehicles, license plates, and parking permits",
      path: `${basePath}/vehicles?tab=employees`,
      icon: CarFront,
      keywords: ["employee vehicles", "parking", "car", "bike", "vehicle registration", "parking permit"],
    },
    {
      id: "nav-vehicles-visitors",
      title: "Visitor Vehicles",
      category: "Vehicles",
      description: "Visitor vehicle logs, license plate records, and gate passes",
      path: `${basePath}/vehicles?tab=visitors`,
      icon: CarFront,
      keywords: ["visitor vehicles", "visitor parking", "car number", "license plate", "vehicle log"],
    }
  );

  // 5. Assets Module
  items.push(
    {
      id: "nav-assets-employees",
      title: "Employee Assets & Laptops",
      category: "Assets",
      description: "Track laptops, tablets, and devices assigned to internal staff",
      path: `${basePath}/assets?tab=employees`,
      icon: Laptop,
      keywords: ["employee assets", "assets", "laptops", "tablets", "devices", "serial number", "inventory"],
    },
    {
      id: "nav-assets-visitors",
      title: "Visitor Assets & Devices",
      category: "Assets",
      description: "Declared laptops and electronic equipment brought on-premise by guests",
      path: `${basePath}/assets?tab=visitors`,
      icon: Laptop,
      keywords: ["visitor assets", "visitor laptops", "declared devices", "gate pass devices", "laptop serial"],
    }
  );

  // 6. Analytics Module
  if ((isOrgAdmin || isBranchManager) && canSmartReports) {
    items.push({
      id: "nav-analytics-reports",
      title: "Analytics & Smart Reports",
      category: "Analytics",
      description: "Visitor trends, peak check-in hours, branch metrics, and CSV exports",
      path: `${basePath}/analytics`,
      icon: ChartNoAxesCombined,
      keywords: ["analytics", "smart reports", "visitor trends", "charts", "metrics", "peak hours", "insights"],
    });
  }

  // 7. Audit Module
  if (isOrgAdmin && canAuditLogs) {
    items.push({
      id: "nav-audit-logs",
      title: "Audit & Security Logs",
      category: "Audit",
      description: "Review security events, access logs, and administrative actions",
      path: `${basePath}/audit`,
      icon: Search,
      keywords: ["audit", "audit logs", "activity logs", "security events", "compliance", "action history"],
    });
  }

  // 8. Settings Module
  if (!isBillingOnly) {
    if (isOrgAdmin) {
      items.push({
        id: "nav-settings-organization",
        title: "Organization Profile",
        category: "Settings",
        description: "Organization details, contact address, GSTIN, and branding",
        path: `${basePath}/settings?section=organization`,
        icon: Building2,
        keywords: ["organization", "org details", "company profile", "address", "gstin", "public link"],
      });
    }

    if (isOrgAdmin || isBranchManager) {
      items.push({
        id: "nav-settings-departments",
        title: "Departments",
        category: "Settings",
        description: "Manage organizational departments used for employee and visitor routing",
        path: `${basePath}/settings?section=departments`,
        icon: Building2,
        keywords: ["departments", "manage departments", "teams", "divisions", "units", "add department"],
      });
    }

    if (isOrgAdmin) {
      items.push({
        id: "nav-settings-checkin-rules",
        title: "Check-In Rules & Mandates",
        category: "Settings",
        description: "Configure mandatory requirements: visitor photo, government ID, upload, laptop, vehicle",
        path: `${basePath}/settings?section=checkin`,
        icon: ShieldAlert,
        keywords: ["check-in rules", "mandates", "id proof", "document upload", "require photo", "policies", "rules"],
      });
    }

    if (isOrgAdmin || (isBranchManager && user.branch_id) || Boolean(user.branch_id)) {
      items.push({
        id: "nav-settings-branches",
        title: isBranchManager ? "Branch & Gates" : isOrgAdmin ? "Branches & Gates" : "Branch Details",
        category: "Settings",
        description: "Manage branch locations, entry gates, kiosk check-in URLs, and access",
        path: `${basePath}/settings?section=branches`,
        icon: GitBranch,
        keywords: ["branches", "gates", "locations", "entry gate", "branch management", "add branch", "add gate", "kiosk url"],
      });
    }

    if (isOrgAdmin) {
      items.push(
        {
          id: "nav-settings-billing",
          title: "Billing & Subscriptions",
          category: "Settings",
          description: "Subscription plan, billing cycle, invoices, and payment management",
          path: `${basePath}/settings?section=billing`,
          icon: CreditCard,
          keywords: ["billing", "subscription", "invoices", "payment", "razorpay", "plan renewal", "receipts"],
        },
        {
          id: "nav-settings-usage",
          title: "Plan Usage & Quotas",
          category: "Settings",
          description: "Monthly visitor quota, active branch count, and storage utilization",
          path: `${basePath}/settings?section=usage`,
          icon: ReceiptText,
          keywords: ["usage", "limits", "quota", "visitor count", "storage used", "plan limits"],
        },
        {
          id: "nav-settings-upgrade",
          title: "Upgrade Plan",
          category: "Settings",
          description: "Explore higher plans with increased visitor quotas and premium features",
          path: `${basePath}/upgrade`,
          icon: TrendingUp,
          keywords: ["upgrade", "change plan", "higher tier", "enterprise plan", "renew plan", "pricing"],
        }
      );
    }
  } else if (isOrgAdmin) {
    items.push({
      id: "nav-settings-billing",
      title: "Billing & Subscriptions",
      category: "Settings",
      description: "Subscription plan, billing cycle, invoices, and payment management",
      path: `${basePath}/settings?section=billing`,
      icon: CreditCard,
      keywords: ["billing", "subscription", "invoices", "payment", "razorpay", "plan renewal"],
    });
  }

  // Common User Account & Security Settings
  items.push(
    {
      id: "nav-settings-calendar",
      title: "Google Calendar Integration",
      category: "Settings",
      description: "Connect Google Calendar to synchronize appointment invitations and meetings",
      path: `${basePath}/settings?section=calendar`,
      icon: CalendarDays,
      keywords: ["google calendar", "calendar sync", "gcal", "calendar integration", "meeting sync"],
    },
    {
      id: "nav-settings-2fa",
      title: "Two-Factor Authentication",
      category: "Settings",
      description: "Set up authenticator app (TOTP) or email OTP for two-factor login protection",
      path: `${basePath}/settings?section=authentication`,
      icon: ShieldCheck,
      keywords: ["two factor", "2fa", "mfa", "authenticator", "totp", "two-step verification", "security"],
    },
    {
      id: "nav-settings-devices",
      title: "Device Sessions",
      category: "Settings",
      description: "View active browser sessions, IP addresses, and revoke unrecognized devices",
      path: `${basePath}/settings?section=devices`,
      icon: Smartphone,
      keywords: ["devices", "device sessions", "active logins", "security sessions", "revoke device", "log out devices"],
    },
    {
      id: "nav-settings-password",
      title: "Change Password",
      category: "Account",
      description: "Update your account login password",
      path: `${basePath}/settings?section=password`,
      icon: Lock,
      keywords: ["password", "change password", "update password", "reset password", "credentials"],
    },
    {
      id: "nav-settings-profile",
      title: "Account Profile",
      category: "Account",
      description: "View and edit your personal details, name, phone, and role",
      path: `${basePath}/settings?section=profile`,
      icon: UserIcon,
      keywords: ["profile", "account profile", "personal details", "phone", "email", "my account"],
    }
  );

  // 9. Help & Guidelines
  items.push(
    {
      id: "nav-help-guidelines",
      title: "Help & Guidelines",
      category: "Help",
      description: "Documentation, system guidelines, workflow walkthroughs, and FAQs",
      path: `${basePath}/help`,
      icon: CircleHelp,
      keywords: ["help", "guidelines", "docs", "documentation", "how to", "guide", "faq"],
    },
    {
      id: "nav-help-feedback",
      title: "Feedback & Reviews",
      category: "Help",
      description: "Send feedback, report an issue, or rate the system",
      path: `${basePath}/settings?section=feedback`,
      icon: MessageSquareText,
      keywords: ["feedback", "reviews", "report issue", "rate", "suggestions"],
    },
    {
      id: "nav-help-videos",
      title: "Tutorial Videos",
      category: "Help",
      description: "Watch step-by-step video tutorials and demonstrations",
      path: `${basePath}/settings?section=videos`,
      icon: Video,
      keywords: ["videos", "tutorials", "video guides", "watch demo", "training"],
    },
    {
      id: "nav-help-expert",
      title: "Talk to an Expert",
      category: "Help",
      description: "Book a consultation or speak with product support",
      path: `${basePath}/settings?section=expert`,
      icon: Headset,
      keywords: ["expert", "talk to expert", "support", "call support", "consultation"],
    }
  );

  return items;
}

export function searchNavigationItems(
  items: NavigationSearchItem[],
  query: string,
  limit = 8
): NavigationSearchItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);

  return items
    .map((item) => {
      let score = 0;
      const titleLower = item.title.toLowerCase();
      const catLower = item.category.toLowerCase();
      const descLower = item.description.toLowerCase();
      const kwLower = item.keywords.join(" ").toLowerCase();

      // Exact title match gets huge score
      if (titleLower === q) score += 100;
      else if (titleLower.startsWith(q)) score += 60;
      else if (titleLower.includes(q)) score += 40;

      // Category match
      if (catLower === q) score += 30;
      else if (catLower.includes(q)) score += 15;

      // Token matching
      for (const token of tokens) {
        if (titleLower.includes(token)) score += 20;
        if (kwLower.includes(token)) score += 15;
        if (descLower.includes(token)) score += 5;
      }

      return { item, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ item }) => item);
}
