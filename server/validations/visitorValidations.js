import { body } from "express-validator";
import { normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";

const normalizeFormBoolean = (field) => body(field).custom((value, { req }) => {
  const normalized = typeof value === "boolean" ? String(value) : value;
  if (normalized !== "true" && normalized !== "false") return false;
  req.body[field] = normalized;
  return true;
}).withMessage(`${field} must be true or false`);

const checkInValidations = [
  body("first_name")
    .isString().withMessage("First name is required")
    .bail()
    .custom((value, { req }) => {
      try {
        req.body.first_name = normalizePersonName(value, "First name");
        return true;
      } catch {
        return false;
      }
    }).withMessage("Enter a valid first name (2–100 characters)"),

  body("last_name")
    .isString().withMessage("Last name is required")
    .bail()
    .custom((value, { req }) => {
      try {
        req.body.last_name = normalizePersonName(value, "Last name");
        return true;
      } catch {
        return false;
      }
    }).withMessage("Enter a valid last name (2–100 characters)"),

  body("phone")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Phone number must be text")
    .bail()
    .trim()
    .customSanitizer((value) => value ? value.replace(/[\s().-]/g, "") : "")
    .custom((value) => !value || /^\+?[0-9]{7,15}$/.test(value))
    .withMessage("Enter a valid phone number (7–15 digits with optional country code)"),

  body("email")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Email must be text")
    .bail()
    .trim()
    .customSanitizer((value) => value ? value.toLowerCase() : "")
    .custom((value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    .withMessage("Enter a valid email address"),

  body("branch_id")
    .isUUID().withMessage("Select an active branch for check-in"),

  body("gate_id")
    .optional({ nullable: true, checkFalsy: true })
    .isUUID().withMessage("Select a valid gate for the chosen branch"),

  body("visitor_otp")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Visitor verification code must be text")
    .bail()
    .trim()
    .matches(/^\d{6}$/)
    .withMessage("Enter the 6-digit visitor verification code"),

  body("company")
    .custom((value, { req }) => {
      if (req.body.visitor_profile_id && (value == null || value === "")) return true;
      return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 255;
    }).withMessage("Company is required and must be 255 characters or fewer")
    .customSanitizer((value) => typeof value === "string" ? value.trim() : value),

  body("position")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Position must be text")
    .bail()
    .trim()
    .isLength({ max: 255 }).withMessage("Position must be 255 characters or fewer"),

  body("purpose")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Purpose must be text")
    .bail()
    .trim()
    .isLength({ max: 255 }).withMessage("Purpose must be 255 characters or fewer"),

  body("employee_id")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Select an employee to meet")
    .bail()
    .trim()
    .custom((value) => !value || value === "other" || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
    .withMessage("Select a valid employee"),

  body("other_person_name")
    .custom((value, { req }) => {
      if (req.body.employee_id !== "other") return true;
      try {
        req.body.other_person_name = normalizePersonName(value, "Person to meet");
        return true;
      } catch {
        return false;
      }
    }).withMessage("Enter a valid name for the person you are meeting"),

  body("other_person_phone")
    .custom((value, { req }) => {
      if (req.body.employee_id !== "other") return true;
      try {
        req.body.other_person_phone = normalizeIndianPhone(value);
        return true;
      } catch {
        return false;
      }
    }).withMessage("Enter a valid phone number (7–15 digits with optional country code) for the person you are meeting"),

  body("other_person_email")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Other host email must be text")
    .bail()
    .trim()
    .customSanitizer((value) => value.toLowerCase())
    .isEmail().withMessage("Enter a valid email address for the person you are meeting"),

  normalizeFormBoolean("is_laptop"),
  normalizeFormBoolean("is_vehicle"),

  body("make")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Laptop make must be text")
    .bail()
    .trim()
    .isLength({ max: 255 }).withMessage("Laptop make must be 255 characters or fewer"),

  body("model")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Laptop model must be text")
    .bail()
    .trim()
    .isLength({ max: 255 }).withMessage("Laptop model must be 255 characters or fewer"),

  body("serial_no")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Laptop serial number must be text")
    .bail()
    .trim()
    .isLength({ max: 255 }).withMessage("Laptop serial number must be 255 characters or fewer"),

  body("vehicle_no")
    .custom((value, { req }) => req.body.is_vehicle !== "true" || (typeof value === "string" && value.trim().length > 0))
    .withMessage("Enter a vehicle number when registering a vehicle"),

  body("vehicle_no")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Vehicle number must be text")
    .bail()
    .trim()
    .isLength({ max: 32 }).withMessage("Vehicle number must be 32 characters or fewer"),

  body("update_visitor_profile")
    .optional({ nullable: true })
    .isIn(["true", "false", true, false])
    .withMessage("Visitor profile update choice must be true or false"),

  body("visitor_profile_id")
    .optional({ nullable: true, checkFalsy: true })
    .isUUID().withMessage("Visitor profile reference must be a valid ID"),

  body("disclaimer_accepted")
    .optional({ nullable: true })
    .isIn(["true", "false", true, false])
    .withMessage("Disclaimer acceptance must be true or false"),

  body("platform_terms_accepted")
    .optional({ nullable: true })
    .isIn(["true", "false", true, false])
    .withMessage("Platform terms acceptance must be true or false"),

  body("platform_terms_version")
    .optional({ nullable: true, checkFalsy: true })
    .isString().trim().isLength({ max: 32 })
    .withMessage("Platform terms version must be 32 characters or fewer"),
];

export { checkInValidations };
