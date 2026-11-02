import express from "express";
import rateLimit from "express-rate-limit";
import { submitFeedback } from "../contollers/feedbackController.js";
import { protect } from "../middlewares/authmiddleware.js";
import validate from "../middlewares/validate.js";
import feedbackSubmissionValidation from "../validations/feedbackValidations.js";

const router = express.Router();

const feedbackSubmissionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many feedback submissions. Try again in a few minutes." },
});

router.post("/", protect, feedbackSubmissionLimiter, feedbackSubmissionValidation, validate, submitFeedback);

export default router;
