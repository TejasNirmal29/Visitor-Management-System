import express from "express";
import {protect, optionalAuth} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { checkIn, 
    getOrganizationDepartments,
    getPublicOrganizationDepartments,
    getPublicOrganizationBranches,
    searchPublicBranchHosts,
    getEmployees,
    getVisitorPhoto,
    getVisitorDocument,
    visitorInfo,
    verifyOtp,
    sendOtp   
 } from "../contollers/visitorController.js";
import { checkInValidations } from "../validations/visitorValidations.js";
// import upload from "../utils/upload.js";
import {uploadVisitorPhoto, requireVisitorPhoto, validateVisitorPhotoSignature} from "../middlewares/upload.middleware.js";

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
        optionalAuth,
        uploadVisitorPhoto,
        validateVisitorPhotoSignature,
        requireVisitorPhoto,
        checkInValidations,
        validate,
        checkIn
    )
router.get("/admin/departments", protect, getOrganizationDepartments)
router.get("/departments/:slug", getPublicOrganizationDepartments)
router.get("/public/branches/:slug", getPublicOrganizationBranches)
router.get("/public/branches/:slug/hosts", searchPublicBranchHosts)
router.get("/employees/:dept_id", getEmployees)
router.get("/files/visitor-photos/:filename", protect, authorize("admin", "user", "receptionist"), getVisitorPhoto)
router.get("/files/visitor-documents/:filename", protect, authorize("admin", "user", "receptionist"), getVisitorDocument)
router.get("/visitor/:appointment_id",protect, authorize('admin', "user"), visitorInfo)
router.post("/send-otp", sendOtp)
router.post("/verify-otp", verifyOtp)



export default router;
