import { generateToken } from "../services/token.service.js";
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import crypto from "crypto";
import { addOrganizationService, 
    addPlanService,
    getAllPlansService
 } from "../services/superAdmin.service.js";
import { log } from "console";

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


const addPlan = asyncHandler(async (req, res) => {
    const plan = await addPlanService(req.body)
    if(plan){
        sendResponse(res, 200, plan, "Plan added successfully")
    }
    else{
        throw new ApiError(400, "Bad request")
    }
})

const getAllPlans = asyncHandler(async (req, res) => {
    const plans = await getAllPlansService()
    console.log(plans);
    
    sendResponse(res, 201, plans, "All plans")
})


export{
    addOrganization,
    addOrgAdmin,
    addPlan,
    getAllPlans
}