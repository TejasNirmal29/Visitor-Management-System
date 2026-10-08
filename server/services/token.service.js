import jwt from "jsonwebtoken"
import sql from "../db/database.js";

const generateToken = (id, email, role) =>{
    return jwt.sign(
        { id, email, role },
        process.env.JWT_SECRET,
        {
            expiresIn : '30h',
        }
    )
}


export {
    generateToken
}


const getPlanDetailsService = async (org_id) => {
  const org_plan = await sql`
    SELECT
      o.id AS organization_id,
      o.name AS organization_name,
      o.slug,
      o.plan_id,

      p.id AS plan_id,
      p.name AS plan_name,
      p.features,
      p.no_of_users,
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
      o.storage_used,
      admin.email AS organization_admin_email,
      admin.first_name AS organization_admin_first_name,
      

      p.id AS plan_id,
      p.name AS plan_name,
      p.features,
      p.no_of_users,
      p.no_of_visitors,
      p.storage_gb,
      p.is_active as plan_is_active
    FROM "Organizations" o
    JOIN "Plans" p
      ON p.id = o.plan_id
    LEFT JOIN "Users" admin
      ON admin.id = o.org_admin_id
    WHERE o.slug = ${org_slug}
  `;

  return org_plan[0];
};
