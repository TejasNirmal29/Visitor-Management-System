import ApiError from "./ApiError.js";

const PERSON_NAME_PATTERN = /^[\p{L}][\p{L}\p{M}]*(?:[ '\u2019.-][\p{L}\p{M}]+)*$/u;
const PHONE_PATTERN = /^\d{7,15}$/;

export const normalizePersonName = (value, label) => {
  const normalized = String(value ?? "").trim().replace(/\s+/g, " ");
  if (normalized.length < 2 || normalized.length > 100 || !PERSON_NAME_PATTERN.test(normalized)) {
    throw new ApiError(400, `${label} must contain 2–100 letters; spaces, apostrophes, periods and hyphens are allowed`);
  }
  return normalized;
};

export const normalizeIndianPhone = (value) => {
  let digits = String(value ?? "").trim().replace(/[\s().-]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("+")) digits = digits.slice(1);
  if (!PHONE_PATTERN.test(digits)) {
    throw new ApiError(400, "Enter a valid phone number (7–15 digits with optional country code)");
  }
  return digits;
};

export const normalizePhone = normalizeIndianPhone;
export const phonePattern = PHONE_PATTERN;

export const personNamePattern = PERSON_NAME_PATTERN;

export const EMAIL_NORMALIZE_OPTIONS = {
  gmail_remove_dots: false,
  gmail_remove_subaddress: false,
  outlookdotcom_remove_subaddress: false,
  yahoo_remove_subaddress: false,
  icloud_remove_subaddress: false,
};

