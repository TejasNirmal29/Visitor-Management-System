import {
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
  fetchBaseQuery,
} from "@reduxjs/toolkit/query/react";
import { showErrorToast, showSuccessToast } from "../utils/toasts";
import { getApiUrl } from "../utils/urlConfig";

const baseQuery = fetchBaseQuery({
  baseUrl: getApiUrl(),
  credentials: "include",
});

type CustomExtraOptions = {
  skipToast?: boolean;
};

interface SuccessResponse {
  message?: string;
  description?: string;
}

export const baseQueryWithToast: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  CustomExtraOptions
> = async (args, api, extraOptions) => {
  console.log("ARGS =>", args);
  const result = await baseQuery(args, api, extraOptions);
  const skipToast = extraOptions?.skipToast;

  if (result.error) {
    if (!skipToast) {
      showErrorToast(result.error);
    }
  } else {
    const data = result.data as SuccessResponse;

    if (!skipToast && data?.message) {
      showSuccessToast({
        message: data.message,
        description: data.description,
      });
    }
  }

  return result;
};
