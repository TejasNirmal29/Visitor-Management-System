import { api } from "../api";
import type {
  Plan,
  PlanFeatureKey,
  SupportLevel,
} from "@/data/demoSaaS";
import type { CreateOrganizationFormValues } from "@/schema/createOrganizationSchema";

const FEATURE_KEYS = new Set<PlanFeatureKey>([
  "walk_in_check_in",
  "pre_schedule_check_in",
  "email_notifications",
  "audit_logs",
  "role_based_access",
  "mfa_security",
  "smart_reports",
]);

const SUPPORT_LEVELS = new Set<SupportLevel>([
  "48/hrs Support",
  "24/hrs Support",
  "8/5 Dedicated Support",
]);

/** Raw plan row shape returned by GET /api/v1/super-admin/all-plans */
export type ApiPlan = {
  id: string;
  name: string;
  type?: string | null;
  description?: string | null;
  price?: number | string | null;
  display_order?: number | null;
  no_of_users?: number | null;
  no_of_org_admins?: number | null;
  no_of_visitors?: number | null;
  storage_gb?: number | null;
  support?: string | null;
  features?: PlanFeatureKey[] | Record<string, boolean> | null;
  is_active?: boolean | null;
  is_public?: boolean | null;
  created_at?: string;
};

export type GetAllPlansResponse = {
  statusCode: number;
  success: boolean;
  message: string;
  data: ApiPlan[];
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

function normalizeFeatures(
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

/** Map DB / API plan → frontend Plan used by plan selects / form fields */
export function mapApiPlanToFrontend(plan: ApiPlan): Plan {
  return {
    id: plan.id,
    code: plan.type ?? "",
    name: plan.name,
    description: plan.description ?? "",
    monthly_price: Number(plan.price ?? 0),
    display_order: plan.display_order ?? 0,
    no_users: plan.no_of_users ?? null,
    no_org_admins: plan.no_of_org_admins ?? null,
    no_visitors: plan.no_of_visitors ?? null,
    storage_gb: plan.storage_gb ?? null,
    support: normalizeSupport(plan.support),
    features: normalizeFeatures(plan.features),
    is_active: plan.is_active ?? true,
    is_public: plan.is_public ?? true,
  };
}

export const platformApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getAllPlans: builder.query<Plan[], void>({
      query: () => ({
        url: "/api/v1/super-admin/all-plans",
        method: "GET",
      }),
      transformResponse: (response: GetAllPlansResponse) =>
        (response.data ?? []).map(mapApiPlanToFrontend),
      providesTags: ["Plans"],
      extraOptions: {
        skipToast: true,
      },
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
  }),
});

export const {
  useGetAllPlansQuery,
  useCreateOrganizationMutation,
} = platformApi;
