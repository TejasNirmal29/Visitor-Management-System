import { body, param } from "express-validator";
import { EMAIL_NORMALIZE_OPTIONS, normalizeIndianPhone, personNamePattern } from "../utils/staffValidation.js";
import { PASSWORD_POLICY_MESSAGE, getPasswordPolicyError } from "../utils/passwordPolicy.js";
import { SUPPORTED_RAZORPAY_CURRENCIES, toRazorpaySubunits } from "../services/razorpayCurrency.js";

const validateCurrencyPrices = () => body("currency_prices")
  .optional({ nullable: true })
  .isObject()
  .withMessage("Currency prices must be an object")
  .custom((prices) => {
    if (prices == null) return true;
    const currencies = SUPPORTED_RAZORPAY_CURRENCIES.filter((currency) => currency !== "INR");
    for (const [currency, rawAmount] of Object.entries(prices)) {
      if (!currencies.includes(currency)) throw new Error(`Unsupported plan currency: ${currency}`);
      if (rawAmount == null || rawAmount === "") continue;
      try {
        toRazorpaySubunits(rawAmount, currency);
      } catch (error) {
        throw new Error(`${currency}: ${error.message}`);
      }
    }
    return true;
  });

const validPersonName = (field, label) => body(field)
    .trim()
    .customSanitizer((value) => String(value).replace(/\s+/g, " "))
    .isLength({ min: 2, max: 100 })
    .withMessage(`${label} must be between 2 and 100 characters`)
    .matches(personNamePattern)
    .withMessage(`${label} can contain letters, spaces, apostrophes, periods and hyphens only`);

const optionalPersonName = (field, label) => body(field)
    .optional()
    .trim()
    .customSanitizer((value) => String(value).replace(/\s+/g, " "))
    .isLength({ min: 2, max: 100 })
    .withMessage(`${label} must be between 2 and 100 characters`)
    .matches(personNamePattern)
    .withMessage(`${label} can contain letters, spaces, apostrophes, periods and hyphens only`);

const validIndianPhone = (field = "phone") => body(field)
    .trim()
    .custom((value, { req }) => {
      try { req.body[field] = normalizeIndianPhone(value); return true; } catch { return false; }
    })
    .withMessage("Enter a valid phone number (7–15 digits with optional country code)");

export const addEmployeeValidator = [
    
    validPersonName("first_name", "First name"),
    validPersonName("last_name", "Last name"),

    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required")
        .isEmail()
        .withMessage("Invalid email format"),

    validIndianPhone(),

    body("company")
        .optional({ nullable: true, checkFalsy: true })
        .trim()
        .isLength({ max: 255 })
        .withMessage("Company name is too long"),

    body("department")
        .if((value, { req }) => req.body.role !== "admin")
        .trim()
        .notEmpty()
        .withMessage("Department is required")
        .isUUID()
        .withMessage("Department must be a valid UUID"),

    body("department")
        .if((value, { req }) => req.body.role === "admin")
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
        .custom((val, { req }) => {
            if (val === "admin" && req.user?.role !== "admin") {
                throw new Error("Only organization admins can assign admin access");
            }
            return ["employee", "user", "admin"].includes(val);
        })
        .withMessage("Invalid role"),

    body("branch_id").optional({ nullable: true, checkFalsy: true }).isUUID().withMessage("Branch must be valid"),
    body("branch_ids").optional().isArray({ max: 50 }).withMessage("Select valid branches"),
    body("branch_ids.*").optional().isUUID().withMessage("Branch must be a valid UUID"),
    body("branch_assignments").optional().isArray({ max: 50 }).withMessage("Select valid branch assignments"),
    body("gate_ids").optional().isArray({ max: 50 }).withMessage("Select valid usual gates"),
    body("gate_ids.*").optional().isUUID().withMessage("Select valid usual gates"),
];

export const updateEmployeeValidator = [
    param("id").isUUID().withMessage("Invalid employee identifier"),
    validPersonName("first_name", "First name"),
    validPersonName("last_name", "Last name"),
    body("email").trim().isEmail().withMessage("Enter a valid email address"),
    validIndianPhone(),
    body("role").isIn(["admin", "employee", "user"]).withMessage("Select a valid organization role"),
    body("department").optional({ nullable: true, checkFalsy: true }).isUUID().withMessage("Department must be a valid UUID"),
    body("position").optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 255 }).withMessage("Position is too long"),
    body("company").optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 255 }).withMessage("Company name is too long"),
    body("birth_date").optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage("Enter a valid birth date"),
    body("branch_id").optional({ nullable: true, checkFalsy: true }).isUUID().withMessage("Branch must be valid"),
    body("branch_ids").optional().isArray({ max: 50 }).withMessage("Select valid branches"),
    body("branch_ids.*").optional().isUUID().withMessage("Branch must be a valid UUID"),
    body("branch_assignments").optional().isArray({ max: 50 }).withMessage("Select valid branch assignments"),
    body("gate_ids").optional().isArray({ max: 50 }).withMessage("Select valid usual gates"),
    body("gate_ids.*").optional().isUUID().withMessage("Select valid usual gates"),
];

export const organizationAdminValidators = [
    validPersonName("first_name", "First name"),
    validPersonName("last_name", "Last name"),
    body("email").trim().isEmail().withMessage("Enter a valid email address"),
    validIndianPhone(),
    body("department").optional({ nullable: true, checkFalsy: true }).isUUID().withMessage("Department must be a valid UUID"),
    body("position").optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 255 }).withMessage("Position is too long"),
    body("company").optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 255 }).withMessage("Company name is too long"),
    body("birth_date").optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage("Enter a valid birth date"),
    body("branch_id").optional({ nullable: true, checkFalsy: true }).isUUID().withMessage("Branch must be valid"),
    body("branch_ids").optional().isArray({ max: 50 }).withMessage("Select valid branches"),
    body("branch_ids.*").optional().isUUID().withMessage("Branch must be a valid UUID"),
    body("branch_assignments").optional().isArray({ max: 50 }).withMessage("Select valid branch assignments"),
    body("gate_ids").optional().isArray({ max: 50 }).withMessage("Select valid usual gates"),
    body("gate_ids.*").optional().isUUID().withMessage("Select valid usual gates"),
];

export const updateOrganizationAdminValidators = [
    param("id").isUUID().withMessage("Invalid admin identifier"),
    ...organizationAdminValidators,
];

export const setOrganizationAdminStatusValidators = [
    param("id").isUUID().withMessage("Invalid admin identifier"),
    body("is_active").isBoolean().withMessage("is_active must be true or false").toBoolean(),
];

export const makeMainAdminValidators = [
    param("id").isUUID().withMessage("Invalid admin identifier"),
];

export const addOrganizationValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Organization name is required")
    .isLength({ min: 2, max: 255 })
    .withMessage("Organization name must be between 2 and 255 characters"),

  validIndianPhone(),

  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(EMAIL_NORMALIZE_OPTIONS),

  body("slug")
    .trim()
    .toLowerCase()
    .notEmpty()
    .withMessage("Organization slug is required")
    .isLength({ min: 2, max: 200 })
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage("Organization slug must scontain lowercase letters, numbers, and hyphens only"),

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

  body("subscriptionEndsOn")
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage("Enter a valid subscription end date"),
  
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
    .normalizeEmail(EMAIL_NORMALIZE_OPTIONS),

  body("admin_phone")
    .trim()
    .notEmpty()
    .withMessage("Phone number is required")
    .isMobilePhone("any")
    .withMessage("Invalid phone number"),

  body("admin_password")
    .optional({ nullable: true, checkFalsy: true })
    .custom((value) => {
      const message = getPasswordPolicyError(value);
      if (message) throw new Error(message);
      return true;
    }).withMessage(PASSWORD_POLICY_MESSAGE),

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
  validPersonName("first_name", "First name"),
  validPersonName("last_name", "Last name"),

  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(EMAIL_NORMALIZE_OPTIONS),

  validIndianPhone(),

  body("password")
    .optional()
    .custom((value) => {
      const message = getPasswordPolicyError(value);
      if (message) throw new Error(message);
      return true;
    }).withMessage(PASSWORD_POLICY_MESSAGE),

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
  "basic_visitor_reports",
  "live_chat",
  "audit_logs",
  "role_based_access",
  "mfa_security",
  "smart_reports",
  "vehicle_records",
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
    .toLowerCase()
    .notEmpty()
    .withMessage("Plan type is required")
    .isLength({ min: 2, max: 50 })
    .withMessage("Plan type must be between 2 and 50 characters")
    .matches(/^[a-z][a-z0-9_-]*$/)
    .withMessage("Plan type must start with a letter and contain only lowercase letters, numbers, hyphens, or underscores"),

  body("no_users")
    .optional({ nullable: true })
    .isInt({ min: 1 })
    .withMessage("Number of users must be a positive integer"),

  body("no_visitors")
    .optional({ nullable: true })
    .isInt({ min: 1 })
    .withMessage("Number of visitors must be a positive integer"),

  body("storage")
    .optional({ nullable: true })
    .isInt({ min: 1 })
    .withMessage("Storage must be a positive integer (GB)"),

  body("price")
    .isFloat({ min: 0, max: 42949672.95 })
    .withMessage("Price cannot be negative and must be within supported range")
    .custom((price, { req }) => {
      const connectToRazorpay = req.body.connect_to_razorpay !== false && req.body.connect_to_razorpay !== "false";
      if (connectToRazorpay && Number(price) > 0 && Number(price) < 1) {
        throw new Error("Plans connected to Razorpay must cost at least ₹1");
      }
      if (connectToRazorpay && Number(price) === 0) {
        throw new Error("Free (₹0) plans cannot be connected to Razorpay recurring billing. Uncheck 'Connect to Razorpay' to create an offline/complimentary plan.");
      }
      return true;
    }),

  body("connect_to_razorpay")
    .optional()
    .isBoolean()
    .withMessage("Connect to Razorpay must be true or false"),

  validateCurrencyPrices(),

  body("list_price")
    .optional({ nullable: true })
    .isFloat({ min: 0 })
    .withMessage("List price must be a valid number"),

  body("billing_interval")
    .optional()
    .isIn(["month", "year"])
    .withMessage("Billing interval must be month or year"),

  body("trial_days")
    .optional()
    .isInt({ min: 0, max: 365 })
    .withMessage("Trial duration must be between 0 and 365 days"),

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

  body("is_public").optional().isBoolean().withMessage("Public signup visibility must be true or false"),

  body("description").optional().isString(),
  body("no_of_admins").optional({ nullable: true }).isInt({ min: 0 }),
  body("no_of_branches").optional({ nullable: true }).isInt({ min: 1 }),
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

  validIndianPhone().optional({ checkFalsy: true }),
  body("email")
    .optional()
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(EMAIL_NORMALIZE_OPTIONS),

  body("gstin")
    .optional({ nullable: true, checkFalsy: true })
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

  body("subscriptionEndsOn")
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage("Enter a valid subscription end date"),

  body("is_active")
    .optional()
    .isBoolean()
    .withMessage("is_active must be a boolean"),

  body("force_plan_override")
    .optional()
    .isBoolean()
    .withMessage("force_plan_override must be a boolean"),
];

export const updateMyOrganizationValidators = [
  body("name").trim().isLength({ min: 2, max: 255 }).withMessage("Organization name must be between 2 and 255 characters"),
  body("email").trim().isEmail().withMessage("Enter a valid organization email").normalizeEmail(EMAIL_NORMALIZE_OPTIONS),
  validIndianPhone(),
  body("address").optional({ checkFalsy: true }).trim().isLength({ max: 1000 }).withMessage("Address is too long"),
  body("city").trim().notEmpty().withMessage("City is required"),
  body("state").trim().notEmpty().withMessage("State is required"),
  body("country").trim().notEmpty().withMessage("Country is required"),
  body("pincode").trim().notEmpty().isLength({ max: 20 }).withMessage("Enter a valid pincode"),
  body("gstin").optional({ checkFalsy: true }).trim().matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{3}$/i).withMessage("Enter a valid GSTIN"),
];

export const updateMyOrganizationPaymentMethodValidators = [
  body("razorpay_payment_id")
    .isString()
    .matches(/^pay_[A-Za-z0-9]+$/)
    .withMessage("Invalid Razorpay payment reference"),
  body("razorpay_subscription_id")
    .isString()
    .matches(/^sub_[A-Za-z0-9]+$/)
    .withMessage("Invalid Razorpay subscription reference"),
  body("razorpay_signature")
    .isString()
    .matches(/^[a-fA-F0-9]{64}$/)
    .withMessage("Invalid Razorpay signature"),
];

export const verifyOrganizationRenewalValidators = [
  body("renewal_id").isUUID().withMessage("Invalid renewal reference"),
  body("razorpay_payment_id")
    .isString()
    .matches(/^pay_[A-Za-z0-9]+$/)
    .withMessage("Invalid Razorpay payment reference"),
  body("razorpay_subscription_id")
    .isString()
    .matches(/^sub_[A-Za-z0-9]+$/)
    .withMessage("Invalid Razorpay subscription reference"),
  body("razorpay_signature")
    .isString()
    .matches(/^[a-fA-F0-9]{64}$/)
    .withMessage("Invalid Razorpay signature"),
];

export const startOrganizationPlanUpgradeValidators = [
  body("plan_id").isUUID().withMessage("Choose a valid upgrade plan"),
  body("mode").isIn(["now", "renewal"]).withMessage("Choose upgrade now or at renewal"),
  body("allow_replacement").optional().isBoolean().withMessage("Invalid replacement authorization choice"),
];

export const verifyOrganizationPlanUpgradePaymentValidators = [
  body("renewal_id").isUUID().withMessage("Invalid plan change reference"),
  body("razorpay_order_id").isString().matches(/^order_[A-Za-z0-9]+$/).withMessage("Invalid Razorpay order reference"),
  body("razorpay_payment_id").isString().matches(/^pay_[A-Za-z0-9]+$/).withMessage("Invalid Razorpay payment reference"),
  body("razorpay_signature").isString().matches(/^[a-fA-F0-9]{64}$/).withMessage("Invalid Razorpay signature"),
];

export const abortOrganizationPlanUpgradeValidators = [
  body("renewal_id").isUUID().withMessage("Invalid plan change reference"),
];

export const reconcileOrganizationPlanUpgradeValidators = [
  body("renewal_id").isUUID().withMessage("Invalid plan change reference"),
];

export const verifyOrganizationSubscriptionStartValidators = [
  body("start_id").isUUID().withMessage("Invalid subscription checkout reference"),
  body("razorpay_payment_id").isString().matches(/^pay_[A-Za-z0-9]+$/).withMessage("Invalid Razorpay payment reference"),
  body("razorpay_subscription_id").isString().matches(/^sub_[A-Za-z0-9]+$/).withMessage("Invalid Razorpay subscription reference"),
  body("razorpay_signature").isString().matches(/^[a-fA-F0-9]{64}$/).withMessage("Invalid Razorpay signature"),
];

export const startOrganizationSubscriptionValidators = [
  body("plan_id").optional().isUUID().withMessage("Choose a valid subscription plan"),
];

export const getPlanValidator = [
  param("id")
    .isUUID()
    .withMessage("Invalid plan id"),
];

export const updateEnterpriseQuoteRequestValidator = [
  param("id").isUUID().withMessage("Invalid Enterprise quote request id"),
  body("status").isIn(["new", "contacted", "quoted", "converted", "closed"])
    .withMessage("Choose a valid Enterprise quote status"),
];

export const createEnterpriseOfferValidator = [
  body("organization_id").isUUID().withMessage("Choose a valid organization"),
  ...addPlanValidator,
];

export const updateEnterpriseOfferStatusValidator = [
  param("id").isUUID().withMessage("Invalid Enterprise offer id"),
  body("status").isIn(["draft", "quoted", "closed", "cancelled"])
    .withMessage("Choose a valid Enterprise offer status"),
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
    .toLowerCase()
    .isLength({ min: 2, max: 50 })
    .withMessage("Plan type must be between 2 and 50 characters")
    .matches(/^[a-z][a-z0-9_-]*$/)
    .withMessage("Plan type must start with a letter and contain only lowercase letters, numbers, hyphens, or underscores"),

  body("no_users")
    .optional({ nullable: true })
    .isInt({ min: 1 })
    .withMessage("Number of users must be a positive integer"),

  body("no_visitors")
    .optional({ nullable: true })
    .isInt({ min: 1 })
    .withMessage("Number of visitors must be a positive integer"),

  body("storage")
    .optional({ nullable: true })
    .isInt({ min: 1 })
    .withMessage("Storage must be a positive integer"),

  body("price")
    .optional()
    .isFloat({ min: 0, max: 42949672.95 })
    .withMessage("Price cannot be negative and must be within supported range")
    .custom((price, { req }) => {
      if (price === undefined) return true;
      const connectToRazorpay = req.body.connect_to_razorpay !== false && req.body.connect_to_razorpay !== "false";
      if (connectToRazorpay && Number(price) > 0 && Number(price) < 1) {
        throw new Error("Plans connected to Razorpay must cost at least ₹1");
      }
      if (connectToRazorpay && Number(price) === 0) {
        throw new Error("Free (₹0) plans cannot be connected to Razorpay recurring billing. Uncheck 'Connect to Razorpay' to create an offline/complimentary plan.");
      }
      return true;
    }),

  body("connect_to_razorpay")
    .optional()
    .isBoolean()
    .withMessage("Connect to Razorpay must be true or false"),

  validateCurrencyPrices(),

  body("razorpay_plan_id")
    .optional({ nullable: true, checkFalsy: true })
    .matches(/^plan_[A-Za-z0-9]+$/)
    .withMessage("Enter a valid Razorpay plan ID"),

  body("list_price")
    .optional({ nullable: true })
    .isFloat({ min: 0 })
    .withMessage("List price must be a valid number"),

  body("billing_interval")
    .optional()
    .isIn(["month", "year"])
    .withMessage("Billing interval must be month or year"),

  body("trial_days")
    .optional()
    .isInt({ min: 0, max: 365 })
    .withMessage("Trial duration must be between 0 and 365 days"),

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
  body("no_of_admins").optional({ nullable: true }).isInt({ min: 0 }),
  body("no_of_branches").optional({ nullable: true }).isInt({ min: 1 }),

  body("is_active")
    .optional()
    .isBoolean()
    .withMessage("is_active must be true or false"),
  body("is_public")
    .optional()
    .isBoolean()
    .withMessage("is_public must be true or false"),
];

export const updateOrgAdminValidator = [
  param("id")
    .isUUID()
    .withMessage("Invalid admin id"),

  optionalPersonName("first_name", "First name"),
  optionalPersonName("last_name", "Last name"),

  body("email")
    .optional()
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail(EMAIL_NORMALIZE_OPTIONS),

  body("phone").optional().custom((value, { req }) => {
    try { req.body.phone = normalizeIndianPhone(value); return true; } catch { return false; }
  }).withMessage("Enter a valid phone number (7–15 digits with optional country code)"),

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

  body("force_plan_override")
    .optional()
    .isBoolean()
    .withMessage("force_plan_override must be a boolean"),
];

export const updateFeedbackStatusValidator = [
  param("id").isUUID().withMessage("Invalid feedback id"),
  body("status")
    .isIn(["new", "in_review", "resolved"])
    .withMessage("Status must be one of: new, in_review, resolved"),
];
