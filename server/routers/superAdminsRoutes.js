import express, { Router } from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { addOrganization, 
    addOrgAdmin,
    addPlan,
    getAllPlans,
    getEnterpriseQuotes,
    updateEnterpriseQuoteStatus,
    listEnterpriseOffers,
    getEnterpriseOffer,
    createEnterpriseOffer,
    editEnterpriseOfferPlan,
    setEnterpriseOfferStatus,
    getPlan,
    editPlan,
    updateOrganization,
    updateOrgAdmin,
    getAllOrgAdmin,
    getAllOrganizations,
    getOrganization,
    getAllSuperAdmins,
    getSuperAdminById,
    getPlatformOverview,
    deleteOrgAdmin,
    getAllFeedbackSubmissions,
    updateFeedbackStatus
 } from "../contollers/superAdminController.js";
import { addOrganizationValidator,
    addOrgAdminValidator,
    addPlanValidator,
    editPlanValidator,
    getPlanValidator,
    updateOrganizationValidator,
    updateOrgAdminValidator,
    updateEnterpriseQuoteRequestValidator,
    createEnterpriseOfferValidator,
    updateEnterpriseOfferStatusValidator,
    updateFeedbackStatusValidator
 } from "../validations/superAdminValidations.js";
const router = express.Router()

router.get("/get-org/:id", protect, authorize("super_admin"), getOrganization)
router.get("/overview", protect, authorize("super_admin"), getPlatformOverview)
router.get("/all-orgs", protect, authorize("super_admin"), getAllOrganizations)
router.put("/update-org/:id", protect, authorize("super_admin"), updateOrganizationValidator, validate, updateOrganization)
router.post("/add-org", protect, authorize("super_admin"), addOrganizationValidator, validate, addOrganization)

router.post("/add-orgadmin", protect, authorize("super_admin"), addOrgAdminValidator, validate, addOrgAdmin)
router.put("/update-admin/:id", protect, authorize("super_admin"), updateOrgAdminValidator, validate, updateOrgAdmin)
router.delete("/delete-admin/:id", protect, authorize("super_admin"), deleteOrgAdmin)
router.get("/get-super-admin/:id", protect, authorize("super_admin"), getSuperAdminById)

router.get("/get-plan/:id", protect, authorize("super_admin"), getPlanValidator, validate, getPlan)
router.get("/all-plans", protect, authorize("super_admin"),getAllPlans)
router.post("/add-plan", protect, authorize("super_admin"), addPlanValidator, validate, addPlan)
router.put("/update-plan/:id", protect, authorize("super_admin"), editPlanValidator, validate, editPlan)
router.get("/enterprise-quotes", protect, authorize("super_admin"), getEnterpriseQuotes)
router.patch("/enterprise-quotes/:id", protect, authorize("super_admin"), updateEnterpriseQuoteRequestValidator, validate, updateEnterpriseQuoteStatus)
router.get("/enterprise-offers", protect, authorize("super_admin"), listEnterpriseOffers)
router.get("/enterprise-offers/:id", protect, authorize("super_admin"), getPlanValidator, validate, getEnterpriseOffer)
router.post("/enterprise-offers", protect, authorize("super_admin"), createEnterpriseOfferValidator, validate, createEnterpriseOffer)
router.put("/enterprise-offers/:id", protect, authorize("super_admin"), editPlanValidator, validate, editEnterpriseOfferPlan)
router.patch("/enterprise-offers/:id/status", protect, authorize("super_admin"), updateEnterpriseOfferStatusValidator, validate, setEnterpriseOfferStatus)

router.get("/all-super-admins", protect, authorize('super_admin'),getAllSuperAdmins)

router.get("/all-feedback", protect, authorize("super_admin"), getAllFeedbackSubmissions);
router.patch("/feedback/:id/status", protect, authorize("super_admin"), updateFeedbackStatusValidator, validate, updateFeedbackStatus);

export default router;
