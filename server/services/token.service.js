import jwt from "jsonwebtoken"
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";

const generateToken = (id, email, role, sessionVersion = 0, sessionId) =>{
    return jwt.sign(
        { id, email, role, sessionVersion: Number(sessionVersion) || 0, ...(sessionId ? { sessionId } : {}) },
        process.env.JWT_SECRET,
        {
            expiresIn : '30h',
        }
    )
}


export {
    generateToken
}


export const getPlanDetailsService = async (org_id) => {
  const org_plan = await sql`
    SELECT
      o.id AS organization_id,
      o.name AS organization_name,
      o.is_active AS organization_is_active,
      o.subscription_ends_on,
      o.checkin_form_config,
      (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE) AS subscription_expired,
      o.slug,
      o.plan_id,

      p.id AS plan_id,
      p.name AS plan_name,
      p.features,
      p.no_of_users,
      p.no_of_admins,
      p.no_of_branches,
      p.no_of_visitors,
      p.storage_gb,
      p.is_active as plan_is_active
    FROM "Organizations" o
    JOIN "Plans" p
      ON p.id = o.plan_id
    WHERE o.id = ${org_id}
  `;

  return org_plan[0];
};


export const getPlanDetailsBySlugService = async (org_slug) => {
  const org_plan = await sql`
    SELECT
      o.id AS organization_id,
      o.name AS organization_name,
      o.slug,
      o.is_active AS organization_is_active,
      o.subscription_ends_on,
      o.checkin_form_config,
      (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE) AS subscription_expired,
      o.storage_used,
      admin.email AS organization_admin_email,
      admin.first_name AS organization_admin_first_name,
      

      p.id AS plan_id,
      p.name AS plan_name,
      p.features,
      p.no_of_users,
      p.no_of_admins,
      p.no_of_branches,
      p.no_of_visitors,
      p.storage_gb,
      p.is_active as plan_is_active
    FROM "Organizations" o
    JOIN "Plans" p
      ON p.id = o.plan_id
    LEFT JOIN "Users" admin
      ON admin.id = o.org_admin_id
    WHERE LOWER(BTRIM(o.slug)) = LOWER(BTRIM(${String(org_slug ?? "")}))
  `;

  return org_plan[0];
};

export const requirePlanFeature = (plan, feature) => {
  if (!plan?.organization_is_active || !plan?.plan_is_active) {
    throw new ApiError(403, "Organization or subscription plan is unavailable");
  }
  if (plan.subscription_expired) {
    throw new ApiError(403, "Organization subscription has expired");
  }
  if (plan?.features?.[feature] !== true) {
    throw new ApiError(403, "This feature is not included in the organization plan");
  }
};
