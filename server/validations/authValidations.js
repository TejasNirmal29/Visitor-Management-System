
import { body } from "express-validator"
import { normalizeIndianPhone, personNamePattern } from "../utils/staffValidation.js";
import { PASSWORD_POLICY_MESSAGE, getPasswordPolicyError } from "../utils/passwordPolicy.js";

const updateMeValidation = [
    body().custom((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            throw new Error("Profile data must be an object");
        }

        const allowedFields = new Set([
            "first_name",
            "last_name",
            "phone",
            "birth_date",
            "position",
            "company",
            "department",
            "role",
        ]);
        if (Object.keys(value).some((field) => !allowedFields.has(field))) {
            throw new Error("Profile data contains an unsupported field");
        }

        if (!["first_name", "last_name", "phone", "birth_date", "position", "company", "department"]
            .some((field) => Object.prototype.hasOwnProperty.call(value, field))) {
            throw new Error("Provide at least one profile field to update");
        }

        return true;
    }),

    body("first_name")
        .optional()
        .isString().withMessage("First name must be text")
        .bail()
        .trim()
        .customSanitizer((value) => value.replace(/\s+/g, " "))
        .isLength({ min: 2, max: 100 }).withMessage("First name must be between 2 and 100 characters")
        .matches(personNamePattern).withMessage("First name can contain letters, spaces, apostrophes, periods and hyphens only"),

    body("last_name")
        .optional()
        .isString().withMessage("Last name must be text")
        .bail()
        .trim()
        .customSanitizer((value) => value.replace(/\s+/g, " "))
        .isLength({ min: 2, max: 100 }).withMessage("Last name must be between 2 and 100 characters")
        .matches(personNamePattern).withMessage("Last name can contain letters, spaces, apostrophes, periods and hyphens only"),

    body("phone")
        .optional({ nullable: true })
        .isString().withMessage("Phone number must be text")
        .bail()
        .custom((value, { req }) => {
            try {
                req.body.phone = normalizeIndianPhone(value);
                return true;
            } catch {
                return false;
            }
        }).withMessage("Enter a valid phone number (7–15 digits with optional country code)"),

    body("birth_date")
        .optional({ nullable: true })
        .isISO8601({ strict: true, strictSeparator: true })
        .withMessage("Enter a valid birth date"),

    body("position")
        .optional({ nullable: true })
        .isString().withMessage("Position must be text")
        .bail()
        .trim()
        .isLength({ max: 255 }).withMessage("Position must be 255 characters or fewer"),

    body("company")
        .optional({ nullable: true })
        .isString().withMessage("Company must be text")
        .bail()
        .trim()
        .isLength({ max: 255 }).withMessage("Company must be 255 characters or fewer"),

    body("department")
        .optional({ nullable: true, checkFalsy: true })
        .isUUID().withMessage("Department must be a valid ID"),

    body("role")
        .optional()
        .custom((value, { req }) => value === req.user?.role)
        .withMessage("Role cannot be changed through profile updates"),
]

const registerValidation = [
    body("first_name")
        .trim()
        .customSanitizer((value) => String(value).replace(/\s+/g, " "))
        .isLength({ min: 2, max: 100 })
        .withMessage("First name must be between 2 and 100 characters")
        .matches(personNamePattern)
        .withMessage("First name can contain letters, spaces, apostrophes, periods and hyphens only"),

    body("last_name")
        .trim()
        .customSanitizer((value) => String(value).replace(/\s+/g, " "))
        .isLength({ min: 2, max: 100 })
        .withMessage("Last name must be between 2 and 100 characters")
        .matches(personNamePattern)
        .withMessage("Last name can contain letters, spaces, apostrophes, periods and hyphens only"),

    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required")
        .isEmail()
        .withMessage("Invalid email format"),

    body("password")
        .notEmpty()
        .withMessage("Password is required")
        .custom((value) => {
            const message = getPasswordPolicyError(value);
            if (message) throw new Error(message);
            return true;
        }).withMessage(PASSWORD_POLICY_MESSAGE),

    body("role")
        .optional()
        .isIn(["super_admin"])
        .withMessage("Only super_admin can be created via this route"),

    body("phone")
        .trim()
        .notEmpty()
        .withMessage("Phone number is required")
        .custom((value, { req }) => {
            try { req.body.phone = normalizeIndianPhone(value); return true; }
            catch { return false; }
        })
        .withMessage("Enter a valid phone number (7–15 digits with optional country code)"),

    body("birth_date")
        .optional({ checkFalsy: true })
        .isISO8601()
        .withMessage("Invalid birth date"),
]


const loginValidation = [
    body("email")
        .notEmpty()
        .withMessage("Email is required")
        .isEmail()
        .withMessage("Invalid email"),

    body("password")
        .notEmpty()
        .withMessage("Password is required")
]

const changePassValidation = [
    body("old_pass")
        .notEmpty()
        .withMessage("Current password is required"),
    body("new_pass")
        .notEmpty()
        .custom((value) => {
            const message = getPasswordPolicyError(value);
            if (message) throw new Error(message);
            return true;
        }).withMessage(PASSWORD_POLICY_MESSAGE),
]

const resetPassValidation =[
body("token")
  .trim()
  .matches(/^[A-Za-z0-9_-]{43}$/)
  .withMessage("This reset link is invalid or expired. Request a new one."),

body("newPassword")
  .notEmpty()
  .withMessage("Password is required")
  .custom((value) => {
    const message = getPasswordPolicyError(value);
    if (message) throw new Error(message);
    return true;
  }).withMessage(PASSWORD_POLICY_MESSAGE),

body("confirmPassword")
  .notEmpty()
  .withMessage("Confirm password is required")
  .custom((value, { req }) => {
    if (value !== req.body.newPassword) {
      throw new Error("Passwords do not match");
    }

    return true;
  }),



]

const setAuthWaysValidation = [
    body("is_2fa_enabled")
    .optional()
    .isBoolean()
    .withMessage("is_2fa_enabled must be a boolean")
    .toBoolean(),

    body("is_otp_authentication_email")
    .optional()
    .isBoolean()
    .withMessage("is_otp_authentication_email must be a boolean")
    .toBoolean(),
]




export{
    registerValidation,
    loginValidation,
    changePassValidation,
    resetPassValidation,
    setAuthWaysValidation,
    updateMeValidation,
}
