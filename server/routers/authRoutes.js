import express from "express";

import { protect } from "../middlewares/authmiddleware.js";

import { authorize } from "../middlewares/authoriseRoleMiddleware.js";

import validate from "../middlewares/validate.js";
import requirePlanFeature from "../middlewares/requirePlanFeature.js";

import {
    getMe,
    registerUser,
    loginUser,
    logoutUser,
    changePassword,
    updateMe,
    sendOtp,verifyOtp,
    setupAuthenticator,
    verifySetup,
    verifyAuthenticator,
    disableMFA,
    askAuthenticationWays,
    resetPassword,
    verifyOTP,
    setAuthenticationWays
} from "../contollers/authController.js";

import {
    registerValidation,
    loginValidation,
    changePassValidation,
    resetPassValidation,
    setAuthWaysValidation,

} from "../validations/authValidations.js";

const router = express.Router();

router.get("/me", protect, getMe)
router.post(
    "/signup",
    protect,
    authorize("super_admin"),
    registerValidation,
    validate,
    registerUser
);
router.post("/signin", loginValidation, validate, loginUser)
router.post("/signout", protect, logoutUser);
router.post("/change-password", protect, changePassValidation, validate, changePassword)
router.put("/update-me", protect, authorize("super_admin", "admin", "user", "employee", "receptionist"), updateMe)
router.post("/send-otp", sendOtp)
router.post("/verify-otp", verifyOtp)
router.post("/otp-verify", verifyOTP)

router.post(
    "/2fa/setup",
    protect,
    requirePlanFeature("mfa_security"),
    setupAuthenticator
);

router.post(
    "/2fa/enable",
    protect,
    requirePlanFeature("mfa_security"),
    verifySetup
);

router.post(
    "/login/verify",
    verifyAuthenticator
)

router.post("/ask-auth-ways", askAuthenticationWays)

router.post("/mfa/disable", protect, authorize("super_admin", "admin", "user", "employee", "receptionist"), disableMFA)
router.put("/reset-password", resetPassValidation, validate, resetPassword)
router.patch("/set-authentication-ways/:user_id", protect, setAuthWaysValidation, validate, setAuthenticationWays)

export default router;
