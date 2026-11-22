import { body, param } from "express-validator";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import sql from "../db/database.js";
import { auditService } from "../services/audit.service.js";
import { addEmployeeService } from "../services/org_superAdmin.service.js";
import { EMAIL_NORMALIZE_OPTIONS, normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";
import { createUserNotification, notifyBranchAdministrators, notifyOrganizationAdmins } from "../services/inAppNotification.service.js";
import {
  addGateService,
  deleteGateService,
  assignExistingBranchManagerService,
  assignBranchMemberService,
  createBranchService,
  listBranchesService,
  listBranchManagerCandidatesService,
  removeBranchMemberService,
  updateBranchService,
  updateGateService,
} from "../services/branch.service.js";

const branchIdParam = param("branchId").isUUID().withMessage("Branch ID must be valid.");
const gateIdParam = param("gateId").isUUID().withMessage("Gate ID must be valid.");
export const createBranchValidators = [
  body("name").isString().withMessage("Branch name is required.").bail().trim().isLength({ min: 2, max: 160 }).withMessage("Branch name must be 2–160 characters."),
  body("address").optional({ nullable: true, checkFalsy: true }).isString().trim().isLength({ max: 2000 }).withMessage("Address must be 2,000 characters or fewer."),
  body("city").optional({ nullable: true, checkFalsy: true }).isString().trim().isLength({ max: 100 }).withMessage("City must be 100 characters or fewer."),
  body("state").optional({ nullable: true, checkFalsy: true }).isString().trim().isLength({ max: 100 }).withMessage("State must be 100 characters or fewer."),
  body("country").optional({ nullable: true, checkFalsy: true }).isString().trim().isLength({ max: 100 }).withMessage("Country must be 100 characters or fewer."),
  body("pincode").optional({ nullable: true, checkFalsy: true }).isString().trim().isLength({ max: 20 }).withMessage("Postal code must be 20 characters or fewer."),
  body("gates").optional().isArray({ max: 50 }).withMessage("Add no more than 50 gates at once.")
    .bail().custom((gates) => new Set(gates.map((name) => String(name).trim().toLocaleLowerCase())).size === gates.length).withMessage("Initial gate names must be unique."),
  body("gates.*").optional().isString().withMessage("Gate names must be text.").bail().trim().isLength({ min: 1, max: 120 }).withMessage("Gate names must be 1–120 characters."),
];
export const updateBranchValidators = [
  branchIdParam,
  body("name").optional().isString().trim().isLength({ min: 2, max: 160 }).withMessage("Branch name must be 2–160 characters."),
  body("address").optional({ nullable: true }).isString().trim().isLength({ max: 2000 }).withMessage("Address must be 2,000 characters or fewer."),
  body("city").optional({ nullable: true }).isString().trim().isLength({ max: 100 }).withMessage("City must be 100 characters or fewer."),
  body("state").optional({ nullable: true }).isString().trim().isLength({ max: 100 }).withMessage("State must be 100 characters or fewer."),
  body("country").optional({ nullable: true }).isString().trim().isLength({ max: 100 }).withMessage("Country must be 100 characters or fewer."),
  body("pincode").optional({ nullable: true }).isString().trim().isLength({ max: 20 }).withMessage("Postal code must be 20 characters or fewer."),
  body("is_active").optional().isBoolean().toBoolean(),
];
export const addGateValidators = [
  branchIdParam,
  body("name").isString().withMessage("Gate name is required.").bail().trim().isLength({ min: 1, max: 120 }).withMessage("Gate name must be 1–120 characters."),
];
export const updateGateValidators = [
  branchIdParam,
  gateIdParam,
  body("name").optional().isString().trim().isLength({ min: 1, max: 120 }).withMessage("Gate name must be 1–120 characters."),
  body("is_active").optional().isBoolean().toBoolean(),
];
export const deleteGateValidators = [branchIdParam, gateIdParam];
export const assignMemberValidators = [
  branchIdParam,
  body("user_id").isUUID().withMessage("Select an organization user."),
  body("access_role").isIn(["staff"]),
  body("gate_ids").optional().isArray({ max: 50 }),
  body("gate_ids.*").optional().isUUID(),
];
export const createBranchManagerValidators = [
  branchIdParam,
  body("first_name").isString().withMessage("First name is required.").bail().custom((value) => {
    try { normalizePersonName(value, "First name"); return true; } catch { return false; }
  }).withMessage("Enter a valid first name (2–100 letters; spaces, apostrophes, periods and hyphens are allowed).").customSanitizer((value) => normalizePersonName(value, "First name")),
  body("last_name").isString().withMessage("Last name is required.").bail().custom((value) => {
    try { normalizePersonName(value, "Last name"); return true; } catch { return false; }
  }).withMessage("Enter a valid last name (2–100 letters; spaces, apostrophes, periods and hyphens are allowed).").customSanitizer((value) => normalizePersonName(value, "Last name")),
  body("email").isString().withMessage("Email is required.").bail().trim().isLength({ max: 254 }).isEmail().withMessage("Enter a valid email address.").normalizeEmail(EMAIL_NORMALIZE_OPTIONS),
  body("phone").isString().withMessage("Phone is required.").bail().custom((value) => {
    try { normalizeIndianPhone(value); return true; } catch { return false; }
  }).withMessage("Enter a valid phone number (7–15 digits with optional country code).").customSanitizer(normalizeIndianPhone),
];
export const assignBranchManagerValidators = [
  branchIdParam,
  body("user_id").isUUID().withMessage("Select an existing user account."),
];
export const branchManagerCandidatesValidators = [branchIdParam];

const requireBranchAdmin = async (req, branchId) => {
  if (req.user.role === "admin") return;
  const [membership] = await sql`
    SELECT 1 FROM "BranchMemberships"
    WHERE user_id = ${req.user.id}
      AND organization_id = ${req.user.organization_id}
      AND branch_id = ${branchId}
      AND access_role = 'branch_admin'
  `;
  if (!membership) throw new ApiError(403, "Branch administrator access is required.");
};

export const listBranches = asyncHandler(async (req, res) => {
  const result = await listBranchesService(req.user.organization_id, req.user);
  sendResponse(res, 200, result, "Branches loaded");
});

export const createBranch = asyncHandler(async (req, res) => {
  const branch = await createBranchService(req.user.organization_id, req.body);
  await auditService({ ip: req.ip, action: "branch_created", audit_record: { updated_by: req.user, branch, message: "Branch created" } }, req.user.organization_id);
  await notifyOrganizationAdmins({ organizationId: req.user.organization_id, title: "Branch added", message: `${branch.name} was added to your organization.`, type: "branch_update", link: "/org/settings" }).catch(() => {});
  sendResponse(res, 201, branch, "Branch created");
});

export const updateBranch = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  if (req.user.role !== "admin" && req.body.is_active !== undefined) {
    throw new ApiError(403, "Only the organization admin can archive or restore a branch.");
  }
  const branch = await updateBranchService(req.user.organization_id, req.params.branchId, req.body);
  await auditService({ ip: req.ip, action: "branch_updated", audit_record: { updated_by: req.user, branch, message: "Branch updated" } }, req.user.organization_id);
  await notifyBranchAdministrators({ organizationId: req.user.organization_id, branchId: branch.id, includeTeamMembers: true, title: "Branch details updated", message: "Branch details or availability changed." }).catch(() => {});
  sendResponse(res, 200, branch, "Branch updated");
});

export const addGate = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  const gate = await addGateService(req.user.organization_id, req.params.branchId, req.body.name);
  await auditService({ ip: req.ip, action: "gate_created", audit_record: { updated_by: req.user, gate, message: "Check-in gate created" } }, req.user.organization_id);
  await notifyBranchAdministrators({ organizationId: req.user.organization_id, branchId: gate.branch_id, includeTeamMembers: true, title: "Gate added", message: `${gate.name} was added.`, type: "gate_update" }).catch(() => {});
  sendResponse(res, 201, gate, "Gate created");
});

export const updateGate = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  const gate = await updateGateService(req.user.organization_id, req.params.branchId, req.params.gateId, req.body);
  await auditService({ ip: req.ip, action: "gate_updated", audit_record: { updated_by: req.user, gate, message: "Check-in gate updated" } }, req.user.organization_id);
  await notifyBranchAdministrators({ organizationId: req.user.organization_id, branchId: gate.branch_id, gateId: gate.id, title: "Gate updated", message: `${gate.name} details or availability changed.`, type: "gate_update" }).catch(() => {});
  sendResponse(res, 200, gate, "Gate updated");
});

export const deleteGate = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  const gate = await deleteGateService(req.user.organization_id, req.params.branchId, req.params.gateId);
  await auditService({ ip: req.ip, action: "gate_deleted", audit_record: { updated_by: req.user, gate, message: "Check-in gate deleted" } }, req.user.organization_id);
  await notifyBranchAdministrators({ organizationId: req.user.organization_id, branchId: gate.branch_id, title: "Gate deleted", message: `${gate.name} was deleted.`, type: "gate_update" }).catch(() => {});
  sendResponse(res, 200, null, "Gate deleted");
});

export const assignBranchMember = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  if (req.user.role !== "admin") {
    const [branchManager] = await sql`
      SELECT 1 FROM "BranchMemberships"
      WHERE user_id = ${req.body.user_id} AND access_role = 'branch_admin'
    `;
    if (branchManager) throw new ApiError(403, "Only the organization admin can change a branch manager account.");
  }
  const result = await assignBranchMemberService(req.user.organization_id, req.params.branchId, {
    userId: req.body.user_id,
    accessRole: req.body.access_role,
    gateIds: req.body.gate_ids ?? [],
  });
  await auditService({ ip: req.ip, action: "branch_member_assigned", audit_record: { updated_by: req.user, ...result, message: "Staff assigned to branch" } }, req.user.organization_id);
  const [branch] = await sql`SELECT name FROM "Branches" WHERE id = ${req.params.branchId} AND organization_id = ${req.user.organization_id}`;
  await Promise.all([
    createUserNotification({ userId: req.body.user_id, organizationId: req.user.organization_id, branchId: req.params.branchId, type: "branch_membership", title: result.moved_from_branch_name ? "Branch access moved" : "Branch access updated", message: result.moved_from_branch_name ? `Your access moved from ${result.moved_from_branch_name} to ${branch?.name || "another branch"}. Your old gate assignments were cleared.` : `Your team access and gate assignments for ${branch?.name || "a branch"} were updated.`, link: "/user/visitors" }),
    notifyBranchAdministrators({ organizationId: req.user.organization_id, branchId: req.params.branchId, title: "Branch team updated", message: "A team member was assigned to this branch.", type: "branch_membership" }),
    ...(result.moved_from_branch_id ? [notifyBranchAdministrators({ organizationId: req.user.organization_id, branchId: result.moved_from_branch_id, title: "Branch team updated", message: "A team member was moved to another branch.", type: "branch_membership" })] : []),
  ]).catch(() => {});
  sendResponse(res, 200, result, "Staff assigned to branch");
});

export const listBranchManagerCandidates = asyncHandler(async (req, res) => {
  const result = await listBranchManagerCandidatesService(req.user.organization_id, req.params.branchId);
  sendResponse(res, 200, result, "Branch manager candidates loaded");
});

export const assignExistingBranchManager = asyncHandler(async (req, res) => {
  const result = await assignExistingBranchManagerService(req.user.organization_id, req.params.branchId, req.body.user_id);
  await auditService({ ip: req.ip, action: "branch_member_assigned", audit_record: { updated_by: req.user, ...result, message: "Existing user assigned as branch manager" } }, req.user.organization_id);
  await Promise.all([
    createUserNotification({ userId: result.user_id, organizationId: req.user.organization_id, branchId: result.branch_id, type: "branch_membership", title: "You are now a branch manager", message: `You were assigned to manage ${result.branch_name}.`, link: "/user/settings" }),
    ...(result.moved_from_branch_id ? [notifyBranchAdministrators({ organizationId: req.user.organization_id, branchId: result.moved_from_branch_id, title: "Branch team updated", message: "A team member was moved to another branch as its manager.", type: "branch_membership" })] : []),
    result.previous_manager ? createUserNotification({
      userId: result.previous_manager.user_id,
      organizationId: req.user.organization_id,
      branchId: result.branch_id,
      type: "branch_membership",
      title: "Branch manager assignment changed",
      message: `You are no longer the branch manager for ${result.branch_name}. Your account remains active; contact your organization admin if you need access changed.`,
      link: "/user/settings",
    }) : null,
    notifyOrganizationAdmins({ organizationId: req.user.organization_id, title: "Branch manager changed", message: `${result.first_name} ${result.last_name} was assigned as branch manager for ${result.branch_name}.`, type: "branch_membership", link: "/org/settings" }),
  ]).catch(() => {});
  sendResponse(res, 200, result, "Existing user assigned as branch manager");
});

export const removeBranchMember = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  if (req.user.role !== "admin" && String(req.user.id) === String(req.params.userId)) {
    throw new ApiError(403, "Ask the organization admin to change your branch manager assignment.");
  }
  if (req.user.role !== "admin") {
    const [branchManager] = await sql`
      SELECT 1 FROM "BranchMemberships"
      WHERE user_id = ${req.params.userId} AND branch_id = ${req.params.branchId} AND access_role = 'branch_admin'
    `;
    if (branchManager) throw new ApiError(403, "Only the organization admin can remove a branch manager.");
  }
  const [branch] = await sql`SELECT name FROM "Branches" WHERE id = ${req.params.branchId} AND organization_id = ${req.user.organization_id}`;
  const removedMembership = await removeBranchMemberService(req.user.organization_id, req.params.branchId, req.params.userId);
  await auditService({ ip: req.ip, action: "branch_member_removed", audit_record: { updated_by: req.user, branch_id: req.params.branchId, user_id: req.params.userId, message: "Staff removed from branch" } }, req.user.organization_id);
  await Promise.all([
    createUserNotification({ userId: req.params.userId, organizationId: req.user.organization_id, branchId: req.params.branchId, type: "branch_membership", title: removedMembership.access_role === "branch_admin" ? "Branch manager assignment removed" : "Branch access removed", message: removedMembership.access_role === "branch_admin" ? `You are no longer the branch manager for ${branch?.name || "a branch"}. Your account remains active; contact your organization admin if you need access changed.` : `Your access to ${branch?.name || "a branch"} was removed.`, link: "/user/settings" }),
    notifyBranchAdministrators({ organizationId: req.user.organization_id, branchId: req.params.branchId, title: "Branch team updated", message: "A team member was removed from this branch.", type: "branch_membership" }),
  ]).catch(() => {});
  sendResponse(res, 200, null, "Staff removed from branch");
});

export const createBranchManager = asyncHandler(async (req, res) => {
  const [branch] = await sql`
    SELECT b.id, b.name, o.name AS organization_name FROM "Branches" b
    JOIN "Organizations" o ON o.id = b.organization_id
    WHERE b.id = ${req.params.branchId} AND b.organization_id = ${req.user.organization_id} AND b.is_active IS TRUE
  `;
  if (!branch) throw new ApiError(404, "Active branch not found");
  const account = await addEmployeeService({
    ...req.body,
    role: "user",
    position: "Branch Manager",
    company: branch.organization_name,
    branch_id: branch.id,
    branch_access_role: "branch_admin",
    branch_name: branch.name,
  }, req.user, req.ip);
  await auditService({ ip: req.ip, action: "branch_member_assigned", audit_record: { updated_by: req.user, branch_id: branch.id, user_id: account.user_.id, access_role: "branch_admin", message: "Branch manager account created" } }, req.user.organization_id);
  await Promise.all([
    createUserNotification({ userId: account.user_.id, organizationId: req.user.organization_id, branchId: branch.id, type: "branch_membership", title: "Branch manager account ready", message: `You are the branch manager for ${branch.name}.`, link: "/user/settings" }),
    notifyOrganizationAdmins({ organizationId: req.user.organization_id, title: "Branch manager added", message: `${account.user_.first_name} ${account.user_.last_name} was added as branch manager for ${branch.name}.`, type: "branch_membership", link: "/org/settings" }),
  ]).catch(() => {});
  sendResponse(res, 201, { ...account, branch }, "Branch manager account created");
});
