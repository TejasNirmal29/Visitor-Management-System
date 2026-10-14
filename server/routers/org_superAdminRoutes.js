import express, { Router } from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
import { organizationAdminOnly } from "../middlewares/organizationAdminOnly.js";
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

const router = express.Router();
router.get('/my-organization', protect, authorize('admin', 'user'), getMyOrganization)
router.put('/my-organization', protect, organizationAdminOnly, updateMyOrganizationValidators, validate, updateMyOrganization)
router.get('/employees',protect, authorize('admin', 'user'),  getALLEmployees) //protect, authorize('super_admin'),
router.get('/users', protect, authorize('admin'), getAllUsers)
router.post('/add', protect, authorize('admin', 'user'), addEmployeeValidator, validate, addEmployee)
router.post('/organization-admins', protect, organizationAdminOnly, organizationAdminValidators, validate, addOrganizationAdmin)
router.put('/organization-admins/:id', protect, organizationAdminOnly, updateOrganizationAdminValidators, validate, updateOrganizationAdmin)
router.delete('/organization-admins/:id', protect, organizationAdminOnly, deleteOrganizationAdmin)
router.post('/add-employees', protect, authorize('admin', 'user'), memoryUpload.single('file'), addEmployees)
router.post('/add-departmemt', protect, authorize('admin'), addDepartment)
router.put('/update-employee/:id', protect, authorize('admin'), updateEmployeeValidator, validate, updateEmployee)
router.put('/update-user/:id', protect, authorize('admin'), updateUser)
router.delete('/delete-dept/:id', protect,authorize('admin'),deleteDeparment)
router.delete('/delete-emp/:id', protect,authorize('admin'), deleteEmployee)
router.get("/employee", protect, authorize("admin", "user", "receptionist"), getEmpbySearch)
router.get("/audits",protect, authorize('admin'),getAllAudits) //
router.get('/vehicles/employees', protect, authorize('admin', 'user'), getEmployeeVehicles)
router.get('/vehicles/employees/:userId', protect, authorize('admin', 'user'), getEmployeeVehiclesForUser)
router.get('/vehicles/visitors', protect, authorize('admin', 'user'), getVisitorVehicles)
router.post('/vehicles/employees/:userId', protect, authorize('admin'), addEmployeeVehicle)
router.delete('/vehicles/employees/:vehicleId', protect, authorize('admin'), archiveEmployeeVehicle)

export default router;
