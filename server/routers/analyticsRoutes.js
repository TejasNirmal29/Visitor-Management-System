import express from "express";
import { protect } from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import { branchManagerOrOrganizationAdmin } from "../middlewares/organizationStaffManagement.js";
import { analyticsHederData, analyticsGraphn } from "../contollers/analyticsController.js";
import requirePlanFeature from "../middlewares/requirePlanFeature.js";

const router = express.Router();

// Both analytics endpoints require:
//   1. Valid session (protect)
//   2. Role: org admin OR branch manager — staff/receptionist are locked out at the API layer
//   3. Plan feature: smart_reports
router.get(
  "/analytics-header",
  protect,
  authorize("admin", "user"),
  branchManagerOrOrganizationAdmin,
  requirePlanFeature("smart_reports"),
  analyticsHederData
);

router.get(
  "/graph-data",
  protect,
  authorize("admin", "user"),
  branchManagerOrOrganizationAdmin,
  requirePlanFeature("smart_reports"),
  analyticsGraphn
);

export default router;
