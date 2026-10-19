import z from "zod";
import type { PlanFeatureKey } from "@/data/saasModels";

const FEATURE_KEYS = [
  "walk_in_check_in",
  "pre_schedule_check_in",
  "email_notifications",
  "audit_logs",
  "role_based_access",
  "mfa_security",
  "smart_reports",
] as const satisfies readonly PlanFeatureKey[];

/** Empty string → null (unlimited / custom). */
const optionalLimit = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === "" || v === null || v === undefined) return null;
    const n = typeof v === "number" ? v : Number(v);
    if (Number.isNaN(n)) return null;
    return n;
  });

export const planFormSchema = z.object({
  name: z.string().min(2, "Plan name is required"),
  type: z.enum(["basic", "business", "enterprise"], {
    message: "Select a supported plan type",
  }),
  description: z.string().optional(),
  monthly_price: z.coerce.number().min(0, "Price cannot be negative"),
  display_order: z.coerce.number().int().min(0),
  no_org_admins: optionalLimit,
  no_users: optionalLimit,
  no_branches: optionalLimit,
  no_visitors: optionalLimit,
  storage_gb: optionalLimit,
  support: z.enum([
    "48/hrs Support",
    "24/hrs Support",
    "8/5 Dedicated Support",
  ]),
  features: z
    .array(z.enum(FEATURE_KEYS))
    .min(1, "Select at least one feature"),
  is_public: z.boolean(),
});

export type PlanFormValues = z.input<typeof planFormSchema>;
export type PlanFormParsed = z.output<typeof planFormSchema>;
