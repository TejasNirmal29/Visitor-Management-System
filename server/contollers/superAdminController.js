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
    deleteOrgAdminService,
    createEnterpriseOfferService,
    listEnterpriseOffersService,
    getEnterpriseOfferByIdService,
    setEnterpriseOfferStatusService,
    editEnterpriseOfferPlanService,
    getAllFeedbackSubmissionsService,
    updateFeedbackStatusService
 } from "../services/superAdmin.service.js";
import { log } from "console";
import { disconnectUserSockets } from "../sockets/sessionRegistry.js";
import { createOrReuseRazorpayPlan, fetchRazorpayPlan } from "../services/razorpayPlan.service.js";
import {
  notifyOrganizationAdmins,
  notifyPlatformSuperAdmins,
} from "../services/inAppNotification.service.js";
import { getEnterpriseQuoteRequests, updateEnterpriseQuoteRequestStatus } from "../services/saasSignup.service.js";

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
            throw new ApiError(409, "This organization slug is already in use");
        }
        throw error;
    }
    if(org){
        await notifyPlatformSuperAdmins({
          title: "Organization created",
          message: `${org.organization.name} has been added to Visit MI.`,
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
              message: `Your organization was ${state} by the Visit MI platform administrator.`,
              type: "organization_status",
              link: "/org/settings",
            }),
          ]).catch(() => {});
        }
        if ((req.body.planId !== undefined || req.body.subscriptionEndsOn !== undefined) &&
            !org.enterprise_upgrade_offer_reused) {
          await Promise.all([
          notifyOrganizationAdmins({
            organizationId: org.id,
              title: "Subscription details updated",
              message: org.enterprise_upgrade_offer_created
                ? `A custom Enterprise plan offer is ready for ${org.name}. Review Billing to choose when to upgrade and authorize the plan.`
                : req.body.subscriptionEndsOn !== undefined
                ? req.body.subscriptionEndsOn
                  ? `Your subscription end date was set to ${req.body.subscriptionEndsOn}. Review your plan details.`
                  : "Your subscription no longer has a scheduled end date. Review your plan details."
                : "Your organization’s subscription plan was updated. Review your available plan features.",
            type: "subscription_update",
            link: "/org/subscription",
          }),
          notifyPlatformSuperAdmins({
            title: org.enterprise_upgrade_offer_created ? "Enterprise upgrade offer prepared" : "Organization subscription updated",
            message: org.enterprise_upgrade_offer_created
              ? `${org.name} has a custom Enterprise plan offer ready for customer authorization.`
              : `${org.name}'s plan or subscription end date was updated.`,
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
    const currentPlan = await getPlanByIdService(id);
    const nextBillingDetails = {
      name: req.body.name ?? currentPlan.name,
      type: req.body.type ?? currentPlan.type,
      price: req.body.price ?? currentPlan.price,
      billing_interval: req.body.billing_interval ?? currentPlan.billing_interval ?? "month",
      description: req.body.description ?? currentPlan.description,
    };
    const razorpayBillingDetailsChanged =
      String(nextBillingDetails.name) !== String(currentPlan.name) ||
      String(nextBillingDetails.type).toLowerCase() !== String(currentPlan.type).toLowerCase() ||
      Number(nextBillingDetails.price) !== Number(currentPlan.price) ||
      nextBillingDetails.billing_interval !== (currentPlan.billing_interval ?? "month") ||
      String(nextBillingDetails.description ?? "") !== String(currentPlan.description ?? "");
    const activatingUnlinkedPlan = !currentPlan.razorpay_plan_id && req.body.is_active === true;

    const requestedRazorpayPlanId = typeof req.body.razorpay_plan_id === "string"
      ? req.body.razorpay_plan_id.trim()
      : "";
    const shouldConnectRazorpay = req.body.connect_to_razorpay === undefined
      ? Boolean((requestedRazorpayPlanId || currentPlan.razorpay_plan_id) && Number(nextBillingDetails.price) > 0)
      : Boolean(req.body.connect_to_razorpay && Number(nextBillingDetails.price) > 0);

    if (!shouldConnectRazorpay) {
      req.body.razorpay_plan_id = null;
    } else if (requestedRazorpayPlanId && requestedRazorpayPlanId !== currentPlan.razorpay_plan_id) {
      const existingRazorpayPlan = await fetchRazorpayPlan(requestedRazorpayPlanId);
      const expectedAmount = Math.round(Number(nextBillingDetails.price) * 100);
      const expectedPeriod = nextBillingDetails.billing_interval === "year" ? "yearly" : "monthly";
      if (
        Number(existingRazorpayPlan.item?.amount) !== expectedAmount ||
        existingRazorpayPlan.item?.currency !== "INR" ||
        existingRazorpayPlan.period !== expectedPeriod ||
        Number(existingRazorpayPlan.interval) !== 1
      ) {
        throw new ApiError(400, "That Razorpay plan must match this Visit MI plan’s price, INR currency, and billing interval.");
      }
      req.body.razorpay_plan_id = requestedRazorpayPlanId;
    } else if (razorpayBillingDetailsChanged || activatingUnlinkedPlan || (!currentPlan.razorpay_plan_id && req.body.is_active !== false)) {
      const razorpayPlan = await createOrReuseRazorpayPlan(nextBillingDetails);
      req.body.razorpay_plan_id = razorpayPlan.id;
    }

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
    plan_type,
  } = req.query;

  const data = await getAllOrganizationsService({
    page: Number(page),
    limit: Number(limit),
    search,
    is_active:
      is_active === undefined ? null : is_active === "true",
    plan_type: plan_type || null,
  });

  sendResponse(res, 201, data, "Organization Data")
})

const getPlatformOverview = asyncHandler(async (_req, res) => {
    const overview = await getPlatformOverviewService();
    sendResponse(res, 200, overview, "Platform overview");
});

const getEnterpriseQuotes = asyncHandler(async (req, res) => {
  const requests = await getEnterpriseQuoteRequests({
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
  });
  sendResponse(res, 200, requests, "Enterprise quote requests loaded");
});

const updateEnterpriseQuoteStatus = asyncHandler(async (req, res) => {
  const request = await updateEnterpriseQuoteRequestStatus(req.params.id, req.body.status);
  sendResponse(res, 200, request, "Enterprise quote request updated");
});

const listEnterpriseOffers = asyncHandler(async (req, res) => {
  const result = await listEnterpriseOffersService({
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
  });
  sendResponse(res, 200, result, "Enterprise offers loaded");
});

const getEnterpriseOffer = asyncHandler(async (req, res) => {
  const offer = await getEnterpriseOfferByIdService(req.params.id);
  sendResponse(res, 200, offer, "Enterprise offer loaded");
});

const createEnterpriseOffer = asyncHandler(async (req, res) => {
  const { organization_id, ...planData } = req.body;
  const offer = await createEnterpriseOfferService(organization_id, planData);
  sendResponse(res, 201, offer, "Enterprise offer created as draft");
});

const editEnterpriseOfferPlan = asyncHandler(async (req, res) => {
  const offer = await editEnterpriseOfferPlanService(req.params.id, req.body);
  if (offer.status === "quoted") {
    await notifyOrganizationAdmins({
      organizationId: offer.organization_id,
      title: "Enterprise offer updated",
      message: "Your quoted Enterprise package has been updated. Review it in Billing.",
      type: "subscription_update",
      link: "/org/subscription",
    }).catch(() => {});
  }
  sendResponse(res, 200, offer, "Enterprise offer updated");
});

const setEnterpriseOfferStatus = asyncHandler(async (req, res) => {
  const offer = await setEnterpriseOfferStatusService(req.params.id, req.body.status);
  if (offer.status === "quoted") {
    await notifyOrganizationAdmins({
      organizationId: offer.organization_id,
      title: "Enterprise offer ready",
      message: "Your negotiated Enterprise offer is ready. Review it in Billing to choose when to upgrade.",
      type: "subscription_update",
      link: "/org/subscription",
    }).catch(() => {});
  }
  sendResponse(res, 200, offer, "Enterprise offer status updated");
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

const getAllFeedbackSubmissions = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    search = "",
    feedback_type,
    rating,
    status,
    organization_id,
  } = req.query;

  const data = await getAllFeedbackSubmissionsService({
    page: Number(page) || 1,
    limit: Number(limit) || 10,
    search: search ? String(search).trim() : "",
    feedback_type: feedback_type || null,
    rating: rating || null,
    status: status || null,
    organization_id: organization_id || null,
  });

  sendResponse(res, 200, data, "All feedback submissions");
});

const updateFeedbackStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const updated = await updateFeedbackStatusService(id, status);
  sendResponse(res, 200, updated, "Feedback status updated");
});

export{
    addOrganization,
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
}
