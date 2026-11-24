import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import crypto from "node:crypto";
import sendResponse from "../utils/sendResponse.js";
import {
  setPassIdService,
  checkOutService,
  chekIsApproveService,
  cancelAppointmentService,
} from "../services/receptionist.service.js";

import { emitToOrganization } from "../config/socket.js";
import { auditService } from "../services/audit.service.js";
import { sendAppointmentDecisionEmails } from "../services/appointmentDecisionEmail.service.js";
import { getAppointmentByIdService } from "../services/appointmentService.js";
import { notifyAppointmentStakeholders } from "../services/inAppNotification.service.js";
import { sendPrescheduledCalendarInvitation } from "../services/employeeServices.js";

const setPassId = asyncHandler(async (req, res) => {
  const { appointment_id } = req.params;

  const appointment = await setPassIdService(appointment_id, req.body, req.user);
  if (appointment) {
    const details = await getAppointmentByIdService(appointment_id, req.user);
    if (details) {
      await sendAppointmentDecisionEmails({
        appointment: details,
        visitor: {
          full_name: [details.visitor_first_name, details.visitor_last_name].filter(Boolean).join(" "),
          email: details.visitor_email,
          phone: details.visitor_phone,
          company: details.company,
          position: details.visitor_position,
          photo: details.visitor_img,
        },
        organizationId: req.user.organization_id,
        approved: true,
      });
    }
    emitToOrganization(req.user.organization_id, "appointment_updated", {
      type: "pass_id_set",
    });
    await notifyAppointmentStakeholders({
      appointmentId: appointment_id,
      organizationId: req.user.organization_id,
      type: "visitor_pass_updated",
      title: "Visitor pass updated",
      message: "The visitor pass details were updated. Open the appointment to view the current pass ID.",
      excludeUserId: req.user.id,
    }).catch(() => {});
    sendResponse(
      res,
      200,
      appointment,
      "Visit pass ID assigned to the appointment.",
    );
  } else {
    throw new ApiError(400, "Failed to set");
  }
});

const checkOut = asyncHandler(async (req, res) => {
  const { appointment_id } = req.params;

  const appointment = await checkOutService(appointment_id, req.user, req.ip);
  await notifyAppointmentStakeholders({
    appointmentId: appointment_id,
    organizationId: req.user.organization_id,
    type: "visitor_checked_out",
    title: "Visitor checked out",
    message: "A visitor has completed their visit and checked out.",
    excludeUserId: req.user.id,
  }).catch(() => {});
  
    const audit_data = {
      ip: req.ip,
      action: "checkout",
      audit_record: {
        updated_by: {
          ...req.user,
        },
        ...appointment,
        message: "Check-out set successfully",
      },
    };

    await auditService(audit_data, req.user.organization_id);
    emitToOrganization(req.user.organization_id, "appointment_updated", {
      type: "checked_out",
    });

    sendResponse(res, 200, appointment, "Check-out set successfully");
  
});

const checkIsApprove = asyncHandler(async (req, res) => {
  const is_approve = req.body.is_approve === true || req.body.is_approve === "true";
  // approval flag logging removed

  const { appointment_id } = req.params;
  
  const appoinment = await chekIsApproveService(
    is_approve,
    appointment_id,
    req.user,
    req.ip,
  );
  const msg = is_approve
    ? "Appointment approved successfully"
    : "Appointment denied successfully";
  if (appoinment) {
    const audit_data = {
      ip: req.ip,
      action: "checkin_approval",
      audit_record: {
        updated_by: {
          ...req.user,
        },
        ...appoinment,
        message: msg,
      },
    };

    await auditService(audit_data, req.user.organization_id);
    let calendarInviteSent = false;
    if (is_approve && appoinment.amp?.is_preschedule) {
      calendarInviteSent = await sendPrescheduledCalendarInvitation({
        appointment: appoinment.amp,
        visitor: appoinment.visitor,
        organizationId: req.user.organization_id,
        fallbackUserId: req.user.id,
      });
    }
    await sendAppointmentDecisionEmails({
      appointment: appoinment.amp,
      visitor: appoinment.visitor,
      organizationId: req.user.organization_id,
      approved: Boolean(is_approve),
      calendarInviteSent,
    });
    await notifyAppointmentStakeholders({
      appointmentId: appointment_id,
      organizationId: req.user.organization_id,
      type: is_approve ? "appointment_approved" : "appointment_declined",
      title: is_approve ? "Visitor appointment approved" : "Visitor appointment declined",
      message: `A visitor appointment was ${is_approve ? "approved" : "declined"}.`,
      excludeUserId: req.user.id,
    }).catch(() => {});
    sendResponse(res, 200, appoinment, msg);
  } else {
    const audit_data = {
      ip: req.ip,
      action: "checkin_approval_failed",
      audit_record: {
        updated_by: {
          ...req.user,
        },
        appointment_id,
        is_approve: is_approve,
        message: "Bad request",
      },
    };
    await auditService(audit_data, req.user.organization_id);
    throw new ApiError(400, "Bad request");
  }
});

const cancelAppointment = asyncHandler(async (req, res) => {
  const { appointment_id } = req.params;
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  const appointment = await cancelAppointmentService(appointment_id, req.user, reason);

  await auditService({
    ip: req.ip,
    action: "checkin_reject",
    audit_record: {
      updated_by: { id: req.user.id, role: req.user.role, email: req.user.email },
      appointment_id,
      reason,
      message: "Appointment cancelled by host or admin",
    },
  }, req.user.organization_id);

  emitToOrganization(req.user.organization_id, "appointment_updated", {
    type: "appointment_cancelled",
    appointmentId: appointment_id,
  });

  sendResponse(res, 200, appointment, "Appointment cancelled successfully");
});

export { setPassId, checkOut, checkIsApprove, cancelAppointment };
