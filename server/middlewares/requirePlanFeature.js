import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

const requirePlanFeature = (feature) => asyncHandler(async (req, _res, next) => {
  if (!req.user?.organization_id) {
    throw new ApiError(403, "Organization access required");
  }

  const [organization] = await sql`
    SELECT o.is_active AS organization_is_active,
           o.subscription_ends_on,
           (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE) AS subscription_expired,
           p.is_active AS plan_is_active,
           p.features
    FROM "Organizations" o
    JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.id = ${req.user.organization_id}
  `;

  if (!organization?.organization_is_active || !organization?.plan_is_active) {
    throw new ApiError(403, "Organization or subscription plan is unavailable");
  }
  if (organization.subscription_expired) {
    throw new ApiError(403, "Organization subscription has expired");
  }
  const allowedFeatures = Array.isArray(feature) ? feature : [feature];
  if (!allowedFeatures.some((key) => organization.features?.[key] === true)) {
    throw new ApiError(403, "This feature is not included in the organization plan");
  }

  next();
});

export default requirePlanFeature;
