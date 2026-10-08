
import { body } from "express-validator"

const registerValidation = [
    body("first_name")
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage("First name must be at least 2 characters"),

    body("last_name")
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage("Last name must be at least 2 characters"),

    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required")
        .isEmail()
        .withMessage("Invalid email format"),

    body("password")
        .trim()
        .notEmpty()
        .withMessage("Password is required")
        .isLength({ min: 6 })
        .withMessage("Password must be at least 6 characters")
        .matches(/^(?=.*[A-Z])(?=.*[!@#$%^&*])/)
        .withMessage("Password must contain at least one uppercase letter and one special character"),

    body("role")
        .optional()
        .isIn(["super_admin"])
        .withMessage("Only super_admin can be created via this route"),

    body("phone")
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 10, max: 15 })
        .withMessage("Phone must be between 10 and 15 digits"),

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
        .isLength({ min: 8, max: 128 })
        .withMessage("New password must be between 8 and 128 characters")
        .matches(/^(?=.*[A-Z])(?=.*[!@#$%^&*])/)
        .withMessage("New password must contain an uppercase letter and a special character"),
]

const resetPassValidation =[
     body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required")
        .isEmail()
        .withMessage("Invalid email format"),

body("newPassword")
  .trim()
  .notEmpty()
  .withMessage("Password is required")
  .isLength({ min: 6 })
  .withMessage("Password must be at least 6 characters")
  .matches(/^(?=.*[A-Z])(?=.*[!@#$%^&*])/)
  .withMessage(
    "Password must contain at least one uppercase letter and one special character"
  ),

body("confirmPassword")
  .trim()
  .notEmpty()
  .withMessage("Confirm password is required")
  .isLength({ min: 6 })
  .withMessage("Confirm password must be at least 6 characters")
  .matches(/^(?=.*[A-Z])(?=.*[!@#$%^&*])/)
  .withMessage(
    "Confirm password must contain at least one uppercase letter and one special character"
  )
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
    setAuthWaysValidation
}
