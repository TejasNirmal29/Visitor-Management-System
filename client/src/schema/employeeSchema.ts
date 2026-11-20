import z from "zod";
import { indianPhoneSchema, personNameSchema } from "./staffFields";

export const employeeSchema = z.object({
  first_name: personNameSchema("First name"),

  last_name: personNameSchema("Last name"),

  email: z
    .string()
    .email("Enter a valid email"),

  birth_date: z.date().optional(),

  phone: indianPhoneSchema,

  department: z
    .string()
    .trim()
    .min(1, "Department is required"),

  position: z.string().optional(),

  role: z.string().optional(),
});
