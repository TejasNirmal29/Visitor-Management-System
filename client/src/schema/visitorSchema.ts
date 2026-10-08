import z from "zod";

export const visitorSchema = z.object({
  first_name: z.string().min(1, "First name is required"),
  last_name: z.string().min(1, "Last name is required"),
  phone: z.string().min(10, "Phone number is required"),
  email: z
    .string()
    .min(1, "Email is required")
    .email("Invalid email"),
  position: z.string(),
  company: z.string().min(1, "Company is required"),
  is_laptop: z.boolean(),
  purpose: z.string().optional(),
  make: z.string().optional(),
  model: z.string().optional(),
  serial_no: z.string().optional(),
  is_vehicle: z.boolean().optional(),
  vehicle_no: z.string().optional(),
  // department_id: z.string().min(1, "Department is required"),
  employee_id: z.string().min(1, "Employee is required"),
  other_person_name: z.string().optional(),
  other_department: z.string().optional(),
  other_person_phone: z.string().optional(),
  other_person_email: z.string().optional(),
});


export const walkinSchema = visitorSchema.extend({
    purpose: z.string().min(1, "Purpose is required"),
}).superRefine((values, context) => {
    if (values.employee_id !== "other") return;
    if (!values.other_person_name?.trim()) {
        context.addIssue({ code: "custom", path: ["other_person_name"], message: "Person to meet is required" });
    }
    if (!values.other_department?.trim()) {
        context.addIssue({ code: "custom", path: ["other_department"], message: "Department is required" });
    }
    if (!values.other_person_phone?.trim()) {
        context.addIssue({ code: "custom", path: ["other_person_phone"], message: "Phone is required" });
    }
    if (!values.other_person_email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.other_person_email.trim())) {
        context.addIssue({ code: "custom", path: ["other_person_email"], message: "Enter a valid email" });
    }
});

export type VisitorFormValues =
    z.infer<typeof visitorSchema>;

export type WalkinFormValues =
    z.infer<typeof walkinSchema>;
