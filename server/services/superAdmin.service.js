import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { auditService } from "./audit.service.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";


const addOrganizationService = async (data) => {
  const {
    name,
    slug,
    phone,
    email,
    gstin,
    address,
    city,
    state,
    country,
    pincode,
    planId,
    admin_first_name,
    admin_last_name,
    admin_email,
    admin_phone,
    admin_password,
    admin_address,
    admin_city,
    admin_state,
    admin_country,
    admin_pincode,
  } = data;

  const result = await sql.begin(async (tx) => {

    const existingEmail = await tx `
      SELECT id FROM "Users"
       WHERE email = ${admin_email} LIMIT 1 
       
    `
    if (existingEmail.length > 0) { 
      throw new ApiError(409, "Email already exists"); 
    } 
    const existingPhone = await tx` 
      SELECT id 
      FROM "Users" 
      WHERE phone = ${admin_phone} 
      LIMIT 1 
    ` 
    if (existingPhone.length > 0) { 
      throw new ApiError(409, "Phone number already exists"); 
    }

    const password = admin_password ?? "Password@123"; // 
    // const password = "Password@123"; 
    const hashedPassword = await bcrypt.hash(password, 10);
    const [org_admin] = await tx`
      INSERT INTO "Users" (
        first_name,
        last_name,
        email,
        phone,
        password,
        role,
        address,
        city,
        state,
        country,
        pincode
      )
      VALUES (
        ${admin_first_name},
        ${admin_last_name},
        ${admin_email},
        ${admin_phone},
        ${hashedPassword},
        'admin',
        ${admin_address ?? null},
        ${admin_city ?? null},
        ${admin_state ?? null},
        ${admin_country ?? null},
        ${admin_pincode ?? null}
      )
      RETURNING
        id,
        first_name,
        last_name,
        email,
        phone,
        role
    `;

    // Create Organization
    const [organization] = await tx`
      INSERT INTO "Organizations" (
        name,
        phone,
        email,
        gstin,
        address,
        city,
        state,
        country,
        pincode,
        plan_id,
        org_admin_id,
        slug
      )
      VALUES (
        ${name},
        ${phone},
        ${email},
        ${gstin},
        ${address ?? null},
        ${city ?? null},
        ${state ?? null},
        ${country ?? null},
        ${pincode ?? null},
        ${planId},
        ${org_admin.id},
        ${slug}
      )
      RETURNING *;
    `;

    // IMPORTANT: use tx, not sql
    await tx`
      INSERT INTO "Departments" (
        name,
        organization_id
      )
      VALUES
        ('HR', ${organization.id}),
        ('Admin', ${organization.id}),
        ('Sales', ${organization.id}),
        ('Marketing', ${organization.id}),
        ('IT', ${organization.id}),
        ('Purchase / Procurement', ${organization.id}),
        ('Services', ${organization.id}),
        ('Logistics', ${organization.id}),
        ('Accounts', ${organization.id});
    `;

    // Update admin with organization_id
    const [updatedAdmin] = await tx`
      UPDATE "Users"
      SET organization_id = ${organization.id}
      WHERE id = ${org_admin.id}
      RETURNING
        id,
        first_name,
        last_name,
        email,
        phone,
        role,
        organization_id
    `;

    return {
      organization,
      org_admin: updatedAdmin,
      password,
    };
  });

// Transaction has now committed successfully

  await sendEmail({
    to: admin_email,
    subject: "Welcome to VisitMI | Account Creation",
    html: `
      <h2>Welcome ${admin_first_name}</h2>
      <p>
        Thank you for registering with VMS as an OrganizationAdmin
        of ${result.organization.name}.
      </p>

      <p>Your Signup Details</p>
      <p>Name: ${admin_first_name} ${admin_last_name}</p>
      <p>Email: ${admin_email}</p>
      <p>Password: ${result.password}</p>

      <div>
        <a href="${getPublicAppUrl()}">
          Signin to Your Account →
        </a>
      </div>
    `,
  });

  return result;
};

const addOrgAdminService = async (data) => {
  const {
    first_name,
    last_name,
    email,
    phone,
    password,
    organization_id,
  } = data;

  // Check organization and its plan admin seats
  const [organization] = await sql`
    SELECT
      o.id,
      p.no_of_admins
    FROM "Organizations" o
    INNER JOIN "Plans" p
      ON p.id = o.plan_id
    WHERE o.id = ${organization_id};
  `;

  if (!organization) {
    throw new ApiError(404, "Organization not found");
  }

  // Count existing org admins
  const [{ count }] = await sql`
    SELECT COUNT(*)::int AS count
    FROM "Users"
    WHERE organization_id = ${organization_id}
      AND role = 'admin';
  `;

  // Check plan admin limit (null = unlimited)
  if (
    organization.no_of_admins != null &&
    count >= organization.no_of_admins
  ) {
    throw new ApiError(
      400,
      `Admin limit exceeded. Your plan allows only ${organization.no_of_admins} organization admins.`
    );
  }

  // Check email
  const existingEmail = await sql`
    SELECT id
    FROM "Users"
    WHERE email = ${email}
    LIMIT 1;
  `;

  if (existingEmail.length > 0) {
    throw new ApiError(409, "Email already exists");
  }

  // Check phone
  const existingPhone = await sql`
    SELECT id
    FROM "Users"
    WHERE phone = ${phone}
    LIMIT 1;
  `;

  if (existingPhone.length > 0) {
    throw new ApiError(409, "Phone number already exists");
  }

  const temporaryPassword = password || "Password@123";
  const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

  const [admin] = await sql`
    INSERT INTO "Users" (
      first_name,
      last_name,
      email,
      phone,
      password,
      role,
      organization_id
    )
    VALUES (
      ${first_name},
      ${last_name},
      ${email},
      ${phone},
      ${hashedPassword},
      'admin',
      ${organization_id}
    )
    RETURNING
      id,
      first_name,
      last_name,
      email,
      phone,
      role,
      organization_id;
  `;
  

  await sendEmail({
      to: email,
      subject: "Welcome to VisitMI | Account Creation",
      html: `
          <h2>Welcome ${first_name}</h2>
          <p>Thank you for registering with VMS. Your account has been created successfully.
          Below are the details you submitted during signup — please keep them safe and do not share your credentials
          with anyone.</p>
          <p>Your Signup Details</p>
          <p>Name: ${first_name} ${last_name}</p>
          <p>Email: ${email}</p>
          <p>Password: ${temporaryPassword}</p>
          <div >
              <a href="${getPublicAppUrl()}">Signin to Your Account →</a>
          </div>
      `
  })

  return admin;
};

const addPlanService = async (data) => {
  const {
    name,
    type,
    no_of_admins,
    support,
    description,
    no_users,
    no_visitors,
    storage,
    price,
    features,
  } = data;

  await sql.unsafe(`
    ALTER TYPE public.plan_type
    ADD VALUE IF NOT EXISTS '${type}';
  `);

  const [plan] = await sql`
    INSERT INTO "Plans" (
      name,
      type,
      no_of_users,
      no_of_visitors,
      storage_gb,
      features,
      price,
      no_of_admins,
      description,
      support
    )
    VALUES (
      ${name},
      ${type},
      ${no_users},
      ${no_visitors},
      ${storage},
      ${sql.json(features ?? {})},
      ${price ?? null},
      ${no_of_admins ?? null},
      ${description ?? null},
      ${support ?? null}
    )
    RETURNING *;
  `;

  return plan;
};
const getAllPlansService = async ({
  page = 1,
  limit = 10,
  search = "",
  is_active = null,
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 500));
  const offset = (safePage - 1) * safeLimit;
  const trimmedSearch = String(search ?? "").trim();
  const searchPattern = trimmedSearch ? `%${trimmedSearch}%` : null;

  const plans = await sql`
    SELECT
      p.*,
      COUNT(o.id)::INT AS assigned_org_count
    FROM "Plans" p
    LEFT JOIN "Organizations" o
      ON o.plan_id = p.id
    WHERE
      (${searchPattern}::text IS NULL OR p.name ILIKE ${searchPattern})
      AND (
        ${is_active}::boolean IS NULL
        OR COALESCE(p.is_active, true) = ${is_active}
      )
    GROUP BY p.id
    ORDER BY p.created_at DESC
    LIMIT ${safeLimit}
    OFFSET ${offset};
  `;

  const [{ total }] = await sql`
    SELECT COUNT(*)::int AS total
    FROM "Plans" p
    WHERE
      (${searchPattern}::text IS NULL OR p.name ILIKE ${searchPattern})
      AND (
        ${is_active}::boolean IS NULL
        OR COALESCE(p.is_active, true) = ${is_active}
      );
  `;

  return {
    data: plans,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      total_pages: Math.max(1, Math.ceil(total / safeLimit) || 1),
    },
  };
};

const editPlanService = async (data, id) => {
  const {
    name,
    type,
    no_users,
    no_visitors,
    storage,
    price,
    features,
    is_active,
    no_of_admins,
    description,
    support,
  } = data;

  const updateData = {};

  if (name !== undefined) updateData.name = name;
  if (type !== undefined) updateData.type = type;
  if (no_users !== undefined) updateData.no_of_users = no_users;
  if (no_visitors !== undefined) updateData.no_of_visitors = no_visitors;
  if (storage !== undefined) updateData.storage_gb = storage;
  if (price !== undefined) updateData.price = price;
  if (features !== undefined) updateData.features = features;
  if (is_active !== undefined) updateData.is_active = is_active;
  if (no_of_admins !== undefined) updateData.no_of_admins = no_of_admins;
  if (support !== undefined) updateData.support = support;
  if (description !== undefined) updateData.description = description;

  const [plan] = await sql`
    UPDATE "Plans"
    SET ${sql(updateData)}
    WHERE id = ${id}
    RETURNING *;
  `;

  if (!plan) {
    throw new ApiError(404,"Plan not found");
  }

  return plan;
};

const getPlanByIdService = async (id) => {
  const [plan] = await sql`
    SELECT
      p.*,
      COUNT(o.id)::INT AS assigned_org_count
    FROM "Plans" p
    LEFT JOIN "Organizations" o
      ON o.plan_id = p.id
    WHERE p.id = ${id}
    GROUP BY p.id
    LIMIT 1;
  `;

  if (!plan) {
    throw new ApiError(404, "Plan not found");
  }

  return plan;
};

// const getOrganizationByIdService = async (id) => {
//   const [organization] = await sql`
//     SELECT
//       id,
//       name,
//       slug,
//       phone,
//       email,
//       gstin,
//       address,
//       city,
//       state,
//       country,
//       pincode,
//       plan_id,
//       is_active,
//       created_at,
//       updated_at
//     FROM "Organizations"
//     WHERE id = ${id}
//     LIMIT 1;
//   `;

//   if (!organization) {
//     throw new ApiError(404, "Organization not found");
//   }

//   return organization;
// };

const updateOrganizationService = async (data, id) => {
  const {
    name,
    phone,
    email,
    gstin,
    address,
    city,
    state,
    country,
    pincode,
    planId,
    is_active,
  } = data;

  const updateData = {};

  if (name !== undefined) updateData.name = name;
  if (phone !== undefined) updateData.phone = phone;
  if (email !== undefined) updateData.email = email;
  if (gstin !== undefined) updateData.gstin = gstin;
  if (address !== undefined) updateData.address = address;
  if (city !== undefined) updateData.city = city;
  if (state !== undefined) updateData.state = state;
  if (country !== undefined) updateData.country = country;
  if (pincode !== undefined) updateData.pincode = pincode;
  if (planId !== undefined) updateData.plan_id = planId;
  if (is_active !== undefined) updateData.is_active = is_active;

  const [organization] = await sql`
    UPDATE "Organizations"
    SET ${sql(updateData)}
    WHERE id = ${id}
    RETURNING *;
  `;

  if(is_active === false){
    await sql.begin(async (tx) => {

      // 1. Remove organization admin reference
      // Organizations.org_admin_id -> Users.id
      await tx`
        UPDATE "Organizations"
        SET org_admin_id = NULL
        WHERE id = ${id};
      `;

      // 2. Delete appointments that reference employees/users/visitors
      await tx`
        DELETE FROM "Appointments"
        WHERE organization_id = ${id};
      `;

      // 3. Delete visitors belonging to users of this organization
      await tx`
        DELETE FROM "Visitors" v
        USING "Users" u
        WHERE v.user_id = u.id
          AND u.organization_id = ${id};
      `;

      // 4. Delete receptionist records
      await tx`
        DELETE FROM "Receptionist" r
        USING "Users" u
        WHERE r.user_id = u.id
          AND u.organization_id = ${id};
      `;

      // 5. Delete employee records
      await tx`
        DELETE FROM "Employee" e
        USING "Users" u
        WHERE e.user_id = u.id
          AND u.organization_id = ${id};
      `;

      // 6. Delete notifications
      await tx`
        DELETE FROM "Notifications"
        WHERE organization_id = ${id};
      `;

      // 7. Delete audit records
      await tx`
        DELETE FROM "Audits"
        WHERE organization_id = ${id};
      `;

      // 8. Delete OTP records
      await tx`
        DELETE FROM "EmailOtp"
        WHERE organization_id = ${id};
      `;

      // 9. Delete all users belonging to organization
      await tx`
        DELETE FROM "Users"
        WHERE organization_id = ${id};
      `;

      // 10. Delete departments
      await tx`
        DELETE FROM "Departments"
        WHERE organization_id = ${id};
      `;
    });
  }


  if (!organization) {
    throw new Error("Organization not found");
  }

  return organization;
};

const updateOrgAdminService = async (data, id) => {
  const {
    first_name,
    last_name,
    email,
    phone,
    organization_id,
    birth_date,
    is_active,
  } = data;

  if (email) {
    const existing = await sql`
      SELECT id
      FROM "Users"
      WHERE email = ${email}
        AND id <> ${id};
    `;

    if (existing.length) {
      throw new ApiError(409, "Email already exists");
    }
  }

  if (phone) {
    const existing = await sql`
      SELECT id
      FROM "Users"
      WHERE phone = ${phone}
        AND id <> ${id};
    `;

    if (existing.length) {
      throw new ApiError(409, "Phone number already exists");
    }
  }

  const updateData = {};

  if (first_name !== undefined) updateData.first_name = first_name;
  if (last_name !== undefined) updateData.last_name = last_name;
  if (email !== undefined) updateData.email = email;
  if (phone !== undefined) updateData.phone = phone;
  if (organization_id !== undefined)
    updateData.organization_id = organization_id;
  if (birth_date !== undefined) updateData.birth_date = birth_date || null;
  if (is_active !== undefined) updateData.is_active = is_active;

  if (Object.keys(updateData).length === 0) {
    throw new ApiError(400, "No valid fields provided to update");
  }

  const [admin] = await sql`
    UPDATE "Users"
    SET ${sql(updateData)}
    WHERE id = ${id}
      AND role IN ('admin', 'super_admin')
    RETURNING
      id,
      first_name,
      last_name,
      email,
      phone,
      role,
      organization_id,
      birth_date,
      is_active,
      created_at,
      last_login;
  `;

  if (!admin) {
    throw new ApiError(404, "Admin not found");
  }

  return admin;
};

const deleteOrgAdminService = async (id, sign_user, ip) => {
  const [admin] = await sql`
    DELETE FROM "Users"
    WHERE id = ${id}
    RETURNING *
  `;

  if (!admin) {
    return null;
  }

  const audit_data = {
    ip,
    action: "delete_employee",
    audit_record: {
      updated_by: {
        ...sign_user,
      },
      ...admin,
      message: "Admin deleted successfully",
    },
  };

  await auditService(
    audit_data,
    sign_user.organization_id,
  );

  return admin;
};

const getAllOrgAdminService = async ({
  page = 1,
  limit = 10,
  search = "",
}) => {
  const offset = (page - 1) * limit;

  const searchTerm = `%${search}%`;

  const admins = await sql`
    SELECT
      u.id,
      u.first_name,
      u.last_name,
      u.email,
      u.phone,
      u.created_at,

      o.id AS organization_id,
      o.name AS organization_name,

      p.name AS plan_name

    FROM "Users" u
    LEFT JOIN "Organizations" o
      ON u.organization_id = o.id
    LEFT JOIN "Plans" p
      ON o.plan_id = p.id

    WHERE
      u.role = 'admin'
      AND (
        ${search} = ''
        OR u.first_name ILIKE ${searchTerm}
        OR u.last_name ILIKE ${searchTerm}
        OR u.email ILIKE ${searchTerm}
        OR u.phone::text ILIKE ${searchTerm}
        OR o.name ILIKE ${searchTerm}
      )

    ORDER BY u.created_at DESC
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  const [{ count }] = await sql`
    SELECT COUNT(*)::int AS count
    FROM "Users" u
    LEFT JOIN "Organizations" o
      ON u.organization_id = o.id
    WHERE
      u.role = 'admin'
      AND (
        ${search} = ''
        OR u.first_name ILIKE ${searchTerm}
        OR u.last_name ILIKE ${searchTerm}
        OR u.email ILIKE ${searchTerm}
        OR u.phone::text ILIKE ${searchTerm}
        OR o.name ILIKE ${searchTerm}
      );
  `;

  return {
    admins,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
};

const getAllOrganizationsService = async ({
  page = 1,
  limit = 10,
  search = "",
  is_active,
  plan_id,
}) => {
  const offset = (page - 1) * limit;

  const organizations = await sql`
    SELECT
      o.id,
      o.name,
      o.slug,
      o.email,
      o.phone,
      o.city,
      o.state,
      o.country,
      o.is_active,
      o.created_at,
      o.storage_used,

      p.id AS plan_id,
      p.name AS plan_name,
      p.no_of_users,
      p.no_of_visitors,
      p.no_of_admins,
      p.storage_gb,
      p.price,
      p.features,
      p.type,

      COUNT(u.id) FILTER (WHERE u.role = 'visitor')::INT AS total_visitors,
      COUNT(u.id) FILTER (WHERE u.role = 'admin')::INT AS total_admins,
      COUNT(u.id) FILTER (
        WHERE u.role IN ('user')
      )::INT AS total_users

    FROM "Organizations" o

    LEFT JOIN "Plans" p
      ON p.id = o.plan_id

    LEFT JOIN "Users" u
      ON u.organization_id = o.id

    WHERE
      (
        ${search} = ''
        OR o.name ILIKE ${`%${search}%`}
        OR o.slug ILIKE ${`%${search}%`}
        OR o.city ILIKE ${`%${search}%`}
        OR o.phone ILIKE ${`%${search}%`}
      )
      AND (${is_active}::BOOLEAN IS NULL OR o.is_active = ${is_active})
      AND (${plan_id}::UUID IS NULL OR o.plan_id = ${plan_id})

    GROUP BY
      o.id,
      p.id,
      p.name

    ORDER BY o.created_at DESC
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  const [{ total }] = await sql`
    SELECT COUNT(*)::INT AS total
    FROM "Organizations" o
    WHERE
      (
        ${search} = ''
        OR o.name ILIKE ${`%${search}%`}
        OR o.slug ILIKE ${`%${search}%`}
        OR o.city ILIKE ${`%${search}%`}
        OR o.phone ILIKE ${`%${search}%`}
      )
      AND (${is_active}::BOOLEAN IS NULL OR o.is_active = ${is_active})
      AND (${plan_id}::UUID IS NULL OR o.plan_id = ${plan_id});
  `;

  return {
    organizations,
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit),
    },
  };
};

const getOrganizationsService = async (id) => {
  const [organization] = await sql`
    SELECT
      o.*,

      p.name AS plan_name,
      p.no_of_users,
      p.no_of_admins,
      p.no_of_visitors,
      p.storage_gb,
      p.features,
      p.support,

      COUNT(u.id) FILTER (WHERE u.role = 'admin')::INT AS total_admins,
      COUNT(u.id) FILTER (
        WHERE u.role  IN ('user')
      )::INT AS total_users,
      COUNT(u.id) FILTER (WHERE u.role = 'visitor')::INT AS total_visitors

    FROM "Organizations" o

    LEFT JOIN "Plans" p
      ON p.id = o.plan_id

    LEFT JOIN "Users" u
      ON u.organization_id = o.id

    WHERE o.id = ${id}

    GROUP BY
      o.id,
      p.id;
  `;

  if (!organization) return null;

  let primary_admin = null;
  if (organization.org_admin_id) {
    //
    const [admin] = await sql`
      SELECT
        id,
        first_name,
        last_name,
        email,
        phone::text AS phone
      FROM "Users"
      WHERE id = ${organization.org_admin_id}
    `;
    primary_admin = admin ?? null;
  }

  const usersPercentage =
    organization.no_of_users > 0
      ? Math.min(
          100,
          Math.round(
            (organization.total_users / organization.no_of_users) * 100
          )
        )
      : 0;

  const adminsPercentage =
    organization.no_of_admins > 0
      ? Math.min(
          100,
          Math.round(
            (organization.total_admins / organization.no_of_admins) * 100
          )
        )
      : 0;

  const visitorsPercentage =
    organization.no_of_visitors > 0
      ? Math.min(
          100,
          Math.round(
            (organization.total_visitors / organization.no_of_visitors) * 100
          )
        )
      : 0;

  const storagePercentage =
  organization.storage_gb > 0
    ? Math.min(
        100,
        Math.round(
          (organization.storage_used / (organization.storage_gb * 1024)) * 100
        )
      )
    : 0;
  const links = [
    `${getPublicAppUrl()}/visitor-check-in/${organization.slug}`,
  ];

  if (organization.features?.pre_schedule_check_in) {
    links.push(`${getPublicAppUrl()}/employee/${organization.slug}`);
  }
  return {
    ...organization,
    primary_admin,
    links,
    usage: {
      users: {
        used: organization.total_users,
        limit: organization.no_of_users,
        percentage: usersPercentage,
      },
      admins: {
        used: organization.total_admins,
        limit: organization.no_of_admins,
        percentage: adminsPercentage,
      },
      visitors: {
        used: organization.total_visitors,
        limit: organization.no_of_visitors,
        percentage: visitorsPercentage,
      },
      storage: {
        used: organization.storage_used,
        limit: organization.storage_gb,
        percentage: storagePercentage,
      },
    },
  };
};

export const getAllSuperAdminsService = async ({
  page = 1,
  limit = 10,
  search = "",
  is_active,
}) => {
  const offset = (page - 1) * limit;
  const trimmedSearch = String(search ?? "").trim();

  const superAdmins = await sql`
    SELECT
      id,
      first_name,
      last_name,
      email,
      phone,
      birth_date,
      profile_image,
      is_active,
      is_verified,
      created_at,
      last_login,
      role
    FROM "Users"
    WHERE role = 'super_admin'
      AND (
        ${trimmedSearch} = ''
        OR first_name ILIKE ${`%${trimmedSearch}%`}
        OR last_name ILIKE ${`%${trimmedSearch}%`}
        OR email ILIKE ${`%${trimmedSearch}%`}
        OR phone::text ILIKE ${`%${trimmedSearch}%`}
      )
      AND (${is_active}::BOOLEAN IS NULL OR is_active = ${is_active})
    ORDER BY created_at DESC
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  const [{ total }] = await sql`
    SELECT COUNT(*)::INT AS total
    FROM "Users"
    WHERE role = 'super_admin'
      AND (
        ${trimmedSearch} = ''
        OR first_name ILIKE ${`%${trimmedSearch}%`}
        OR last_name ILIKE ${`%${trimmedSearch}%`}
        OR email ILIKE ${`%${trimmedSearch}%`}
        OR phone::text ILIKE ${`%${trimmedSearch}%`}
      )
      AND (${is_active}::BOOLEAN IS NULL OR is_active = ${is_active});
  `;

  return {
    super_admins: superAdmins,
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit) || 1),
    },
  };
};


export{
  addOrganizationService,
  addPlanService,
  getAllPlansService,
  getPlanByIdService,
  editPlanService,
  // getOrganizationByIdService,
  updateOrganizationService,
  updateOrgAdminService,
  addOrgAdminService,
  getAllOrgAdminService,
  getAllOrganizationsService,
  getOrganizationsService,
  deleteOrgAdminService

}
