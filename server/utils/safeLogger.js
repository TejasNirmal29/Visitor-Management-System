const SAFE_CONTEXT_KEYS = new Set([
  "operation",
  "migration",
  "requestId",
  "method",
  "route",
  "statusCode",
  "attempt",
  "providerCode",
  "providerReason",
  "providerStep",
  "providerDescription",
  "apiEndpoint",
  "providerState",
]);

const safeCode = (value) => typeof value === "string" && /^[A-Z0-9_]{2,40}$/.test(value)
  ? value
  : undefined;
const safeDiagnosticToken = (value) => typeof value === "string" && /^[A-Za-z0-9_]{2,40}$/.test(value)
  ? value
  : undefined;
const safeSqlIdentifier = (value) => typeof value === "string" && /^[A-Za-z0-9_.$\"]{1,128}$/.test(value)
  ? value
  : undefined;

const safeProviderDescription = (value) => {
  if (typeof value !== "string") return undefined;
  const sanitized = value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
    .replace(/\+?\d[\d ().-]{7,}\d/g, "[number]")
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, "[value]")
    .replace(/[^\p{L}\p{N} _.,:;()/'-]/gu, "")
    .trim()
    .slice(0, 180);
  return sanitized || undefined;
};

/** Log operational error metadata without messages, stacks, request bodies, or credentials. */
export const logSafeError = (event, error, context = {}) => {
  const metadata = { event: String(event).slice(0, 80) };
  if (typeof error?.name === "string" && /^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(error.name)) {
    metadata.errorType = error.name;
  }
  const code = safeCode(error?.code);
  if (code) metadata.code = code;
  for (const key of ["constraint", "table", "schema", "column"]) {
    const identifier = safeSqlIdentifier(error?.[key]);
    if (identifier) metadata[key] = identifier;
  }
  if (Number.isInteger(error?.statusCode)) metadata.statusCode = error.statusCode;
  for (const [key, value] of Object.entries(context)) {
    if (!SAFE_CONTEXT_KEYS.has(key)) continue;
    if (key === "migration") {
      if (typeof value === "string" && /^[A-Za-z0-9_.-]{1,120}$/.test(value)) metadata[key] = value;
    } else if (key === "providerCode") {
      const providerCode = safeCode(value);
      if (providerCode) metadata[key] = providerCode;
    } else if (["providerReason", "providerStep", "providerState"].includes(key)) {
      const diagnosticToken = safeDiagnosticToken(value);
      if (diagnosticToken) metadata[key] = diagnosticToken;
    } else if (key === "providerDescription") {
      const description = safeProviderDescription(value);
      if (description) metadata.providerDescription = description;
    } else if (typeof value === "string" && value.length <= 100) metadata[key] = value;
    else if (Number.isInteger(value)) metadata[key] = value;
  }
  console.error("Operational error", metadata);
};
