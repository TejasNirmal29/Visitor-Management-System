import z from "zod";
import { indianPhoneSchema, personNameSchema } from "./staffFields";

/** Organization-scoped create and edit forms for the Teams module. */
export const addOrgAdminSchema = z.object({
  first_name: personNameSchema("First name"),
  last_name: personNameSchema("Last name"),
  email: z.string().email("Enter a valid email"),
  phone: indianPhoneSchema,
});

export const editOrgAdminSchema = z.object({
  first_name: personNameSchema("First name"),
  last_name: personNameSchema("Last name"),
  email: z.string().email("Enter a valid email"),
  phone: indianPhoneSchema,
  birth_date: z.string().optional().or(z.literal("")),
});

export type AddOrgAdminFormValues = z.infer<typeof addOrgAdminSchema>;
export type EditOrgAdminFormValues = z.infer<typeof editOrgAdminSchema>;
