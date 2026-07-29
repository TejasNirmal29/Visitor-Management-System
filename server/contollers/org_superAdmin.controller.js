import { generateToken, getPlanDetailsBySlugService } from "../services/token.service.js";
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import crypto from "crypto";
import XLSX from "xlsx";
import {
    getALLEmployeesservice,
    getAllUserService,
    addEmployeeService,
    addDepartmentService,
    updateEmployeeService,
    updateUserService,
    deleteDeparmentService,
    deleteEmployeeService,
    getEmpbySearchService
} from "../services/org_superAdmin.service.js";
import { request } from "http";
import fs from "fs";
import csv from "csv-parser";
import { Readable } from "stream";
import { sendEmail } from "../utils/mailer.js";
import escapeHtml from "../utils/escapeHtml.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";
import { getAllAuditService } from "../services/org_superAdmin.service.js";
import { auditService } from "../services/audit.service.js";

const parseExcel = (buffer) => {
    const workbook = XLSX.read(buffer, {
        type: "buffer",
    });

    const sheetName = workbook.SheetNames[0];

    const sheet = workbook.Sheets[sheetName];

    return XLSX.utils.sheet_to_json(sheet);
};

const parseCSV = async (buffer) => {
    return new Promise((resolve, reject) => {
        const results = [];

        const stream = Readable.from(buffer);

        stream
            .pipe(csv())
            .on("data", (data) => results.push(data))
            .on("end", () => resolve(results))
            .on("error", (error) => reject(error));
    });
};

const addEmployee = asyncHandler(async (req, res) => {
    // const {login_user} = req.user
    const employee = await addEmployeeService(req.body, req.user, req.ip);

    if (employee) {
        const audit_data = {
            "ip": req.ip,
            "action": 'add_employee',
            "audit_record": {
                "updated_by": {
                    ...req.user,

                },
                ...req.body,
                "message": "Added employee successfully"
            },
        }
        await auditService(audit_data, req.user.organization_id)
        sendResponse(res, 200, employee, "Added employee successfully");
    } else {
        const audit_data = {
            "ip": req.ip,
            "action": 'add_employee',
            "audit_record": {
                "updated_by": {
                    ...req.user,

                },
                ...req.body,
                "message": "Bad request"
            },
        }
        await auditService(audit_data, req.user.organization_id)
        throw new ApiError(400, "Bad request");
    }
});

const addEmployees = asyncHandler(async (req, res) => {
    const login_user = req.user
    
    if (!login_user?.organization_id) {
        throw new ApiError(401, "Unauthorized");
    }
    if (!req.file) {
        const audit_data = {
            "ip": req.ip,
            "action": 'employee_bulk_import',
            "audit_record": {
                "updated_by": {
                    ...req.user,
                },
                "message": "File is required"
            },
        }
        await auditService(audit_data, login_user.organization_id)
        throw new ApiError(400, "File is required");
    }

    const fileBuffer = req.file.buffer;

    const ext = req.file.originalname.split(".").pop().toLowerCase();

    let employees = [];
    const requiredColumns = [
        "first_name",
        "last_name",
        "email",
        "department",
    ];

    if (ext === "csv") {
        employees = await parseCSV(fileBuffer);
    } else if (ext === "xlsx" || ext === "xls") {
        employees = parseExcel(fileBuffer);
    } else {
        const audit_data = {
            "ip": req.ip,
            "action": 'employee_bulk_import',
            "audit_record": {
                "updated_by": {
                    ...req.user,
                },
                "message": "Only CSV or Excel files are allowed"
            },
        }
        await auditService(audit_data, login_user.organization_id)
        throw new ApiError(400, "Only CSV or Excel files are allowed");
    }

    const imported = [];

    const failed = [];
    const publicAppUrl = getPublicAppUrl();

    if (employees.length > 0) {
        const firstRow = employees[0] || {};
        const missingColumns = requiredColumns.filter(
            (column) => !(column in firstRow),
        );

        if (missingColumns.length > 0) {
            throw new ApiError(
                400,
                `Missing required column(s): ${missingColumns.join(", ")}`,
            );
        }
    }

    for (let index = 0; index < employees.length; index++) {
        const row = employees[index];
        try {
            const {
                first_name,
                last_name,
                email,
                phone,
                role,
                birth_date,
                department,
                position,
            } = row;

            if (!first_name || !last_name || !email || !department) {
                failed.push({
                    rowNumber: index + 2,
                    row,
                    email,
                    reason:
                        "Required fields are missing: first_name, last_name, email, and department are mandatory",
                });

                continue;
            }

            const [departmentData] = await sql`
                SELECT id, name
                FROM "Departments"
                WHERE LOWER(name) = LOWER(${department}) 
                AND (organization_id = ${login_user.organization_id})
            `;

            if (!departmentData) {
                failed.push({
                    rowNumber: index + 2,
                    row,
                    email,
                    reason: `Department "${department}" does not exist. Create it first or correct the department name.`,
                });

                continue;
            }

            const existingUser = await sql`
          SELECT id
          FROM "Users"
          WHERE LOWER(email) = LOWER(${email})
          AND (organization_id = ${login_user.organization_id})
      `;

            if (existingUser.length > 0) {
                failed.push({
                    rowNumber: index + 2,
                    row,
                    email,
                    reason: "Email already exists. Use a different email address.",
                });

                continue;
            }

            const formattedBirthDate = birth_date
                ? new Date(birth_date).toISOString().split("T")[0]
                : null;

            const password = Math.random().toString(36).slice(-8);

            const hashedPassword = await bcrypt.hash(password, 10);

            await sql.begin(async (sql) => {
                const [user] = await sql`
                    INSERT INTO "Users"
                    (
                        "first_name",
                        "last_name",
                        "email",
                        "phone",
                        "role",
                        "password",
                        "birth_date",
                        "organization_id"
                    )
                    VALUES
                    (
                        ${first_name},
                        ${last_name},
                        ${email},
                        ${phone || null},
                        ${role || 'employee'},
                        ${hashedPassword},
                        ${birth_date || null},
                        ${login_user.organization_id}
                    )
                    RETURNING
                    "id",
                    "first_name",
                    "last_name",
                    "email",
                    "phone",
                    "role",
                    "birth_date"
                `;

                const [emp] = await sql`
                    INSERT INTO "Employee"
                    (
                        
                        "department",
                        "position",
                        "user_id"
                    )
                    VALUES
                    (
                        
                        ${departmentData.id},
                        ${position || null},
                        ${user.id}
                    )
                    RETURNING *
                `;

                if ((role || "user") === "user") {
                    await sendEmail({
                        to: email,
                        subject: "Welcome to VisitMi | Account Creation",
                        html: `
                    <h2>Welcome ${escapeHtml(first_name)}</h2>

                    <p>
                      Thank you for registering with VMS.
                      Your account has been created successfully.
                    </p>

                    <p>
                      <b>Name:</b>
                      ${escapeHtml(first_name)} ${escapeHtml(last_name)}
                    </p>

                    <p>
                      <b>Email:</b>
                      ${escapeHtml(email)}
                    </p>

                    <p>
                      <b>Password:</b>
                      ${escapeHtml(password)}
                    </p>

                    <div>
                      <a href="${escapeHtml(publicAppUrl)}">
                        Signin to Your Account →
                      </a>
                    </div>
                  `,
                    });
                }

                imported.push({
                    user,
                    employee: emp,
                });
            });
        } catch (error) {
            console.log(error);
            
            failed.push({
                rowNumber: index + 2,
                row,
                email: row.email || null,
                reason: error.message || "Unexpected import error",
            });
        }
    }

    const results = {
        total: employees.length,
        importedCount: imported.length,
        failedCount: failed.length,
        imported,
        failed,
    };


    const message =
        failed.length === 0
            ? `All records imported successfully`
            : `${imported.length} records imported successfully, and ${failed.length} failed.`;
    const audit_data = {
        "ip": req.ip,
        "action": 'employee_bulk_import',
        "audit_record": {
            "updated_by": {
                ...req.user,
            },
            ...results,
            "message": message
        },
    }
    await auditService(audit_data, login_user.organization_id)
    sendResponse(res, 200, results, message);
});

const deleteEmployee = asyncHandler(async (req, res) => {
    const { id } = req.params;
    // id logging removed
    const login_user = req.user
    
    const employee = await deleteEmployeeService(id, login_user);
    if (employee) {
        const audit_data = {
            "ip": req.ip,
            "action": 'delete_employee',
            "audit_record": {
                "updated_by": {
                    ...login_user,
                },
                ...employee,
                "message": "Employee deleted successfully"
            },
        }
        await auditService(audit_data, login_user.organization_id)
        sendResponse(res, 200, employee, "Employee deleted successfully");
    } else {
        const audit_data = {
            "ip": req.ip,
            "action": 'delete_employee',
            "audit_record": {
                "updated_by": {
                    ...login_user,
                },
                "employee": id,
                "message": "Bad request"
            },
        }
        await auditService(audit_data,login_user.organization_id)
        throw new ApiError(400, "Bad request");
    }
});

const getALLEmployees = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const { search = "", department = null, role = null } = req.query;
    const employees = await getALLEmployeesservice({
        page,
        limit,
        search,
        department,
        role
    }, req.user);
    sendResponse(res, 201, employees, "All employess");
});

const getAllUsers = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const { search = "", role } = req.query;
    const users = await getAllUserService({ page, limit, search, role }, req.user);
    sendResponse(res, 201, users, "All Users");
});

const addDepartment = asyncHandler(async (req, res) => {
    const department = await addDepartmentService(req.body, req.user);
    if (department) {
        sendResponse(res, 200, department, "Added department");
    } else {
        throw new ApiError(400, "Bad request");
    }
});

const deleteDeparment = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const dept = await deleteDeparmentService(id, req.user);
    // dept logging removed

    if (dept) {
        sendResponse(res, 200, dept, "Department deleted successfully");
    } else {
        throw new ApiError(400, "Bad Request");
    }
});

const updateEmployee = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const updatedEmployee = await updateEmployeeService(id, req.body, req.user, req.ip);

    if (updatedEmployee) {
        const audit_data = {
            "ip": req.ip,
            "action": 'update_employee',
            "audit_record": {
                "updated_by": {
                    ...req.user,
                },
                ...updatedEmployee,
                "message": "Employee updated successfully"
            },
        }
        await auditService(audit_data)
        sendResponse(res, 200, updatedEmployee, "Employee updated successfully");
    } else {
        const audit_data = {
            "ip": req.ip,
            "action": 'update_employee',
            "audit_record": {
                "updated_by": {
                    ...req.user,
                },
                ...req.body,
                "employee_id": id,
                "message": "Failed to update employee"
            },
        }
        await auditService(audit_data)
        throw new ApiError(400, "Failed to update employee");
    }
});

const updateUser = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const user = await updateUserService(id, req.body, req.user);
    if (user) {
        sendResponse(res, 200, user, "User updated successfully");
    } else {
        throw new ApiError(400, "Failed to update user");
    }
});

const getEmpbySearch = asyncHandler(async (req, res) => {
    const { search = null, slug } = req.query;

    const org_plan = await getPlanDetailsBySlugService(slug)
    if (!search) {
        throw new ApiError(400, 'Please provide Employee name, email or number to search')
    }

    const users = await getEmpbySearchService(search, org_plan)
    sendResponse(res, 200, users, 'Got the searched employee.')
})


const getAllAudits = asyncHandler(async (req, res) => {
    const {
        page = 1,
        limit = 10,
        action,
        date,
    } = req.query;

    const audits = await getAllAuditService({
        page: Number(page),
        limit: Number(limit),
        action,
        date,
    }, req.user);

    sendResponse(res, 200, audits, "All Audits");
});

export {
    addEmployee,
    getALLEmployees,
    getAllUsers,
    addDepartment,
    updateEmployee,
    updateUser,
    deleteDeparment,
    deleteEmployee,
    addEmployees,
    getEmpbySearch,
    getAllAudits
};
