import { api } from "../api";
import type { Department } from "../visitor-check-in/visitorApi";

// ─────────────────────────────────────
// TYPES
// ─────────────────────────────────────

export interface AddDepartmentPayload {
  name: string;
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
  phone: string;

  position: string;

  department_id: string | null;
  department_name: string | null;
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
      query: ({ page = 1, limit = 10, search, department, role }) => ({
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
        },
      }),
      extraOptions: {
        skipToast: true,
      },

      providesTags: ["Employees"],
    }),

    addEmployee: builder.mutation({
      query: (body) => ({
        url: "/api/v1/admin/add",
        method: "POST",
        body,
      }),

      invalidatesTags: ["Employees"],
    }),

    updateEmployee: builder.mutation({
      query: ({ employee_id, ...body }) => ({
        url: `/api/v1/admin/update-employee/${employee_id}`,
        method: "PUT",
        body,
      }),

      invalidatesTags: ["Employees"],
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

      invalidatesTags: ["Employees"],
    }),

    importEmployees: builder.mutation<ImportEmployeeResponse, FormData>({
      query: (formData) => ({
        url: "/api/v1/admin/add-employees",
        method: "POST",
        body: formData,
      }),

      invalidatesTags: ["Employees"],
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
      query: (email) => ({
        url: `/api/v1/employee/google-calendar-status?email=${email}`,
        method: "GET",
      }),
      extraOptions: {
        skipToast: true,
      },
    }),
  }),
});

export const {
  useGetAllEmployeesQuery,
  useAddEmployeeMutation,
  useUpdateEmployeeMutation,
  useAddDepartmentMutation,
  useDeleteDepartmentMutation,
  useDeleteEmployeeMutation,
  useImportEmployeesMutation,
  useSearchEmployeesQuery,
  useGetGoogleCalendarStatusQuery
} = employeeApi;
