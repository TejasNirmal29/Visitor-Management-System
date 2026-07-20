import { api } from "../api";
import type {
  Plan,
  PlanFeatureKey,
  SupportLevel,
} from "@/data/demoSaaS";
import type { CreateOrganizationFormValues, EditOrganizationFormValues } from "@/schema/createOrganizationSchema";
import type { PlanFormParsed } from "@/schema/planSchema";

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

/** Raw plan row shape returned by plan APIs */
export type ApiPlan = {
  id: string;
  name: string;
  type?: string | null;
  description?: string | null;
  price?: number | string | null;
  display_order?: number | null;
  no_of_users?: number | null;
  no_of_org_admins?: number | null;
  no_of_admins?: number | null;
  no_of_admin?: number | null;
  no_of_visitors?: number | null;
  storage_gb?: number | null;
  support?: string | null;
  features?: PlanFeatureKey[] | Record<string, boolean> | null;
  is_active?: boolean | null;
  is_public?: boolean | null;
  assigned_org_count?: number | null;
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
  no_users: number;
  no_visitors: number;
  storage: number;
  price?: number;
  features: Record<string, boolean>;
  no_of_admin?: number | null;
  descriptions?: string;
  hrs_support?: string;
};

export type UpdatePlanBody = Partial<{
  name: string;
  type: string;
  no_users: number | null;
  no_visitors: number | null;
  storage: number | null;
  price: number;
  features: Record<string, boolean>;
  no_of_admins: number | null;
  description: string;
  support: string;
  is_active: boolean;
}>;

export type UpdatePlanPayload = {
  id: string;
  body: UpdatePlanBody;
};

export type ApiOrganization = {
  id: string;
  name: string;
  slug: string;
  phone: string;
  email: string;
  gstin?: string | null;
  address?: string | null;
  city: string;
  state: string;
  country: string;
  pincode: string;
  plan_id: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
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
};

export type UpdateOrganizationPayload = {
  id: string;
  body: UpdateOrganizationBody;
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
    no_users: parsed.no_users ?? 1,
    no_visitors: parsed.no_visitors ?? 1,
    storage: parsed.storage_gb ?? 1,
    price: parsed.monthly_price,
    features: featuresToApiObject(parsed.features),
    no_of_admin: parsed.no_org_admins,
    descriptions: parsed.description ?? "",
    hrs_support: parsed.support,
  };
}

export function formToUpdatePlanBody(parsed: PlanFormParsed): UpdatePlanBody {
  return {
    name: parsed.name,
    type: parsed.type,
    no_users: parsed.no_users,
    no_visitors: parsed.no_visitors,
    storage: parsed.storage_gb,
    price: parsed.monthly_price,
    features: featuresToApiObject(parsed.features),
    no_of_admins: parsed.no_org_admins,
    description: parsed.description ?? "",
    support: parsed.support,
  };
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
    no_org_admins:
      plan.no_of_org_admins ?? plan.no_of_admins ?? plan.no_of_admin ?? null,
    no_visitors: plan.no_of_visitors ?? null,
    storage_gb: plan.storage_gb ?? null,
    support: normalizeSupport(plan.support),
    features: normalizeFeatures(plan.features),
    is_active: plan.is_active ?? true,
    is_public: plan.is_public ?? true,
    // assigned_org_count: plan.assigned_org_count ?? 0,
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

export const platformApi = api.injectEndpoints({
  endpoints: (builder) => ({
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
  }),
});

export const {
  useGetAllPlansQuery,
  useGetPlansPaginatedQuery,
  useGetPlanByIdQuery,
  useCreatePlanMutation,
  useUpdatePlanMutation,
  useCreateOrganizationMutation,
  useGetOrganizationByIdQuery,
  useUpdateOrganizationMutation,
} = platformApi;
