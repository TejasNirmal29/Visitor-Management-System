const SAFE_CONTEXT_KEYS = new Set(["operation", "requestId", "method", "route", "statusCode", "attempt"]);

const safeCode = (value) => typeof value === "string" && /^[A-Z0-9_]{2,16}$/.test(value)
  ? value
  : undefined;

/** Log operational error metadata without messages, stacks, request bodies, or credentials. */
export const logSafeError = (event, error, context = {}) => {
  const metadata = { event: String(event).slice(0, 80) };
  if (typeof error?.name === "string" && /^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(error.name)) {
    metadata.errorType = error.name;
  }
  const code = safeCode(error?.code);
  if (code) metadata.code = code;
  if (Number.isInteger(error?.statusCode)) metadata.statusCode = error.statusCode;
  for (const [key, value] of Object.entries(context)) {
    if (!SAFE_CONTEXT_KEYS.has(key)) continue;
    if (typeof value === "string" && value.length <= 100) metadata[key] = value;
    else if (Number.isInteger(value)) metadata[key] = value;
  }
  console.error("Operational error", metadata);
};
