import { body } from "express-validator";

const feedbackSubmissionValidation = [
  body().custom((value) => {
    const allowedFields = new Set(["feedback_type", "rating", "subject", "details"]);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Feedback data must be an object");
    }
    if (Object.keys(value).some((field) => !allowedFields.has(field))) {
      throw new Error("Feedback data contains an unsupported field");
    }
    return true;
  }),
  body("feedback_type")
    .isIn(["idea", "issue", "general"])
    .withMessage("Choose a valid feedback type"),
  body("rating")
    .optional({ nullable: true })
    .isInt({ min: 1, max: 5 })
    .withMessage("Rating must be from 1 to 5 stars")
    .toInt(),
  body("subject")
    .isString()
    .withMessage("Subject must be text")
    .bail()
    .trim()
    .isLength({ min: 3, max: 160 })
    .withMessage("Subject must be between 3 and 160 characters"),
  body("details")
    .isString()
    .withMessage("Feedback must be text")
    .bail()
    .trim()
    .isLength({ min: 10, max: 5000 })
    .withMessage("Feedback must be between 10 and 5,000 characters"),
];

export default feedbackSubmissionValidation;
