import {
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
  fetchBaseQuery,
} from "@reduxjs/toolkit/query/react";
import { showErrorToast } from "../utils/toasts";
import { getApiUrl } from "../utils/urlConfig";

const baseQuery = fetchBaseQuery({
  baseUrl: getApiUrl(),
  credentials: "include",
});

type CustomExtraOptions = {
  skipToast?: boolean;
};

export const baseQueryWithToast: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  CustomExtraOptions
> = async (args, api, extraOptions) => {
  const result = await baseQuery(args, api, extraOptions);
  const skipToast = extraOptions?.skipToast;

  // Queries can run on mount, refetch or focus and should never emit global
  // notifications. Success feedback belongs to the initiating feature UI.
  if (result.error && api.type === "mutation" && !skipToast) {
    showErrorToast(result.error);
  }

  return result;
};
