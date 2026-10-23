import { body } from "express-validator";
import { PASSWORD_POLICY_MESSAGE, getPasswordPolicyError } from "../utils/passwordPolicy.js";
import { normalizeIndianPhone } from "../utils/staffValidation.js";

const personName = (field, label) => body(field).trim().isLength({ min: 2, max: 100 }).withMessage(`${label} must be between 2 and 100 characters`);
const phone = (field) => body(field).trim().custom((value, { req }) => {
  try { req.body[field] = normalizeIndianPhone(value); return true; } catch { return false; }
}).withMessage("Enter a valid 10-digit Indian mobile number");

export const startSignupCheckoutValidation = [
  body("name").trim().isLength({ min: 2, max: 255 }).withMessage("Organization name must be between 2 and 255 characters"),
  body("slug").trim().toLowerCase().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).isLength({ min: 2, max: 200 }).withMessage("Use lowercase letters, numbers, and hyphens for the organization URL"),
  body("email").trim().isEmail().normalizeEmail().withMessage("Enter a valid organization email"),
  phone("phone"),
  body("gstin").optional({ nullable: true, checkFalsy: true }).matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{3}$/).withMessage("Enter a valid GSTIN"),
  body("address").optional({ nullable: true }).isString().isLength({ max: 1000 }),
  body("city").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("state").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("country").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("pincode").optional({ nullable: true }).isString().isLength({ max: 20 }),
  body("planId").isUUID().withMessage("Select a valid subscription plan"),
  body("quantity").isInt({ min: 1, max: 10000 }).withMessage("Choose a valid number of user seats"),
  personName("admin_first_name", "First name"),
  personName("admin_last_name", "Last name"),
  body("admin_email").trim().isEmail().normalizeEmail().withMessage("Enter a valid admin email"),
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
