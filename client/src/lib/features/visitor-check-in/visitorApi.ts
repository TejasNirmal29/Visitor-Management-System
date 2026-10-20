import { api } from "../api";
import type { SendOtpResponse } from "../auth/authApi";

export interface Department {
  id: string;
  name: string;
}

export interface Employee {
  id: string;
  position: string;

  first_name: string;
  last_name: string;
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
  branch_id?: string;
  gate_id?: string | null;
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

export interface ReceptionistVisitorMatch {
  visitor_id: string;
  first_name: string;
  last_name: string;
  phone_masked: string;
  company: string | null;
  position: string | null;
  photo: string | null;
  last_visit_at: string | null;
  last_appointment_status: "checked_out" | "checked_in" | "rejected" | "approved" | "pending" | "no_visits";
}

export interface ReceptionistVisitorSearchResponse {
  data: ReceptionistVisitorMatch[];
  pagination: { total: number; page: number; limit: number; totalPages: number };
}

export interface PrescheduledCheckInMatch {
  appointment_id: string;
  branch_id: string;
  gate_id: string | null;
  visitor_id: string;
  date_time: string;
  is_approve: boolean;
  is_rejected: boolean;
  pass_id: string | null;
  status: "checked_out" | "checked_in" | "rejected" | "approved" | "pending";
  check_in_eligible: boolean;
  visitor_first_name: string;
  visitor_last_name: string;
  visitor_phone_masked: string;
  visitor_photo: string | null;
  company: string | null;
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
    searchReceptionistVisitors: builder.query<ApiResponse<ReceptionistVisitorSearchResponse>, { search: string; page?: number; limit?: number }>({
      query: ({ search, page = 1, limit = 10 }) => ({ url: "/api/v1/receptionist/visitors/search", params: { search, page, limit } }),
      extraOptions: { skipToast: true },
    }),
    lookupPrescheduledCheckIn: builder.mutation<ApiResponse<PrescheduledCheckInMatch>, { reference: string }>({
      query: (params) => ({ url: "/api/v1/receptionist/appointments/lookup", params }),
      extraOptions: { skipToast: true },
    }),
    sendReceptionistVisitorOtp: builder.mutation<ApiResponse, { visitorId: string; email?: string }>({
      query: ({ visitorId, email }) => ({ url: `/api/v1/receptionist/visitors/${visitorId}/otp/send`, method: "POST", body: email ? { email } : undefined }),
      extraOptions: { skipToast: true },
    }),
    verifyReceptionistVisitorOtp: builder.mutation<ApiResponse<{ otpVerified: boolean }>, { visitorId: string; otp: string; email?: string }>({
      query: ({ visitorId, otp, email }) => ({ url: `/api/v1/receptionist/visitors/${visitorId}/otp/verify`, method: "POST", body: { otp, ...(email ? { email } : {}) } }),
      extraOptions: { skipToast: true },
    }),
    receptionistVisitorCheckIn: builder.mutation<ApiResponse, { visitorId: string; formData: FormData; idempotencyKey: string }>({
      query: ({ visitorId, formData, idempotencyKey }) => ({ url: `/api/v1/receptionist/visitors/${visitorId}/check-in`, method: "POST", body: formData, headers: { "Idempotency-Key": idempotencyKey } }),
      invalidatesTags: ["Appointments", "Visitor"],
      extraOptions: { skipToast: true },
    }),
    sendPrescheduledCheckInOtp: builder.mutation<ApiResponse, { appointmentId: string }>({
      query: ({ appointmentId }) => ({ url: `/api/v1/receptionist/appointments/${appointmentId}/otp/send`, method: "POST" }),
      extraOptions: { skipToast: true },
    }),
    verifyPrescheduledCheckInOtp: builder.mutation<ApiResponse<{ otpVerified: boolean }>, { appointmentId: string; otp: string }>({
      query: ({ appointmentId, otp }) => ({ url: `/api/v1/receptionist/appointments/${appointmentId}/otp/verify`, method: "POST", body: { otp } }),
      extraOptions: { skipToast: true },
    }),
    checkInPrescheduledAppointment: builder.mutation<ApiResponse, { appointmentId: string; formData: FormData; idempotencyKey: string }>({
      query: ({ appointmentId, formData, idempotencyKey }) => ({ url: `/api/v1/receptionist/appointments/${appointmentId}/check-in`, method: "POST", body: formData, headers: { "Idempotency-Key": idempotencyKey } }),
      invalidatesTags: ["Appointments", "Visitor"],
      extraOptions: { skipToast: true },
    }),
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
      extraOptions: { skipToast: true },
    }),

    verifyPortalPreScheduleOtp: builder.mutation<ApiResponse<{ otpVerified: boolean }>, { slug: string; otp: string; employee_email?: string }>({
      query: (body) => ({ url: "/api/v1/employee/preschedule/portal/otp/verify", method: "POST", body }),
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
      extraOptions: { skipToast: true },
    }),

    // SEND OTP
    empoyeeSendOtp: builder.mutation<ApiResponse, SendOtpPayload>({
      query: (body) => ({
        url: "/api/v1/employee/send-otp",
        method: "POST",
        body,
      }),
      extraOptions: { skipToast: true },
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
      extraOptions: { skipToast: true },
    }),

    visitorSendOtp: builder.mutation<SendOtpResponse, VisitorOtpPayload>({
      query: (body) => ({
        url: "/api/v1/visitors/send-otp",
        method: "POST",
        body,
      }),
      extraOptions: { skipToast: true },
    }),

    visitorVerifyOtp: builder.mutation<ApiResponse<VisitorVerifyOtpResponse>, VisitorVerifyOtpPayload>({
      query: (body) => ({
        url: "/api/v1/visitors/verify-otp",
        method: "POST",
        body,
      }),
      extraOptions: { skipToast: true },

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
  useSearchReceptionistVisitorsQuery,
  useLazySearchReceptionistVisitorsQuery,
  useLookupPrescheduledCheckInMutation,
  useSendReceptionistVisitorOtpMutation,
  useVerifyReceptionistVisitorOtpMutation,
  useReceptionistVisitorCheckInMutation,
  useSendPrescheduledCheckInOtpMutation,
  useVerifyPrescheduledCheckInOtpMutation,
  useCheckInPrescheduledAppointmentMutation,
} = visitorApi;
