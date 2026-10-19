import { body, param } from "express-validator";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import sql from "../db/database.js";
import { auditService } from "../services/audit.service.js";
import { addEmployeeService } from "../services/org_superAdmin.service.js";
import {
  addGateService,
  assignExistingBranchManagerService,
  assignBranchMemberService,
  createBranchService,
  listBranchesService,
  removeBranchMemberService,
  updateBranchService,
  updateGateService,
} from "../services/branch.service.js";

const branchIdParam = param("branchId").isUUID().withMessage("Branch ID must be valid.");
const gateIdParam = param("gateId").isUUID().withMessage("Gate ID must be valid.");
export const createBranchValidators = [
  body("name").isString().trim().isLength({ min: 2, max: 160 }).withMessage("Branch name must be 2–160 characters."),
  body("address").optional({ nullable: true }).isString().isLength({ max: 2000 }),
  body("city").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("state").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("country").optional({ nullable: true }).isString().isLength({ max: 100 }),
  body("pincode").optional({ nullable: true }).isString().isLength({ max: 20 }),
  body("gates").optional().isArray({ max: 50 }).withMessage("Add no more than 50 gates at once."),
  body("gates.*").optional().isString().trim().isLength({ min: 1, max: 120 }),
];
export const updateBranchValidators = [
  branchIdParam,
  body("name").optional().isString().trim().isLength({ min: 2, max: 160 }),
  body("is_active").optional().isBoolean().toBoolean(),
];
export const addGateValidators = [
  branchIdParam,
  body("name").isString().trim().isLength({ min: 1, max: 120 }).withMessage("Gate name must be 1–120 characters."),
];
export const updateGateValidators = [
  branchIdParam,
  gateIdParam,
  body("name").optional().isString().trim().isLength({ min: 1, max: 120 }),
  body("is_active").optional().isBoolean().toBoolean(),
];
export const assignMemberValidators = [
  branchIdParam,
  body("user_id").isUUID().withMessage("Select an organization user."),
  body("access_role").isIn(["staff"]),
  body("gate_ids").optional().isArray({ max: 50 }),
  body("gate_ids.*").optional().isUUID(),
];
export const assignBranchManagerValidators = [
  branchIdParam,
  body("user_id").isUUID().withMessage("Select a user already assigned to this branch."),
];
export const createBranchManagerValidators = [
  branchIdParam,
  body("first_name").isString().trim().isLength({ min: 1, max: 80 }),
  body("last_name").isString().trim().isLength({ min: 1, max: 80 }),
  body("email").isEmail().normalizeEmail(),
  body("phone").isString().trim().notEmpty(),
];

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
  sendResponse(res, 201, branch, "Branch created");
});

export const updateBranch = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  if (req.user.role !== "admin" && req.body.is_active !== undefined) {
    throw new ApiError(403, "Only the organization admin can archive or restore a branch.");
  }
  const branch = await updateBranchService(req.user.organization_id, req.params.branchId, req.body);
  await auditService({ ip: req.ip, action: "branch_updated", audit_record: { updated_by: req.user, branch, message: "Branch updated" } }, req.user.organization_id);
  sendResponse(res, 200, branch, "Branch updated");
});

export const addGate = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  const gate = await addGateService(req.user.organization_id, req.params.branchId, req.body.name);
  await auditService({ ip: req.ip, action: "gate_created", audit_record: { updated_by: req.user, gate, message: "Check-in gate created" } }, req.user.organization_id);
  sendResponse(res, 201, gate, "Gate created");
});

export const updateGate = asyncHandler(async (req, res) => {
  await requireBranchAdmin(req, req.params.branchId);
  const gate = await updateGateService(req.user.organization_id, req.params.branchId, req.params.gateId, req.body);
  await auditService({ ip: req.ip, action: "gate_updated", audit_record: { updated_by: req.user, gate, message: "Check-in gate updated" } }, req.user.organization_id);
  sendResponse(res, 200, gate, "Gate updated");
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
  sendResponse(res, 200, result, "Staff assigned to branch");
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
  await removeBranchMemberService(req.user.organization_id, req.params.branchId, req.params.userId);
  await auditService({ ip: req.ip, action: "branch_member_removed", audit_record: { updated_by: req.user, branch_id: req.params.branchId, user_id: req.params.userId, message: "Staff removed from branch" } }, req.user.organization_id);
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
  sendResponse(res, 201, { ...account, branch }, "Branch manager account created");
});

export const assignExistingBranchManager = asyncHandler(async (req, res) => {
  const result = await assignExistingBranchManagerService(req.user.organization_id, req.params.branchId, req.body.user_id);
  await auditService({ ip: req.ip, action: "branch_member_assigned", audit_record: { updated_by: req.user, ...result, message: "Existing user assigned as branch manager" } }, req.user.organization_id);
  sendResponse(res, 200, result, "Branch manager assigned");
});
