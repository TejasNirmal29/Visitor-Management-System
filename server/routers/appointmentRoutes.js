import { getAppointmentById, getAppointments, checkSlug } from "../contollers/appointmentController.js";
import express from 'express';
import { protect } from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import asyncHandler from "../utils/asyncHandler.js";
import sendResponse from "../utils/sendResponse.js";
import { setVisitorBlacklist, removeVisitorBlacklist, getBlacklistEvents, setAppointmentEntryDecision } from "../services/visitorBlacklist.service.js";


const router = express.Router();
router.post("/visitors/:visitorId/blacklist", protect, authorize("admin"), asyncHandler(async (req, res) => {
  sendResponse(res, 200, await setVisitorBlacklist(req.user, req.params.visitorId, req.body?.reason), "Visitor blacklisted");
}));
router.delete("/visitors/:visitorId/blacklist", protect, authorize("admin"), asyncHandler(async (req, res) => {
  sendResponse(res, 200, await removeVisitorBlacklist(req.user, req.params.visitorId), "Visitor removed from blacklist");
}));
router.get("/visitors/:visitorId/blacklist/events", protect, authorize("admin"), asyncHandler(async (req, res) => {
  sendResponse(res, 200, await getBlacklistEvents(req.user, req.params.visitorId), "Blacklist history loaded");
}));
router.post("/appointments/:appointmentId/entry-decision", protect, authorize("admin"), asyncHandler(async (req, res) => {
  sendResponse(res, 200, await setAppointmentEntryDecision(req.user, req.params.appointmentId, req.body?.entry_decision), "Entry decision updated");
}));

router.get(
  "/appointments",
  protect,
  authorize("admin", "user"),
  getAppointments
);

router.get(
  "/appointments/:appointmentId",
  protect,
  authorize("admin", "user"),
  getAppointmentById,
);


router.get("/check-slug/:slug", checkSlug)

export default router;
