import { z } from "zod";

const personNamePattern = /^[\p{L}][\p{L}\p{M}]*(?:[ '\u2019.-][\p{L}\p{M}]+)*$/u;

export const personNameSchema = (label: string) => z.string()
  .trim()
  .min(2, `${label} must be at least 2 characters`)
  .max(100, `${label} must be 100 characters or fewer`)
  .transform((value) => value.replace(/\s+/g, " "))
  .refine((value) => personNamePattern.test(value), `${label} can contain letters, spaces, apostrophes, periods and hyphens only`);

export const normalizePhoneInput = (value: string) => {
  let digits = value.trim().replace(/[\s().-]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("+")) digits = digits.slice(1);
  return digits;
};

export const indianPhoneSchema = z.string()
  .trim()
  .refine((value) => /^\d{7,15}$/.test(normalizePhoneInput(value)), "Enter a valid phone number (7–15 digits with optional country code)")
  .transform(normalizePhoneInput);

export const phoneSchema = indianPhoneSchema;

export const employeeVehicleNumberSchema = z.string()
  .trim()
  .max(64, "Vehicle registration must be 64 characters or fewer")
  .regex(
    /^(?:[A-Z]{2}[\s\-]*(?:\d{1,2}[\s\-]*)?(?:TEMP|TR|TMP|[A-Z]{0,3})[\s\-]*\d{1,4}[A-Z]?|\d{2}[\s\-]*BH[\s\-]*\d{4}[\s\-]*[A-Z]{1,2}|\d{1,3}[\s\-]*(?:CD|CC|UN)[\s\-]*\d{1,4})$/i,
    "Enter a valid vehicle registration number, for example KA01AB1234, DL-01-TEMP-1234, or 22BH1234AA"
  );
