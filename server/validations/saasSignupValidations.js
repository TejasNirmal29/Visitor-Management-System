import { body } from "express-validator";
import { PASSWORD_POLICY_MESSAGE, getPasswordPolicyError } from "../utils/passwordPolicy.js";
import { EMAIL_NORMALIZE_OPTIONS, normalizeIndianPhone } from "../utils/staffValidation.js";

const personName = (field, label) => body(field).trim().isLength({ min: 2, max: 100 }).withMessage(`${label} must be between 2 and 100 characters`);
const phone = (field) => body(field).trim().custom((value, { req }) => {
  try { req.body[field] = normalizeIndianPhone(value); return true; } catch { return false; }
}).withMessage("Enter a valid phone number (7–15 digits with optional country code)");

export const startSignupCheckoutValidation = [
  body("currency").customSanitizer((value) => {
    const currency = typeof value === "string" ? value.trim().toUpperCase() : "";
    return ["INR", "EUR", "USD", "JPY", "GBP"].includes(currency) ? currency : "USD";
  }),
  body("tier").trim().toLowerCase().matches(/^[a-z][a-z0-9]*_(monthly|yearly)$/).withMessage("Select a valid subscription tier"),
  body("name").trim().isLength({ min: 2, max: 255 }).withMessage("Organization name must be between 2 and 255 characters"),
  body("slug").trim().toLowerCase().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).isLength({ min: 2, max: 200 }).withMessage("Use lowercase letters, numbers, and hyphens for the organization URL"),
  body("email").trim().isEmail().normalizeEmail(EMAIL_NORMALIZE_OPTIONS).withMessage("Enter a valid organization email"),
  phone("phone"),
  body("gstin").optional({ nullable: true, checkFalsy: true }).customSanitizer((value) => String(value).trim().toUpperCase()).matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{3}$/).withMessage("Enter a valid GSTIN"),
  body("address").optional({ nullable: true }).isString().isLength({ max: 1000 }),
  body("city").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("state").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("country").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("pincode").optional({ nullable: true }).isString().isLength({ max: 20 }),
  body("planId").isUUID().withMessage("Select a valid subscription plan"),
  personName("admin_first_name", "First name"),
  personName("admin_last_name", "Last name"),
  // Preserve provider-specific characters (for example Gmail dots and +tags).
  body("admin_email").trim().isEmail().normalizeEmail(EMAIL_NORMALIZE_OPTIONS).withMessage("Enter a valid admin email"),
  phone("admin_phone"),
  body("admin_password").custom((value) => {
    const message = getPasswordPolicyError(value);
    if (message) throw new Error(message);
    return true;
  }).withMessage(PASSWORD_POLICY_MESSAGE),
];

export const startSignupTrialValidation = [
  body("currency").optional().customSanitizer((value) => {
    const currency = typeof value === "string" ? value.trim().toUpperCase() : "";
    return ["INR", "EUR", "USD", "JPY", "GBP"].includes(currency) ? currency : "INR";
  }),
  body("tier").optional({ nullable: true }).trim().toLowerCase().matches(/^[a-z][a-z0-9]*_(monthly|yearly)$/).withMessage("Select a valid subscription tier"),
  body("name").trim().isLength({ min: 2, max: 255 }).withMessage("Organization name must be between 2 and 255 characters"),
  body("slug").trim().toLowerCase().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).isLength({ min: 2, max: 200 }).withMessage("Use lowercase letters, numbers, and hyphens for the organization URL"),
  body("email").trim().isEmail().normalizeEmail(EMAIL_NORMALIZE_OPTIONS).withMessage("Enter a valid organization email"),
  phone("phone"),
  body("gstin").optional({ nullable: true, checkFalsy: true }).customSanitizer((value) => String(value).trim().toUpperCase()).matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{3}$/).withMessage("Enter a valid GSTIN"),
  body("address").optional({ nullable: true }).isString().isLength({ max: 1000 }),
  body("city").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("state").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("country").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("pincode").optional({ nullable: true }).isString().isLength({ max: 20 }),
  body("planId").optional({ nullable: true }).isUUID().withMessage("Select a valid subscription plan"),
  personName("admin_first_name", "First name"),
  personName("admin_last_name", "Last name"),
  // Preserve provider-specific characters (for example Gmail dots and +tags).
  body("admin_email").trim().isEmail().normalizeEmail(EMAIL_NORMALIZE_OPTIONS).withMessage("Enter a valid admin email"),
  phone("admin_phone"),
  body("admin_password").custom((value) => {
    const message = getPasswordPolicyError(value);
    if (message) throw new Error(message);
    return true;
  }).withMessage(PASSWORD_POLICY_MESSAGE),
];

export const verifySignupPaymentValidation = [
  body("signup_id").isUUID().withMessage("Invalid signup reference"),
  body("razorpay_payment_id").isString().matches(/^pay_[A-Za-z0-9]+$/).withMessage("Invalid Razorpay payment reference"),
  body("razorpay_subscription_id").isString().matches(/^sub_[A-Za-z0-9]+$/).withMessage("Invalid Razorpay subscription reference"),
  body("razorpay_signature").isString().matches(/^[a-fA-F0-9]{64}$/).withMessage("Invalid Razorpay signature"),
];

export const enterpriseQuoteRequestValidation = [
  body("organization_name").trim().isLength({ min: 2, max: 255 }).withMessage("Organization name must be between 2 and 255 characters"),
  body("contact_name").trim().isLength({ min: 2, max: 201 }).withMessage("Contact name must be between 2 and 201 characters"),
  body("contact_email").trim().customSanitizer((value) => String(value).toLowerCase()).isEmail().withMessage("Enter a valid work email"),
  phone("phone"),
  body("requested_users").isInt({ min: 1, max: 100000 }).withMessage("Enter the expected number of users"),
  body("requested_admins").isInt({ min: 1, max: 10000 }).withMessage("Enter the expected number of super admins"),
  body("expected_visitors_per_month").isInt({ min: 1, max: 100000000 }).withMessage("Enter the expected monthly visitor volume"),
  body("requested_storage_gb").isInt({ min: 1, max: 1000000 }).withMessage("Enter the requested storage in GB"),
  body("billing_interval").isIn(["month", "year"]).withMessage("Choose monthly or annual billing"),
  body("requirements").optional({ nullable: true }).isString().isLength({ max: 2000 }).withMessage("Requirements cannot exceed 2,000 characters"),
];
