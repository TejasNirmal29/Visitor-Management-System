import { api } from "../api";

/* ================= COMMON API RESPONSE ================= */

export interface ApiResponse<T> {
    statusCode: number;
    data: T;
    message: string;
    success: boolean;
}

/* ================= TYPES ================= */

export interface AnalyticsHeaderResponse {
    total_appointments: number;
    total_walk_ins: number;
    total_preschedule: number;
    total_checkout: number;
    total_pendings: number;
    total_laptop_registered: number;
    vehicles_registered: number;
    total_passes_issued: number;
    total_id_verified?: number;
    total_safety_acknowledged?: number;
    total_compliance_docs_filed?: number;
}

export interface LineChartData {
    date?: string;
    month?: string;
    walkIn: number;
    preScheduled: number;
}

export interface DepartmentTraffic {
    department: string;
    count: number;
}

export interface ApprovalStatus {
    status: string;
    count: number;
    color: string;
}

export interface CategoryDistribution {
    category: string;
    count: number;
}

export interface AnalyticsGraphResponse {
    line_chart: LineChartData[];
    department_traffic: DepartmentTraffic[];
    approval_status: ApprovalStatus[];
    category_distribution?: CategoryDistribution[];
}

export interface AnalyticsGraphParams {
    year?: number;
    month?: number;
    last_15_days?: boolean;
    branch_id?: string | null;
}

export interface AnalyticsHeaderParams {
    branch_id?: string | null;
}

/* ================= API ================= */

export const analyticsApi = api.injectEndpoints({
    endpoints: (builder) => ({

        // HEADER DATA
        getAnalyticsHeader: builder.query<
            ApiResponse<AnalyticsHeaderResponse>,
            AnalyticsHeaderParams | void
        >({
            query: (arg) => ({
                url: "/api/v1/analytics/analytics-header",
                method: "GET",
                ...(arg && arg.branch_id ? { params: { branch_id: arg.branch_id } } : {}),
            }),
            extraOptions:{
                skipToast: true
            }
        }),

        // GRAPH DATA
        getAnalyticsGraph: builder.query<
            ApiResponse<AnalyticsGraphResponse>,
            AnalyticsGraphParams
        >({
            query: ({
                year,
                month,
                last_15_days,
                branch_id,
            }) => ({
                url: "/api/v1/analytics/graph-data",
                method: "GET",
                params: {
                    ...(year && { year }),
                    ...(month && { month }),
                    ...(last_15_days && {
                        last_15_days: true,
                    }),
                    ...(branch_id ? { branch_id } : {}),
                },
            }),
            extraOptions: {
                skipToast: true
            }

        }),
    }),
});

export const {
    useGetAnalyticsHeaderQuery,
    useGetAnalyticsGraphQuery,
} = analyticsApi;