import { api } from "../api";
import type { SendOtpResponse } from "../auth/authApi";

export interface Department {
  id: string;
  name: string;
}

export interface Employee {
  id: string;
  user_id: string;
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
    phone: string;
    email?: string | null;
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
  slug: string;
};

type VerifyOtpPayload = {
  email: string;
  otp: string;
  slug: string;
};

type VisitorOtpPayload = { email: string; slug: string };
type VisitorVerifyOtpPayload = { email: string; otp: string; slug: string };

export interface ExistingVisitorProfile {
  first_name: string;
  last_name: string;
  phone: string;
  position: string | null;
  company: string | null;
  is_laptop: boolean;
  laptop_make: string | null;
  laptop_model: string | null;
  laptop_serial_no: string | null;
  is_vehicle: boolean;
  vehicle_no: string | null;
}

export interface VisitorVerifyOtpResponse {
  otpVerified: boolean;
  existingVisitor: ExistingVisitorProfile | null;
}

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
  host_invitation?: "missing_email" | "included";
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

    getPublicOrganizationDepartments: builder.query<Department[], string>({
      query: (slug) => ({
        url: `/api/v1/visitors/departments/${encodeURIComponent(slug)}`,
        method: "GET",
      }),
      extraOptions: { skipToast: true },
      transformResponse: (response: ApiResponse<Department[]>) => response.data,
    }),

    // GET EMPLOYEES BY DEPARTMENT
    getEmployees: builder.query<Employee[], { dept_id: string; slug: string }>({
      query: ({ dept_id, slug }) => ({
        url: `/api/v1/visitors/employees/${dept_id}?slug=${encodeURIComponent(slug)}`,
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

    sendPortalPreScheduleOtp: builder.mutation<ApiResponse, { slug: string; employee_email?: string }>({
      query: (body) => ({ url: "/api/v1/employee/preschedule/portal/otp/send", method: "POST", body }),
    }),

    verifyPortalPreScheduleOtp: builder.mutation<ApiResponse<{ otpVerified: boolean }>, { slug: string; otp: string; employee_email?: string }>({
      query: (body) => ({ url: "/api/v1/employee/preschedule/portal/otp/verify", method: "POST", body }),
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

    visitorSendOtp: builder.mutation<SendOtpResponse, VisitorOtpPayload>({
      query: (body) => ({
        url: "/api/v1/visitors/send-otp",
        method: "POST",
        body,
      }),
    }),

    visitorVerifyOtp: builder.mutation<ApiResponse<VisitorVerifyOtpResponse>, VisitorVerifyOtpPayload>({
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
  useGetOrganizationDepartmentsQuery,
  useGetPublicOrganizationDepartmentsQuery,
  useGetEmployeesQuery,
  useVisitorCheckInMutation,
  usePreScheduleVisitorMutation,
  usePortalPreScheduleVisitorMutation,
  useSendPortalPreScheduleOtpMutation,
  useVerifyPortalPreScheduleOtpMutation,
  useEmpoyeeSendOtpMutation,
  useEmpoyeeVerifyOtpMutation,
  useVisitorSendOtpMutation,
  useVisitorVerifyOtpMutation,
} = visitorApi;
