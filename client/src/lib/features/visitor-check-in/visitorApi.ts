import { api } from "../api";
import type { SendOtpResponse } from "../auth/authApi";

export interface Department {
  id: string;
  name: string;
}

export interface Employee {
  id: string;
  user_id: string;
  department: string;
  position: string;

  first_name: string;
  last_name: string;
  email: string;
}

export interface CheckInPayload {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;

  position?: string;
  company: string;

  is_laptop?: boolean;
  make?: string;
  model?: string;
  serial_no?: string;

  is_vehicle?: boolean;
  vehicle_no?: string;

  employee_id: string;
  other_person_name?: string;
  other_department?: string;
  other_person_phone?: string;
  other_person_email?: string;
}

export interface PreScheduleVisitor {
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  position?: string;
  company: string;
}

export interface PreSchedulePayload {
  slug: string | null;
  employee_email: string | "";
  date_time: string;
  visitors: PreScheduleVisitor[];
  other_host?: {
    name: string;
    department: string;
    phone: string;
    email: string;
  };
  otp_email: string;
  otp: string;
  /** Logged-in admin user object, or empty for public employee self-serve */
  login_user:
    | string
    | {
        id: string;
        first_name: string;
        last_name: string;
        email: string;
        phone: string;
        organization_id?: string | null;
      };
}

export type PortalPreSchedulePayload = Omit<PreSchedulePayload, "login_user">;

export type VisitorCheckInArgs = {
  slug: string | null;
  formData: FormData;
};

type SendOtpPayload = {
  employee_email: string;
};

type VerifyOtpPayload = {
  email: string;
  otp: string;
};

// type VisitorPayload = {
//   first_name: string;
//   last_name: string;
//   email: string;
//   phone: string;
//   company?: string;
//   position?: string;
// };

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
}

export interface PreScheduleResult {
  invitation_delivery?: {
    channel: "google_calendar" | "email";
    total: number;
    sent: number;
    failed: number;
  };
}

export type CheckSlugOrganization = {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
};

export type CheckSlugResult = {
  exists: boolean;
  organization: CheckSlugOrganization | null;
};

type SendOtpPayloadVisitor = {
  email: string;
};

interface VerifyOtpResponse {
  otpVerified: boolean;
  google_calendar_connected: boolean;
}

export const visitorApi = api.injectEndpoints({
  endpoints: (builder) => ({
    checkSlug: builder.query<CheckSlugResult, string>({
      query: (slug) => ({
        url: `/api/v1/appointments/check-slug/${encodeURIComponent(slug)}`,
        method: "GET",
      }),
      transformResponse: (response: ApiResponse<CheckSlugResult>) =>
        response.data ?? { exists: false, organization: null },
      extraOptions: {
        skipToast: true,
      },
    }),

    // GET DEPARTMENTS
    getDepartments: builder.query<Department[], void>({
      query: () => ({
        url: "/api/v1/visitors/departments",
        method: "GET",
      }),
      extraOptions: {
        skipToast: true,
      },

      transformResponse: (response: ApiResponse<Department[]>) => response.data,

      providesTags: ["Department"],
    }),

    getOrganizationDepartments: builder.query<Department[], void>({
      query: () => ({
        url: "/api/v1/visitors/admin/departments",
        method: "GET",
      }),
      extraOptions: {
        skipToast: true,
      },
      transformResponse: (response: ApiResponse<Department[]>) => response.data,
      providesTags: ["Department"],
    }),

    // GET EMPLOYEES BY DEPARTMENT
    getEmployees: builder.query<Employee[], string>({
      query: (dept_id) => ({
        url: `/api/v1/visitors/employees/${dept_id}`,
        method: "GET",
      }),
      extraOptions: {
        skipToast: true,
      },

      transformResponse: (response: ApiResponse<Employee[]>) => response.data,

      providesTags: ["Employees"],
    }),

    preScheduleVisitor: builder.mutation<ApiResponse<PreScheduleResult>, PreSchedulePayload>({
      query: ({ slug, ...body }) => ({
        url: `/api/v1/employee/preschedule/${slug}`,
        method: "POST",
        body,
      }),

      invalidatesTags: ["Appointments", "Visitor"],
      extraOptions: { skipToast: true },
    }),

    portalPreScheduleVisitor: builder.mutation<ApiResponse<PreScheduleResult>, PortalPreSchedulePayload>({
      query: ({ slug, ...body }) => ({
        url: `/api/v1/employee/preschedule/portal/${slug}`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Appointments", "Visitor"],
      extraOptions: { skipToast: true },
    }),

    // VISITOR CHECK-IN
    // visitorCheckIn: builder.mutation<
    //   ApiResponse,
    //   VisitorCheckInArgs
    // >({
    //   query: ({ slug, formData }) => ({
    //     url: `/api/v1/visitors/check-in/${slug}`,
    //     method: "POST",
    //     body: formData,
    //   }),

    //   invalidatesTags: ["Appointments", 'Visitor'],
    // }),

    visitorCheckIn: builder.mutation<ApiResponse, VisitorCheckInArgs>({
      query: ({ slug, formData }) => ({
        url: `/api/v1/visitors/check-in/${slug}`,
        method: "POST",
        body: formData,
      }),

      invalidatesTags: ["Appointments", "Visitor"],
    }),

    // SEND OTP
    empoyeeSendOtp: builder.mutation<ApiResponse, SendOtpPayload>({
      query: (body) => ({
        url: "/api/v1/employee/send-otp",
        method: "POST",
        body,
      }),
    }),

    // VERIFY OTP
    empoyeeVerifyOtp: builder.mutation<
      ApiResponse<VerifyOtpResponse>,
      VerifyOtpPayload
    >({
      query: (body) => ({
        url: "/api/v1/employee/verify-otp",
        method: "POST",
        body,
      }),
    }),

    visitorSendOtp: builder.mutation<SendOtpResponse, SendOtpPayloadVisitor>({
      query: (body) => ({
        url: "/api/v1/visitors/send-otp",
        method: "POST",
        body,
      }),
    }),

    visitorVerifyOtp: builder.mutation<any, VerifyOtpPayload>({
      query: (body) => ({
        url: "/api/v1/visitors/verify-otp",
        method: "POST",
        body,
      }),

      // invalidatesTags: ['Auth']
    }),
  }),
});

export const {
  useCheckSlugQuery,
  useGetDepartmentsQuery,
  useGetOrganizationDepartmentsQuery,
  useGetEmployeesQuery,
  useVisitorCheckInMutation,
  usePreScheduleVisitorMutation,
  usePortalPreScheduleVisitorMutation,
  useEmpoyeeSendOtpMutation,
  useEmpoyeeVerifyOtpMutation,
  useVisitorSendOtpMutation,
  useVisitorVerifyOtpMutation,
} = visitorApi;
