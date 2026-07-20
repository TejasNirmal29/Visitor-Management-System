import express, { Router } from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { addOrganization, 
    addOrgAdmin,
    addPlan,
    getAllPlans,
    editPlan,
    updateOrganization,
    updateOrgAdmin,
    getAllOrgAdmin,
    getAllOrganizations,
    getOrganization
 } from "../contollers/superAdminController.js";
import { addOrganizationValidator,
    addOrgAdminValidator,
    addPlanValidator,
    editPlanValidator,
    updateOrganizationValidator,
    updateOrgAdminValidator,
    
 } from "../validations/superAdminValidations.js";
const router = express.Router()

router.post("/add-org",validate, addOrganizationValidator,addOrganization)
router.get("/get-org/:id", protect, authorize("super_admin"),getOrganization)
router.post("/add-orgadmin", validate, addOrgAdminValidator, addOrgAdmin)
router.post("/add-plan", validate, addPlanValidator , addPlan)
router.get("/all-plans", protect, authorize("super_admin"),getAllPlans)
router.put("/update-plan/:id", validate, editPlanValidator,editPlan)
router.put("/update-org/:id", validate, updateOrganizationValidator,updateOrganization)
router.put("/update-admin/:id", validate, updateOrgAdminValidator, updateOrgAdmin)
router.get("/all-orgs", protect, authorize("super_admin"), getAllOrganizations)
router.get("/all-super-admins")

export default router;