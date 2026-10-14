import { getAppointmentById, getAppointments, checkSlug } from "../contollers/appointmentController.js";
import express from 'express';
import { protect } from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";


const router = express.Router();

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
