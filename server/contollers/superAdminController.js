import { generateToken } from "../services/token.service.js";
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import crypto from "node:crypto";
import { addOrganizationService, 
    addPlanService,
    editPlanService,
    getAllPlansService,
    getPlanByIdService,
    updateOrganizationService,
    updateSuperAdminService,
    addOrgAdminService,
    getAllOrgAdminService,
    getAllOrganizationsService,
    getOrganizationsService,
    getAllSuperAdminsService,
    getSuperAdminByIdService,
    getPlatformOverviewService,
    deleteOrgAdminService
 } from "../services/superAdmin.service.js";
import { log } from "console";
import { disconnectUserSockets } from "../sockets/sessionRegistry.js";
import {
  notifyOrganizationAdmins,
  notifyPlatformSuperAdmins,
} from "../services/inAppNotification.service.js";

function parseQueryBoolean(value) {
    if (value === undefined || value === null || value === "") return null;
    if (value === true || value === "true" || value === "1") return true;
    if (value === false || value === "false" || value === "0") return false;
    return null;
}

const addOrganization = asyncHandler(async (req, res) => {
    let org;
    try {
        org = await addOrganizationService(req.body);
    } catch (error) {
        if (error?.code === "23505" && error?.constraint === "Organizations_slug_lower_key") {
            throw new ApiError(409, "This organization URL is already in use");
        }
        throw error;
    }
    if(org){
        await notifyPlatformSuperAdmins({
          title: "Organization created",
          message: `${org.organization.name} has been added to Iravya.`,
          type: "organization_created",
          link: `/admin/organizations/${org.organization.id}`,
          excludeUserId: req.user.id,
        }).catch(() => {});
        sendResponse(res, 200, org, 
            `Organization "${org.organization.name}" created with admin ${org.org_admin.email}`
        )
        // sendResponse(res, 200, org, "Organization created successfully")
    }
    else{
        throw new ApiError(400, "Bad Request")
    }
})

const updateOrganization = asyncHandler(async (req, res) => {
    const {id} = req.params
    let org;
    try {
      org = await updateOrganizationService(req.body, id);
    } catch (error) {
      if (error?.code === "23505") throw new ApiError(409, "Organization email or phone is already in use");
      throw error;
    }
    if(org){
        if (req.body.is_active !== undefined) {
          const active = Boolean(req.body.is_active);
          const state = active ? "activated" : "deactivated";
          await Promise.all([
            notifyPlatformSuperAdmins({
              title: `Organization ${state}`,
              message: `${org.name} was ${state}.`,
              type: "organization_status",
              link: `/admin/organizations/${org.id}`,
              excludeUserId: req.user.id,
            }),
            notifyOrganizationAdmins({
              organizationId: org.id,
              title: `Organization ${state}`,
              message: `Your organization was ${state} by the Iravya platform administrator.`,
              type: "organization_status",
              link: "/org/settings",
            }),
          ]).catch(() => {});
        }
        if (req.body.planId !== undefined || req.body.subscriptionEndsOn !== undefined) {
          await Promise.all([
          notifyOrganizationAdmins({
            organizationId: org.id,
              title: "Subscription details updated",
              message: req.body.subscriptionEndsOn !== undefined
                ? req.body.subscriptionEndsOn
                  ? `Your subscription end date was set to ${req.body.subscriptionEndsOn}. Review your plan details.`
                  : "Your subscription no longer has a scheduled end date. Review your plan details."
                : "Your organization’s subscription plan was updated. Review your available plan features.",
            type: "subscription_update",
            link: "/org/subscription",
          }),
          notifyPlatformSuperAdmins({
            title: "Organization subscription updated",
            message: `${org.name}'s plan or subscription end date was updated.`,
            type: "subscription_update",
            link: `/admin/organizations/${org.id}`,
            excludeUserId: req.user.id,
          }),
          ]).catch(() => {});
        }
        sendResponse(res, 200, org, "Updated organization data successfully")
    }
    else{
        throw new ApiError(400, "Bad request")
    }
})

const addOrgAdmin = asyncHandler(async (req, res) => {
    const admin = await addOrgAdminService(req.body)
    if(admin){
        await Promise.all([
          notifyPlatformSuperAdmins({
            title: "Organization admin added",
            message: `${admin.first_name} ${admin.last_name} was added as an organization admin.`,
            type: "organization_admin_update",
            link: `/admin/organizations/${admin.organization_id}`,
            excludeUserId: req.user.id,
          }),
          notifyOrganizationAdmins({
            organizationId: admin.organization_id,
            title: "Organization admin added",
            message: `${admin.first_name} ${admin.last_name} was added as an organization admin.`,
            type: "organization_admin_update",
            link: "/org/settings",
            excludeUserId: admin.id,
          }),
        ]).catch(() => {});
        sendResponse(res, 200, admin, "Added admin successfully")
    }else{
        throw new ApiError(400, "Bad request")
    }
})

const updateOrgAdmin = asyncHandler(async (req, res) => {
    const {id} = req.params
    let admin;
    try {
      admin = await updateSuperAdminService(req.body, id, req.user);
    } catch (error) {
      if (error?.code === "23505") throw new ApiError(409, "That email or phone number is already in use");
      throw error;
    }
    if(admin){
        if (req.body.is_active === false) disconnectUserSockets(id);
        if (req.body.is_active !== undefined) {
          const state = admin.is_active ? "activated" : "deactivated";
          await notifyPlatformSuperAdmins({
            title: `Platform administrator ${state}`,
            message: `${admin.first_name} ${admin.last_name}'s platform administrator account was ${state}.`,
            type: "platform_admin_update",
            link: "/admin/settings",
            excludeUserId: req.user.id,
          }).catch(() => {});
        }
        sendResponse(res, 200, admin, "Admin updated successfully")
    }
    else{
        throw new ApiError(400, "Bad request")
    }
})

const deleteOrgAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const admin = await deleteOrgAdminService(
    id,
    req.user,
    req.ip,
  );

  if (admin) {
    disconnectUserSockets(id);
    await Promise.all([
      notifyPlatformSuperAdmins({
        title: "Organization admin deactivated",
        message: `${admin.first_name} ${admin.last_name} was deactivated in their organization.`,
        type: "organization_admin_update",
        link: admin.organization_id ? `/admin/organizations/${admin.organization_id}` : "/admin/organizations",
        excludeUserId: req.user.id,
      }),
      notifyOrganizationAdmins({
        organizationId: admin.organization_id,
        title: "Organization admin deactivated",
        message: `${admin.first_name} ${admin.last_name}'s organization admin account was deactivated.`,
        type: "organization_admin_update",
        link: "/org/settings",
      }),
    ]).catch(() => {});
    sendResponse(
      res,
      200,
      admin,
      "Admin Deleted Successfully",
    );
  } else {
    throw new ApiError(400, "Bad Request");
  }
});

const getAllOrgAdmin = asyncHandler(async (req, res) => {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const search = req.query.search || "";

    const result = await getAllOrgAdminService({
        page,
        limit,
        search,
    });
    sendResponse(res, 201, result, "All admins")
})


const addPlan = asyncHandler(async (req, res) => {
    const plan = await addPlanService(req.body)
    if(plan){
        sendResponse(res, 200, plan, "Plan added successfully")
    }
    else{
        throw new ApiError(400, "Bad request")
    }
})

const editPlan = asyncHandler(async (req, res) => {
    const {id} = req.params
    const plan = await editPlanService(req.body, id)
    if(plan){
        const activeStateChanged = req.body.is_active !== undefined;
        if (!activeStateChanged && Object.keys(req.body).length > 0) {
          const organizations = await sql`
            SELECT id, name FROM "Organizations" WHERE plan_id = ${id} AND is_active IS TRUE
          `;
          await Promise.all([
            notifyPlatformSuperAdmins({
              title: "Subscription plan updated",
              message: `${plan.name} plan details were updated. ${organizations.length} active organization(s) currently use this plan.`,
              type: "subscription_update",
              link: "/admin/plans",
              excludeUserId: req.user.id,
            }),
            ...organizations.map((organization) => notifyOrganizationAdmins({
              organizationId: organization.id,
              title: "Subscription plan updated",
              message: `The ${plan.name} plan used by ${organization.name} has been updated. Review the plan details and limits.`,
              type: "subscription_update",
              link: "/org/subscription",
            })),
          ]).catch(() => {});
        }
        if (req.body.is_active !== undefined) {
          const organizations = await sql`
            SELECT id, name FROM "Organizations" WHERE plan_id = ${id}
          `;
          await Promise.all(organizations.map((organization) => notifyOrganizationAdmins({
            organizationId: organization.id,
            title: plan.is_active ? "Subscription plan restored" : "Subscription plan unavailable",
            message: plan.is_active
              ? `The ${plan.name} plan assigned to ${organization.name} is active again.`
              : `The ${plan.name} plan assigned to ${organization.name} was deactivated. Contact your platform administrator for help.`,
            type: "subscription_status",
            link: "/org/subscription",
          }))).catch(() => {});
          await notifyPlatformSuperAdmins({
            title: plan.is_active ? "Plan activated" : "Plan deactivated",
            message: `The ${plan.name} subscription plan was ${plan.is_active ? "activated" : "deactivated"}.`,
            type: "subscription_status",
            link: "/admin/plans",
            excludeUserId: req.user.id,
          }).catch(() => {});
        }
        sendResponse(res, 200, plan, "Plan updated successfully")
    }
    else{
        throw new ApiError(400, "Bad Request")
    }
})

const getPlan = asyncHandler(async (req, res) => {
    const { id } = req.params
    const plan = await getPlanByIdService(id)
    sendResponse(res, 200, plan, "Plan fetched successfully")
})

const getAllPlans = asyncHandler(async (req, res) => {
    const {
        page = 1,
        limit = 10,
        search = "",
        is_active,
    } = req.query;

    const plans = await getAllPlansService({
        page: Number(page),
        limit: Number(limit),
        search: String(search ?? ""),
        is_active: parseQueryBoolean(is_active),
    });
    sendResponse(res, 200, plans, "All plans")
})

const getAllOrganizations = asyncHandler(async (req, res) => {
    const {
    page = 1,
    limit = 10,
    search = "",
    is_active,
    plan_id,
  } = req.query;

  const data = await getAllOrganizationsService({
    page: Number(page),
    limit: Number(limit),
    search,
    is_active:
      is_active === undefined ? null : is_active === "true",
    plan_id: plan_id || null,
  });

  sendResponse(res, 201, data, "Organization Data")
})

const getPlatformOverview = asyncHandler(async (_req, res) => {
    const overview = await getPlatformOverviewService();
    sendResponse(res, 200, overview, "Platform overview");
});

const getOrganization = asyncHandler(async (req, res) => {
    const {id} = req.params

    const org = await getOrganizationsService(id)
    if(org){
        sendResponse(res, 201, org, "Organization chnages")
    }
})

const getAllSuperAdmins = asyncHandler(async (req, res) => {
    const {
    page = 1,
    limit = 10,
    search = "",
    is_active,
  } = req.query;

  const data = await getAllSuperAdminsService({
    page: Number(page),
    limit: Number(limit),
    search,
    is_active:
      is_active === undefined ? null : is_active === "true",
  });

  sendResponse(res, 201, data, "All super admins")

})

const getSuperAdminById = asyncHandler(async (req, res) => {
  const admin = await getSuperAdminByIdService(req.params.id);
  if (!admin) throw new ApiError(404, "Admin not found");
  sendResponse(res, 200, admin, "Super admin loaded");
});

export{
    addOrganization,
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
    getSuperAdminById,
    getPlatformOverview,
    deleteOrgAdmin
}
