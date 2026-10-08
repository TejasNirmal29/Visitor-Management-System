import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

const requirePlanFeature = (feature) => asyncHandler(async (req, _res, next) => {
  if (!req.user?.organization_id) {
    throw new ApiError(403, "Organization access required");
  }

  const [organization] = await sql`
    SELECT o.is_active AS organization_is_active,
           p.is_active AS plan_is_active,
           p.features
    FROM "Organizations" o
    JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${req.user.organization_id}
  `;

  if (!organization?.organization_is_active || !organization?.plan_is_active) {
    throw new ApiError(403, "Organization or subscription plan is unavailable");
  }
  if (organization.features?.[feature] !== true) {
    throw new ApiError(403, "This feature is not included in the organization plan");
  }

  next();
});

export default requirePlanFeature;
