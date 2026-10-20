import { api } from "../api";

export type InAppNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  organization_id: string | null;
  branch_id: string | null;
  read_at: string | null;
  created_at: string;
};

type ApiResponse<T> = { data: T; message?: string };
type NotificationList = { notifications: InAppNotification[]; unread_count: number };

export const notificationApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getMyNotifications: builder.query<ApiResponse<NotificationList>, { userId: string; limit: number }>({
      query: ({ limit }) => `/api/v1/notifications?limit=${limit}`,
      providesTags: ["Notifications"],
    }),
    markNotificationRead: builder.mutation<ApiResponse<{ id: string; read_at: string }>, string>({
      query: (notificationId) => ({
        url: `/api/v1/notifications/${notificationId}/read`,
        method: "PATCH",
      }),
      invalidatesTags: ["Notifications"],
    }),
    markAllNotificationsRead: builder.mutation<ApiResponse<{ updated: number }>, void>({
      query: () => ({ url: "/api/v1/notifications/read-all", method: "PATCH" }),
      invalidatesTags: ["Notifications"],
    }),
  }),
});

export const {
  useGetMyNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationApi;
