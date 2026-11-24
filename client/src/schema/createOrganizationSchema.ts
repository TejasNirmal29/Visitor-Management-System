import z from "zod";
import { strongPasswordSchema } from "./passwordSchema";

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, "Organization name is required").max(255, "Organization name is too long"),
  slug: z
    .string()
    .trim()
    .min(2, "Slug is required")
    .max(200, "Organization slug is too long")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must be lowercase letters, numbers, and hyphens only",
    ),
  planId: z
    .string()
    .min(1, "Plan is required")
    .uuid("Select a valid plan"),
  subscriptionEndsOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .optional()
    .or(z.literal("")),
  email: z.string().email("Enter a valid organization email"),
  phone: z.string().trim().regex(/^\+?[0-9\s().-]{7,20}$/, "Enter a valid phone number (7–15 digits with optional country code)"),
  gstin: z.string().trim().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{3}$/, "Enter a valid GSTIN").optional().or(z.literal("")),
  address: z.string().max(1000, "Address is too long").optional().or(z.literal("")),
  city: z.string().trim().min(1, "City is required").max(100),
  state: z.string().trim().min(1, "State is required").max(100),
  country: z.string().trim().min(1, "Country is required").max(100),
  pincode: z.string().trim().min(1, "Pincode is required").max(20),

  admin_first_name: z.string().trim().min(2, "First name must be at least 2 characters").max(100),
  admin_last_name: z.string().trim().min(2, "Last name must be at least 2 characters").max(100),
  admin_email: z.string().trim().email("Enter a valid email"),
  admin_phone: z.string().trim().regex(/^\+?[0-9\s().-]{7,20}$/, "Enter a valid phone number (7–15 digits with optional country code)"),
  admin_password: strongPasswordSchema,
});

/** Public self-serve 30-day Basic trial signup (planId is optional and defaults to Basic). */
export const trialSignupSchema = z.object({
  name: z.string().trim().min(2, "Organization name is required").max(255, "Organization name is too long"),
  slug: z
    .string()
    .trim()
    .min(2, "Slug is required")
    .max(200, "Organization slug is too long")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must be lowercase letters, numbers, and hyphens only",
    ),
  planId: z.string().uuid("Select a valid plan").optional().or(z.literal("")),
  subscriptionEndsOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .optional()
    .or(z.literal("")),
  email: z.string().email("Enter a valid organization email"),
  phone: z.string().trim().regex(/^\+?[0-9\s().-]{7,20}$/, "Enter a valid phone number (7–15 digits with optional country code)"),
  gstin: z.string().trim().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{3}$/, "Enter a valid GSTIN").optional().or(z.literal("")),
  address: z.string().max(1000, "Address is too long").optional().or(z.literal("")),
  city: z.string().trim().max(100).optional().or(z.literal("")),
  state: z.string().trim().max(100).optional().or(z.literal("")),
  country: z.string().trim().max(100).optional().or(z.literal("")),
  pincode: z.string().trim().max(20).optional().or(z.literal("")),

  admin_first_name: z.string().trim().min(2, "First name must be at least 2 characters").max(100),
  admin_last_name: z.string().trim().min(2, "Last name must be at least 2 characters").max(100),
  admin_email: z.string().trim().email("Enter a valid email"),
  admin_phone: z.string().trim().regex(/^\+?[0-9\s().-]{7,20}$/, "Enter a valid phone number (7–15 digits with optional country code)"),
  admin_password: strongPasswordSchema,
});

export type TrialSignupFormValues = z.infer<typeof trialSignupSchema>;

/** Super-admin edit: org fields only (no slug change, no org admin, no is_active). */
export const editOrganizationSchema = z.object({
  name: z.string().min(2, "Organization name is required"),
  slug: z
    .string()
    .min(2, "Slug is required")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must be lowercase letters, numbers, and hyphens only",
    ),
  email: z.string().email("Enter a valid organization email"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s().-]{7,20}$/, "Enter a valid phone number (7–15 digits with optional country code)"),
  address: z.string().optional().or(z.literal("")),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  country: z.string().min(1, "Country is required"),
  pincode: z.string().min(1, "Pincode is required"),
  gstin: z.string().optional().or(z.literal("")),
  planId: z
    .string()
    .min(1, "Plan is required")
    .uuid("Select a valid plan"),
  subscriptionEndsOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid subscription end date")
    .or(z.literal(""))
    .optional(),
});

/** Org admin self-service: org details only (no plan / admin user fields). */
export const orgSelfSettingsSchema = z.object({
  name: z.string().min(2, "Organization name is required"),
  slug: z
    .string()
    .min(2, "Slug is required")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must be lowercase letters, numbers, and hyphens only",
    ),
  email: z.string().email("Enter a valid organization email"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s().-]{7,20}$/, "Enter a valid phone number (7–15 digits with optional country code)"),
  address: z.string().optional().or(z.literal("")),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  country: z.string().min(1, "Country is required"),
  pincode: z.string().min(1, "Pincode is required"),
  gstin: z.string().optional().or(z.literal("")),
});

export type CreateOrganizationFormValues = z.infer<
  typeof createOrganizationSchema
>;

export type EditOrganizationFormValues = z.infer<
  typeof editOrganizationSchema
>;

export type OrgSelfSettingsFormValues = z.infer<typeof orgSelfSettingsSchema>;

export function slugifyOrgName(name: string) {
  return String(name ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
}
