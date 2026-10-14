import z from "zod";
import { indianPhoneSchema, personNameSchema } from "./staffFields";
import { strongPasswordSchema } from "./passwordSchema";

export const createPlatformAdminSchema = z.object({
  first_name: personNameSchema("First name"),
  last_name: personNameSchema("Last name"),
  email: z.string().trim().email("Enter a valid email"),
  phone: indianPhoneSchema,
  password: strongPasswordSchema,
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
  first_name: personNameSchema("First name"),
  last_name: personNameSchema("Last name"),
  email: z.string().trim().email("Enter a valid email"),
  phone: indianPhoneSchema,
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
