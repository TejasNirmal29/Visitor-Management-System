import express, { Router } from "express";
import {protect} from "../middlewares/authmiddleware.js";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";
import validate from "../middlewares/validate.js";
// import upload from "../utils/upload.js";
import { memoryUpload } from "../middlewares/upload.middleware.js";

import { getALLEmployees,
    getAllUsers,
    addEmployee,
    addDepartment,
    updateEmployee,
    updateUser,
    deleteDeparment,
    deleteEmployee,
    addEmployees,
    getEmpbySearch,
    getAllAudits
 } from "../contollers/org_superAdmin.controller.js";

import { addEmployeeValidator} from "../validations/superAdminValidations.js";

const router = express.Router();
router.get('/employees',protect, authorize('admin', 'user'),  getALLEmployees) //protect, authorize('super_admin'),
router.get('/users', protect, authorize('admin'), getAllUsers)
router.post('/add', protect, authorize('admin', 'user'), validate, addEmployeeValidator, addEmployee)
router.post('/add-employees', protect, authorize('admin', 'user'), memoryUpload.single('file'), addEmployees)
router.post('/add-departmemt', protect, authorize('admin'), addDepartment)
router.put('/update-employee/:id', protect, authorize('admin'),updateEmployee)
router.put('/update-user/:id', protect, authorize('admin'), updateUser)
router.delete('/delete-dept/:id', protect,authorize('admin'),deleteDeparment)
router.delete('/delete-emp/:id', protect,authorize('admin'), deleteEmployee)
router.get("/employee",getEmpbySearch)
router.get("/audits",protect, authorize('admin'),getAllAudits) //

export default router;