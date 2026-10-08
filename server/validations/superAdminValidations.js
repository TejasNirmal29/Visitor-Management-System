import { body, param } from "express-validator";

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
        .optional({ nullable: true, checkFalsy: true })
        .trim()
        .isLength({ max: 255 })
        .withMessage("Company name is too long"),

    body("department")
        .optional({ nullable: true, checkFalsy: true })
        .isUUID()
        .withMessage("Department must be a valid UUID"),

    body("position")
        .optional({ nullable: true, checkFalsy: true })
        .trim()
        .isLength({ max: 255 })
        .withMessage("Position is too long"),

    body("role")
        .optional({ checkFalsy: true })
        .trim()
        .isIn(["employee", "user"])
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

  body("slug")
    .trim()
    .toLowerCase()
    .notEmpty()
    .withMessage("Organization URL is required")
    .isLength({ min: 2, max: 200 })
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage("Organization URL must contain lowercase letters, numbers, and hyphens only"),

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
  
  body("admin_first_name")
    .trim()
    .notEmpty()
    .withMessage("First name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("First name must be between 2 and 100 characters"),

  body("admin_last_name")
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

  body("password")
    .optional()
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters")
    .matches(/^(?=.*[A-Z])(?=.*[!@#$%^&*])/)
    .withMessage(
      "Password must contain at least one uppercase letter and one special character (!@#$%^&*)"
    ),

  body("organization_id")
    .trim()
    .notEmpty()
    .withMessage("Organization id is required")
    .isUUID()
    .withMessage("Invalid organization id"),
];

export const PLAN_FEATURE_KEYS = [
  "walk_in_check_in",
  "pre_schedule_check_in",
  "email_notifications",
  "audit_logs",
  "role_based_access",
  "mfa_security",
  "smart_reports",
];

export const PLAN_SUPPORT_LEVELS = [
  "48/hrs Support",
  "24/hrs Support",
  "8/5 Dedicated Support",
];

const isValidFeaturesObject = (features) => {
  if (!features || typeof features !== "object" || Array.isArray(features)) {
    return false;
  }
  return Object.entries(features).every(
    ([key, enabled]) => PLAN_FEATURE_KEYS.includes(key) && typeof enabled === "boolean",
  );
};

export const addPlanValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Plan name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Plan name must be between 2 and 100 characters"),

  body("type")
    .trim()
    .notEmpty()
    .withMessage("Plan type is required")
    .isIn(["basic", "business", "enterprise"])
    .withMessage("Plan type must be basic, business, or enterprise"),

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
    .withMessage("Features must be a valid JSON object")
    .custom((features) => {
      if (!isValidFeaturesObject(features)) {
        throw new Error(
          `Features keys must be one of: ${PLAN_FEATURE_KEYS.join(", ")}`,
        );
      }
      return true;
    }),

  body("support")
    .optional()
    .isIn(PLAN_SUPPORT_LEVELS)
    .withMessage(
      `Support must be one of: ${PLAN_SUPPORT_LEVELS.join(", ")}`,
    ),

  body("description").optional().isString(),
  body("no_of_admins").optional().isInt({ min: 0 }),
];

export const getOrganizationValidator = [
  param("id")
    .isUUID()
    .withMessage("Invalid organization id"),
];

export const updateOrganizationValidator = [
  param("id")
    .isUUID()
    .withMessage("Invalid organization id"),

  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage("Organization name must be between 2 and 255 characters"),

  body("contactPerson")
    .optional()
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage("Contact person must be between 2 and 255 characters"),

  body("phone")
    .optional()
    .isMobilePhone("any")
    .withMessage("Invalid phone number"),

  body("email")
    .optional()
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(),

  body("gstin")
    .optional({ nullable: true })
    .matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{3}$/)
    .withMessage("Invalid GSTIN"),

  body("address")
    .optional()
    .trim(),

  body("city")
    .optional()
    .trim(),

  body("state")
    .optional()
    .trim(),

  body("country")
    .optional()
    .trim(),

  body("pincode")
    .optional()
    .trim(),

  body("planId")
    .optional()
    .isUUID()
    .withMessage("Invalid plan id"),

  body("is_active")
    .optional()
    .isBoolean()
    .withMessage("is_active must be a boolean"),
];

export const getPlanValidator = [
  param("id")
    .isUUID()
    .withMessage("Invalid plan id"),
];

export const editPlanValidator = [
  param("id")
    .isUUID()
    .withMessage("Invalid plan id"),

  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Plan name must be between 2 and 100 characters"),

  body("type")
    .optional()
    .trim()
    .isIn(["basic", "business", "enterprise"])
    .withMessage("Plan type must be basic, business, or enterprise"),

  body("no_users")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Number of users must be a positive integer"),

  body("no_visitors")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Number of visitors must be a positive integer"),

  body("storage")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Storage must be a positive integer"),

  body("price")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("Price must be a valid number"),

  body("features")
    .optional()
    .isObject()
    .withMessage("Features must be a valid JSON object")
    .custom((features) => {
      if (features === undefined) return true;
      if (!isValidFeaturesObject(features)) {
        throw new Error(
          `Features keys must be one of: ${PLAN_FEATURE_KEYS.join(", ")}`,
        );
      }
      return true;
    }),

  body("support")
    .optional()
    .isIn(PLAN_SUPPORT_LEVELS)
    .withMessage(
      `Support must be one of: ${PLAN_SUPPORT_LEVELS.join(", ")}`,
    ),

  body("description").optional().isString(),
  body("no_of_admins").optional().isInt({ min: 0 }),

  body("is_active")
    .optional()
    .isBoolean()
    .withMessage("is_active must be true or false"),
];

export const updateOrgAdminValidator = [
  param("id")
    .isUUID()
    .withMessage("Invalid admin id"),

  body("first_name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("First name must be between 2 and 100 characters"),

  body("last_name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Last name must be between 2 and 100 characters"),

  body("email")
    .optional()
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(),

  body("phone")
    .optional()
    .isMobilePhone("any")
    .withMessage("Invalid phone number"),

  body("organization_id")
    .optional()
    .isUUID()
    .withMessage("Invalid organization id"),

  body("birth_date")
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage("Invalid birth date"),

  body("is_active")
    .optional()
    .isBoolean()
    .withMessage("is_active must be a boolean"),
];
