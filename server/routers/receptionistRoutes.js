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
    checkIsApprove,
    cancelAppointment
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
const optionalVisitorEmailBody = [
  body("email").optional({ checkFalsy: true }).isEmail().withMessage("Enter a valid current email address.")
    .bail().trim().customSanitizer((value) => value.toLowerCase()),
];
const prescheduledCheckInBody = [
  body("visitor_otp").optional({ checkFalsy: true }).isString().trim().matches(/^\d{6}$/).withMessage("Enter the 6-digit visitor verification code"),
  body("gate_id").optional({ checkFalsy: true }).isUUID().withMessage("Select a valid check-in gate"),
  body("is_laptop").isIn(["true", "false"]).withMessage("Laptop declaration must be true or false"),
  body("is_vehicle").isIn(["true", "false"]).withMessage("Vehicle declaration must be true or false"),
  body("make").optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage("Laptop make must be 255 characters or fewer"),
  body("model").optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage("Laptop model must be 255 characters or fewer"),
  body("serial_no").optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage("Laptop serial number must be 255 characters or fewer"),
  body("vehicle_no")
    .custom((value, { req }) => req.body.is_vehicle !== "true" || (typeof value === "string" && value.trim().length > 0))
    .withMessage("Enter a vehicle number when registering a vehicle"),
  body("vehicle_no")
    .optional({ checkFalsy: true })
    .isString().trim().isLength({ max: 32 }).withMessage("Vehicle number must be 32 characters or fewer"),
  body("id_document_type").optional({ checkFalsy: true }).isString().trim(),
  body("id_document_name").optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage("Document name must be 255 characters or fewer"),
  body("id_document_number").optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage("Document number must be 255 characters or fewer"),
];

router.get("/visitors/search", protect, staffCheckInRoles, searchReceptionistVisitors);
router.post("/visitors/:visitor_id/otp/send", protect, staffCheckInRoles, optionalVisitorEmailBody, validate, sendReceptionistCheckInOtp);
router.post("/visitors/:visitor_id/otp/verify", protect, staffCheckInRoles, optionalVisitorEmailBody, otpBody, validate, verifyReceptionistCheckInOtp);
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
router.put("/cancel/:appointment_id", protect, authorize('admin', 'user'), cancelAppointment)
export default router;
