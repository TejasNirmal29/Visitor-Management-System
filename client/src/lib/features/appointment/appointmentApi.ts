import { api } from "../api";
import type { AppointmentRow } from "@/types";

interface AppointmentResponse {
  success: boolean;

  data: AppointmentRow[];

  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

interface AppointmentDetailsResponse {
  success: boolean;
  data: AppointmentRow;
  message?: string;
}

export interface GetAppointmentsParams {
  type: "walkin" | "prescheduled" | "past";

  page?: number;
  limit?: number;

  // filters
  search?: string;
  is_approve?: boolean | null;
  is_preschedule?: boolean | null;
  is_blacklisted?: boolean | null;
  date?: string | null;
  branch_id?: string | null;
}

export interface DownloadAppointmentsPayload {
    from_date: string;
    to_date: string;
    format: "csv" | "pdf" | "xlsx";
}

export interface DownloadAppointmentsResponse {
    statusCode: number;

    data: {
        success: boolean;
        already_exists: boolean;
        file_url: string;
    };

    message: string;
    success: boolean;
}

interface AppointmentActionResponse {
  success: boolean;
  message: string;
  data: { appointment_id: string };
}

export const appointmentApi = api.injectEndpoints({
  endpoints: (builder) => ({
    blacklistVisitor: builder.mutation<unknown, { visitorId: string; reason: string }>({
      query: ({ visitorId, reason }) => ({ url: `/api/v1/appointments/visitors/${visitorId}/blacklist`, method: "POST", body: { reason } }),
      invalidatesTags: ["Appointments"],
    }),
    unblacklistVisitor: builder.mutation<unknown, string>({
      query: (visitorId) => ({ url: `/api/v1/appointments/visitors/${visitorId}/blacklist`, method: "DELETE" }),
      invalidatesTags: ["Appointments"],
    }),
    setEntryDecision: builder.mutation<unknown, { appointmentId: string; entry_decision: "pending" | "allowed" | "denied" }>({
      query: ({ appointmentId, entry_decision }) => ({
        url: `/api/v1/appointments/appointments/${appointmentId}/entry-decision`,
        method: "POST",
        body: { entry_decision },
      }),
      invalidatesTags: ["Appointments"],
    }),

    getAppointmentById: builder.query<AppointmentDetailsResponse, string>({
      query: (appointmentId) => ({
        url: `/api/v1/appointments/appointments/${appointmentId}`,
        method: "GET",
      }),
      providesTags: ["Appointments"],
    }),

    // ─────────────────────────────────────
    // GET APPOINTMENTS
    // ─────────────────────────────────────
    getAppointments: builder.query<
      AppointmentResponse,
      GetAppointmentsParams
    >({
      query: ({
        type,
        page = 1,
        limit = 10,
        search = "",
        is_approve = null,
        is_preschedule = null,
        is_blacklisted = null,
        date = null,
        branch_id = null,
      }) => {

        const params = new URLSearchParams();

        // required
        params.set("type", type);
        params.set("page", String(page));
        params.set("limit", String(limit));

        // optional
        if (search) {
          params.set("search", search);
        }

        if (is_approve !== null) {
          params.set("is_approve", String(is_approve));
        }

        if (is_preschedule !== null) {
          params.set("is_preschedule", String(is_preschedule));
        }
        if (is_blacklisted !== null) {
          params.set("is_blacklisted", String(is_blacklisted));
        }

        if (date) {
          params.set("date", date);
        }

        if (branch_id) {
          params.set("branch_id", branch_id);
        }

        return {
          url: `/api/v1/appointments/appointments?${params.toString()}`,
          method: "GET",
        };
      },

      providesTags: ["Appointments"],
    }),

    // ─────────────────────────────────────
    // SET PASS
    // ─────────────────────────────────────
    setPassId: builder.mutation({
      query: ({ appointment_id, pass_id }) => ({
        url: `/api/v1/receptionist/set-pass/${appointment_id}`,
        method: "PUT",
        body: { pass_id },
      }),

      // Also refresh after 409: another tab/operator may have assigned the ID.
      invalidatesTags: (result, error) => {
        if (!result && !error) return [];
        return ["Appointments"];
      },
    }),

    // ─────────────────────────────────────
    // CHECK OUT
    // ─────────────────────────────────────
    checkOut: builder.mutation({
      query: (appointment_id) => ({
        url: `/api/v1/receptionist/check-out/${appointment_id}`,
        method: "PUT",
      }),

      invalidatesTags: ["Appointments"],
      extraOptions: { skipToast: true },
    }),

    // ─────────────────────────────────────
    // APPROVE APPOINTMENT
    // ─────────────────────────────────────

    approveAppointment: builder.mutation<
      AppointmentActionResponse,
      {
        appointment_id: string;
        is_approve: boolean;
        user: {
          id?: string;
          first_name: string;
          last_name: string;
          email: string;
          phone: string;
          organization_id?: string | null;
        } | null
      }
    >({
      query: ({
        appointment_id,
        is_approve,
        user
      }) => ({
        url: `/api/v1/receptionist/is-approve/${appointment_id}`,
        method: "PUT",

        body: {
          is_approve,
          user
        },
      }),

      invalidatesTags: ["Appointments"],
      extraOptions: { skipToast: true },
    }),

    cancelAppointment: builder.mutation<
      AppointmentActionResponse,
      {
        appointment_id: string;
        reason?: string;
      }
    >({
      query: ({ appointment_id, reason }) => ({
        url: `/api/v1/receptionist/cancel/${appointment_id}`,
        method: "PUT",
        body: { reason },
      }),
      invalidatesTags: ["Appointments"],
      extraOptions: { skipToast: true },
    }),

   downloadAppointments: builder.mutation<
  Blob,
  DownloadAppointmentsPayload
>({
  query: ({ from_date, to_date, format }) => ({
    url: "/api/v1/dashboard/get-reports",
    method: "GET",
    params: {
      from_date,
      to_date,
      format,
    },
    responseHandler: async (response) => response.blob(),
  }),
}),

  }),
});

export const {
  useBlacklistVisitorMutation,
  useUnblacklistVisitorMutation,
  useSetEntryDecisionMutation,
  useGetAppointmentByIdQuery,
  useGetAppointmentsQuery,
  // useGetWalkInAppointmentsQuery,
  // useGetPreScheduledAppointmentsQuery,
  // useGetPastAppointmentsQuery,
  useSetPassIdMutation,
  useApproveAppointmentMutation,
  useCheckOutMutation,
  useCancelAppointmentMutation,
  useDownloadAppointmentsMutation
} = appointmentApi;
