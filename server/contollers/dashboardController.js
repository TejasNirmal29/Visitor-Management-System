import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from '../db/database.js'
import asyncHandler from "../utils/asyncHandler.js"
import ApiError from "../utils/ApiError.js";
import crypto from 'crypto';
import sendResponse from "../utils/sendResponse.js";
import { pastAppointmentsService,
    downloadAppointmentsService
 } from "../services/dashboard.service.js";

const pastAppointments = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const {search = "",
        is_approve = null,
        is_preschedule = null,
        date = null
    } = req.query;

    const appointments = await pastAppointmentsService({
            page,
            limit,search,

        // Convert string -> boolean/null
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

        date
    }, req.user)
    sendResponse(res, 201, appointments, "All appointments")
})


// const downlaodAppointments = async (req, res) => {

//     // const appointments =
//     //     await downloadAppointmentsService(req.body);

//     // if (!appointments) {
//     //     throw new ApiError(
//     //         400,
//     //         "Bad request"
//     //     );
//     // }

//     const {
//             fileName,
//             mimeType,
//             fileBuffer
//         } = await downloadAppointmentsService(req.query);

//     res.set({
//         "Content-Type": mimeType,
//         "Content-Disposition": `attachment; filename="${fileName}"`,
//         "Content-Length": fileBuffer.length
//     });

//     return sendResponse(
//         res,
//         200,
//         fileBuffer,
//         "Appointment reports downloaded"
//     );
// };

const downlaodAppointments = async (req, res) => {

    console.log(req.user);
    

    const {
        fileName,
        mimeType,
        fileBuffer
    } = await downloadAppointmentsService(req.query, req.user);

    res.setHeader(
        "Content-Type",
        mimeType
    );

    res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`
    );

    res.setHeader(
        "Content-Length",
        fileBuffer.length
    );

    return res.end(fileBuffer);
};



export{
    pastAppointments,
    pastAppointmentsService,
    downlaodAppointments
    
}