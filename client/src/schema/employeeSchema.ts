import z from "zod";
import { indianPhoneSchema, personNameSchema } from "./staffFields";

export const employeeSchema = z
  .object({
    first_name: personNameSchema("First name"),

    last_name: personNameSchema("Last name"),

    email: z
      .string()
      .email("Enter a valid email"),

    birth_date: z.date().optional(),

    phone: indianPhoneSchema,

    department: z.string().optional(),

    position: z.string().optional(),

    role: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role !== "admin" && (!data.department || !data.department.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["department"],
        message: "Department is required",
      });
    }
  });
