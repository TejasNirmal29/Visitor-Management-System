import { api } from "../api";
import type { Department } from "../visitor-check-in/visitorApi";

// ─────────────────────────────────────
// TYPES
// ─────────────────────────────────────

export interface AddDepartmentPayload {
  name: string;
}
export interface VehiclePayload {
  vehicle_type: string;
  vehicle_number: string;
  make?: string;
  model?: string;
  color?: string;
  notes?: string;
}
export interface OrganizationAdminPayload {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  birth_date?: string | null;
  department?: string | null;
  position?: string | null;
  company?: string | null;
  branch_ids?: string[];
  branch_assignments?: { branch_id: string; access_role?: "branch_admin" | "staff"; gate_ids: string[] }[];
  gate_ids?: string[];
}
export interface VehicleListResponse<T> {
  data: {
    data: T[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  };
}
export interface VehicleSearchParams { search?: string; page?: number; limit?: number; branch_id?: string | null }
export interface ExportEmployeeVehiclesPayload {
  format?: "xlsx" | "csv";
  search?: string;
  from_date?: string;
  to_date?: string;
}
export interface ExportVisitorVehiclesPayload {
  format?: "xlsx" | "csv";
  search?: string;
  from_date?: string;
  to_date?: string;
}
export interface SearchEmployeePayload {
  search: string;
  slug: string | null;
}

export interface Employee {
  id: string;
  user_id: string;
  position: string;
  department: string;
  birth_date: "" | undefined;
  email: string;
  phone: string;
  last_login: string | null;
  full_name: string;
  department_name: string;
  branch_names?: string[];
  branch_assignments?: { branch_id: string; branch_name: string; access_role: "branch_admin" | "staff"; gate_ids: string[] }[];
  created_at: string;
  company?: string;
  role?: string;
  is_active?: boolean;
}

export interface EmployeePagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface EmployeesData {
  data: Employee[];
  pagination: EmployeePagination;
}

export interface DeleteDepartmentResponse {
  statusCode: number;
  data: Department;
  message: string;
  success: boolean;
}

export interface GetAllEmployeesResponse {
  statusCode: number;
  data: EmployeesData;
  message: string;
  success: boolean;
}

export interface GetAllEmployeesParams {
  page?: number;
  limit?: number;
  search?: string;
  department?: string;
  role?: string;
  branch?: string;
}

export interface ImportEmployeeResponse {
  statusCode: number;
  data: {
    total: number;
    importedCount: number;
    failedCount: number;

    imported: {
      user: Employee;
      employee: Employee;
    }[];

    failed: {
      email: string | null;
      reason: string;
      rowNumber?: number;
      row?: Record<string, unknown>;
    }[];
  };

  message: string;
  success: boolean;
}


export interface SearchEmployee {
  employee_id: string;
  // user_id: string;

  first_name: string;
  last_name: string;

  email: string;
  phone?: string;

  position: string;

  department_id: string | null;
  department_name: string | null;
  branch_names?: string[];
}

export interface SearchEmployeeResponse {
  statusCode: number;
  data: SearchEmployee[];
  message: string;
  success: boolean;
}

// ─────────────────────────────────────
// API
// ─────────────────────────────────────

export const employeeApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getAllEmployees: builder.query<
      GetAllEmployeesResponse,
      GetAllEmployeesParams
    >({
      query: ({ page = 1, limit = 10, search, department, role, branch }) => ({
        url: "/api/v1/admin/employees",
        method: "GET",
        params: {
          page,
          limit,
          ...(search?.trim() && {
            search,
          }),
          ...(department && {
            department,
          }),
          ...(role && {
            role,
          }),
          ...(branch && {
            branch,
          }),
        },
      }),
      extraOptions: {
        skipToast: true,
      },

      providesTags: ["Employees"],
    }),

    addEmployee: builder.mutation<
      { data: { user_: { id: string }; emp: unknown } },
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/api/v1/admin/add",
        method: "POST",
        body,
      }),

      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),

    addOrganizationAdmin: builder.mutation<{ data: Employee }, OrganizationAdminPayload>({
      query: (body) => ({ url: "/api/v1/admin/organization-admins", method: "POST", body }),
      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),
    updateOrganizationAdmin: builder.mutation<{ data: Employee }, { id: string; body: OrganizationAdminPayload }>({
      query: ({ id, body }) => ({ url: `/api/v1/admin/organization-admins/${id}`, method: "PUT", body }),
      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),
    deleteOrganizationAdmin: builder.mutation<{ data: Employee }, string>({
      query: (id) => ({ url: `/api/v1/admin/organization-admins/${id}`, method: "DELETE" }),
      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),
    setOrganizationAdminStatus: builder.mutation<{ data: Employee }, { id: string; is_active: boolean }>({
      query: ({ id, is_active }) => ({
        url: `/api/v1/admin/organization-admins/${id}/status`,
        method: "PATCH",
        body: { is_active },
      }),
      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),
    makeMainAdmin: builder.mutation<{ data: unknown; message?: string }, string>({
      query: (id) => ({
        url: `/api/v1/admin/organization-admins/${id}/make-main-admin`,
        method: "PATCH",
      }),
      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),

    updateEmployee: builder.mutation<
      { data: unknown },
      Record<string, unknown> & { employee_id: string }
    >({
      query: ({ employee_id, ...body }) => ({
        url: `/api/v1/admin/update-employee/${employee_id}`,
        method: "PUT",
        body,
      }),

      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),

    addDepartment: builder.mutation<Department, AddDepartmentPayload>({
      query: (body) => ({
        url: "/api/v1/admin/add-departmemt",
        method: "POST",
        body,
      }),

      invalidatesTags: ["Department"],
    }),

    deleteDepartment: builder.mutation<DeleteDepartmentResponse, string>({
      query: (id) => ({
        url: `/api/v1/admin/delete-dept/${id}`,
        method: "DELETE",
      }),

      invalidatesTags: ["Department", "Employees"],
    }),

    deleteEmployee: builder.mutation({
      query: (id) => ({
        url: `/api/v1/admin/delete-emp/${id}`,
        method: "DELETE",
      }),

      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),

    importEmployees: builder.mutation<ImportEmployeeResponse, FormData>({
      query: (formData) => ({
        url: "/api/v1/admin/add-employees",
        method: "POST",
        body: formData,
      }),

      invalidatesTags: ["Employees", "Organizations"],
    }),


    searchEmployees: builder.query<
      SearchEmployeeResponse,
      SearchEmployeePayload
    >({
      query: ({search = "", slug}) => ({
        url: "/api/v1/admin/employee",
        method: "GET",
        params: {
          search,
          slug
        },
      }),

      extraOptions: {
        skipToast: true,
      },

      providesTags: ["Employees"],
    }),


    getGoogleCalendarStatus: builder.query({
      query: ({ email, slug }) => ({
        url: `/api/v1/employee/google-calendar-status?email=${encodeURIComponent(email)}&slug=${encodeURIComponent(slug)}`,
        method: "GET",
      }),
      extraOptions: {
        skipToast: true,
      },
    }),
    getEmployeeVehicles: builder.query<VehicleListResponse<EmployeeVehicle>, VehicleSearchParams>({
      query: ({ search = "", page = 1, limit = 50, branch_id }) => ({
        url: "/api/v1/admin/vehicles/employees",
        params: { search, page, limit, ...(branch_id ? { branch_id } : {}) },
      }),
      providesTags: ["Employees"],
      extraOptions: { skipToast: true },
    }),
    getEmployeeVehiclesForUser: builder.query<{ data: EmployeeVehicle[] }, string>({
      query: (userId) => `/api/v1/admin/vehicles/employees/${userId}`,
      providesTags: ["Employees"],
      extraOptions: { skipToast: true },
    }),
    getVisitorVehicles: builder.query<VehicleListResponse<VisitorVehicle>, VehicleSearchParams>({
      query: ({ search = "", page = 1, limit = 50, branch_id }) => ({
        url: "/api/v1/admin/vehicles/visitors",
        params: { search, page, limit, ...(branch_id ? { branch_id } : {}) },
      }),
      providesTags: ["Appointments"],
      extraOptions: { skipToast: true },
    }),
    addEmployeeVehicle: builder.mutation<{ data: EmployeeVehicle }, { userId: string; vehicle: VehiclePayload }>({
      query: ({ userId, vehicle }) => ({ url: `/api/v1/admin/vehicles/employees/${userId}`, method: "POST", body: vehicle }),
      invalidatesTags: ["Employees", "Organizations"],
      extraOptions: { skipToast: true },
    }),
    archiveEmployeeVehicle: builder.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/admin/vehicles/employees/${id}`, method: "DELETE" }),
      invalidatesTags: ["Employees", "Organizations"],
    }),
    exportEmployeeVehicles: builder.mutation<Blob, ExportEmployeeVehiclesPayload>({
      query: ({ format = "xlsx", search = "", from_date, to_date }) => ({
        url: "/api/v1/admin/vehicles/employees/export",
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
    exportVisitorVehicles: builder.mutation<Blob, ExportVisitorVehiclesPayload>({
      query: ({ format = "xlsx", search = "", from_date, to_date }) => ({
        url: "/api/v1/admin/vehicles/visitors/export",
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

export interface EmployeeVehicle {
  id: string;
  vehicle_type: string;
  vehicle_number: string;
  make: string | null;
  model: string | null;
  color: string | null;
  notes: string | null;
  created_at: string;
  employee_user_id: string;
  employee_name: string;
  employee_email: string;
  phone: string;
  department_name: string | null;
}

export interface VisitorVehicle {
  appointment_id: string;
  vehicle_number: string;
  date_time: string | null;
  check_in: string | null;
  check_out: string | null;
  is_preschedule: boolean;
  is_approve: boolean;
  is_rejected: boolean;
  company: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
}

export const {
  useGetAllEmployeesQuery,
  useAddEmployeeMutation,
  useAddOrganizationAdminMutation,
  useUpdateOrganizationAdminMutation,
  useDeleteOrganizationAdminMutation,
  useSetOrganizationAdminStatusMutation,
  useMakeMainAdminMutation,
  useUpdateEmployeeMutation,
  useAddDepartmentMutation,
  useDeleteDepartmentMutation,
  useDeleteEmployeeMutation,
  useImportEmployeesMutation,
  useSearchEmployeesQuery,
  useGetGoogleCalendarStatusQuery,
  useGetEmployeeVehiclesQuery,
  useLazyGetEmployeeVehiclesQuery,
  useGetEmployeeVehiclesForUserQuery,
  useGetVisitorVehiclesQuery,
  useAddEmployeeVehicleMutation,
  useArchiveEmployeeVehicleMutation,
  useExportEmployeeVehiclesMutation,
  useExportVisitorVehiclesMutation
} = employeeApi;
