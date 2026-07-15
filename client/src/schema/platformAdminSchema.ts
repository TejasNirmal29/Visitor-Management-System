import z from "zod";

export const createPlatformAdminSchema = z.object({
  first_name: z.string().min(2, "First name must be at least 2 characters"),
  last_name: z.string().min(2, "Last name must be at least 2 characters"),
  email: z.string().email("Enter a valid email"),
  phone: z
    .string()
    .min(10, "Phone must be at least 10 digits")
    .max(15, "Phone number is too long"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  birth_date: z
    .string()
    .optional()
    .refine((v) => v ? !Number.isNaN(Date.parse(v)) : true, "Invalid date")
    .refine((v) => v ? new Date(v) <= new Date() : true, "Birthday cannot be in the future"),
});

export type CreatePlatformAdminFormValues = z.infer<
  typeof createPlatformAdminSchema
>;
