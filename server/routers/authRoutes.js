import express from "express";
import rateLimit from "express-rate-limit";

import { protect } from "../middlewares/authmiddleware.js";

import { authorize } from "../middlewares/authoriseRoleMiddleware.js";

import validate from "../middlewares/validate.js";
import requirePlanFeature from "../middlewares/requirePlanFeature.js";

import {
    getMe,
    registerUser,
    loginUser,
    logoutUser,
    revokeSessions,
    listSessions,
    revokeDeviceSession,
    logoutAllDevices,
    changePassword,
    updateMe,
    sendOtp,verifyOtp,
    setupAuthenticator,
    verifySetup,
    verifyAuthenticator,
    reauthenticateForMfaSetup,
    cancelAuthenticatorSetup,
    disableMFA,
    askAuthenticationWays,
    resetPassword,
    setAuthenticationWays
} from "../contollers/authController.js";

import {
    registerValidation,
    loginValidation,
    changePassValidation,
    resetPassValidation,
    setAuthWaysValidation,
    updateMeValidation,
} from "../validations/authValidations.js";
import { getCheckoutPlans, createSignupCheckout, createSignupTrial, submitEnterpriseQuoteRequest, verifySignupPayment } from "../contollers/saasSignup.controller.js";
import { enterpriseQuoteRequestValidation, startSignupCheckoutValidation, startSignupTrialValidation, verifySignupPaymentValidation } from "../validations/saasSignupValidations.js";
import {
    getRecoveryContacts,
    sendRecoveryOtp,
    verifyRecoveryOtp,
} from "../contollers/recoveryContact.controller.js";
import { backupLogin, lostAuthenticator, regenerateCodes, listRecoveryRequests, approveRecovery } from "../contollers/mfaRecovery.controller.js";

const recoveryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false,
    message: { message: "Too many recovery attempts. Please try again later." },
});
const limitPasswordRecovery = (req, res, next) =>
    req.body?.type === "reset" ? recoveryLimiter(req, res, next) : next();

const signupCheckoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many signup attempts. Try again in a few minutes." },
});
const signupVerifyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many payment verification attempts. Try again later." },
});

const router = express.Router();

router.get("/signup/plans", getCheckoutPlans);
router.post("/signup/enterprise-quote", signupCheckoutLimiter, enterpriseQuoteRequestValidation, validate, submitEnterpriseQuoteRequest);
router.post("/signup/trial", signupCheckoutLimiter, startSignupTrialValidation, validate, createSignupTrial);
router.post("/signup/checkout", signupCheckoutLimiter, startSignupCheckoutValidation, validate, createSignupCheckout);
router.post("/signup/verify", signupVerifyLimiter, verifySignupPaymentValidation, validate, verifySignupPayment);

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
router.get("/sessions", protect, listSessions);
router.delete("/sessions/:sessionId", protect, revokeDeviceSession);
router.post("/sessions/logout-all", protect, logoutAllDevices);
router.post("/sessions/revoke", protect, revokeSessions);
router.post("/change-password", protect, changePassValidation, validate, changePassword)
router.put(
    "/update-me",
    protect,
    authorize("super_admin", "admin", "user", "employee", "receptionist"),
    updateMeValidation,
    validate,
    updateMe,
)
router.post("/send-otp", limitPasswordRecovery, sendOtp)
router.post("/verify-otp", verifyOtp)

router.post(
    "/2fa/reauthenticate",
    protect,
    authorize("super_admin", "admin", "user", "employee", "receptionist"),
    reauthenticateForMfaSetup
);

const requireMfaFeature = (req, res, next) => {
    if (req.user?.role === "super_admin" || req.user?.mfa_enrollment_required) return next();
    return requirePlanFeature("mfa_security")(req, res, next);
};

router.post(
    "/2fa/setup",
    protect,
    authorize("super_admin", "admin", "user", "employee", "receptionist"),
    requireMfaFeature,
    setupAuthenticator
);

router.post(
    "/2fa/enable",
    protect,
    authorize("super_admin", "admin", "user", "employee", "receptionist"),
    requireMfaFeature,
    verifySetup
);
router.post("/2fa/cancel-setup", protect, cancelAuthenticatorSetup);

router.post(
    "/login/verify",
    verifyAuthenticator
)
router.post("/login/backup-code", recoveryLimiter, backupLogin);
router.post("/login/mfa-recovery", recoveryLimiter, lostAuthenticator);
router.post("/mfa/backup-codes", protect, regenerateCodes);
router.get("/mfa/recovery-requests", protect, listRecoveryRequests);
router.post("/mfa/recovery-requests/:id/approve", protect, approveRecovery);

router.post("/ask-auth-ways", askAuthenticationWays)

router.post("/mfa/disable", protect, authorize("super_admin", "admin", "user", "employee", "receptionist"), disableMFA)
router.put("/reset-password", recoveryLimiter, resetPassValidation, validate, resetPassword)
router.patch("/set-authentication-ways/:user_id", protect, setAuthWaysValidation, validate, setAuthenticationWays)

router.get("/recovery-contacts", protect, getRecoveryContacts);
router.post("/recovery-contacts/send-otp", protect, sendRecoveryOtp);
router.post("/recovery-contacts/verify-otp", protect, verifyRecoveryOtp);

export default router;
