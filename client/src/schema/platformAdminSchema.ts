import z from "zod";

export const createPlatformAdminSchema = z.object({
  first_name: z
    .string()
    .trim()
    .min(2, "First name must be at least 2 characters")
    .max(100, "First name is too long"),
  last_name: z
    .string()
    .trim()
    .min(2, "Last name must be at least 2 characters")
    .max(100, "Last name is too long"),
  email: z.string().trim().email("Enter a valid email"),
  phone: z
    .string()
    .trim()
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .regex(
      /^(?=.*[A-Z])(?=.*[!@#$%^&*])/,
      "Password must contain at least one uppercase letter and one special character (!@#$%^&*)",
    ),
  birth_date: z
    .string()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Invalid date")
    .refine(
      (v) => !v || new Date(v) <= new Date(),
      "Birthday cannot be in the future",
    ),
});

export type CreatePlatformAdminFormValues = z.infer<
  typeof createPlatformAdminSchema
>;

export const editPlatformAdminSchema = z.object({
  first_name: z
    .string()
    .trim()
    .min(2, "First name must be at least 2 characters")
    .max(100, "First name is too long"),
  last_name: z
    .string()
    .trim()
    .min(2, "Last name must be at least 2 characters")
    .max(100, "Last name is too long"),
  email: z.string().trim().email("Enter a valid email"),
  phone: z
    .string()
    .trim()
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
  birth_date: z
    .string()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Invalid date")
    .refine(
      (v) => !v || new Date(v) <= new Date(),
      "Birthday cannot be in the future",
    ),
});

export type EditPlatformAdminFormValues = z.infer<
  typeof editPlatformAdminSchema
>;
