import z from "zod";
import type { PlanFeatureKey } from "@/data/saasModels";

const FEATURE_KEYS = [
  "walk_in_check_in",
  "pre_schedule_check_in",
  "email_notifications",
  "basic_visitor_reports",
  "live_chat",
  "audit_logs",
  "role_based_access",
  "mfa_security",
  "smart_reports",
  "vehicle_records",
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

const optionalCurrencyPrice = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === "" || value === null || value === undefined) return null;
    return typeof value === "number" ? value : Number(value);
  })
  .refine((value) => value === null || (Number.isFinite(value) && value >= 1), "Enter a price of at least 1 or leave this currency blank");

const standardCurrencyPrice = optionalCurrencyPrice
  .refine((value) => value === null || Math.abs(value * 100 - Math.round(value * 100)) < 0.000001, "Price can have at most two decimal places")
  .refine((value) => value === null || value <= 42949672.95, "Price is above Razorpay’s supported amount range");

const currencyPricesSchema = z.object({
  EUR: standardCurrencyPrice,
  USD: standardCurrencyPrice,
  JPY: optionalCurrencyPrice
    .refine((value) => value === null || Number.isInteger(value), "JPY prices must be whole yen amounts")
    .refine((value) => value === null || value <= 4294967295, "Price is above Razorpay’s supported amount range"),
  GBP: standardCurrencyPrice,
});

export const planFormSchema = z.object({
  name: z.string().min(2, "Plan name is required"),
  type: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Plan type must be at least 2 characters")
    .max(50, "Plan type cannot exceed 50 characters")
    .regex(
      /^[a-z][a-z0-9_-]*$/,
      "Use lowercase letters, numbers, hyphens, or underscores; start with a letter",
    ),
  description: z.string().optional(),
  razorpay_plan_id: z.string().trim().optional(),
  connect_to_razorpay: z.boolean().default(true),
  currency_prices: currencyPricesSchema,
  price: z.coerce
    .number()
    .min(0, "Price cannot be negative")
    .max(42949672.95, "Price is above supported amount range")
    .refine(
      (price) => Math.abs(price * 100 - Math.round(price * 100)) < 0.000001,
      "Price can have at most two decimal places",
    ),
  list_price: optionalLimit,
  billing_interval: z.enum(["month", "year"]),
  trial_days: z.coerce.number().int().min(0, "Trial days cannot be negative").max(365),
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
}).refine(
  (plan) => plan.list_price == null || plan.list_price >= plan.price,
  { path: ["list_price"], message: "List price should be equal to or higher than the plan price" },
).refine(
  (plan) => !plan.connect_to_razorpay || plan.price >= 1,
  { path: ["price"], message: "Plans connected to Razorpay must cost at least ₹1" },
);

export type PlanFormValues = z.input<typeof planFormSchema>;
export type PlanFormParsed = z.output<typeof planFormSchema>;
