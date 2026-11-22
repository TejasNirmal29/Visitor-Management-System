import { body } from "express-validator";
import { normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";

const normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase() : value;

const visitorName = (field, label) => body(`visitors.*.${field}`)
  .isString().withMessage(`${label} is required`)
  .bail()
  .custom((value) => {
    try {
      normalizePersonName(value, label);
      return true;
    } catch {
      return false;
    }
  }).withMessage(`Enter a valid ${label.toLowerCase()}`)
  .customSanitizer((value) => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value);

const preScheduleValidations = [
  body("visitors")
    .isArray({ min: 1 }).withMessage("Add at least one visitor")
    .bail()
    .custom((visitors) => visitors.every((visitor) => visitor && typeof visitor === "object" && !Array.isArray(visitor)))
    .withMessage("Each visitor must be an object with visitor details"),

  visitorName("first_name", "First name"),
  visitorName("last_name", "Last name"),

  body("visitors.*.phone")
    .isString().withMessage("Visitor phone number is required")
    .bail()
    .custom((value) => {
      try {
        normalizeIndianPhone(value);
        return true;
      } catch {
        return false;
      }
    }).withMessage("Enter a valid phone number (7–15 digits with optional country code)")
    .customSanitizer(normalizeIndianPhone),

  body("visitors.*.email")
    .isString().withMessage("Visitor email is required")
    .bail()
    .customSanitizer(normalizeEmail)
    .isEmail().withMessage("Enter a valid visitor email address"),

  body("visitors.*.company")
    .isString().withMessage("Visitor company is required")
    .bail()
    .trim()
    .notEmpty().withMessage("Visitor company is required")
    .isLength({ max: 255 }).withMessage("Company must be 255 characters or fewer"),

  body("visitors.*.position")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Visitor position must be text")
    .bail()
    .trim()
    .isLength({ max: 255 }).withMessage("Position must be 255 characters or fewer"),

  body("date_time")
    .isString().withMessage("Appointment date and time are required")
    .bail()
    .custom((value) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) && !Number.isNaN(Date.parse(value)))
    .withMessage("Enter a valid appointment date and time")
    .bail()
    .custom((value) => new Date(value).getTime() > Date.now())
    .withMessage("Appointment must be scheduled for a future date and time"),

  body("branch_id")
    .optional({ nullable: true, checkFalsy: true })
    .isUUID().withMessage("Select a valid branch"),

  body("gate_id")
    .optional({ nullable: true, checkFalsy: true })
    .isUUID().withMessage("Select a valid gate"),

  body().custom(({ employee_email, other_host }) => Boolean(other_host) || (typeof employee_email === "string" && employee_email.trim().length > 0))
    .withMessage("Select a host to meet"),

  body("employee_email")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Host email must be text")
    .bail()
    .customSanitizer(normalizeEmail)
    .isEmail().withMessage("Select a valid host email address"),

  body("other_host")
    .optional({ nullable: true })
    .isObject().withMessage("Other host details must be an object"),

  body("other_host.name")
    .if(body("other_host").exists())
    .isString().withMessage("Other host name is required")
    .bail()
    .custom((value, { req }) => {
      try {
        req.body.other_host.name = normalizePersonName(value, "Person to meet");
        return true;
      } catch {
        return false;
      }
    }).withMessage("Enter a valid other host name"),

  body("other_host.phone")
    .if(body("other_host").exists())
    .isString().withMessage("Other host phone number is required")
    .bail()
    .custom((value, { req }) => {
      try {
        req.body.other_host.phone = normalizeIndianPhone(value);
        return true;
      } catch {
        return false;
      }
    }).withMessage("Enter a valid phone number (7–15 digits with optional country code) for the other host"),

  body("other_host.email")
    .if(body("other_host").exists())
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Other host email must be text")
    .bail()
    .customSanitizer(normalizeEmail)
    .isEmail().withMessage("Enter a valid other host email address"),

  body("visitor_otp_email")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Verified visitor email must be text")
    .bail()
    .customSanitizer(normalizeEmail)
    .isEmail().withMessage("Enter a valid verified visitor email address"),

  body("visitor_otp")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Visitor verification code must be text")
    .bail()
    .trim()
    .matches(/^\d{6}$/).withMessage("Enter the 6-digit verification code"),
];

export { preScheduleValidations };
