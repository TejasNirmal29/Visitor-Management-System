import express from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { analyticsHederData,
    analyticsGraphn
 } from "../contollers/analyticsController.js";
import requirePlanFeature from "../middlewares/requirePlanFeature.js";

const router = express.Router();

router.get("/analytics-header", protect, authorize('admin', 'user'), requirePlanFeature("smart_reports"), analyticsHederData)
router.get("/graph-data", protect, authorize('admin', 'user'), requirePlanFeature("smart_reports"), analyticsGraphn)

export default router
