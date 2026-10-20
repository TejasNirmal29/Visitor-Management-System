import z from "zod";
import { strongPasswordSchema } from "./passwordSchema";

export const createOrganizationSchema = z.object({
  name: z.string().min(2, "Organization name is required"),
  slug: z
    .string()
    .min(2, "Slug is required")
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
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid subscription end date")
    .or(z.literal(""))
    .optional(),
  email: z.string().email("Enter a valid organization email"),
  phone: z
    .string()
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
  gstin: z.string().optional().or(z.literal("")),
  address: z.string().optional().or(z.literal("")),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  country: z.string().min(1, "Country is required"),
  pincode: z.string().min(1, "Pincode is required"),

  admin_first_name: z.string().min(2, "First name must be at least 2 characters"),
  admin_last_name: z.string().min(2, "Last name must be at least 2 characters"),
  admin_email: z.string().email("Enter a valid email"),
  admin_phone: z
    .string()
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
  admin_password: strongPasswordSchema,
});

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
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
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
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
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
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
