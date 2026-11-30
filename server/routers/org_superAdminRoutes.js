import express, { Router } from "express";
import { query } from "express-validator";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import requirePlanFeature from "../middlewares/requirePlanFeature.js";
import { organizationAdminOnly } from "../middlewares/organizationAdminOnly.js";
import { organizationOwnerOnly } from "../middlewares/organizationOwnerOnly.js";
import { branchManagerOrOrganizationAdmin } from "../middlewares/organizationStaffManagement.js";
// import upload from "../utils/upload.js";
import { memoryUpload } from "../middlewares/upload.middleware.js";

import { getALLEmployees,
    getMyOrganization,
    cancelMyOrganizationSubscription,
    cancelMyOrganizationScheduledPlanChange,
    startMyOrganizationSubscriptionRenewal,
    startMyOrganizationSubscription,
    verifyMyOrganizationSubscriptionStart,
    verifyMyOrganizationSubscriptionRenewal,
    startMyOrganizationPlanUpgrade,
    verifyMyOrganizationPlanUpgradePayment,
    abortMyOrganizationPlanUpgrade,
    reconcileMyOrganizationPlanUpgrade,
    getMyOrganizationBilling,
    updateMyOrganizationPaymentMethod,
    updateMyOrganization,
    updateMyOrganizationCheckInConfig,
    getAllUsers,
    addEmployee,
    addDepartment,
    updateEmployee,
    addOrganizationAdmin,
    updateOrganizationAdmin,
    deleteOrganizationAdmin,
    setOrganizationAdminStatus,
    makeOrganizationMainAdmin,
    updateUser,
    deleteDeparment,
    deleteEmployee,
    addEmployees,
    getEmpbySearch,
    getAllAudits,
    exportAllAudits,
    sendMyOrganizationMonthlyVisitorReport
 } from "../contollers/org_superAdmin.controller.js";

import { addEmployeeValidator, updateEmployeeValidator, organizationAdminValidators, updateOrganizationAdminValidators, setOrganizationAdminStatusValidators, makeMainAdminValidators, updateMyOrganizationValidators, updateMyOrganizationPaymentMethodValidators, startOrganizationSubscriptionValidators, verifyOrganizationRenewalValidators, verifyOrganizationSubscriptionStartValidators, startOrganizationPlanUpgradeValidators, verifyOrganizationPlanUpgradePaymentValidators, abortOrganizationPlanUpgradeValidators, reconcileOrganizationPlanUpgradeValidators } from "../validations/superAdminValidations.js";
import { addEmployeeVehicle, archiveEmployeeVehicle, exportEmployeeVehicles, exportVisitorVehicles, getEmployeeVehicles, getEmployeeVehiclesForUser, getVisitorVehicles } from "../contollers/vehicleController.js";
import { addEmployeeAsset, updateEmployeeAsset, returnEmployeeAsset, deleteEmployeeAsset, archiveEmployeeAsset, exportEmployeeAssets, exportVisitorAssets, getEmployeeAssets, getEmployeeAssetsForUser, getVisitorAssets } from "../contollers/assetController.js";
import {
    addGate,
    addGateValidators,
    assignBranchManagerValidators,
    assignExistingBranchManager,
    assignBranchMember,
    branchManagerCandidatesValidators,
    assignMemberValidators,
    createBranch,
    createBranchValidators,
    listBranches,
    listBranchManagerCandidates,
    removeBranchMember,
    updateBranch,
    updateBranchValidators,
    updateGate,
    updateGateValidators,
    deleteGate,
    deleteGateValidators,
    createBranchManager,
    createBranchManagerValidators,
} from "../contollers/branch.controller.js";

const router = express.Router();
const auditExportValidators = [
    query("from_date").isISO8601({ strict: true }).withMessage("Choose a valid start date."),
    query("to_date").isISO8601({ strict: true }).withMessage("Choose a valid end date."),
    query("format").isIn(["csv", "xlsx", "pdf"]).withMessage("Choose CSV, XLSX, or PDF format."),
    query("to_date").custom((toDate, { req }) => {
        if (typeof req.query.from_date === "string" && toDate < req.query.from_date) {
            throw new Error("The start date must be on or before the end date.");
        }
        return true;
    }),
];
router.get('/my-organization', protect, authorize('admin', 'user'), getMyOrganization)
router.post('/my-organization/subscription/cancel', protect, organizationOwnerOnly, cancelMyOrganizationSubscription)
router.post('/my-organization/subscription/upgrade/cancel-scheduled', protect, organizationOwnerOnly, cancelMyOrganizationScheduledPlanChange)
router.post('/my-organization/subscription/renew', protect, organizationOwnerOnly, startMyOrganizationSubscriptionRenewal)
router.post('/my-organization/subscription/start', protect, organizationOwnerOnly, startOrganizationSubscriptionValidators, validate, startMyOrganizationSubscription)
router.post('/my-organization/subscription/start/verify', protect, organizationOwnerOnly, verifyOrganizationSubscriptionStartValidators, validate, verifyMyOrganizationSubscriptionStart)
router.post('/my-organization/subscription/renew/verify', protect, organizationOwnerOnly, verifyOrganizationRenewalValidators, validate, verifyMyOrganizationSubscriptionRenewal)
router.post('/my-organization/subscription/upgrade', protect, organizationOwnerOnly, startOrganizationPlanUpgradeValidators, validate, startMyOrganizationPlanUpgrade)
router.post('/my-organization/subscription/upgrade/payment/verify', protect, organizationOwnerOnly, verifyOrganizationPlanUpgradePaymentValidators, validate, verifyMyOrganizationPlanUpgradePayment)
router.post('/my-organization/subscription/upgrade/abort', protect, organizationOwnerOnly, abortOrganizationPlanUpgradeValidators, validate, abortMyOrganizationPlanUpgrade)
router.post('/my-organization/subscription/upgrade/reconcile', protect, organizationOwnerOnly, reconcileOrganizationPlanUpgradeValidators, validate, reconcileMyOrganizationPlanUpgrade)
router.get('/my-organization/billing', protect, organizationAdminOnly, getMyOrganizationBilling)
router.post('/my-organization/billing/payment-method/verify', protect, organizationOwnerOnly, updateMyOrganizationPaymentMethodValidators, validate, updateMyOrganizationPaymentMethod)
router.put('/my-organization', protect, organizationAdminOnly, updateMyOrganizationValidators, validate, updateMyOrganization)
router.patch('/my-organization/checkin-config', protect, organizationAdminOnly, updateMyOrganizationCheckInConfig)
router.get('/branches', protect, authorize('admin', 'user', 'employee', 'receptionist'), listBranches)
router.post('/branches', protect, organizationAdminOnly, createBranchValidators, validate, createBranch)
router.put('/branches/:branchId', protect, authorize('admin', 'user', 'employee', 'receptionist'), updateBranchValidators, validate, updateBranch)
router.post('/branches/:branchId/gates', protect, authorize('admin', 'user', 'employee', 'receptionist'), addGateValidators, validate, addGate)
router.put('/branches/:branchId/gates/:gateId', protect, authorize('admin', 'user', 'employee', 'receptionist'), updateGateValidators, validate, updateGate)
router.delete('/branches/:branchId/gates/:gateId', protect, authorize('admin', 'user', 'employee', 'receptionist'), deleteGateValidators, validate, deleteGate)
router.post('/branches/:branchId/members', protect, authorize('admin', 'user', 'employee', 'receptionist'), assignMemberValidators, validate, assignBranchMember)
router.post('/branches/:branchId/manager', protect, organizationAdminOnly, createBranchManagerValidators, validate, createBranchManager)
router.get('/branches/:branchId/manager-candidates', protect, organizationAdminOnly, branchManagerCandidatesValidators, validate, listBranchManagerCandidates)
router.post('/branches/:branchId/manager/assign', protect, organizationAdminOnly, assignBranchManagerValidators, validate, assignExistingBranchManager)
router.delete('/branches/:branchId/members/:userId', protect, authorize('admin', 'user', 'employee', 'receptionist'), removeBranchMember)
router.get('/employees',protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, getALLEmployees)
router.get('/users', protect, authorize('admin'), getAllUsers)
router.post('/add', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, addEmployeeValidator, validate, addEmployee)
router.post('/organization-admins', protect, organizationAdminOnly, organizationAdminValidators, validate, addOrganizationAdmin)
router.put('/organization-admins/:id', protect, organizationAdminOnly, updateOrganizationAdminValidators, validate, updateOrganizationAdmin)
router.delete('/organization-admins/:id', protect, organizationAdminOnly, deleteOrganizationAdmin)
router.patch('/organization-admins/:id/status', protect, organizationAdminOnly, setOrganizationAdminStatusValidators, validate, setOrganizationAdminStatus)
router.patch('/organization-admins/:id/make-main-admin', protect, organizationAdminOnly, makeMainAdminValidators, validate, makeOrganizationMainAdmin)
router.post('/add-employees', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, memoryUpload.single('file'), addEmployees)
router.post('/add-departmemt', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, addDepartment)
router.put('/update-employee/:id', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, updateEmployeeValidator, validate, updateEmployee)
router.put('/update-user/:id', protect, authorize('admin'), updateUser)
router.delete('/delete-dept/:id', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, deleteDeparment)
router.delete('/delete-emp/:id', protect,authorize('admin'), deleteEmployee)
router.get("/employee", protect, authorize("admin", "user", "receptionist"), getEmpbySearch)
router.get("/audits/export", protect, authorize('admin'), requirePlanFeature("audit_logs"), auditExportValidators, validate, exportAllAudits)
router.get("/audits",protect, authorize('admin'), requirePlanFeature("audit_logs"), getAllAudits) //
router.get('/vehicles/employees/export', protect, authorize('admin', 'user'), exportEmployeeVehicles)
router.get('/vehicles/visitors/export', protect, authorize('admin', 'user'), exportVisitorVehicles)
router.get('/vehicles/employees', protect, authorize('admin', 'user'), getEmployeeVehicles)
router.get('/vehicles/employees/:userId', protect, authorize('admin', 'user'), getEmployeeVehiclesForUser)
router.get('/vehicles/visitors', protect, authorize('admin', 'user'), getVisitorVehicles)
router.post('/vehicles/employees/:userId', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, addEmployeeVehicle)
router.delete('/vehicles/employees/:vehicleId', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, archiveEmployeeVehicle)
router.get('/assets/employees/export', protect, authorize('admin', 'user'), exportEmployeeAssets)
router.get('/assets/visitors/export', protect, authorize('admin', 'user'), exportVisitorAssets)
router.get('/assets/employees', protect, authorize('admin', 'user'), getEmployeeAssets)
router.get('/assets/employees/:userId', protect, authorize('admin', 'user'), getEmployeeAssetsForUser)
router.get('/assets/visitors', protect, authorize('admin', 'user'), getVisitorAssets)
router.post('/assets/employees/:userId', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, addEmployeeAsset)
router.put('/assets/employees/:assetId', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, updateEmployeeAsset)
router.patch('/assets/employees/:assetId/return', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, returnEmployeeAsset)
router.delete('/assets/employees/:assetId', protect, authorize('admin'), deleteEmployeeAsset)
router.post('/reports/monthly-visitors/send-now', protect, organizationAdminOnly, sendMyOrganizationMonthlyVisitorReport)

export default router;
