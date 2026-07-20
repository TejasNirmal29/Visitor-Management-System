import express, { Router } from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { addOrganization, 
    addOrgAdmin,
    addPlan,
    getAllPlans,
    getPlan,
    editPlan,
    updateOrganization,
    updateOrgAdmin,
    getAllOrgAdmin,
    getAllOrganizations,
    getOrganization,
    getAllSuperAdmins
 } from "../contollers/superAdminController.js";
import { addOrganizationValidator,
    addOrgAdminValidator,
    addPlanValidator,
    editPlanValidator,
    getPlanValidator,
    updateOrganizationValidator,
    updateOrgAdminValidator,
    
 } from "../validations/superAdminValidations.js";
const router = express.Router()

router.post("/add-org",validate, addOrganizationValidator,addOrganization)
router.get("/get-org/:id",getOrganization)
router.post("/add-orgadmin", protect, authorize("super_admin", "admin"),validate, addOrgAdminValidator, addOrgAdmin)
router.post("/add-plan", protect, authorize("super_admin", "admin"),validate, addPlanValidator , addPlan)
router.get("/all-plans", protect, authorize("super_admin"),getAllPlans)
router.get("/get-plan/:id", validate, getPlanValidator, getPlan)
router.put("/update-plan/:id", protect, authorize("super_admin", "admin"),validate, editPlanValidator,editPlan)
router.put("/update-org/:id", protect, authorize("super_admin", "admin"),validate, updateOrganizationValidator,updateOrganization)
router.put("/update-admin/:id", protect, authorize("super_admin", "admin"),validate, updateOrgAdminValidator, updateOrgAdmin)
router.get("/all-orgs", protect, authorize("super_admin"), getAllOrganizations)
router.get("/all-super-admins", protect, authorize('super_admin'),getAllSuperAdmins)

export default router;