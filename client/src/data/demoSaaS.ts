export type SupportLevel =
  | "48/hrs Support"
  | "24/hrs Support"
  | "8/5 Dedicated Support";

export const SUPPORT_OPTIONS: SupportLevel[] = [
  "48/hrs Support",
  "24/hrs Support",
  "8/5 Dedicated Support",
];

export type PlanFeatureKey =
  | "walk_in_check_in"
  | "pre_schedule_check_in"
  | "email_notifications"
  | "audit_logs"
  | "role_based_access"
  | "mfa_security"
  | "smart_reports";

export const PLAN_FEATURE_OPTIONS: {
  key: PlanFeatureKey;
  label: string;
  group: string;
}[] = [
  { key: "walk_in_check_in", label: "Walk-in Check In", group: "Check-in" },
  {
    key: "pre_schedule_check_in",
    label: "Pre-Schedule Check In",
    group: "Check-in",
  },
  {
    key: "email_notifications",
    label: "Email Notifications",
    group: "Platform",
  },
  { key: "audit_logs", label: "Audit Logs", group: "Platform" },
  { key: "role_based_access", label: "Role-Based Access", group: "Security" },
  { key: "mfa_security", label: "MFA Security", group: "Security" },
  { key: "smart_reports", label: "Smart Reports", group: "Analytics" },
];

export type Plan = {
  id: string;
  code: string;
  name: string;
  description: string;
  monthly_price: number;
  display_order: number;
  no_users: number | null;
  no_org_admins: number | null;
  no_visitors: number | null;
  storage_gb: number | null;
  support: SupportLevel;
  features: PlanFeatureKey[];
  is_active: boolean;
  is_public: boolean;
};

/** @deprecated use Plan.code as string — kept for org stats typing */
export type PlanCode = string;

export type Organization = {
  id: string;
  name: string;
  slug: string;
  phone: string;
  contact: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  gstin: string;
  plan_id: string;
  is_active: boolean;
  extra_users: number;
  extra_org_admins: number;
  extra_visitors: number;
  extra_storage_gb: number;
  users_used: number;
  org_admins_used: number;
  visitors_used: number;
  storage_gb_used: number;
  created_at: string;
  admin?: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
  };
};

export const DEMO_PLANS: Plan[] = [
  {
    id: "plan-basic",
    code: "basic",
    name: "Basic",
    description:
      "Essential features to digitize and simplify your visitor management process.",
    monthly_price: 0,
    display_order: 1,
    no_users: 5,
    no_org_admins: 2,
    no_visitors: 1000,
    storage_gb: 10,
    support: "48/hrs Support",
    features: [
      "walk_in_check_in",
      "email_notifications",
      "audit_logs",
      "role_based_access",
      "mfa_security",
    ],
    is_active: true,
    is_public: true,
  },
  {
    id: "plan-business",
    code: "business",
    name: "Business",
    description:
      "Advanced modules for growing organizations that need enhanced security, automation, and operational control.",
    monthly_price: 0,
    display_order: 2,
    no_users: 25,
    no_org_admins: 5,
    no_visitors: 10000,
    storage_gb: 25,
    support: "24/hrs Support",
    features: [
      "walk_in_check_in",
      "pre_schedule_check_in",
      "email_notifications",
      "audit_logs",
      "role_based_access",
      "mfa_security",
    ],
    is_active: true,
    is_public: true,
  },
  {
    id: "plan-enterprise",
    code: "enterprise",
    name: "Enterprise",
    description:
      "A comprehensive, enterprise-grade solution with advanced integrations, analytics, customization, and maximum scalability.",
    monthly_price: 0,
    display_order: 3,
    no_users: null,
    no_org_admins: null,
    no_visitors: null,
    storage_gb: null,
    support: "8/5 Dedicated Support",
    features: [
      "walk_in_check_in",
      "pre_schedule_check_in",
      "email_notifications",
      "audit_logs",
      "role_based_access",
      "mfa_security",
      "smart_reports",
    ],
    is_active: true,
    is_public: true,
  },
];

export const INITIAL_DEMO_ORGS: Organization[] = [
  {
    id: "org-1",
    name: "Racca Infotech",
    slug: "racca",
    phone: "9876543210",
    contact: "Khyati Racca",
    address: "12 Business Park",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    pincode: "411001",
    gstin: "27AABCU9603R1ZM",
    plan_id: "plan-business",
    is_active: true,
    extra_users: 0,
    extra_org_admins: 0,
    extra_visitors: 0,
    extra_storage_gb: 0,
    users_used: 12,
    org_admins_used: 2,
    visitors_used: 3420,
    storage_gb_used: 8.4,
    created_at: "2025-11-02T10:00:00.000Z",
  },
  {
    id: "org-2",
    name: "Nimbus Labs",
    slug: "nimbus",
    phone: "9123456780",
    contact: "Aman Shah",
    address: "88 Tech Hub",
    city: "Bengaluru",
    state: "Karnataka",
    country: "India",
    pincode: "560001",
    gstin: "29AABCT1332L1ZV",
    plan_id: "plan-basic",
    is_active: true,
    extra_users: 2,
    extra_org_admins: 0,
    extra_visitors: 500,
    extra_storage_gb: 5,
    users_used: 5,
    org_admins_used: 1,
    visitors_used: 980,
    storage_gb_used: 11.2,
    created_at: "2026-01-15T08:30:00.000Z",
  },
  {
    id: "org-3",
    name: "Harbor Retail",
    slug: "harbor",
    phone: "9988776655",
    contact: "Neha Iyer",
    address: "4 Marina Road",
    city: "Mumbai",
    state: "Maharashtra",
    country: "India",
    pincode: "400001",
    gstin: "27AAACH7409R1Z5",
    plan_id: "plan-enterprise",
    is_active: false,
    extra_users: 0,
    extra_org_admins: 0,
    extra_visitors: 0,
    extra_storage_gb: 100,
    users_used: 48,
    org_admins_used: 6,
    visitors_used: 21500,
    storage_gb_used: 42,
    created_at: "2025-08-20T12:00:00.000Z",
  },
];

/** Demo org context for the logged-in org_admin (Nimbus Labs on Basic + add-ons). */
export const DEMO_CURRENT_ORG_ID = "org-2";

export function getPlanById(planId: string, plans: Plan[] = DEMO_PLANS) {
  return plans.find((p) => p.id === planId);
}

export function getEffectiveLimits(org: Organization, plan?: Plan) {
  const p = plan ?? getPlanById(org.plan_id);
  return {
    users: p?.no_users == null ? null : p.no_users + org.extra_users,
    org_admins:
      p?.no_org_admins == null
        ? null
        : p.no_org_admins + org.extra_org_admins,
    visitors:
      p?.no_visitors == null ? null : p.no_visitors + org.extra_visitors,
    storage_gb:
      p?.storage_gb == null
        ? org.extra_storage_gb || null
        : p.storage_gb + org.extra_storage_gb,
  };
}

export function formatLimit(value: number | null | undefined) {
  if (value == null) return "Unlimited";
  return value.toLocaleString();
}

export function formatStorage(gb: number | null | undefined) {
  if (gb == null) return "Custom";
  if (gb >= 1024) return `${(gb / 1024).toFixed(gb % 1024 === 0 ? 0 : 1)} TB`;
  return `${gb} GB`;
}

export function usagePercent(used: number, limit: number | null) {
  if (limit == null || limit === 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

export type PlatformAdmin = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  birth_date: string; // ISO date yyyy-mm-dd
  is_active: boolean;
  created_at: string;
  last_login: string | null;
  /** Demo-only — never do this in production */
  password?: string;
};

export const INITIAL_PLATFORM_ADMINS: PlatformAdmin[] = [
  {
    id: "demo-platform-sa",
    first_name: "Platform",
    last_name: "Admin",
    email: "rupeshchincholkar07@gmail.com",
    phone: "9000000001",
    birth_date: "1990-01-15",
    is_active: true,
    created_at: "2025-06-01T10:00:00.000Z",
    last_login: new Date().toISOString(),
    password: "Password123",
  },
  {
    id: "demo-platform-sa-2",
    first_name: "Iravya",
    last_name: "Ops",
    email: "ops@visitmi.demo",
    phone: "9000000003",
    birth_date: "1992-08-20",
    is_active: true,
    created_at: "2025-09-10T10:00:00.000Z",
    last_login: "2026-07-01T08:00:00.000Z",
    password: "Password123",
  },
];

export const DEMO_USERS = {
  platform_super_admin: {
    id: "demo-platform-sa",
    first_name: "Platform",
    last_name: "Admin",
    email: "rupeshchincholkar07@gmail.com",
    phone: "9000000001",
    role: "super_admin" as const,
    last_login: new Date().toISOString(),
  },
  org_admin: {
    id: "demo-org-admin",
    first_name: "Aman",
    last_name: "Shah",
    email: "admin@nimbus.demo",
    phone: "9000000002",
    role: "admin" as const,
    last_login: new Date().toISOString(),
    company: "Nimbus Labs",
  },
};

export const DEMO_STORAGE_KEY = "vms_demo_user";
export const DEMO_ORGS_STORAGE_KEY = "vms_demo_orgs";
export const DEMO_PLANS_STORAGE_KEY = "vms_demo_plans";
export const DEMO_ADMINS_STORAGE_KEY = "vms_demo_platform_admins";
export const DEMO_UPGRADE_REQUESTS_STORAGE_KEY = "vms_demo_upgrade_requests";

export type UpgradeRequestStatus = "pending" | "resolved" | "dismissed";

export type UpgradeRequest = {
  id: string;
  org_id: string;
  org_name: string;
  plan_id: string;
  plan_name: string;
  message: string;
  status: UpgradeRequestStatus;
  created_at: string;
  resolved_at: string | null;
};

export const INITIAL_UPGRADE_REQUESTS: UpgradeRequest[] = [];

/** Resolve org by public URL slug (works outside DemoSaaSProvider). */
export function resolveOrgBySlug(slug: string | undefined): Organization | undefined {
  if (!slug?.trim()) return undefined;
  const key = slug.trim().toLowerCase();
  try {
    const raw = sessionStorage.getItem(DEMO_ORGS_STORAGE_KEY);
    const list = raw
      ? (JSON.parse(raw) as Organization[])
      : INITIAL_DEMO_ORGS;
    return list.find((o) => o.slug.toLowerCase() === key && o.is_active);
  } catch {
    return INITIAL_DEMO_ORGS.find(
      (o) => o.slug.toLowerCase() === key && o.is_active,
    );
  }
}

/**
 * Until the API has org_admin, backend super_admin accounts are org operators.
 * Platform SaaS dashboard is entered only via frontend demo login.
 */
export function mapBackendUserForFrontend<T extends { role: string }>(
  user: T,
): T {
  if (user.role === "super_admin") {
    return { ...user, role: "admin" };
  }
  return user;
}

export function slugifyPlanCode(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
