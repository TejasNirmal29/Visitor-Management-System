import express from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { pastAppointments,
    downlaodAppointments
 } from "../contollers/dashboardController.js";

const router = express.Router();

router.get("/past",protect, authorize('super_admin', "user", 'admin'), pastAppointments)
router.get("/get-reports",protect, authorize('super_admin', 'user', 'admin'), downlaodAppointments) //protect, authorize('super_admin', 'user')


export default router;