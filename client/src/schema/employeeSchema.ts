import z from "zod";

export const employeeSchema = z.object({
  first_name: z
    .string()
    .min(2, "First name must be at least 2 characters"),

  last_name: z
    .string()
    .min(2, "Last name must be at least 2 characters"),

  email: z
    .string()
    .email("Enter a valid email"),

  birth_date: z.date().optional(),

  phone: z.string().min(1, "Phone number is required"),

  department: z.string().optional(),

  position: z.string().optional(),

  role: z.string().optional(),
});
