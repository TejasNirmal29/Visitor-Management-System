import express, { Router } from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { addOrganization, 
    addOrgAdmin,
    addPlan,
    getAllPlans
 } from "../contollers/superAdminController.js";
import { addOrganizationValidator,
    addOrgAdminValidator,
    addPlanValidator

 } from "../validations/superAdminValidations.js";
const router = express.Router()

router.post("/add-org",validate, addOrganizationValidator,addOrganization)
router.post("/add-orgadmin", validate, addOrgAdminValidator, addOrgAdmin)
router.post("/add-plan", validate, addPlanValidator,addPlan)
router.post("/all-plans", getAllPlans)

export default router;