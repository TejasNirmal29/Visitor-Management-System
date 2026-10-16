import express from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { preScheduleValidations } from "../validations/employeeValidations.js";

import { chekIsApprove, submitApproval,
    preSchedule,
    preScheduleFromPortal,
    sendPortalPreScheduleOtp,
    verifyPortalPreScheduleOtp,
    sendOtp,
    verifyOtp,
    getGoogleCalendarStatus
    // calenderStatus
 } from "../contollers/employeeController.js";

const router = express.Router();


router.get("/is-approve/:appointment_id", chekIsApprove)
router.post("/is-approve/:appointment_id", submitApproval)
router.post("/preschedule/portal/otp/send", protect, authorize("admin", "user"), sendPortalPreScheduleOtp)
router.post("/preschedule/portal/otp/verify", protect, authorize("admin", "user"), verifyPortalPreScheduleOtp)
router.post("/preschedule/portal/:slug", protect, authorize("admin", "user"), preScheduleValidations, validate, preScheduleFromPortal)
router.post("/preschedule/:slug", preScheduleValidations, validate, preSchedule)
router.post("/send-otp", sendOtp)
router.post("/verify-otp", verifyOtp);
router.get(
    "/google-calendar-status",
    getGoogleCalendarStatus
);
// router.get("/calender-status", calenderStatus)
export default router;

