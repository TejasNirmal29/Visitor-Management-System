import express from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { body, query } from "express-validator";
import { uploadVisitorPhoto, requireVisitorPhoto, validateVisitorPhotoSignature } from "../middlewares/upload.middleware.js";
import { checkInValidations } from "../validations/visitorValidations.js";
import { checkIn } from "../contollers/visitorController.js";
import { setPassId,
    checkOut,
    checkIsApprove
 } from "../contollers/receptionistController.js";
import {
  checkInPrescheduledAppointment,
  lookupPrescheduledAppointment,
  prepareProfileCheckIn,
  searchReceptionistVisitors,
  sendReceptionistCheckInOtp,
  verifyReceptionistCheckInOtp,
} from "../contollers/receptionistCheckIn.controller.js";


const router = express.Router();
const staffCheckInRoles = authorize("admin", "user", "receptionist");
const referenceQuery = [query("reference").trim().isLength({ min: 1, max: 255 })];
const otpBody = [body("otp").trim().isLength({ min: 6, max: 6 }).isNumeric()];
const prescheduledCheckInBody = [
  body("visitor_otp").trim().isLength({ min: 6, max: 6 }).isNumeric(),
  body("is_laptop").isBoolean(),
  body("is_vehicle").isBoolean(),
  body("make").optional({ checkFalsy: true }).isString().isLength({ max: 120 }),
  body("model").optional({ checkFalsy: true }).isString().isLength({ max: 120 }),
  body("serial_no").optional({ checkFalsy: true }).isString().isLength({ max: 120 }),
  body("vehicle_no").optional({ checkFalsy: true }).isString().isLength({ max: 32 }),
];

router.get("/visitors/search", protect, staffCheckInRoles, searchReceptionistVisitors);
router.post("/visitors/:visitor_id/otp/send", protect, staffCheckInRoles, sendReceptionistCheckInOtp);
router.post("/visitors/:visitor_id/otp/verify", protect, staffCheckInRoles, otpBody, validate, verifyReceptionistCheckInOtp);
router.post(
  "/visitors/:visitor_id/check-in",
  protect,
  staffCheckInRoles,
  uploadVisitorPhoto,
  validateVisitorPhotoSignature,
  requireVisitorPhoto,
  prepareProfileCheckIn,
  checkInValidations,
  validate,
  checkIn,
);
router.get("/appointments/lookup", protect, staffCheckInRoles, referenceQuery, validate, lookupPrescheduledAppointment);
router.post("/appointments/:appointment_id/otp/send", protect, staffCheckInRoles, sendReceptionistCheckInOtp);
router.post("/appointments/:appointment_id/otp/verify", protect, staffCheckInRoles, otpBody, validate, verifyReceptionistCheckInOtp);
router.post(
  "/appointments/:appointment_id/check-in",
  protect,
  staffCheckInRoles,
  uploadVisitorPhoto,
  validateVisitorPhotoSignature,
  requireVisitorPhoto,
  prescheduledCheckInBody,
  validate,
  checkInPrescheduledAppointment,
);

router.put("/set-pass/:appointment_id",protect,authorize('admin', 'user'),  setPassId)
router.put("/check-out/:appointment_id", protect, authorize('admin', 'user'), checkOut)
router.put("/is-approve/:appointment_id", protect, authorize('admin', 'user'), checkIsApprove)
export default router;
