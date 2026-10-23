import express, { Router } from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import requirePlanFeature from "../middlewares/requirePlanFeature.js";
import { organizationAdminOnly } from "../middlewares/organizationAdminOnly.js";
import { branchManagerOrOrganizationAdmin } from "../middlewares/organizationStaffManagement.js";
// import upload from "../utils/upload.js";
import { memoryUpload } from "../middlewares/upload.middleware.js";

import { getALLEmployees,
    getMyOrganization,
    updateMyOrganization,
    getAllUsers,
    addEmployee,
    addDepartment,
    updateEmployee,
    addOrganizationAdmin,
    updateOrganizationAdmin,
    deleteOrganizationAdmin,
    updateUser,
    deleteDeparment,
    deleteEmployee,
    addEmployees,
    getEmpbySearch,
    getAllAudits
 } from "../contollers/org_superAdmin.controller.js";

import { addEmployeeValidator, updateEmployeeValidator, organizationAdminValidators, updateOrganizationAdminValidators, updateMyOrganizationValidators } from "../validations/superAdminValidations.js";
import { addEmployeeVehicle, archiveEmployeeVehicle, getEmployeeVehicles, getEmployeeVehiclesForUser, getVisitorVehicles } from "../contollers/vehicleController.js";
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
router.get('/my-organization', protect, authorize('admin', 'user'), getMyOrganization)
router.put('/my-organization', protect, organizationAdminOnly, updateMyOrganizationValidators, validate, updateMyOrganization)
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
router.post('/add-employees', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, memoryUpload.single('file'), addEmployees)
router.post('/add-departmemt', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, addDepartment)
router.put('/update-employee/:id', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, updateEmployeeValidator, validate, updateEmployee)
router.put('/update-user/:id', protect, authorize('admin'), updateUser)
router.delete('/delete-dept/:id', protect, authorize('admin', 'user'), branchManagerOrOrganizationAdmin, deleteDeparment)
router.delete('/delete-emp/:id', protect,authorize('admin'), deleteEmployee)
router.get("/employee", protect, authorize("admin", "user", "receptionist"), getEmpbySearch)
router.get("/audits",protect, authorize('admin'), requirePlanFeature("audit_logs"), getAllAudits) //
router.get('/vehicles/employees', protect, authorize('admin', 'user'), getEmployeeVehicles)
router.get('/vehicles/employees/:userId', protect, authorize('admin', 'user'), getEmployeeVehiclesForUser)
router.get('/vehicles/visitors', protect, authorize('admin', 'user'), getVisitorVehicles)
router.post('/vehicles/employees/:userId', protect, authorize('admin'), addEmployeeVehicle)
router.delete('/vehicles/employees/:vehicleId', protect, authorize('admin'), archiveEmployeeVehicle)

export default router;
