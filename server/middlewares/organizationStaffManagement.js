import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

export const branchManagerOrOrganizationAdmin = asyncHandler(async (req, _res, next) => {
  if (req.user?.role === "admin") return next();
  if (req.user?.role !== "user" || req.user?.branch_access_role !== "branch_admin" || !req.user?.branch_id) {
    throw new ApiError(403, "Branch manager or organization admin access is required");
  }
  const [membership] = await sql`
    SELECT 1 FROM "BranchMemberships"
    WHERE user_id = ${req.user.id} AND organization_id = ${req.user.organization_id}
      AND branch_id = ${req.user.branch_id} AND access_role = 'branch_admin'
  `;
  if (!membership) throw new ApiError(403, "Branch manager access is no longer active");
  return next();
});
