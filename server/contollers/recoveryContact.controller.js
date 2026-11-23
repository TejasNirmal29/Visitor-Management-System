import asyncHandler from "../utils/asyncHandler.js";
import sendResponse from "../utils/sendResponse.js";
import {
  getRecoveryContactsService,
  sendRecoveryOtpService,
  verifyRecoveryOtpService,
} from "../services/recoveryContact.service.js";

export const getRecoveryContacts = asyncHandler(async (req, res) => {
  const result = await getRecoveryContactsService(req.user.id);
  sendResponse(res, 200, result, "Recovery contacts retrieved successfully");
});

export const sendRecoveryOtp = asyncHandler(async (req, res) => {
  const { type, value } = req.body;
  const ipAddress = req.ip || req.connection?.remoteAddress;
  const organizationId = req.user?.organization_id;

  const result = await sendRecoveryOtpService({
    userId: req.user.id,
    type,
    value,
    ipAddress,
    organizationId,
  });

  sendResponse(res, 200, result, result.message);
});

export const verifyRecoveryOtp = asyncHandler(async (req, res) => {
  const { type, value, otp } = req.body;
  const ipAddress = req.ip || req.connection?.remoteAddress;
  const organizationId = req.user?.organization_id;

  const result = await verifyRecoveryOtpService({
    userId: req.user.id,
    type,
    value,
    otp,
    ipAddress,
    organizationId,
  });

  sendResponse(res, 200, result, `Recovery ${type} verified successfully`);
});
