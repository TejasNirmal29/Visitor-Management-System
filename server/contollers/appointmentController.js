import { getAppointmentsService,
  getAppointmentByIdService,
  checkSlugService
 } from "../services/appointmentService.js";
import asyncHandler from "../utils/asyncHandler.js";
import sendResponse from "../utils/sendResponse.js";
import ApiError from "../utils/ApiError.js";


// export const getWalkInAppointments = asyncHandler(async (req, res) => {

//   const page = Number(req.query.page) || 1;
//   const limit = Number(req.query.limit) || 10;

//   const data = await getAppointmentsService({
//     type: "walkin",
//     page,
//     limit,
//   });

//   res.status(200).json({
//     success: true,
//     ...data,
//   });
// });

// export const getPreScheduledAppointments = asyncHandler(async (req, res) => {

//   const page = Number(req.query.page) || 1;
//   const limit = Number(req.query.limit) || 10;

//   const data = await getAppointmentsService({
//     type: "prescheduled",
//     page,
//     limit,
//   });

//   res.status(200).json({
//     success: true,
//     ...data,
//   });
// });

// export const getPastAppointments = asyncHandler(async (req, res) => {

//   const page = Number(req.query.page) || 1;
//   const limit = Number(req.query.limit) || 10;

//   const data = await getAppointmentsService({
//     type: "past",
//     page,
//     limit,
//   });

//   res.status(200).json({
//     success: true,
//     ...data,
//   });
// });

export const getAppointments = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;

  const {
    type,
    search = "",
    is_approve,
    is_preschedule,
    is_blacklisted,
    date,
    branch_id = null,
  } = req.query;

  const data = await getAppointmentsService({
    type,
    page,
    limit,
    search,
    is_approve:
      is_approve === "true"
        ? true
        : is_approve === "false"
        ? false
        : null,
    is_preschedule:
      is_preschedule === "true"
        ? true
        : is_preschedule === "false"
        ? false
        : null,
    is_blacklisted: is_blacklisted === "true" ? true : is_blacklisted === "false" ? false : null,
    date,
    branch_id,
  }, req.user);

  res.status(200).json({
    success: true,
    ...data,
  });
});

export const getAppointmentById = asyncHandler(async (req, res) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.appointmentId)) {
    throw new ApiError(400, "A valid appointment ID is required");
  }
  const appointment = await getAppointmentByIdService(req.params.appointmentId, req.user);
  if (!appointment) throw new ApiError(404, "Appointment not found");
  sendResponse(res, 200, appointment, "Appointment details loaded");
});

const checkSlug = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const result = await checkSlugService(slug);
  sendResponse(
    res,
    200,
    result,
    result.exists ? "Organization found" : "Organization not found",
  );
});

export{
  checkSlug
}
