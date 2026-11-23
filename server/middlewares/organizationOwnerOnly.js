import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

/**
 * Ensures only the primary organization owner (Organizations.org_admin_id)
 * can execute critical financial, billing, and subscription mutations.
 */
export const organizationOwnerOnly = asyncHandler(async (req, _res, next) => {
  if (req.user?.role !== "admin") {
    throw new ApiError(403, "Administrator access required");
  }

  const orgAdminId = req.user?.org_admin_id;
  if (orgAdminId && req.user.id === orgAdminId) {
    return next();
  }

  // Fallback check against Organizations table
  if (req.user?.organization_id) {
    const [org] = await sql`
      SELECT org_admin_id FROM "Organizations"
      WHERE id = ${req.user.organization_id} AND is_active = true
      LIMIT 1
    `;
    if (org && org.org_admin_id === req.user.id) {
      req.user.org_admin_id = org.org_admin_id;
      return next();
    }
  }

  throw new ApiError(403, "Only the primary organization owner can manage subscriptions and billing");
});
