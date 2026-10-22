import express from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import requirePlanFeature from "../middlewares/requirePlanFeature.js";
import { pastAppointments,
    downlaodAppointments
 } from "../contollers/dashboardController.js";

const router = express.Router();

router.get("/past",protect, authorize('super_admin', "user", 'admin'), pastAppointments)
router.get("/get-reports", protect, authorize('user', 'admin'), requirePlanFeature("basic_visitor_reports"), downlaodAppointments)


export default router;
