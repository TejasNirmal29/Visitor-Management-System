import sql from "../db/database.js";

export const createFeedbackSubmission = async ({
  userId,
  organizationId,
  feedbackType,
  rating,
  subject,
  details,
}) => {
  const [submission] = await sql`
    INSERT INTO "FeedbackSubmissions" (
      user_id, organization_id, feedback_type, rating, subject, details
    ) VALUES (
      ${userId}, ${organizationId ?? null}, ${feedbackType}, ${rating ?? null},
      ${subject}, ${details}
    )
    RETURNING id, created_at
  `;
  return submission;
};
