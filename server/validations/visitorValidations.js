import { body } from "express-validator"

const checkInValidations = [
    body("first_name")
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage("First name is required"),

    body("last_name")
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage("Last name is required"),

    body("phone")
        .trim()
        .isLength({ min: 10, max: 32 })
        .withMessage("Enter a valid phone number"),

    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required")
        .isEmail()
        .withMessage("Invalid email format"),

    body("password").optional({ checkFalsy: true }).isLength({ min: 6 })
        .withMessage("Password must be at least 6 characters"),

    body("role")
        .optional()
        .isIn(["super_admin", "employee", "receptionist","visitor"])
        .withMessage("Invalid role"),
    body("update_visitor_profile")
        .optional({ checkFalsy: true })
        .isBoolean()
        .withMessage("Visitor profile update choice must be boolean"),
    body("position")
        .optional()
        .isString()
        .withMessage("Position must be string"),

    body("company")
        .notEmpty()
        .withMessage("Company is required"),

    body("employee_id")
        .notEmpty()
        .withMessage("Employee ID is required"),

    body("other_person_name").optional({ checkFalsy: true }).isString(),
    body("other_person_phone").optional({ checkFalsy: true }).isString(),
    body("other_person_email").optional({ checkFalsy: true }).isEmail(),

    body("is_laptop")
        .isBoolean()
        .withMessage("is_laptop must be boolean"),

    body("is_vehicle")
        .isBoolean()
        .withMessage("is_vehicle must be boolean"),

    body("make")
        .optional({ nullable: true })
        .isString()
        .withMessage("Laptop make must be string"),

    body("model")
        .optional({ nullable: true })
        .isString()
        .withMessage("Laptop model must be string"),

    body("serial_no")
        .optional({ nullable: true })
        .isString()
        .withMessage("Serial number must be string"),

    body("vehicle_no")
        .optional({ nullable: true })
        .isString()
        .withMessage("Vehicle number must be string")
]

export{
    checkInValidations
}
