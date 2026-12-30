import { api } from "../api";
import type {
  Plan,
  PlanFeatureKey,
  PlatformAdmin,
  PlatformFeedback,
  SupportLevel,
} from "@/data/saasModels";
import type { CreateOrganizationFormValues, EditOrganizationFormValues, OrgSelfSettingsFormValues } from "@/schema/createOrganizationSchema";
import type { PlanFormParsed } from "@/schema/planSchema";
import type { Organization } from "@/data/saasModels";

const FEATURE_KEYS = new Set<PlanFeatureKey>([
  "walk_in_check_in",
  "pre_schedule_check_in",
  "email_notifications",
  "basic_visitor_reports",
  "live_chat",
  "audit_logs",
  "role_based_access",
  "mfa_security",
  "smart_reports",
  "vehicle_records",
]);

const SUPPORT_LEVELS = new Set<SupportLevel>([
  "48/hrs Support",
  "24/hrs Support",
  "8/5 Dedicated Support",
]);

/** Raw plan row shape returned by plan APIs */
export type ApiPlan = {
  id: string;
  name: string;
  type?: string | null;
  description?: string | null;
  price?: number | string | null;
  razorpay_plan_id?: string | null;
  inr_razorpay_plan_id?: string | null;
  inr_mapping_price_mismatch?: boolean;
  currency_prices?: Partial<Record<"INR" | "EUR" | "USD" | "JPY" | "GBP", number | string | null>>;
  currency_plan_ids?: Partial<Record<"EUR" | "USD" | "JPY" | "GBP", string>>;
  list_price?: number | string | null;
  billing_interval?: "month" | "year" | null;
  trial_days?: number | null;
  display_order?: number | null;
  no_of_users?: number | null;
  no_of_branches?: number | null;
  no_of_admins?: number | null;
  no_of_visitors?: number | null;
  storage_gb?: number | null;
  support?: string | null;
  features?: PlanFeatureKey[] | Record<string, boolean> | null;
  is_active?: boolean | null;
  is_public?: boolean | null;
  connect_to_razorpay?: boolean | null;
  created_at?: string;
};

export type PlansPagination = {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
};

export type GetPlansPaginatedResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    data: ApiPlan[];
    pagination: PlansPagination;
  };
};

export type GetPlansPaginatedResult = {
  plans: Plan[];
  pagination: PlansPagination;
};

export type GetPlansQueryParams = {
  page?: number;
  limit?: number;
  search?: string;
  is_active?: boolean | null;
};

export type GetPlanResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: ApiPlan;
};

export type CreatePlanBody = {
  name: string;
  type: string;
  no_users: number | null;
  no_visitors: number | null;
  storage: number | null;
  price: number;
  currency_prices: Partial<Record<"EUR" | "USD" | "JPY" | "GBP", number | null>>;
  list_price?: number | null;
  billing_interval: "month" | "year";
  trial_days: number;
  features: Record<string, boolean>;
  no_of_admins?: number | null;
  no_of_branches?: number | null;
  description?: string;
  support?: string;
  is_public?: boolean;
  connect_to_razorpay?: boolean;
};

export type UpdatePlanBody = Partial<{
  name: string;
  type: string;
  no_users: number | null;
  no_visitors: number | null;
  storage: number | null;
  price: number;
  currency_prices?: Partial<Record<"EUR" | "USD" | "JPY" | "GBP", number | null>>;
  list_price: number | null;
  billing_interval: "month" | "year";
  trial_days: number;
  features: Record<string, boolean>;
  no_of_admins: number | null;
  no_of_branches: number | null;
  description: string;
  support: string;
  razorpay_plan_id: string;
  is_active: boolean;
  is_public?: boolean;
  connect_to_razorpay?: boolean;
  subscription_ends_on?: string | null;
}>;

export type UpdatePlanPayload = {
  id: string;
  body: UpdatePlanBody;
};

export type EnterpriseQuoteRequest = {
  id: string;
  organization_name: string;
  contact_name: string;
  contact_email: string;
  phone: string;
  requested_users: number;
  requested_admins: number;
  expected_visitors_per_month: number;
  requested_storage_gb: number;
  billing_interval: "month" | "year";
  requirements: string | null;
  status: "new" | "contacted" | "quoted" | "converted" | "closed";
  created_at: string;
};

export type EnterpriseQuoteRequestsResult = {
  requests: EnterpriseQuoteRequest[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
};

export type EnterpriseOfferStatus = "draft" | "quoted" | "converted" | "closed" | "cancelled";
export type EnterpriseOfferListItem = {
  id: string;
  organization_id: string;
  organization_name: string;
  plan_id: string;
  plan_name: string;
  plan_price: number | string;
  billing_interval: "month" | "year";
  status: EnterpriseOfferStatus;
  created_at: string;
  updated_at: string;
};
export type EnterpriseOffersResult = {
  offers: EnterpriseOfferListItem[];
  pagination: PlansPagination;
};
export type EnterpriseOfferDetail = {
  id: string;
  organization_id: string;
  organization_name: string;
  plan_id: string;
  status: EnterpriseOfferStatus;
  created_at: string;
  updated_at: string;
  plan: ApiPlan;
};

export type ApiOrganizationUsageBucket = {
  used: number;
  limit: number | null;
  percentage: number;
};

export interface ComplianceDocumentSlot {
  id: string;
  name: string;
  description?: string;
  is_mandatory: boolean;
}

export type CheckInFormConfig = {
  require_id_document?: boolean;
  require_id_document_upload?: boolean;
  require_visitor_photo?: boolean;
  require_company?: boolean;
  require_laptop?: boolean;
  require_vehicle?: boolean;
  require_email?: boolean;
  require_phone?: boolean;
  require_host?: boolean;
  require_purpose?: boolean;
  require_disclaimer?: boolean;
  disclaimer_text?: string;
  require_compliance_documents?: boolean;
  compliance_documents?: ComplianceDocumentSlot[];
  custom_id_types?: string[];
  enabled_default_id_types?: ("aadhaar" | "pan" | "driving_license" | "passport")[];
  require_visitor_category?: boolean;
  enabled_default_categories?: string[];
  custom_visitor_categories?: string[];
  default_visitor_category?: string;
};

/** Full org detail from GET /get-org/:id */
export type ApiOrganization = {
  id: string;
  name: string;
  slug: string;
  org_admin_id?: string | null;
  checkin_form_config?: CheckInFormConfig | null;
  phone: string;
  email: string;
  gstin?: string | null;
  address?: string | null;
  city: string;
  state: string;
  country: string;
  pincode?: string | null;
  plan_id: string;
  plan_name?: string | null;
  plan_type?: string | null;
  plan_is_public?: boolean;
  enterprise_upgrade_offer_created?: boolean;
  enterprise_upgrade_offer_reused?: boolean;
  is_active: boolean;
  subscription_ends_on?: string | null;
  subscription_status?: string | null;
  trial_days?: number | null;
  plan_razorpay_plan_id?: string | null;
  subscription_current_end?: string | null;
  subscription_cancel_at_cycle_end?: boolean;
  subscription_quantity?: number | null;
  plan_price?: number | string | null;
  billing_interval?: "month" | "year" | null;
  created_at?: string;
  updated_at?: string;
  contact_person?: string | null;
  storage_used?: number | string | null;
  no_of_users?: number | null;
  no_of_branches?: number | null;
  no_of_admins?: number | null;
  no_of_visitors?: number | null;
  storage_gb?: number | null;
  features?: PlanFeatureKey[] | Record<string, boolean> | null;
  support?: string | null;
  total_users?: number | null;
  total_branches?: number | null;
  total_admins?: number | null;
  total_visitors?: number | null;
  links?: string[];
  primary_admin?: {
    id: string;
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
    phone?: string | null;
    //
  } | null;
  usage?: {
    users: ApiOrganizationUsageBucket;
    branches: ApiOrganizationUsageBucket;
    admins: ApiOrganizationUsageBucket;
    visitors: ApiOrganizationUsageBucket;
    storage: ApiOrganizationUsageBucket;
  };
};

export type ApiOrganizationBilling = {
  subscription: null | {
    id: string;
    status: string;
    cancel_at_cycle_end: boolean;
    start_at?: number | null;
    current_start?: number | null;
    current_end?: number | null;
    charge_at?: number | null;
    activated_at?: number | null;
    quantity: number;
    plan_name: string;
    plan_price: number;
    base_price?: number;
    taxable_amount?: number;
    tax_rate_bps?: number;
    tax_amount?: number;
    gross_amount?: number;
    tax_jurisdiction?: string;
    currency: "INR" | "EUR" | "USD" | "JPY" | "GBP";
    billing_interval: "month" | "year";
    created_at: number;
    customer: { name: string; email: string | null; phone: string | null };
  };
  payment_method: null | {
    method: string | null;
    status: string | null;
    card: null | {
      last4?: string | null;
      network?: string | null;
      type?: string | null;
      issuer?: string | null;
      name?: string | null;
      expiry_month?: string | number | null;
      expiry_year?: string | number | null;
    };
    upi_vpa?: string | null;
    bank?: string | null;
    wallet?: string | null;
  };
  latest_payment: null | {
    id: string;
    status: string | null;
    currency: string;
    amount: number | null;
    amount_refunded: number | null;
    refund_status: string | null;
    created_at: number;
    details_available?: boolean;
  };
  scheduled_plan_change: null | {
    id: string;
    plan_name: string;
    plan_price: number;
    taxable_amount?: number;
    tax_rate_bps?: number;
    tax_amount?: number;
    gross_amount?: number;
    billing_interval: "month" | "year";
    effective_at: number;
    can_cancel: boolean;
    requires_basic_reauthorization?: boolean;
    requires_current_plan_reauthorization?: boolean;
    source_plan_name?: string;
  };
  enterprise_upgrade_offer?: null | {
    id: string;
    status: "offered" | "pending";
    plan_id: string;
    plan_name: string;
    plan_price: number;
    billing_interval: "month" | "year";
    effective_at: number;
    currency: "INR" | "EUR" | "USD" | "JPY" | "GBP";
    users: number | null;
    admins: number | null;
    visitors: number | null;
    storage_gb: number | null;
    features?: PlanFeatureKey[] | Record<string, boolean> | null;
  };
  cancelled_scheduled_plan_change_requires_basic_reauthorization?: boolean;
  cancelled_scheduled_plan_change_requires_current_plan_reauthorization?: boolean;
  transactions: Array<{
    id: string;
    invoice_number: string;
    status: string;
    currency: string;
    amount: number;
    amount_paid: number;
    issued_at: number;
    paid_at: number | null;
    payment_id: string | null;
    short_url: string | null;
    description: string | null;
    taxable_amount?: number;
    tax_rate_bps?: number;
    tax_amount?: number;
    tax_jurisdiction?: string;
    tax_collected?: boolean;
  }>;
  razorpay_key_id?: string;
};

export type GetOrganizationResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: ApiOrganization;
};

export type UpdateOrganizationResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: ApiOrganization;
};

export type UpdateOrganizationBody = Partial<
  Omit<EditOrganizationFormValues, "slug">
> & {
  is_active?: boolean;
  is_public?: boolean;
  force_plan_override?: boolean;
};

export type UpdateOrganizationPayload = {
  id: string;
  body: UpdateOrganizationBody;
};

export type AddOrgAdminBody = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  organization_id: string;
  password?: string;
};

export type DelteOrgAdminBody = {
  id: string;
};

export type AddOrgAdminResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    role: string;
    organization_id: string;
  };
};

export type DeleteOrgAdminResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    role: string;
    organization_id: string;
  };

}

/** Raw organization row from GET /all-orgs */
export type ApiOrganizationRow = {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  country: string;
  is_active: boolean;
  created_at: string;
  storage_used: number | string;
  plan_id: string;
  plan_name?: string | null;
  plan_type?: string | null;
  no_of_users?: number | null;
  no_of_branches?: number | null;
  no_of_visitors?: number | null;
  no_of_admins?: number | null;
  storage_gb?: number | null;
  total_visitors?: number | null;
  total_admins?: number | null;
  total_users?: number | null;
  total_branches?: number | null;
};

export type OrganizationsPagination = {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
};

export type GetOrganizationsPaginatedResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    organizations: ApiOrganizationRow[];
    pagination: OrganizationsPagination;
  };
};

export type GetOrganizationsQueryParams = {
  page?: number;
  limit?: number;
  search?: string;
  is_active?: boolean | null;
  plan_type?: string | null;
};

export type GetOrganizationsPaginatedResult = {
  organizations: Organization[];
  pagination: OrganizationsPagination;
};

export type PlatformOverview = {
  total_organizations: number;
  active_organizations: number;
  suspended_organizations: number;
  plans_in_use: number;
  near_limit_organizations: Array<{
    id: string;
    name: string;
    users_used: number;
    user_limit: number;
    usage_percentage: number;
  }>;
};

export type CreateOrganizationResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    organization: {
      id: string;
      name: string;
      slug?: string;
      [key: string]: unknown;
    };
    org_admin: {
      id: string;
      first_name: string;
      last_name: string;
      email: string;
      phone: string;
      role: string;
      organization_id?: string;
    };
  };
};

export function normalizeFeatures(
  features: ApiPlan["features"],
): PlanFeatureKey[] {
  if (Array.isArray(features)) {
    return features.filter((key): key is PlanFeatureKey =>
      FEATURE_KEYS.has(key as PlanFeatureKey),
    );
  }

  if (features && typeof features === "object") {
    return Object.entries(features)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => key)
      .filter((key): key is PlanFeatureKey =>
        FEATURE_KEYS.has(key as PlanFeatureKey),
      );
  }

  return [];
}

function normalizeSupport(support: string | null | undefined): SupportLevel {
  if (support && SUPPORT_LEVELS.has(support as SupportLevel)) {
    return support as SupportLevel;
  }
  return "48/hrs Support";
}

export function featuresToApiObject(
  features: PlanFeatureKey[],
): Record<string, boolean> {
  return Object.fromEntries(
    [...FEATURE_KEYS].map((key) => [key, features.includes(key)]),
  );
}

export function formToCreatePlanBody(parsed: PlanFormParsed): CreatePlanBody {
  return {
    name: parsed.name,
    type: parsed.type,
    no_users: parsed.no_users,
    no_of_branches: parsed.no_branches,
    no_visitors: parsed.no_visitors,
    storage: parsed.storage_gb,
    price: parsed.price,
    currency_prices: parsed.currency_prices,
    list_price: parsed.list_price,
    billing_interval: parsed.billing_interval,
    trial_days: parsed.trial_days,
    features: featuresToApiObject(parsed.features),
    no_of_admins: parsed.no_org_admins,
    description: parsed.description ?? "",
    support: parsed.support,
    is_public: parsed.is_public,
    connect_to_razorpay: parsed.connect_to_razorpay,
  };
}

export function formToUpdatePlanBody(parsed: PlanFormParsed): UpdatePlanBody {
  return {
    name: parsed.name,
    type: parsed.type,
    no_users: parsed.no_users,
    no_of_branches: parsed.no_branches,
    no_visitors: parsed.no_visitors,
    storage: parsed.storage_gb,
    price: parsed.price,
    currency_prices: parsed.currency_prices,
    list_price: parsed.list_price,
    billing_interval: parsed.billing_interval,
    trial_days: parsed.trial_days,
    features: featuresToApiObject(parsed.features),
    no_of_admins: parsed.no_org_admins,
    description: parsed.description ?? "",
    support: parsed.support,
    is_public: parsed.is_public,
    connect_to_razorpay: parsed.connect_to_razorpay,
    ...(parsed.razorpay_plan_id ? { razorpay_plan_id: parsed.razorpay_plan_id } : {}),
  };
}

/** Map DB / API plan → frontend Plan used by plan selects / form fields */
export function mapApiPlanToFrontend(plan: ApiPlan): Plan {
  return {
    id: plan.id,
    code: plan.type ?? "",
    name: plan.name,
    description: plan.description ?? "",
    price: Number(plan.price ?? 0),
    razorpay_plan_id: plan.inr_razorpay_plan_id ?? plan.razorpay_plan_id ?? null,
    inr_mapping_price_mismatch: Boolean(plan.inr_mapping_price_mismatch),
    currency_prices: Object.fromEntries(
      Object.entries(plan.currency_prices ?? {}).map(([currency, amount]) => [currency, amount == null ? null : Number(amount)]),
    ),
    currency_plan_ids: plan.currency_plan_ids ?? {},
    list_price: plan.list_price == null ? null : Number(plan.list_price),
    billing_interval: plan.billing_interval === "year" ? "year" : "month",
    trial_days: Number(plan.trial_days ?? 0),
    display_order: plan.display_order ?? 0,
    no_users: plan.no_of_users ?? null,
    no_branches: plan.no_of_branches ?? null,
    no_org_admins: plan.no_of_admins ?? null,
    no_visitors: plan.no_of_visitors ?? null,
    storage_gb: plan.storage_gb ?? null,
    support: normalizeSupport(plan.support),
    features: normalizeFeatures(plan.features),
    is_active: plan.is_active ?? true,
    is_public: plan.is_public ?? true,
    connect_to_razorpay: Boolean(plan.razorpay_plan_id),
  };
}

function buildPlansQueryParams({
  page = 1,
  limit = 10,
  search = "",
  is_active = null,
}: GetPlansQueryParams) {
  const params: Record<string, string | number> = {
    page: Math.max(1, page),
    limit,
  };

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    params.search = trimmedSearch;
  }

  if (is_active !== null && is_active !== undefined) {
    params.is_active = is_active ? "true" : "false";
  }

  return params;
}

function parsePlansPaginatedResponse(
  response: GetPlansPaginatedResponse,
): GetPlansPaginatedResult {
  const payload = response?.data;
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  const pagination = Array.isArray(payload)
    ? {
        page: 1,
        limit: rows.length || 10,
        total: rows.length,
        total_pages: 1,
      }
    : {
        page: payload?.pagination?.page ?? 1,
        limit: payload?.pagination?.limit ?? 10,
        total: payload?.pagination?.total ?? rows.length,
        total_pages: Math.max(1, payload?.pagination?.total_pages ?? 1),
      };

  return {
    plans: rows.map(mapApiPlanToFrontend),
    pagination,
  };
}

function buildOrganizationsQueryParams({
  page = 1,
  limit = 10,
  search = "",
  is_active = null,
  plan_type = null,
}: GetOrganizationsQueryParams) {
  const params: Record<string, string | number> = {
    page: Math.max(1, page),
    limit,
  };

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    params.search = trimmedSearch;
  }

  if (is_active !== null && is_active !== undefined) {
    params.is_active = is_active ? "true" : "false";
  }

  if (plan_type) {
    params.plan_type = plan_type;
  }

  return params;
}

/** Map API organization list row → frontend Organization for the table */
export function mapApiOrganizationToFrontend(
  row: ApiOrganizationRow,
): Organization {
  const rawStorage = Number(row.storage_used ?? 0);
  // Storage is tracked in discrete bytes (bigint). Convert bytes to GB with 2 decimal precision.
  const storageGbUsed =
    rawStorage > 0 ? Math.round((rawStorage / (1024 * 1024 * 1024)) * 100) / 100 : 0;

  return {
    id: row.id,
    name: row.name,
    slug: row.slug ?? "",
    phone: row.phone ?? "",
    contact: row.email ?? "",
    address: "",
    city: row.city ?? "",
    state: row.state ?? "",
    country: row.country ?? "",
    pincode: "",
    gstin: "",
    plan_id: row.plan_id,
    plan_name: row.plan_name || "",
    plan_type: row.plan_type ?? "",
    no_of_branches: row.no_of_branches ?? null,
    is_active: row.is_active ?? true,
    extra_users: 0,
    extra_org_admins: 0,
    extra_visitors: 0,
    extra_storage_gb: 0,
    limits: {
      users: row.no_of_users ?? null,
      branches: row.no_of_branches ?? null,
      org_admins: row.no_of_admins ?? null,
      visitors: row.no_of_visitors ?? null,
      storage_gb: row.storage_gb ?? null,
    },
    users_used: Number(row.total_users ?? 0),
    org_admins_used: Number(row.total_admins ?? 0),
    visitors_used: Number(row.total_visitors ?? 0),
    storage_gb_used: storageGbUsed,
    created_at: row.created_at,
  };
}

function parseOrganizationsPaginatedResponse(
  response: GetOrganizationsPaginatedResponse,
): GetOrganizationsPaginatedResult {
  const payload = response?.data;
  const rows = Array.isArray(payload?.organizations)
    ? payload.organizations
    : [];

  return {
    organizations: rows.map(mapApiOrganizationToFrontend),
    pagination: {
      page: payload?.pagination?.page ?? 1,
      limit: payload?.pagination?.limit ?? 10,
      total: payload?.pagination?.total ?? rows.length,
      total_pages: Math.max(1, payload?.pagination?.total_pages ?? 1),
    },
  };
}

/** Raw super admin row from GET /all-super-admins */
export type ApiSuperAdmin = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | number | null;
  birth_date?: string | null;
  profile_image?: string | null;
  is_active?: boolean | null;
  is_verified?: boolean | null;
  created_at: string;
  last_login?: string | null;
  role?: string | null;
};

export type GetSuperAdminsQueryParams = {
  page?: number;
  limit?: number;
  search?: string;
  is_active?: boolean | null;
};

export type GetSuperAdminsPaginatedResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    super_admins: ApiSuperAdmin[];
    pagination: OrganizationsPagination;
  };
};

export type GetSuperAdminsPaginatedResult = {
  admins: PlatformAdmin[];
  pagination: OrganizationsPagination;
};

export type UpdateAdminBody = {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  organization_id?: string;
  birth_date?: string | null;
  is_active?: boolean;
};

export type UpdateAdminPayload = {
  id: string;
  body: UpdateAdminBody;
};

export type UpdateAdminResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: ApiSuperAdmin;
};

function buildSuperAdminsQueryParams({
  page = 1,
  limit = 10,
  search = "",
  is_active = null,
}: GetSuperAdminsQueryParams) {
  const params: Record<string, string | number> = {
    page: Math.max(1, page),
    limit,
  };

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    params.search = trimmedSearch;
  }

  if (is_active !== null && is_active !== undefined) {
    params.is_active = is_active ? "true" : "false";
  }

  return params;
}

function formatBirthDate(value: string | null | undefined): string {
  if (!value) return "";
  // API may return full ISO timestamp
  return value.slice(0, 10);
}

export function mapApiSuperAdminToFrontend(row: ApiSuperAdmin): PlatformAdmin {
  return {
    id: row.id,
    first_name: row.first_name,
    last_name: row.last_name,
    email: row.email,
    phone: row.phone != null ? String(row.phone) : "",
    birth_date: formatBirthDate(row.birth_date),
    is_active: row.is_active ?? true,
    created_at: row.created_at,
    last_login: row.last_login ?? null,
    role: row.role === "admin" ? "admin" : "super_admin",
  };
}

function parseSuperAdminsPaginatedResponse(
  response: GetSuperAdminsPaginatedResponse,
): GetSuperAdminsPaginatedResult {
  const payload = response?.data;
  const rows = Array.isArray(payload?.super_admins)
    ? payload.super_admins
    : [];

  return {
    admins: rows.map(mapApiSuperAdminToFrontend),
    pagination: {
      page: payload?.pagination?.page ?? 1,
      limit: payload?.pagination?.limit ?? 10,
      total: payload?.pagination?.total ?? rows.length,
      total_pages: Math.max(1, payload?.pagination?.total_pages ?? 1),
    },
  };
}

export type GetFeedbackPaginatedQueryParams = {
  page?: number;
  limit?: number;
  search?: string;
  feedback_type?: string | null;
  status?: string | null;
  rating?: number | null;
  organization_id?: string | null;
};

export type GetFeedbackPaginatedResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    feedback: PlatformFeedback[];
    pagination: OrganizationsPagination;
  };
};

export type GetFeedbackPaginatedResult = {
  feedback: PlatformFeedback[];
  pagination: OrganizationsPagination;
};

export const platformApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getPlatformOverview: builder.query<PlatformOverview, void>({
      query: () => ({
        url: "/api/v1/super-admin/overview",
        method: "GET",
      }),
      transformResponse: (response: { data: PlatformOverview }) => response.data,
      providesTags: ["Organizations", "Plans"],
      extraOptions: { skipToast: true },
    }),
    getAllPlans: builder.query<Plan[], { is_active?: boolean } | void>({
      query: (params) => ({
        url: "/api/v1/super-admin/all-plans",
        method: "GET",
        params: buildPlansQueryParams({
          page: 1,
          limit: 500,
          is_active: params?.is_active ?? null,
        }),
      }),
      transformResponse: (response: GetPlansPaginatedResponse) =>
        parsePlansPaginatedResponse(response).plans,
      providesTags: ["Plans"],
      extraOptions: {
        skipToast: true,
      },
    }),

    getPlansPaginated: builder.query<GetPlansPaginatedResult, GetPlansQueryParams>({
      query: (args) => ({
        url: "/api/v1/super-admin/all-plans",
        method: "GET",
        params: buildPlansQueryParams(args),
      }),
      transformResponse: (response: GetPlansPaginatedResponse) =>
        parsePlansPaginatedResponse(response),
      providesTags: ["Plans"],
      extraOptions: {
        skipToast: true,
      },
    }),

    getPlanById: builder.query<Plan, string>({
      query: (id) => ({
        url: `/api/v1/super-admin/get-plan/${id}`,
        method: "GET",
      }),
      transformResponse: (response: GetPlanResponse) =>
        mapApiPlanToFrontend(response.data),
      providesTags: (_result, _error, id) => [{ type: "Plans", id }],
      extraOptions: {
        skipToast: true,
      },
    }),

    createPlan: builder.mutation<ApiPlan, CreatePlanBody>({
      query: (body) => ({
        url: "/api/v1/super-admin/add-plan",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Plans"],
    }),

    updatePlan: builder.mutation<ApiPlan, UpdatePlanPayload>({
      query: ({ id, body }) => ({
        url: `/api/v1/super-admin/update-plan/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Plans", id },
        "Plans",
      ],
    }),

    getEnterpriseQuotes: builder.query<
      EnterpriseQuoteRequestsResult,
      { page?: number; limit?: number; search?: string }
    >({
      query: ({ page = 1, limit = 10, search = "" }) => ({
        url: "/api/v1/super-admin/enterprise-quotes",
        params: { page, limit, ...(search.trim() ? { search: search.trim() } : {}) },
      }),
      transformResponse: (response: { data: EnterpriseQuoteRequestsResult }) => response.data,
      providesTags: ["Plans"],
      extraOptions: { skipToast: true },
    }),

    updateEnterpriseQuoteStatus: builder.mutation<Pick<EnterpriseQuoteRequest, "id" | "status">, { id: string; status: EnterpriseQuoteRequest["status"] }>({
      query: ({ id, status }) => ({ url: `/api/v1/super-admin/enterprise-quotes/${id}`, method: "PATCH", body: { status } }),
      transformResponse: (response: { data: Pick<EnterpriseQuoteRequest, "id" | "status"> }) => response.data,
      invalidatesTags: ["Plans"],
    }),

    getEnterpriseOffers: builder.query<EnterpriseOffersResult, { page?: number; limit?: number; search?: string }>({
      query: ({ page = 1, limit = 10, search = "" }) => ({
        url: "/api/v1/super-admin/enterprise-offers",
        params: { page, limit, ...(search.trim() ? { search: search.trim() } : {}) },
      }),
      transformResponse: (response: { data: EnterpriseOffersResult }) => response.data,
      providesTags: ["Plans", "Organizations"],
      extraOptions: { skipToast: true },
    }),

    getEnterpriseOffer: builder.query<EnterpriseOfferDetail, string>({
      query: (id) => ({ url: `/api/v1/super-admin/enterprise-offers/${id}` }),
      transformResponse: (response: { data: EnterpriseOfferDetail }) => response.data,
      providesTags: (_result, _error, id) => [{ type: "Plans", id }],
      extraOptions: { skipToast: true },
    }),

    createEnterpriseOffer: builder.mutation<EnterpriseOfferDetail, CreatePlanBody & { organization_id: string }>({
      query: (body) => ({ url: "/api/v1/super-admin/enterprise-offers", method: "POST", body }),
      transformResponse: (response: { data: EnterpriseOfferDetail }) => response.data,
      invalidatesTags: ["Plans", "Organizations"],
    }),

    editEnterpriseOffer: builder.mutation<EnterpriseOfferDetail, { id: string; body: UpdatePlanBody }>({
      query: ({ id, body }) => ({ url: `/api/v1/super-admin/enterprise-offers/${id}`, method: "PUT", body }),
      transformResponse: (response: { data: EnterpriseOfferDetail }) => response.data,
      invalidatesTags: (_result, _error, { id }) => [{ type: "Plans", id }, "Plans", "Organizations"],
    }),

    updateEnterpriseOfferStatus: builder.mutation<Pick<EnterpriseOfferDetail, "id" | "status">, { id: string; status: Exclude<EnterpriseOfferStatus, "converted"> }>({
      query: ({ id, status }) => ({ url: `/api/v1/super-admin/enterprise-offers/${id}/status`, method: "PATCH", body: { status } }),
      transformResponse: (response: { data: Pick<EnterpriseOfferDetail, "id" | "status"> }) => response.data,
      invalidatesTags: ["Plans", "Organizations"],
    }),

    createOrganization: builder.mutation<
      CreateOrganizationResponse,
      CreateOrganizationFormValues
    >({
      query: (body) => ({
        url: "/api/v1/super-admin/add-org",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Organizations", "Plans"],
    }),

    getOrganizationById: builder.query<ApiOrganization, string>({
      query: (id) => ({
        url: `/api/v1/super-admin/get-org/${id}`,
        method: "GET",
      }),
      transformResponse: (response: GetOrganizationResponse) => response.data,
      providesTags: (_result, _error, id) => [{ type: "Organizations", id }],
      extraOptions: {
        skipToast: true,
      },
    }),

    getMyOrganization: builder.query<ApiOrganization, void>({
      query: () => ({ url: "/api/v1/admin/my-organization", method: "GET" }),
      transformResponse: (response: GetOrganizationResponse) => response.data,
      providesTags: (result) => result ? [{ type: "Organizations", id: result.id }] : [],
      extraOptions: { skipToast: true },
    }),

    getMyOrganizationBilling: builder.query<ApiOrganizationBilling, void>({
      query: () => ({ url: "/api/v1/admin/my-organization/billing", method: "GET" }),
      transformResponse: (response: { data: ApiOrganizationBilling }) => response.data,
      providesTags: ["Organizations"],
      extraOptions: { skipToast: true },
    }),

    updateMyOrganization: builder.mutation<UpdateOrganizationResponse, Omit<OrgSelfSettingsFormValues, "slug">>({
      query: (body) => ({ url: "/api/v1/admin/my-organization", method: "PUT", body }),
      invalidatesTags: (result) => [
        "Organizations",
        ...(result?.data?.id ? [{ type: "Organizations" as const, id: result.data.id }] : []),
      ],
      extraOptions: { skipToast: true },
    }),

    updateMyOrganizationCheckInConfig: builder.mutation<UpdateOrganizationResponse, Partial<CheckInFormConfig>>({
      query: (body) => ({ url: "/api/v1/admin/my-organization/checkin-config", method: "PATCH", body }),
      invalidatesTags: (result) => [
        "Organizations",
        ...(result?.data?.id ? [{ type: "Organizations" as const, id: result.data.id }] : []),
      ],
      extraOptions: { skipToast: true },
    }),

    cancelMyOrganizationSubscription: builder.mutation<
      { status: string; cancel_at_cycle_end: boolean; current_end?: number | null; already_scheduled?: boolean },
      void
    >({
      query: () => ({ url: "/api/v1/admin/my-organization/subscription/cancel", method: "POST" }),
      invalidatesTags: ["Organizations"],
    }),

    cancelMyOrganizationScheduledPlanChange: builder.mutation<
      { cancelled: boolean; already_cancelled?: boolean; already_activated?: boolean; provider_state_uncertain?: boolean; plan_name: string; current_plan_name?: string; requires_basic_reauthorization?: boolean; requires_current_plan_reauthorization?: boolean; effective_at?: number },
      void
    >({
      query: () => ({ url: "/api/v1/admin/my-organization/subscription/upgrade/cancel-scheduled", method: "POST" }),
      invalidatesTags: ["Organizations"],
    }),

    startMyOrganizationSubscription: builder.mutation<{
      start_id: string; subscription_id: string; key_id: string;
      plan_name: string; price: number; currency: string; billing_interval: "month" | "year";
      taxable_amount: number; tax_rate_bps: number; tax_amount: number; gross_amount: number;
      trial_days: number; prefill: { name: string; email: string; contact: string };
    }, { plan_id?: string; currency?: string }>({
      query: (body) => ({ url: "/api/v1/admin/my-organization/subscription/start", method: "POST", body }),
      transformResponse: (response: { data: {
        start_id: string; subscription_id: string; key_id: string;
        plan_name: string; price: number; currency: string; billing_interval: "month" | "year";
        taxable_amount: number; tax_rate_bps: number; tax_amount: number; gross_amount: number;
        trial_days: number; prefill: { name: string; email: string; contact: string };
      } }) => response.data,
    }),

    verifyMyOrganizationSubscriptionStart: builder.mutation<
      { completed: boolean },
      { start_id: string; razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }
    >({
      query: (body) => ({ url: "/api/v1/admin/my-organization/subscription/start/verify", method: "POST", body }),
      invalidatesTags: ["Organizations"],
    }),

    startMyOrganizationSubscriptionRenewal: builder.mutation<
      | { completed: true; already_authorized: true; restored_scheduled_plan_change?: boolean; renewal_id: string; plan_name: string }
      | {
          completed?: false;
          renewal_id: string; subscription_id: string; key_id: string; plan_name: string;
          organization_name: string; currency: string; price: number;
          taxable_amount: number; tax_rate_bps: number; tax_amount: number; gross_amount: number;
          quantity: number; start_at: number; prefill: { name: string; email: string; contact: string };
        },
      { restore_scheduled_plan_change_id?: string } | void
    >({
      query: (body) => ({ url: "/api/v1/admin/my-organization/subscription/renew", method: "POST", body: body ?? {} }),
      invalidatesTags: ["Organizations"],
      transformResponse: (response: { data: {
        completed: true; already_authorized: true; restored_scheduled_plan_change?: boolean; renewal_id: string; plan_name: string;
      } | {
        completed?: false;
        renewal_id: string; subscription_id: string; key_id: string; plan_name: string;
        organization_name: string; currency: string; price: number;
        taxable_amount: number; tax_rate_bps: number; tax_amount: number; gross_amount: number;
        quantity: number; start_at: number; prefill: { name: string; email: string; contact: string };
      } }) => response.data,
    }),

    verifyMyOrganizationSubscriptionRenewal: builder.mutation<
      { completed: boolean; scheduled?: boolean; applied_now?: boolean; restored_scheduled_plan_change?: boolean; plan_name?: string; current_plan_name?: string; effective_at?: number; proration_amount?: number },
      { renewal_id: string; razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }
    >({
      query: (body) => ({ url: "/api/v1/admin/my-organization/subscription/renew/verify", method: "POST", body }),
      // Subscription upgrades can be confirmed by the reconciliation call if
      // Razorpay's immediate verification response is temporarily stale. Let
      // the page show the final result instead of a premature global error toast.
      extraOptions: { skipToast: true },
      transformResponse: (response: { data: { completed: boolean; scheduled?: boolean; applied_now?: boolean; plan_name?: string; effective_at?: number; proration_amount?: number } }) => response.data,
      invalidatesTags: ["Organizations"],
    }),

    startMyOrganizationPlanUpgrade: builder.mutation<
      | {
          reconciled: true; renewal_id: string; subscription_id: string; plan_name: string;
          mode: "now" | "renewal"; proration_amount: number; start_at: number;
          scheduled: boolean; applied_now: boolean;
        }
      | {
          reconciled?: false;
          renewal_id: string | null; subscription_id: string | null; order_id: string | null; key_id: string;
          plan_name: string; plan_price: number; currency: string; billing_interval: "month" | "year";
          mode: "now" | "renewal"; proration_amount: number; start_at: number;
          taxable_amount?: number; tax_rate_bps?: number; tax_amount?: number; gross_amount?: number;
          in_place?: boolean; scheduled?: boolean; applied_now?: boolean;
          replacement_required?: boolean; replacement_reason?: string;
          prefill: { name: string; email: string; contact: string };
        },
      { plan_id: string; mode: "now" | "renewal"; allow_replacement?: boolean }
    >({
      query: (body) => ({ url: "/api/v1/admin/my-organization/subscription/upgrade", method: "POST", body }),
      transformResponse: (response: { data: {
        reconciled: true; renewal_id: string; subscription_id: string; plan_name: string;
        mode: "now" | "renewal"; proration_amount: number; start_at: number;
        scheduled: boolean; applied_now: boolean;
      } | {
        reconciled?: false;
        renewal_id: string | null; subscription_id: string | null; order_id: string | null; key_id: string;
        plan_name: string; plan_price: number; currency: string; billing_interval: "month" | "year";
        mode: "now" | "renewal"; proration_amount: number; start_at: number;
        taxable_amount?: number; tax_rate_bps?: number; tax_amount?: number; gross_amount?: number;
        in_place?: boolean; scheduled?: boolean; applied_now?: boolean;
        replacement_required?: boolean; replacement_reason?: string;
        prefill: { name: string; email: string; contact: string };
      } }) => response.data,
    }),

    verifyMyOrganizationPlanUpgradePayment: builder.mutation<{
      completed: boolean; subscription_id?: string; key_id?: string; plan_name?: string;
      plan_price?: number; prorated_amount?: number; effective_at?: number;
      prefill?: { name: string; email: string; contact: string };
    }, { renewal_id: string; razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }>({
      query: (body) => ({ url: "/api/v1/admin/my-organization/subscription/upgrade/payment/verify", method: "POST", body }),
      transformResponse: (response: { data: {
        completed: boolean; subscription_id?: string; key_id?: string; plan_name?: string;
        plan_price?: number; prorated_amount?: number; effective_at?: number;
        prefill?: { name: string; email: string; contact: string };
      } }) => response.data,
      invalidatesTags: ["Organizations"],
    }),

    abortMyOrganizationPlanUpgrade: builder.mutation<{ cancelled: boolean }, { renewal_id: string }>({
      query: (body) => ({ url: "/api/v1/admin/my-organization/subscription/upgrade/abort", method: "POST", body }),
      invalidatesTags: ["Organizations"],
    }),

    reconcileMyOrganizationPlanUpgrade: builder.mutation<
      { completed: boolean; scheduled?: boolean; applied_now?: boolean; plan_name?: string; effective_at?: number; proration_amount?: number },
      { renewal_id: string }
    >({
      query: (body) => ({ url: "/api/v1/admin/my-organization/subscription/upgrade/reconcile", method: "POST", body }),
      transformResponse: (response: { data: { completed: boolean; scheduled?: boolean; applied_now?: boolean; plan_name?: string; effective_at?: number; proration_amount?: number } }) => response.data,
      invalidatesTags: ["Organizations"],
    }),

    updateMyOrganizationPaymentMethod: builder.mutation<
      { success: boolean },
      { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }
    >({
      query: (body) => ({ url: "/api/v1/admin/my-organization/billing/payment-method/verify", method: "POST", body }),
      invalidatesTags: ["Organizations"],
    }),

    updateOrganization: builder.mutation<
      UpdateOrganizationResponse,
      UpdateOrganizationPayload
    >({
      query: ({ id, body }) => ({
        url: `/api/v1/super-admin/update-org/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Organizations", id },
        "Organizations",
      ],
    }),

    getOrganizationsPaginated: builder.query<
      GetOrganizationsPaginatedResult,
      GetOrganizationsQueryParams
    >({
      query: (args) => ({
        url: "/api/v1/super-admin/all-orgs",
        method: "GET",
        params: buildOrganizationsQueryParams(args),
      }),
      transformResponse: (response: GetOrganizationsPaginatedResponse) =>
        parseOrganizationsPaginatedResponse(response),
      providesTags: ["Organizations"],
      extraOptions: {
        skipToast: true,
      },
    }),

    getSuperAdminsPaginated: builder.query<
      GetSuperAdminsPaginatedResult,
      GetSuperAdminsQueryParams
    >({
      query: (args) => ({
        url: "/api/v1/super-admin/all-super-admins",
        method: "GET",
        params: buildSuperAdminsQueryParams(args),
      }),
      transformResponse: (response: GetSuperAdminsPaginatedResponse) =>
        parseSuperAdminsPaginatedResponse(response),
      providesTags: ["PlatformAdmins"],
      extraOptions: {
        skipToast: true,
      },
    }),

    getSuperAdminById: builder.query<PlatformAdmin, string>({
      query: (id) => ({
        url: `/api/v1/super-admin/get-super-admin/${id}`,
        method: "GET",
      }),
      transformResponse: (response: { data: ApiSuperAdmin }) =>
        mapApiSuperAdminToFrontend(response.data),
      providesTags: (_result, _error, id) => [{ type: "PlatformAdmins", id }],
      extraOptions: {
        skipToast: true,
      },
    }),

    updateAdmin: builder.mutation<
      UpdateAdminResponse,
      UpdateAdminPayload
    >({
      query: ({ id, body }) => ({
        url: `/api/v1/super-admin/update-admin/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "PlatformAdmins", id },
        "PlatformAdmins",
        "Employees",
      ],
      extraOptions: { skipToast: true },
    }),

    addOrgAdmin: builder.mutation<AddOrgAdminResponse, AddOrgAdminBody>({
      query: (body) => ({
        url: "/api/v1/super-admin/add-orgadmin",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Organizations", "Employees"],
    }),

    deleteOrgAdmin: builder.mutation<
      DeleteOrgAdminResponse,
      string
    >({
      query: (id) => ({
        url: `/api/v1/super-admin/delete-admin/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["PlatformAdmins", "Organizations"],
    }),

    getFeedbackPaginated: builder.query<
      GetFeedbackPaginatedResult,
      GetFeedbackPaginatedQueryParams
    >({
      query: (args) => {
        const params: Record<string, string | number> = {
          page: Math.max(1, args.page ?? 1),
          limit: args.limit ?? 10,
        };
        if (args.search?.trim()) params.search = args.search.trim();
        if (args.feedback_type && args.feedback_type !== "all") params.feedback_type = args.feedback_type;
        if (args.status && args.status !== "all") params.status = args.status;
        if (args.rating != null && !isNaN(args.rating)) params.rating = args.rating;
        if (args.organization_id && args.organization_id !== "all") params.organization_id = args.organization_id;
        return {
          url: "/api/v1/super-admin/all-feedback",
          method: "GET",
          params,
        };
      },
      transformResponse: (response: GetFeedbackPaginatedResponse): GetFeedbackPaginatedResult => {
        const payload = response?.data;
        const rows = Array.isArray(payload?.feedback) ? payload.feedback : [];
        return {
          feedback: rows,
          pagination: {
            page: payload?.pagination?.page ?? 1,
            limit: payload?.pagination?.limit ?? 10,
            total: payload?.pagination?.total ?? rows.length,
            total_pages: Math.max(1, payload?.pagination?.total_pages ?? 1),
          },
        };
      },
      providesTags: ["Feedback"],
      extraOptions: {
        skipToast: true,
      },
    }),

    updateFeedbackStatus: builder.mutation<
      { id: string; status: string },
      { id: string; status: "new" | "in_review" | "resolved" }
    >({
      query: ({ id, status }) => ({
        url: `/api/v1/super-admin/feedback/${id}/status`,
        method: "PATCH",
        body: { status },
      }),
      invalidatesTags: ["Feedback"],
    }),
  }),
});

export const {
  useGetPlatformOverviewQuery,
  useGetAllPlansQuery,
  useGetPlansPaginatedQuery,
  useGetPlanByIdQuery,
  useCreatePlanMutation,
  useUpdatePlanMutation,
  useGetEnterpriseQuotesQuery,
  useUpdateEnterpriseQuoteStatusMutation,
  useGetEnterpriseOffersQuery,
  useGetEnterpriseOfferQuery,
  useCreateEnterpriseOfferMutation,
  useEditEnterpriseOfferMutation,
  useUpdateEnterpriseOfferStatusMutation,
  useCreateOrganizationMutation,
  useGetOrganizationByIdQuery,
  useGetMyOrganizationQuery,
  useGetMyOrganizationBillingQuery,
  useUpdateOrganizationMutation,
  useUpdateMyOrganizationMutation,
  useUpdateMyOrganizationCheckInConfigMutation,
  useCancelMyOrganizationSubscriptionMutation,
  useCancelMyOrganizationScheduledPlanChangeMutation,
  useStartMyOrganizationSubscriptionMutation,
  useVerifyMyOrganizationSubscriptionStartMutation,
  useStartMyOrganizationSubscriptionRenewalMutation,
  useVerifyMyOrganizationSubscriptionRenewalMutation,
  useStartMyOrganizationPlanUpgradeMutation,
  useVerifyMyOrganizationPlanUpgradePaymentMutation,
  useAbortMyOrganizationPlanUpgradeMutation,
  useReconcileMyOrganizationPlanUpgradeMutation,
  useUpdateMyOrganizationPaymentMethodMutation,
  useGetOrganizationsPaginatedQuery,
  useGetSuperAdminsPaginatedQuery,
  useGetSuperAdminByIdQuery,
  useUpdateAdminMutation,
  useAddOrgAdminMutation,
  useDeleteOrgAdminMutation,
  useGetFeedbackPaginatedQuery,
  useUpdateFeedbackStatusMutation,
} = platformApi;
