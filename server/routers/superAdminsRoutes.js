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
    getAllSuperAdmins,
    deleteOrgAdmin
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

router.get("/get-org/:id",getOrganization)
router.get("/all-orgs", protect, authorize("super_admin"), getAllOrganizations)
router.put("/update-org/:id", protect, authorize("super_admin", "admin"),validate, updateOrganizationValidator,updateOrganization)
router.post("/add-org",validate, addOrganizationValidator,addOrganization)

router.post("/add-orgadmin", protect, authorize("super_admin", "admin"),validate, addOrgAdminValidator, addOrgAdmin)
router.put("/update-admin/:id", protect, authorize("super_admin", "admin"), updateOrgAdminValidator, validate, updateOrgAdmin)
router.delete("/delete-admin/:id", protect, authorize("super_admin", "admin"), deleteOrgAdmin)

router.get("/get-plan/:id", validate, getPlanValidator, getPlan)
router.get("/all-plans", protect, authorize("super_admin"),getAllPlans)
router.post("/add-plan", protect, authorize("super_admin", "admin"),validate, addPlanValidator , addPlan)
router.put("/update-plan/:id", protect, authorize("super_admin", "admin"),validate, editPlanValidator,editPlan)

router.get("/all-super-admins", protect, authorize('super_admin'),getAllSuperAdmins)

export default router;