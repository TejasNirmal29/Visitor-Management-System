import z from "zod";
import { indianPhoneSchema, normalizePhoneInput, personNameSchema } from "./staffFields";

const otherHostNameSchema = personNameSchema("Person to meet");

function validateOtherHost(values: {
  employee_id: string;
  other_person_name?: string;
  other_person_phone?: string;
}, context: z.RefinementCtx) {
  if (values.employee_id !== "other") return;
  const name = otherHostNameSchema.safeParse(values.other_person_name ?? "");
  if (!name.success) {
    context.addIssue({ code: "custom", path: ["other_person_name"], message: name.error.issues[0]?.message ?? "Enter a valid name" });
  }
  const phone = indianPhoneSchema.safeParse(values.other_person_phone ?? "");
  if (!phone.success) {
    context.addIssue({ code: "custom", path: ["other_person_phone"], message: phone.error.issues[0]?.message ?? "Enter a valid phone number" });
  }
}

export const visitorFieldsSchema = z.object({
  first_name: personNameSchema("First name"),
  last_name: personNameSchema("Last name"),
  phone: z.string().trim().min(10, "Enter a valid phone number").transform(normalizePhoneInput),
  email: z.string().min(1, "Email is required").email("Invalid email"),
  position: z.string(),
  company: z.string().min(1, "Company is required"),
  is_laptop: z.boolean(),
  purpose: z.string().optional(),
  make: z.string().optional(),
  model: z.string().optional(),
  serial_no: z.string().optional(),
  is_vehicle: z.boolean().optional(),
  vehicle_no: z.string().optional(),
  employee_id: z.string().min(1, "Employee is required"),
  other_person_name: z.string().optional(),
  other_person_phone: z.string().optional(),
  other_person_email: z.string().optional().refine((value) => !value?.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()), "Enter a valid email"),
});

const normalizeOtherHost = <T extends { employee_id: string; other_person_name?: string; other_person_phone?: string }>(values: T) => ({
  ...values,
  ...(values.employee_id === "other" ? {
    other_person_name: values.other_person_name?.trim().replace(/\s+/g, " "),
    other_person_phone: normalizePhoneInput(values.other_person_phone ?? ""),
  } : {}),
});

export const visitorSchema = visitorFieldsSchema
  .superRefine(validateOtherHost)
  .transform(normalizeOtherHost);

export const walkinSchema = visitorFieldsSchema.extend({
  purpose: z.string().min(1, "Purpose is required"),
})
  .superRefine(validateOtherHost)
  .transform(normalizeOtherHost);

export type VisitorFormValues = z.input<typeof visitorSchema>;
export type WalkinFormValues = z.input<typeof walkinSchema>;
