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
  | "basic_visitor_reports"
  | "live_chat"
  | "audit_logs"
  | "role_based_access"
  | "mfa_security"
  | "smart_reports"
  | "vehicle_records";

export const PLAN_FEATURE_OPTIONS: {
  key: PlanFeatureKey;
  label: string;
  group: string;
}[] = [
  { key: "walk_in_check_in", label: "Walk-in Check In", group: "Check-in" },
  { key: "pre_schedule_check_in", label: "Pre-Schedule Check In", group: "Check-in" },
  { key: "email_notifications", label: "Email Notifications", group: "Platform" },
  { key: "vehicle_records", label: "Vehicle Records", group: "Platform" },
  { key: "basic_visitor_reports", label: "Basic Visitor Reports", group: "Analytics" },
  { key: "audit_logs", label: "Audit Logs", group: "Platform" },
  { key: "live_chat", label: "Live Chat", group: "Support" },
  { key: "role_based_access", label: "Role-Based Access", group: "Security" },
  { key: "mfa_security", label: "MFA Security", group: "Security" },
  { key: "smart_reports", label: "Smart Reports", group: "Analytics" },
];

export type Plan = {
  id: string;
  code: string;
  name: string;
  description: string;
  price: number;
  razorpay_plan_id?: string | null;
  inr_mapping_price_mismatch?: boolean;
  currency_prices?: Partial<Record<"INR" | "EUR" | "USD" | "JPY" | "GBP", number | null>>;
  currency_plan_ids?: Partial<Record<"EUR" | "USD" | "JPY" | "GBP", string>>;
  list_price: number | null;
  billing_interval: "month" | "year";
  trial_days: number;
  display_order: number;
  no_users: number | null;
  no_branches: number | null;
  no_org_admins: number | null;
  no_visitors: number | null;
  storage_gb: number | null;
  support: SupportLevel;
  features: PlanFeatureKey[];
  is_active: boolean;
  is_public: boolean;
  connect_to_razorpay?: boolean;
};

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
  plan_name?: string;
  plan_type?: string;
  no_of_branches?: number | null;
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
  limits?: {
    users: number | null;
    branches: number | null;
    org_admins: number | null;
    visitors: number | null;
    storage_gb: number | null;
  };
  admin?: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
  };
};

export type PlatformAdmin = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  birth_date: string;
  is_active: boolean;
  created_at: string;
  last_login: string | null;
  role: "super_admin" | "admin";
};

export type FeedbackType = "idea" | "issue" | "general";
export type FeedbackStatus = "new" | "in_review" | "resolved";

export type PlatformFeedback = {
  id: string;
  feedback_type: FeedbackType;
  rating: number | null;
  subject: string;
  details: string;
  status: FeedbackStatus;
  created_at: string;
  user_id: string | null;
  user_first_name: string | null;
  user_last_name: string | null;
  user_email: string | null;
  user_phone: string | null;
  organization_id: string | null;
  organization_name: string | null;
  organization_slug: string | null;
};

export function getEffectiveLimits(org: Organization, plan?: Plan) {
  if (org.limits) return org.limits;
  if (plan) {
    return {
      users: plan.no_users,
      branches: plan.no_branches,
      org_admins: plan.no_org_admins,
      visitors: plan.no_visitors,
      storage_gb: plan.storage_gb,
    };
  }
  return { users: null, branches: null, org_admins: null, visitors: null, storage_gb: null };
}

export function formatLimit(value: number | null | undefined) {
  return value == null ? "Unlimited" : value.toLocaleString();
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
