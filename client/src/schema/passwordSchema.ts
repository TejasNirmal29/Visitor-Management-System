import { z } from "zod";

export const strongPasswordSchema = z
  .string()
  .min(8, "Minimum 8 characters")
  .max(128, "Maximum 128 characters")
  .regex(/[A-Z]/, "At least one uppercase letter")
  .regex(/[0-9]/, "At least one number")
  .regex(/[^A-Za-z0-9]/, "At least one special character");

export const passwordSchema = z
  .object({
    old_pass: z.string().min(1, "Current password is required"),
    new_pass: strongPasswordSchema,
    confirm_pass: z.string(),
  })
  .refine((data) => data.new_pass === data.confirm_pass, {
    message: "Passwords do not match",
    path: ["confirm_pass"],
  })
  .refine((data) => data.new_pass !== data.old_pass, {
    message: "New password must be different from your current password",
    path: ["new_pass"],
  });

export type PasswordFormValues = z.infer<typeof passwordSchema>;
