import { api } from "../api";

export type FeedbackType = "idea" | "issue" | "general";

export type SubmitFeedbackPayload = {
  feedback_type: FeedbackType;
  rating: number | null;
  subject: string;
  details: string;
};

type FeedbackApiResponse<T> = {
  statusCode: number;
  success: boolean;
  message: string;
  data: T;
};

export type FeedbackSubmission = {
  id: string;
  created_at: string;
};

export const feedbackApi = api.injectEndpoints({
  endpoints: (builder) => ({
    submitFeedback: builder.mutation<FeedbackSubmission, SubmitFeedbackPayload>({
      query: (body) => ({ url: "/api/v1/feedback", method: "POST", body }),
      transformResponse: (response: FeedbackApiResponse<FeedbackSubmission>) => response.data,
      extraOptions: { skipToast: true },
    }),
  }),
});

export const { useSubmitFeedbackMutation } = feedbackApi;
