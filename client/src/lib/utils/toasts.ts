import { toast, type ExternalToast } from "sonner";

type ToastDescription = string | undefined;
type ToastOptions = Pick<ExternalToast, "id" | "duration">;

const notificationId = (kind: string, title: string, description?: string) => {
  const content = `${title.trim().toLowerCase()}|${description?.trim().toLowerCase() ?? ""}`;
  let hash = 2166136261;
  for (let index = 0; index < content.length; index += 1) {
    hash = Math.imul(hash ^ content.charCodeAt(index), 16777619);
  }
  return `visitmi:${kind}:${(hash >>> 0).toString(36)}`;
};

const containsInternalDetails = (message: string) =>
  /\b(sqlstate|postgreserror|syntax error|column ".+" does not exist|relation ".+" does not exist|constraint ".+"|stack trace|\bselect\b.+\bfrom\b|\binsert into\b|\bupdate\s+\w+\s+set\b)/i.test(message);

function safeMessage(message: unknown, fallback: string): string {
  if (typeof message !== "string") return fallback;
  const normalized = message.trim();
  if (!normalized || normalized.length > 240 || containsInternalDetails(normalized)) return fallback;
  return normalized;
}

function getErrorMessage(error: unknown): string {
  if (!error || typeof error !== "object") return "Something went wrong. Please try again.";

  const value = error as { status?: unknown; data?: unknown; error?: unknown; message?: unknown };
  const status = value.status;
  if (status === "FETCH_ERROR") return "Unable to connect. Check your connection and try again.";
  if (status === "TIMEOUT_ERROR") return "The request timed out. Please try again.";
  if (status === "PARSING_ERROR" || (typeof status === "number" && status >= 500)) {
    return "Something went wrong on our side. Please try again.";
  }

  const body = value.data;
  if (body && typeof body === "object") {
    const response = body as { message?: unknown; error?: { message?: unknown } | unknown };
    const message = safeMessage(response.message, "");
    if (message) return message;
    if (response.error && typeof response.error === "object") {
      const nested = safeMessage((response.error as { message?: unknown }).message, "");
      if (nested) return nested;
    }
  }

  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 409) return "This change conflicts with existing information.";
  if (status === 413) return "The uploaded document or photo exceeds the allowed file size limit (5 MB).";
  return "Something went wrong. Please try again.";
}

export const notify = {
  success(title: string, description?: ToastDescription, options?: ToastOptions): string | number {
    return toast.success(title, { description, duration: options?.duration ?? 1000, id: options?.id ?? notificationId("success", title, description) });
  },
  error(title: string, description?: ToastDescription, options?: ToastOptions): string | number {
    return toast.error(title, { description, duration: options?.duration ?? 1000, id: options?.id ?? notificationId("error", title, description) });
  },
  warning(title: string, description?: ToastDescription, options?: ToastOptions): string | number {
    return toast.warning(title, { description, duration: options?.duration ?? 1000, id: options?.id ?? notificationId("warning", title, description) });
  },
  info(title: string, description?: ToastDescription, options?: ToastOptions): string | number {
    return toast.info(title, { description, duration: options?.duration ?? 1000, id: options?.id ?? notificationId("info", title, description) });
  },
  loading(title: string, options?: ToastOptions): string | number {
    return toast.loading(title, { duration: Infinity, id: options?.id ?? notificationId("loading", title) });
  },
  dismiss(id?: string | number): string | number {
    return toast.dismiss(id);
  },
  promise<T>(promise: Promise<T>, messages: { loading: string; success: string; error: string }, options?: ToastOptions): { unwrap: () => Promise<T> } {
    return toast.promise(promise, { ...messages, id: options?.id ?? notificationId("promise", messages.loading) });
  },
};

/** Safe fallback for user-initiated RTK Query mutation failures without local handling. */
export function showErrorToast(error: unknown) {
  notify.error(getErrorMessage(error));
}
