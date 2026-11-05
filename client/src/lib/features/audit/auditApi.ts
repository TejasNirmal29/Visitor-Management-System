import { api } from "../api";

export interface AuditRecord {
  id: string;
  created_at: string;
  ip_address: string;
  audit_record: Record<string, unknown>;
  action: string;
}

export interface AuditPagination {
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  has_next_page: boolean;
  has_prev_page: boolean;
}

export interface GetAllAuditsResponse {
  success: boolean;
  message: string;
  data: {
    data: AuditRecord[];
    pagination: AuditPagination;
  };
}

export interface GetAllAuditsParams {
  page?: number;
  limit?: number;
  action?: string;
  date?: string;
}

export interface DownloadAuditsPayload {
  from_date: string;
  to_date: string;
  format: "csv" | "xlsx" | "pdf";
}

export const auditApi = api.injectEndpoints({
  endpoints: (builder) => ({

    getAllAudits: builder.query<
      GetAllAuditsResponse,
      GetAllAuditsParams
    >({
      query: ({
        page = 1,
        limit = 10,
        action,
        date,
      }) => ({
        url: "/api/v1/admin/audits",
        method: "GET",

        params: {
          page,
          limit,
          ...(action ? { action } : {}),
          ...(date ? { date } : {}),
        },
      }),
      extraOptions: {
        skipToast: true
      },

      providesTags: ["Audit"],
    }),

    downloadAudits: builder.mutation<Blob, DownloadAuditsPayload>({
      query: ({ from_date, to_date, format }) => ({
        url: "/api/v1/admin/audits/export",
        method: "GET",
        params: { from_date, to_date, format },
        responseHandler: async (response) => response.blob(),
      }),
      extraOptions: { skipToast: true },
    }),

  }),
});

export const {
  useGetAllAuditsQuery,
  useLazyGetAllAuditsQuery,
  useDownloadAuditsMutation,
} = auditApi;
