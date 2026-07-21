import z from "zod";

/** Body for POST /api/v1/super-admin/add-orgadmin */
export const addOrgAdminSchema = z.object({
  first_name: z
    .string()
    .min(2, "First name must be at least 2 characters")
    .max(100, "First name is too long"),
  last_name: z
    .string()
    .min(2, "Last name must be at least 2 characters")
    .max(100, "Last name is too long"),
  email: z.string().email("Enter a valid email"),
  phone: z
    .string()
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .regex(
      /^(?=.*[A-Z])(?=.*[!@#$%^&*])/,
      "Password must contain at least one uppercase letter and one special character (!@#$%^&*)",
    ),
});

/** Body for PUT /api/v1/super-admin/update-admin/:id (org admin edit) */
export const editOrgAdminSchema = z.object({
  first_name: z
    .string()
    .min(2, "First name must be at least 2 characters")
    .max(100, "First name is too long"),
  last_name: z
    .string()
    .min(2, "Last name must be at least 2 characters")
    .max(100, "Last name is too long"),
  email: z.string().email("Enter a valid email"),
  phone: z
    .string()
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
  birth_date: z.string().optional().or(z.literal("")),
});

export type AddOrgAdminFormValues = z.infer<typeof addOrgAdminSchema>;
export type EditOrgAdminFormValues = z.infer<typeof editOrgAdminSchema>;
