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
  phone: z.string().trim().max(30)
    .refine((value) => !value || /^\d{7,15}$/.test(normalizePhoneInput(value)), "Enter a valid phone number (7–15 digits with optional country code)")
    .transform((val) => val ? normalizePhoneInput(val) : ""),
  email: z.string().trim().max(255).refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), "Enter a valid email address"),
  position: z.string().trim().max(255, "Position must be 255 characters or fewer").optional(),
  company: z.string().trim().max(255, "Company must be 255 characters or fewer"),
  visitor_category: z.string().trim().max(100).optional(),
  is_laptop: z.boolean(),
  has_no_laptop: z.boolean().optional(),
  purpose: z.string().trim().max(255, "Purpose must be 255 characters or fewer").optional(),
  make: z.string().trim().max(255, "Laptop make must be 255 characters or fewer").optional(),
  model: z.string().trim().max(255, "Laptop model must be 255 characters or fewer").optional(),
  serial_no: z.string().trim().max(255, "Laptop serial number must be 255 characters or fewer").optional(),
  is_vehicle: z.boolean().optional(),
  has_no_vehicle: z.boolean().optional(),
  vehicle_no: z.string().trim().max(32, "Vehicle number must be 32 characters or fewer").optional(),
  has_no_company: z.boolean().optional(),
  is_individual: z.boolean().optional(),
  id_document_type: z.enum(["none", "passport", "aadhaar", "pan", "driving_license", "other"]).optional(),
  id_document_name: z.string().trim().max(100, "Document name must be 100 characters or fewer").optional(),
  id_document_number: z.string().trim().max(100, "Document number must be 100 characters or fewer").optional(),
  employee_id: z.string().trim(),
  other_person_name: z.string().optional(),
  other_person_phone: z.string().optional(),
  other_person_email: z.string().optional().refine((value) => !value?.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()), "Enter a valid email"),
  disclaimer_accepted: z.boolean().optional(),
  platform_terms_accepted: z.boolean().optional(),
});

const normalizeOtherHost = <T extends { employee_id: string; other_person_name?: string; other_person_phone?: string }>(values: T) => ({
  ...values,
  ...(values.employee_id === "other" ? {
    other_person_name: values.other_person_name?.trim().replace(/\s+/g, " "),
    other_person_phone: normalizePhoneInput(values.other_person_phone ?? ""),
  } : {}),
});

export const visitorSchema = visitorFieldsSchema
  .superRefine((values, context) => {
    validateOtherHost(values, context);
    if (values.is_vehicle && !values.vehicle_no?.trim()) {
      context.addIssue({ code: "custom", path: ["vehicle_no"], message: "Enter a vehicle number" });
    }
    if (values.id_document_type && values.id_document_type !== "none") {
      if (values.id_document_type === "other" && !values.id_document_name?.trim()) {
        context.addIssue({ code: "custom", path: ["id_document_name"], message: "Enter the document name" });
      }
      if (!values.id_document_number?.trim()) {
        context.addIssue({ code: "custom", path: ["id_document_number"], message: "Enter the document number for the selected ID" });
      }
    }
  })
  .transform(normalizeOtherHost);

export const walkinSchema = visitorFieldsSchema.extend({
  purpose: z.string().trim().max(255, "Purpose must be 255 characters or fewer").optional(),
})
  .superRefine((values, context) => {
    validateOtherHost(values, context);
    if (values.is_vehicle && !values.vehicle_no?.trim()) {
      context.addIssue({ code: "custom", path: ["vehicle_no"], message: "Enter a vehicle number" });
    }
    if (values.id_document_type && values.id_document_type !== "none") {
      if (values.id_document_type === "other" && !values.id_document_name?.trim()) {
        context.addIssue({ code: "custom", path: ["id_document_name"], message: "Enter the document name" });
      }
      if (!values.id_document_number?.trim()) {
        context.addIssue({ code: "custom", path: ["id_document_number"], message: "Enter the document number for the selected ID" });
      }
    }
  })
  .transform(normalizeOtherHost);

export type VisitorFormValues = z.input<typeof visitorSchema>;
export type WalkinFormValues = z.input<typeof walkinSchema>;
