import express from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { checkIn, 
    getAllDepartments, 
    getOrganizationDepartments,
    getEmployees,
    visitorInfo,
    verifyOtp,
    sendOtp   
 } from "../contollers/visitorController.js";
import { checkInValidations } from "../validations/visitorValidations.js";
// import upload from "../utils/upload.js";
import {diskUpload} from "../middlewares/upload.middleware.js";

const router = express.Router();

// router.post(
//         "/check-in",
//         upload.single("visitor_photo"), 
//         validate, 
//         checkInValidations,
//         checkIn
//     )
router.post(
        "/check-in/:slug",
        diskUpload.single("visitor_photo"), 
        validate, 
        checkInValidations,
        checkIn
    )
router.get("/departments", getAllDepartments)
router.get("/admin/departments", protect, getOrganizationDepartments)
router.get("/employees/:dept_id", getEmployees)
router.get("/visitor/:appointment_id",protect, authorize('admin', "user"), visitorInfo)
router.post("/send-otp", sendOtp)
router.post("/verify-otp", verifyOtp)



export default router;
