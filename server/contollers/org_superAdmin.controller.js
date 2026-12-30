import { generateToken, getPlanDetailsBySlugService } from "../services/token.service.js";
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import { logSafeError } from "../utils/safeLogger.js";
import crypto from "node:crypto";
import XLSX from "xlsx";
import {
    getALLEmployeesservice,
    getAllUserService,
    addEmployeeService,
    addOrganizationAdminService,
    addDepartmentService,
    updateEmployeeService,
    updateOrganizationAdminService,
    updateUserService,
    deleteDeparmentService,
    deleteEmployeeService,
    deleteOrganizationAdminService,
    setOrganizationAdminStatusService,
    transferOrganizationOwnershipService,
    updateMyOrganizationService,
    updateCheckInConfigService,
    getEmpbySearchService,
    getAllAuditService,
    getAuditExportService,
} from "../services/org_superAdmin.service.js";
import { request } from "http";
import fs from "node:fs";
import { sendMonthlyVisitorReports } from "../services/monthlyVisitorReport.service.js";
import csv from "csv-parser";
import { Readable } from "stream";
import { sendEmail } from "../utils/mailer.js";
import { issueEmailOtp, generatePasswordResetToken } from "../services/emailOtp.service.js";
import escapeHtml from "../utils/escapeHtml.js";
import { buildBrandedEmail, emailButton, emailDetailsTable } from "../utils/emailTemplate.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";
import { auditService } from "../services/audit.service.js";
import { disconnectUserSockets } from "../sockets/sessionRegistry.js";
import { createUserNotification, notifyBranchAdministrators, notifyOrganizationAdmins, notifyPlatformSuperAdmins } from "../services/inAppNotification.service.js";
import { getOrganizationsService } from "../services/superAdmin.service.js";
import { normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";
import {
    cancelOrganizationSubscription,
    startOrganizationSubscription,
    verifyOrganizationSubscriptionStart,
    getOrganizationBillingService,
  startOrganizationSubscriptionRenewal,
  startOrganizationPlanUpgrade,
  verifyOrganizationPlanUpgradePayment,
  abortOrganizationPlanUpgrade,
  reconcileOrganizationPlanUpgrade,
  verifyOrganizationSubscriptionRenewal,
    verifyOrganizationPaymentMethodUpdate,
    cancelOrganizationScheduledPlanChange,
} from "../services/saasSignup.service.js";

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
    const allowOrganizationAdmin = req.user?.role === "admin";
    const employee = await addEmployeeService(req.body, req.user, req.ip, allowOrganizationAdmin);

    if (employee) {
        if (req.body.branch_id) {
            const [branch] = await sql`
              SELECT name FROM "Branches"
              WHERE id = ${req.body.branch_id} AND organization_id = ${req.user.organization_id}
            `;
            await Promise.all([
                createUserNotification({
                    userId: employee.user_?.id,
                    organizationId: req.user.organization_id,
                    branchId: req.body.branch_id,
                    type: "branch_membership",
                    title: "Branch access assigned",
                    message: `You were added to ${branch?.name || "a branch"}.`,
                    link: "/user/settings",
                }),
                notifyBranchAdministrators({
                    organizationId: req.user.organization_id,
                    branchId: req.body.branch_id,
                    title: "Branch team updated",
                    message: `${employee.user_?.first_name || "A team member"} ${employee.user_?.last_name || ""} was added to the branch.`.trim(),
                    type: "branch_membership",
                }),
            ]).catch(() => {});
        }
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
    const branchId = login_user.branch_id || req.body.branch_id || null;
    if (login_user.branch_id && req.body.branch_id && login_user.branch_id !== req.body.branch_id) {
        throw new ApiError(403, "You can import staff only into your assigned branch");
    }
    if (branchId) {
        const [branch] = await sql`
          SELECT id FROM "Branches"
          WHERE id = ${branchId} AND organization_id = ${login_user.organization_id} AND is_active IS TRUE
        `;
        if (!branch) throw new ApiError(400, "Select an active branch in this organization");
    } else {
        const [activeBranches] = await sql`
          SELECT count(*)::int AS count FROM "Branches"
          WHERE organization_id = ${login_user.organization_id} AND is_active IS TRUE
        `;
        if (activeBranches.count > 0) throw new ApiError(400, "Select the branch for imported team accounts");
    }
    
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
    const requiredColumns = ["first_name", "last_name", "email"];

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

    let orgDeptNamesCache = null;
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
            const normalizedEmail = String(email ?? "").trim().toLowerCase();
            const departmentName = String(department ?? "").trim();

            if (!first_name || !last_name || !email || !departmentName) {
                failed.push({
                    rowNumber: index + 2,
                    row,
                    email,
                    reason:
                        "Required fields are missing: first_name, last_name, email, and department are mandatory",
                });

                continue;
            }
            const normalizedFirstName = normalizePersonName(first_name, "First name");
            const normalizedLastName = normalizePersonName(last_name, "Last name");
            const normalizedPhone = phone ? normalizeIndianPhone(phone) : null;

            const staffRole = role || "employee";
            if (!["employee", "user"].includes(staffRole)) {
                failed.push({ rowNumber: index + 2, row, email, reason: "Only employee or user access can be assigned to staff." });
                continue;
            }

            const [departmentData] = departmentName ? await sql`
                SELECT id, name
                FROM "Departments"
                WHERE LOWER(BTRIM(name)) = LOWER(BTRIM(${departmentName}))
                AND (organization_id = ${login_user.organization_id})
            ` : [];

            if (departmentName && !departmentData) {
                if (!orgDeptNamesCache) {
                    const depts = await sql`
                        SELECT name FROM "Departments"
                        WHERE organization_id = ${login_user.organization_id}
                        ORDER BY name ASC
                    `;
                    orgDeptNamesCache = depts.map(d => `"${d.name}"`).join(", ");
                }
                failed.push({
                    rowNumber: index + 2,
                    row,
                    email,
                    reason: `Department "${departmentName}" does not exist. Available departments: ${orgDeptNamesCache || 'None found. Create departments in Teams first.'}`,
                });

                continue;
            }

            const existingUser = await sql`
          SELECT id
          FROM "Users"
          WHERE LOWER(email) = ${normalizedEmail}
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

            const password = crypto.randomBytes(32).toString("hex");

            const hashedPassword = await bcrypt.hash(password, 10);

            const created = await sql.begin(async (tx) => {
                const [lockedOrganization] = await tx`
                    SELECT id FROM "Organizations"
                    WHERE id = ${login_user.organization_id} AND is_active = true
                    FOR UPDATE
                `;
                if (!lockedOrganization) throw new ApiError(403, "Organization is unavailable");
                const [quota] = await tx`
                    SELECT p.no_of_users,
                           (SELECT COUNT(*)::int FROM "Users" u
                            WHERE u.organization_id = o.id AND u.role IN ('employee', 'user', 'receptionist') AND u.is_active = true
                              AND NOT EXISTS (SELECT 1 FROM "BranchMemberships" bm WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin')) AS used
                    FROM "Organizations" o
                    JOIN "Plans" p ON p.id = o.plan_id
                    WHERE o.id = ${login_user.organization_id}
                      AND o.is_active = true AND p.is_active = true
                `;
                if (!quota) throw new ApiError(403, "Organization plan is unavailable");
                if (quota.no_of_users != null && quota.used >= quota.no_of_users) {
                    throw new ApiError(403, "User limit reached. Upgrade your plan to add more team members.");
                }

                const [user] = await tx`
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
                        ${normalizedFirstName},
                        ${normalizedLastName},
                        ${normalizedEmail},
                        ${normalizedPhone},
                        ${staffRole},
                        ${hashedPassword},
                        ${formattedBirthDate},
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
                const [emp] = await tx`
                    INSERT INTO "Employee"
                    (
                        
                        "department",
                        "position",
                        "user_id",
                        "organization_id"
                    )
                    VALUES
                    (
                        
                        ${departmentData?.id ?? null},
                        ${position || null},
                        ${user.id},
                        ${login_user.organization_id}
                    )
                    RETURNING *
                `;
                if (branchId) {
                    await tx`
                      INSERT INTO "BranchMemberships" (user_id, organization_id, branch_id, access_role)
                      VALUES (${user.id}, ${login_user.organization_id}, ${branchId}, 'staff')
                      ON CONFLICT (user_id, branch_id) DO NOTHING
                    `;
                }

                return { user, employee: emp };
            });
            imported.push(created);

            try {
                const assignedRole = created?.user?.role || row.role || "employee";
                const isDashboardUser = assignedRole === "admin" || assignedRole === "user" || assignedRole === "receptionist";

                if (isDashboardUser) {
                    const inviteToken = generatePasswordResetToken();
                    await issueEmailOtp({ email: normalizedEmail, purpose: "password_reset", ttlMinutes: 2880, customToken: inviteToken });
                    const inviteLink = `${publicAppUrl}/forget-password?token=${encodeURIComponent(inviteToken)}&email=${encodeURIComponent(normalizedEmail)}`;

                    await sendEmail({
                        to: normalizedEmail,
                        subject: "You've been invited to join Visit MI",
                        text: `Welcome ${first_name}. You have been invited to join Visit MI. Set up your password using this link (valid for 48 hours): ${inviteLink}`,
                        html: buildBrandedEmail({
                            title: `Welcome, ${first_name}!`,
                            preheader: "Set up your password to access your Visit MI account.",
                            content: `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">You've been invited to join Visit MI as staff with dashboard access. Click below to create your password and access your dashboard. This invitation link is valid for <strong>48 hours</strong>.</p>${emailDetailsTable([["Name", `${first_name} ${last_name}`], ["Email", normalizedEmail], ["Role", assignedRole], ["Link Expiry", "48 hours"]])}<div style="margin-top:24px;">${emailButton(inviteLink, "Create Password & Access Account")}</div>`,
                        }),
                    });
                } else {
                    await sendEmail({
                        to: normalizedEmail,
                        subject: "Welcome to Visit MI | Host profile created",
                        text: `Welcome ${first_name}. You have been added as a team member and host on Visit MI.\n\nWhen visitors schedule meetings with you or check in at the reception desk, you will receive real-time email notifications and one-click visitor approval requests directly in your inbox. No dashboard login is required.`,
                        html: buildBrandedEmail({
                            title: `Welcome, ${first_name}!`,
                            preheader: "Your host profile has been created on Visit MI.",
                            content: `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${escapeHtml(first_name)}</strong>, you have been added as a team member and host on Visit MI.</p>${emailDetailsTable([["Name", `${first_name} ${last_name}`], ["Email", normalizedEmail], ["Role", "Host / Employee"]])}<div style="margin:20px 0;padding:16px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;"><p style="margin:0 0 8px;font-size:13px;font-weight:600;color:#0f172a;">How visitor notifications work:</p><ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;color:#475569;"><li>When a visitor arrives to meet you, you will receive real-time email alerts.</li><li>Walk-in visits can be approved or declined directly from your email with a single click—no password or dashboard login required.</li><li>Scheduled meetings will automatically sync to your calendar.</li></ul></div>`,
                        }),
                    });
                }
            } catch (emailError) {
                logSafeError("staff_welcome_email_failed", emailError, { operation: "send_welcome_email" });
            }
        } catch (error) {
            failed.push({
                rowNumber: index + 2,
                row,
                email: row.email || null,
                reason: error instanceof ApiError ? error.message
                  : error?.code === "23505" && error.constraint === "Users_org_staff_phone_key"
                    ? "Phone number already exists for a staff member in this organization."
                    : error?.code === "23505"
                      ? "Email already exists. Use a different email address."
                      : "Unable to import this row. Check the values and try again.",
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
    if (branchId && imported.length) {
        await Promise.all([
            ...imported.map(({ user }) => user?.role === "user" ? createUserNotification({
                userId: user.id,
                organizationId: login_user.organization_id,
                branchId,
                type: "branch_membership",
                title: "Branch access assigned",
                message: "Your account was added to the branch during a team import.",
                link: "/user/settings",
            }) : null),
            notifyBranchAdministrators({
                organizationId: login_user.organization_id,
                branchId,
                title: "Branch team updated",
                message: `${imported.length} team member${imported.length === 1 ? " was" : "s were"} added to the branch during import.`,
                type: "branch_membership",
            }),
        ]).catch(() => {});
    }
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
    const affectedBranches = await sql`
      SELECT b.id, b.name
      FROM "BranchMemberships" bm
      JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
      WHERE bm.user_id = ${id} AND bm.organization_id = ${login_user.organization_id}
    `;
    
    const employee = await deleteEmployeeService(id, login_user);
    if (employee) {
        disconnectUserSockets(employee.id);
        await Promise.all([
            notifyOrganizationAdmins({
                organizationId: login_user.organization_id,
                title: "Team account removed",
                message: `${employee.first_name} ${employee.last_name}'s team account was removed.`,
                type: "team_update",
                link: "/org/team",
            }),
            ...affectedBranches.map((branch) => notifyBranchAdministrators({
                organizationId: login_user.organization_id,
                branchId: branch.id,
                title: "Branch team updated",
                message: `${employee.first_name} ${employee.last_name} was removed from ${branch.name}.`,
                type: "branch_membership",
            })),
        ]).catch(() => {});
        try {
            await auditService({
                ip: req.ip,
                action: "delete_employee",
                audit_record: {
                    updated_by: { id: login_user.id, email: login_user.email },
                    ...employee,
                    message: "Team account deleted successfully",
                },
            }, login_user.organization_id);
        } catch (error) {
            // Deletion already committed; audit failure should not leave the UI stale.
            logSafeError("team_account_delete_audit_failed", error, { operation: "audit_team_account_delete" });
        }
        sendResponse(res, 200, employee, "Team account deleted successfully");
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
    const { search = "", department = null, role = null, branch = null } = req.query;
    const employees = await getALLEmployeesservice({
        page,
        limit,
        search,
        department,
        role,
        branch,
    }, req.user);
    sendResponse(res, 201, employees, "All employess");
});

const getMyOrganization = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const organizationId = req.user?.organization_id;
    if (!organizationId) throw new ApiError(404, "No organization is linked to this account");
    const organization = await getOrganizationsService(organizationId);
    if (!organization) throw new ApiError(404, "Organization not found");
    sendResponse(res, 200, organization, "Organization loaded");
});

const cancelMyOrganizationSubscription = asyncHandler(async (req, res) => {
    const result = await cancelOrganizationSubscription(req.user.organization_id);
    sendResponse(res, 200, result, result.already_scheduled
        ? "Subscription cancellation is already scheduled"
        : "Subscription will end after the current billing period");
});

const cancelMyOrganizationScheduledPlanChange = asyncHandler(async (req, res) => {
    const result = await cancelOrganizationScheduledPlanChange(req.user.organization_id);
    sendResponse(res, 200, result, "Scheduled plan change cancelled");
});

const startMyOrganizationSubscriptionRenewal = asyncHandler(async (req, res) => {
    const checkout = await startOrganizationSubscriptionRenewal(req.user.organization_id, {
        restoreScheduledPlanChangeId: req.body?.restore_scheduled_plan_change_id ?? null,
    });
    sendResponse(res, 200, checkout, "Renewal checkout started");
});

const startMyOrganizationSubscription = asyncHandler(async (req, res) => {
    const checkout = await startOrganizationSubscription(req.user.organization_id, req.body?.plan_id, req.body?.currency);
    sendResponse(res, 200, checkout, "Subscription checkout started");
});

const verifyMyOrganizationSubscriptionStart = asyncHandler(async (req, res) => {
    const result = await verifyOrganizationSubscriptionStart({
        organizationId: req.user.organization_id,
        startId: req.body.start_id,
        paymentId: req.body.razorpay_payment_id,
        subscriptionId: req.body.razorpay_subscription_id,
        signature: req.body.razorpay_signature,
    });
    sendResponse(res, 200, result, "Organization subscription authorized");
});

const verifyMyOrganizationSubscriptionRenewal = asyncHandler(async (req, res) => {
    const result = await verifyOrganizationSubscriptionRenewal({
        organizationId: req.user.organization_id,
        renewalId: req.body.renewal_id,
        paymentId: req.body.razorpay_payment_id,
        subscriptionId: req.body.razorpay_subscription_id,
        signature: req.body.razorpay_signature,
    });
    sendResponse(res, 200, result, "Subscription renewal authorized");
});

const startMyOrganizationPlanUpgrade = asyncHandler(async (req, res) => {
    const checkout = await startOrganizationPlanUpgrade(
        req.user.organization_id,
        req.body.plan_id,
        req.body.mode,
        { allowReplacement: req.body.allow_replacement === true },
    );
    sendResponse(res, 200, checkout, "Plan change checkout started");
});

const verifyMyOrganizationPlanUpgradePayment = asyncHandler(async (req, res) => {
    const result = await verifyOrganizationPlanUpgradePayment({
        organizationId: req.user.organization_id,
        renewalId: req.body.renewal_id,
        orderId: req.body.razorpay_order_id,
        paymentId: req.body.razorpay_payment_id,
        signature: req.body.razorpay_signature,
    });
    sendResponse(res, 200, result, "Prorated upgrade payment verified");
});

const abortMyOrganizationPlanUpgrade = asyncHandler(async (req, res) => {
    const result = await abortOrganizationPlanUpgrade({
        organizationId: req.user.organization_id,
        renewalId: req.body.renewal_id,
    });
    sendResponse(res, 200, result, "Plan change checkout cancelled");
});

const reconcileMyOrganizationPlanUpgrade = asyncHandler(async (req, res) => {
    const result = await reconcileOrganizationPlanUpgrade({
        organizationId: req.user.organization_id,
        renewalId: req.body.renewal_id,
    });
    sendResponse(res, 200, result, "Plan upgrade reconciled with Razorpay");
});

const getMyOrganizationBilling = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const billing = await getOrganizationBillingService(req.user.organization_id);
    sendResponse(res, 200, billing, "Billing information loaded");
});

const updateMyOrganizationPaymentMethod = asyncHandler(async (req, res) => {
    const result = await verifyOrganizationPaymentMethodUpdate({
        organizationId: req.user.organization_id,
        paymentId: req.body.razorpay_payment_id,
        subscriptionId: req.body.razorpay_subscription_id,
        signature: req.body.razorpay_signature,
    });
    sendResponse(res, 200, result, "Payment method updated");
});

const updateMyOrganization = asyncHandler(async (req, res) => {
    const organization = await updateMyOrganizationService(req.body, req.user);
    await auditService({
        ip: req.ip,
        action: "organization_updated",
        audit_record: {
            updated_by: { id: req.user.id, email: req.user.email, role: req.user.role },
            organization: {
                id: organization.id,
                name: organization.name,
                email: organization.email,
                phone: organization.phone,
            },
            message: `Organization profile updated`,
        },
    }, req.user.organization_id);
    sendResponse(res, 200, organization, "Organization settings updated");
});

const updateMyOrganizationCheckInConfig = asyncHandler(async (req, res) => {
    const organization = await updateCheckInConfigService(req.body, req.user);
    await auditService({
        ip: req.ip,
        action: "checkin_rules_updated",
        audit_record: {
            updated_by: { id: req.user.id, email: req.user.email, role: req.user.role },
            checkin_form_config: organization.checkin_form_config,
            message: `Check-in form rules and security policies updated`,
        },
    }, req.user.organization_id);
    sendResponse(res, 200, organization, "Check-in form configuration updated");
});

const getAllUsers = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const { search = "", role } = req.query;
    const users = await getAllUserService({ page, limit, search, role }, req.user);
    sendResponse(res, 200, users, "All Visitors");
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

const addOrganizationAdmin = asyncHandler(async (req, res) => {
    const admin = await addOrganizationAdminService(req.body, req.user, req.ip);
    await Promise.all([
        notifyPlatformSuperAdmins({
            title: "Organization admin added",
            message: `${admin.first_name} ${admin.last_name} was added as an organization admin.`,
            type: "organization_admin_update",
            link: `/admin/organizations/${req.user.organization_id}`,
        }),
        notifyOrganizationAdmins({
            organizationId: req.user.organization_id,
            title: "Organization admin added",
            message: `${admin.first_name} ${admin.last_name} was added as an organization admin.`,
            type: "organization_admin_update",
            link: "/org/settings",
            excludeUserId: admin.id,
        }),
    ]).catch(() => {});
    await auditService({
        ip: req.ip,
        action: "add_organization_admin",
        audit_record: { updated_by: { id: req.user.id, email: req.user.email }, ...admin, message: "Organization admin created" },
    }, req.user.organization_id);
    sendResponse(res, 201, admin, "Organization admin created successfully");
});

const updateOrganizationAdmin = asyncHandler(async (req, res) => {
    const admin = await updateOrganizationAdminService(req.params.id, req.body, req.user);
    await auditService({
        ip: req.ip,
        action: "update_organization_admin",
        audit_record: { updated_by: { id: req.user.id, email: req.user.email }, ...admin, message: "Organization admin updated" },
    }, req.user.organization_id);
    sendResponse(res, 200, admin, "Organization admin updated successfully");
});

const deleteOrganizationAdmin = asyncHandler(async (req, res) => {
    const admin = await deleteOrganizationAdminService(req.params.id, req.user);
    if (admin) {
        disconnectUserSockets(admin.id);
        await Promise.all([
            notifyPlatformSuperAdmins({
                title: "Organization admin removed",
                message: `${admin.first_name} ${admin.last_name} was removed from ${req.user.company || "an organization"}.`,
                type: "organization_admin_update",
                link: `/admin/organizations/${req.user.organization_id}`,
            }),
            notifyOrganizationAdmins({
                organizationId: req.user.organization_id,
                title: "Organization admin removed",
                message: `${admin.first_name} ${admin.last_name}'s organization admin account was removed.`,
                type: "organization_admin_update",
                link: "/org/settings",
            }),
        ]).catch(() => {});
    }
    await auditService({
        ip: req.ip,
        action: "delete_organization_admin",
        audit_record: { updated_by: { id: req.user.id, email: req.user.email }, ...admin, message: "Organization admin removed" },
    }, req.user.organization_id);
    sendResponse(res, 200, admin, "Organization admin removed successfully");
});

const setOrganizationAdminStatus = asyncHandler(async (req, res) => {
    const isActive = req.body.is_active;
    const admin = await setOrganizationAdminStatusService(req.params.id, isActive, req.user);
    if (!isActive) disconnectUserSockets(admin.id);
    const statusLabel = isActive ? "activated" : "deactivated";
    await auditService({
        ip: req.ip,
        action: "set_organization_admin_status",
        audit_record: {
            updated_by: { id: req.user.id, email: req.user.email },
            ...admin,
            status: isActive ? "active" : "inactive",
            message: `Organization admin ${statusLabel}`,
        },
    }, req.user.organization_id);
    await Promise.all([
        notifyPlatformSuperAdmins({
            title: `Organization admin ${statusLabel}`,
            message: `${admin.first_name} ${admin.last_name} was ${statusLabel} in ${req.user.company || "an organization"}.`,
            type: "organization_admin_update",
            link: `/admin/organizations/${req.user.organization_id}`,
        }),
        notifyOrganizationAdmins({
            organizationId: req.user.organization_id,
            title: `Organization admin ${statusLabel}`,
            message: `${admin.first_name} ${admin.last_name}'s organization admin account was ${statusLabel}.`,
            type: "organization_admin_update",
            link: "/org/settings",
        }),
    ]).catch(() => {});
    sendResponse(res, 200, admin, `Organization admin ${statusLabel} successfully`);
});

const makeOrganizationMainAdmin = asyncHandler(async (req, res) => {
    const result = await transferOrganizationOwnershipService(req.params.id, req.user, req.ip);
    sendResponse(res, 200, result, "Account ownership successfully transferred");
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
    if (!org_plan || !org_plan.organization_is_active || !org_plan.plan_is_active) {
        throw new ApiError(404, "Organization is unavailable");
    }
    if (req.user.organization_id !== org_plan.organization_id) {
        throw new ApiError(403, "You cannot search employees in another organization");
    }
    const normalizedSearch = String(search ?? "").trim();
    if (normalizedSearch.length < 2 || normalizedSearch.length > 80) {
        throw new ApiError(400, "Search must contain between 2 and 80 characters");
    }

    const users = await getEmpbySearchService(normalizedSearch, org_plan, req.user)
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

const exportAllAudits = asyncHandler(async (req, res) => {
    const { fileName, mimeType, fileBuffer } = await getAuditExportService({
        from_date: req.query.from_date,
        to_date: req.query.to_date,
        format: req.query.format,
    }, req.user);
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Content-Length", fileBuffer.length);
    res.end(fileBuffer);
});

const sendMyOrganizationMonthlyVisitorReport = asyncHandler(async (req, res) => {
    const result = await sendMonthlyVisitorReports({
        organizationId: req.user.organization_id,
        force: true,
    });
    sendResponse(res, 200, result, "Monthly visitor report sent to organization admin email(s)");
});

export {
    addEmployee,
    getALLEmployees,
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
    sendMyOrganizationMonthlyVisitorReport,
};
