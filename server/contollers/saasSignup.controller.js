import asyncHandler from "../utils/asyncHandler.js";
import sendResponse from "../utils/sendResponse.js";
import { createEnterpriseQuoteRequest, handleRazorpaySubscriptionWebhook, listCheckoutPlans, startOrganizationCheckout, startOrganizationTrial, verifySignupCheckout } from "../services/saasSignup.service.js";

export const getCheckoutPlans = asyncHandler(async (_req, res) => {
  const plans = await listCheckoutPlans();
  sendResponse(res, 200, plans, "Available signup plans");
});

export const createSignupTrial = asyncHandler(async (req, res) => {
  const trial = await startOrganizationTrial(req.body);
  sendResponse(res, 201, trial, "Your 30-day free trial has been activated.");
});

export const createSignupCheckout = asyncHandler(async (req, res) => {
  const checkout = await startOrganizationCheckout(req.body);
  sendResponse(res, 201, checkout, "Checkout started");
});

export const submitEnterpriseQuoteRequest = asyncHandler(async (req, res) => {
  const result = await createEnterpriseQuoteRequest(req.body);
  sendResponse(res, 201, result, "Enterprise quote request received");
});

export const verifySignupPayment = asyncHandler(async (req, res) => {
  const result = await verifySignupCheckout({
    signupId: req.body.signup_id,
    paymentId: req.body.razorpay_payment_id,
    subscriptionId: req.body.razorpay_subscription_id,
    signature: req.body.razorpay_signature,
  });
  const failed = result.failed === true;
  sendResponse(res, failed ? 409 : 200, result, result.completed
    ? "Your organization account is ready. Sign in to continue."
    : failed ? `Subscription authorization failed. ${result.reason || "No organization account was created."}` : "Subscription confirmation is pending.");
});

export const razorpaySubscriptionWebhook = asyncHandler(async (req, res) => {
  const result = await handleRazorpaySubscriptionWebhook(req.rawBody, req.get("x-razorpay-signature"));
  sendResponse(res, 200, result, "Webhook received");
});
