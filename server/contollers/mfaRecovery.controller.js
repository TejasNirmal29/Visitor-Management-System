import asyncHandler from "../utils/asyncHandler.js";
import sendResponse from "../utils/sendResponse.js";
import ApiError from "../utils/ApiError.js";
import { setAuthCookie } from "./authController.js";
import { getMeService } from "../services/auth.service.js";
import { regenerateBackupCodes } from "../services/accountRecoverySecurity.service.js";
import { loginWithBackupCode, requestMfaRecovery, listMfaRecoveryRequests, approveMfaRecovery } from "../services/mfaRecovery.service.js";
import { disconnectUserSockets } from "../sockets/sessionRegistry.js";

export const backupLogin = asyncHandler(async (req, res) => {
  const user = await loginWithBackupCode(req.body.loginToken, req.body.code);
  await setAuthCookie(res, user, req);
  const [profile] = await getMeService(user.id);
  sendResponse(res, 200, { user: profile }, "Login successful");
});
export const lostAuthenticator = asyncHandler(async (req, res) => {
  await requestMfaRecovery(req.body.loginToken);
  sendResponse(res, 200, {}, "Recovery requested. Contact VisitMi support to complete identity verification.");
});
export const regenerateCodes = asyncHandler(async (req, res) => {
  const codes = await regenerateBackupCodes(req.user.id, req.body.password, req.body.otp);
  res.set("Cache-Control", "no-store");
  sendResponse(res, 200, { backupCodes: codes }, "Backup codes regenerated");
});
export const listRecoveryRequests = asyncHandler(async (req, res) => {
  const rows = await listMfaRecoveryRequests(req.user.id);
  res.set("Cache-Control", "no-store");
  sendResponse(res, 200, rows, "Pending recovery requests");
});
export const approveRecovery = asyncHandler(async (req, res) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id))
    throw new ApiError(400, "Invalid request");
  const result = await approveMfaRecovery(req.user.id, req.params.id, req.body);
  disconnectUserSockets(result.userId);
  sendResponse(res, 200, {}, "Authenticator reset. The user must enroll again.");
});
