import asyncHandler from "../utils/asyncHandler.js";
import sendResponse from "../utils/sendResponse.js";
import { createFeedbackSubmission } from "../services/feedback.service.js";

export const submitFeedback = asyncHandler(async (req, res) => {
  const submission = await createFeedbackSubmission({
    userId: req.user.id,
    organizationId: req.user.organization_id,
    feedbackType: req.body.feedback_type,
    rating: req.body.rating,
    subject: req.body.subject,
    details: req.body.details,
  });

  sendResponse(res, 201, submission, "Thanks for sharing your feedback.");
});
