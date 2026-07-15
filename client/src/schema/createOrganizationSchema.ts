import z from "zod";

export const createOrganizationSchema = z.object({
  // Organization
  name: z.string().min(2, "Organization name is required"),
  slug: z
    .string()
    .min(2, "Slug is required")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must be lowercase letters, numbers, and hyphens only",
    ),
  contact: z.string().min(2, "Contact person is required"),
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
  plan_id: z.string().min(1, "Plan is required"),

  // Org admin
  admin_first_name: z.string().min(2, "First name must be at least 2 characters"),
  admin_last_name: z.string().min(2, "Last name must be at least 2 characters"),
  admin_email: z.string().email("Enter a valid email"),
  admin_phone: z
    .string()
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
  admin_password: z
    .string()
    .min(6, "Password must be at least 6 characters"),
});

/** Edit keeps org + admin profile; password is not changed here. */
export const editOrganizationSchema = createOrganizationSchema.omit({
  admin_password: true,
});

/** Org admin self-service: org details only (no plan / admin user fields). */
export const orgSelfSettingsSchema = createOrganizationSchema.omit({
  plan_id: true,
  admin_first_name: true,
  admin_last_name: true,
  admin_email: true,
  admin_phone: true,
  admin_password: true,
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
