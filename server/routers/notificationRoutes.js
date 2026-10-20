import express from "express";
import { protect } from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../contollers/notificationInbox.controller.js";

const router = express.Router();
const allowedRoles = ["super_admin", "admin", "user", "employee", "receptionist"];

router.get("/", protect, authorize(...allowedRoles), listNotifications);
router.patch("/read-all", protect, authorize(...allowedRoles), markAllNotificationsRead);
router.patch("/:notificationId/read", protect, authorize(...allowedRoles), markNotificationRead);

export default router;
