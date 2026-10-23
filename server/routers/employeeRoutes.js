import express from "express";
import rateLimit from "express-rate-limit";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { preScheduleValidations } from "../validations/employeeValidations.js";

import { chekIsApprove, submitApproval,
    preSchedule,
    preScheduleFromPortal,
    sendOtp,
    verifyOtp,
    getGoogleCalendarStatus
    // calenderStatus
 } from "../contollers/employeeController.js";

const router = express.Router();
const publicPreScheduleLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many public appointment requests. Try again later." },
});


router.get("/is-approve/:appointment_id", chekIsApprove)
router.post("/is-approve/:appointment_id", submitApproval)
router.post("/preschedule/portal/:slug", protect, authorize("admin", "user"), preScheduleValidations, validate, preScheduleFromPortal)
router.post("/preschedule/:slug", publicPreScheduleLimiter, preScheduleValidations, validate, preSchedule)
router.post("/send-otp", sendOtp)
router.post("/verify-otp", verifyOtp);
router.get(
    "/google-calendar-status",
    getGoogleCalendarStatus
);
// router.get("/calender-status", calenderStatus)
export default router;

