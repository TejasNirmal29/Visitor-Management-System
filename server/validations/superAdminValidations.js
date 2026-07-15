import { body } from "express-validator";

export const addEmployeeValidator = [
    
    body("first_name")
        .trim()
        .notEmpty()
        .withMessage("First name is required")
        .isLength({ min: 2 })
        .withMessage("First name must be at least 2 characters"),

    body("last_name")
        .trim()
        .notEmpty()
        .withMessage("Last name is required")
        .isLength({ min: 2 })
        .withMessage("Last name must be at least 2 characters"),

    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required")
        .isEmail()
        .withMessage("Invalid email format"),

    body("phone")
        .trim()
        .notEmpty()
        .withMessage("Phone number is required")
        .isMobilePhone("en-IN")
        .withMessage("Invalid Indian phone number"),

    body("company")
        .trim()
        .notEmpty()
        .withMessage("Company name is required"),

    body("department")
        .notEmpty()
        .withMessage("Department is required")
        .isUUID()
        .withMessage("Department must be a valid UUID"),

    body("position")
        .trim()
        .notEmpty()
        .withMessage("Position is required"),

    body("role")
        .trim()
        .notEmpty()
        .withMessage("Role is required")
        .isIn(["employee", "visitor", "user", "super_admin"])
        .withMessage("Invalid role")
];

export const addOrganizationValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Organization name is required")
    .isLength({ min: 2, max: 255 })
    .withMessage("Organization name must be between 2 and 255 characters"),

  body("phone")
    .trim()
    .notEmpty()
    .withMessage("Phone number is required")
    .isMobilePhone("any")
    .withMessage("Invalid phone number"),

  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(),

  body("gstin")
    .optional({ nullable: true, checkFalsy: true })
    .matches(
      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{3}$/
    )
    .withMessage("Invalid GSTIN"),

  body("address")
    .trim()
    .optional(),
    

  body("city")
    .trim()
    .optional(),

  body("state")
    .trim()
    .optional(),

  body("country")
    .trim()
    .optional(),

  body("pincode")
    .trim()
    .optional(),

  body("planId")
    .notEmpty()
    .withMessage("Plan is required")
    .isUUID()
    .withMessage("Invalid Plan ID"),
  
  body("first_name")
    .trim()
    .notEmpty()
    .withMessage("First name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("First name must be between 2 and 100 characters"),

  body("last_name")
    .trim()
    .notEmpty()
    .withMessage("Last name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Last name must be between 2 and 100 characters"),

  body("admin_email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(),

  body("admin_phone")
    .trim()
    .notEmpty()
    .withMessage("Phone number is required")
    .isMobilePhone("any")
    .withMessage("Invalid phone number"),

  body("admin_address")
    .trim()
    .optional(),

  body("admin_city")
    .trim()
    .optional(),

  body("admin_state")
    .trim()
    .optional(),

  body("admin_country")
    .trim()
    .optional(),

  body("admin_pincode")
    .trim()
    .optional()
];

export const addOrgAdminValidator = [
  body("first_name")
    .trim()
    .notEmpty()
    .withMessage("First name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("First name must be between 2 and 100 characters"),

  body("last_name")
    .trim()
    .notEmpty()
    .withMessage("Last name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Last name must be between 2 and 100 characters"),

  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(),

  body("phone")
    .trim()
    .notEmpty()
    .withMessage("Phone number is required")
    .isMobilePhone("any")
    .withMessage("Invalid phone number"),

  body("address")
    .trim()
    .optional(),

  body("city")
    .trim()
    .optional(),

  body("state")
    .trim()
    .optional(),

  body("country")
    .trim()
    .optional(),

  body("pincode")
    .trim()
    .optional(),
    

  
];

export const addPlanValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Plan name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Plan name must be between 2 and 100 characters"),

  body("type")
    .notEmpty()
    .withMessage("Plan type is required")
    .isIn(["basic", "business", "enterprise"])
    .withMessage("Plan type must be basic, business or enterprise"),

  body("no_users")
    .notEmpty()
    .withMessage("Number of users is required")
    .isInt({ min: 1 })
    .withMessage("Number of users must be a positive integer"),

  body("no_visitors")
    .notEmpty()
    .withMessage("Number of visitors is required")
    .isInt({ min: 1 })
    .withMessage("Number of visitors must be a positive integer"),

  body("storage")
    .notEmpty()
    .withMessage("Storage is required")
    .isInt({ min: 1 })
    .withMessage("Storage must be a positive integer (GB)"),

  body("price")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("Price must be a valid number"),

  body("features")
    .notEmpty()
    .withMessage("Features are required")
    .isObject()
    .withMessage("Features must be a valid JSON object"),
];