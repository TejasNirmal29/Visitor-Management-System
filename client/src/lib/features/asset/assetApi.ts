import { api } from "../api";

export interface AssetPayload {
  asset_type: "laptop" | "tablet" | "other" | string;
  serial_no: string;
  make?: string;
  model?: string;
  color?: string;
  notes?: string;
}

export interface EmployeeAsset {
  id: string;
  asset_type: string;
  serial_no: string;
  make: string | null;
  model: string | null;
  color: string | null;
  notes: string | null;
  status?: "assigned" | "returned" | string;
  returned_at?: string | null;
  return_notes?: string | null;
  created_at: string;
  employee_user_id: string;
  employee_name: string;
  employee_email: string;
  phone: string;
  department_name: string | null;
}

export interface VisitorAssetLaptop {
  make?: string | null;
  model?: string | null;
  serial_no?: string | null;
}

export interface VisitorAssetVehicle {
  vehicle_no?: string | null;
}

export interface VisitorAssetDocument {
  id_document_type?: string | null;
  id_document_name?: string | null;
  id_document_number?: string | null;
  id_document_url?: string | null;
}

export interface VisitorAssetLatestAppointment {
  appointment_id?: string;
  check_in?: string | null;
  check_out?: string | null;
  date_time?: string | null;
  is_approve?: boolean;
  is_rejected?: boolean;
}

export interface VisitorAsset {
  visitor_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  company: string | null;
  total_visits: number;
  latest_visit_date: string | null;
  latest_appointment?: VisitorAssetLatestAppointment | null;
  laptops?: VisitorAssetLaptop[];
  vehicles?: VisitorAssetVehicle[];
  documents?: VisitorAssetDocument[];

  // Optional legacy fields for backward compatibility
  appointment_id?: string;
  asset_type?: string;
  make?: string | null;
  model?: string | null;
  serial_no?: string | null;
  is_laptop?: boolean;
  is_vehicle?: boolean;
  vehicle_no?: string | null;
  id_document_type?: string | null;
  id_document_name?: string | null;
  id_document_number?: string | null;
  id_document_url?: string | null;
  date_time?: string | null;
  check_in?: string | null;
  check_out?: string | null;
  is_preschedule?: boolean;
  is_approve?: boolean;
  is_rejected?: boolean;
}

export interface AssetListResponse<T> {
  data: {
    data: T[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  };
}

export interface AssetSearchParams {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
  branch_id?: string | null;
}

export interface ExportEmployeeAssetsPayload {
  format?: "xlsx" | "csv";
  search?: string;
  from_date?: string;
  to_date?: string;
}

export interface ExportVisitorAssetsPayload {
  format?: "xlsx" | "csv";
  search?: string;
  from_date?: string;
  to_date?: string;
}

export const assetApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getEmployeeAssets: builder.query<AssetListResponse<EmployeeAsset>, AssetSearchParams>({
      query: ({ search = "", status, page = 1, limit = 50, branch_id }) => ({
        url: "/api/v1/admin/assets/employees",
        params: {
          search,
          page,
          limit,
          ...(status ? { status } : {}),
          ...(branch_id ? { branch_id } : {}),
        },
      }),
      providesTags: ["Employees"],
      extraOptions: { skipToast: true },
    }),
    getEmployeeAssetsForUser: builder.query<{ data: EmployeeAsset[] }, string>({
      query: (userId) => `/api/v1/admin/assets/employees/${userId}`,
      providesTags: ["Employees"],
      extraOptions: { skipToast: true },
    }),
    getVisitorAssets: builder.query<AssetListResponse<VisitorAsset>, AssetSearchParams>({
      query: ({ search = "", page = 1, limit = 50, branch_id }) => ({
        url: "/api/v1/admin/assets/visitors",
        params: { search, page, limit, ...(branch_id ? { branch_id } : {}) },
      }),
      providesTags: ["Appointments"],
      extraOptions: { skipToast: true },
    }),
    addEmployeeAsset: builder.mutation<{ data: EmployeeAsset }, { userId: string; asset: AssetPayload }>({
      query: ({ userId, asset }) => ({
        url: `/api/v1/admin/assets/employees/${userId}`,
        method: "POST",
        body: asset,
      }),
      invalidatesTags: ["Employees"],
      extraOptions: { skipToast: true },
    }),
    updateEmployeeAsset: builder.mutation<
      { data: EmployeeAsset },
      { assetId: string; asset: AssetPayload & { employee_user_id?: string } }
    >({
      query: ({ assetId, asset }) => ({
        url: `/api/v1/admin/assets/employees/${assetId}`,
        method: "PUT",
        body: asset,
      }),
      invalidatesTags: ["Employees"],
      extraOptions: { skipToast: true },
    }),
    returnEmployeeAsset: builder.mutation<
      { data: EmployeeAsset },
      { assetId: string; status?: "returned" | "assigned"; return_notes?: string }
    >({
      query: ({ assetId, status = "returned", return_notes }) => ({
        url: `/api/v1/admin/assets/employees/${assetId}/return`,
        method: "PATCH",
        body: { status, return_notes },
      }),
      invalidatesTags: ["Employees"],
      extraOptions: { skipToast: true },
    }),
    deleteEmployeeAsset: builder.mutation<unknown, string>({
      query: (id) => ({
        url: `/api/v1/admin/assets/employees/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Employees"],
    }),
    archiveEmployeeAsset: builder.mutation<unknown, string>({
      query: (id) => ({
        url: `/api/v1/admin/assets/employees/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Employees"],
    }),
    exportEmployeeAssets: builder.mutation<Blob, ExportEmployeeAssetsPayload>({
      query: ({ format = "xlsx", search = "", from_date, to_date }) => ({
        url: "/api/v1/admin/assets/employees/export",
        method: "GET",
        params: {
          format,
          search,
          ...(from_date ? { from_date } : {}),
          ...(to_date ? { to_date } : {}),
        },
        responseHandler: async (response) => response.blob(),
      }),
      extraOptions: { skipToast: true },
    }),
    exportVisitorAssets: builder.mutation<Blob, ExportVisitorAssetsPayload>({
      query: ({ format = "xlsx", search = "", from_date, to_date }) => ({
        url: "/api/v1/admin/assets/visitors/export",
        method: "GET",
        params: {
          format,
          search,
          ...(from_date ? { from_date } : {}),
          ...(to_date ? { to_date } : {}),
        },
        responseHandler: async (response) => response.blob(),
      }),
      extraOptions: { skipToast: true },
    }),
  }),
});

export const {
  useGetEmployeeAssetsQuery,
  useLazyGetEmployeeAssetsQuery,
  useGetEmployeeAssetsForUserQuery,
  useGetVisitorAssetsQuery,
  useAddEmployeeAssetMutation,
  useUpdateEmployeeAssetMutation,
  useReturnEmployeeAssetMutation,
  useDeleteEmployeeAssetMutation,
  useArchiveEmployeeAssetMutation,
  useExportEmployeeAssetsMutation,
  useExportVisitorAssetsMutation,
} = assetApi;
