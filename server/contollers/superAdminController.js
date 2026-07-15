import { generateToken } from "../services/token.service.js";
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import crypto from "crypto";
import { addOrganizationService } from "../services/superAdmin.service.js";

const addOrganization = asyncHandler(async (req, res) => {
    const org = await addOrganizationService(req.body)
    if(org){
        sendResponse(res, 200, org, "Added organization successfully")
    }
    else{
        throw new ApiError(400, "Bad Request")
    }
})

const addOrgAdmin = asyncHandler(async (req, res) => {
    const admin = await addOrgAdminService(req.body)
    if(admin){
        sendResponse(res, 200, admin, "Added admin successfully")
    }else{
        throw new ApiError(400, "Bad request")
    }
})


export{
    addOrganization,
    addOrgAdmin
}