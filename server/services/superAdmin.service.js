import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { auditService } from "./audit.service.js";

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
    first_name,
    last_name,
    admin_email,
    admin_phone,
    admin_address,
    admin_city,
    admin_state,
    admin_country,
    admin_pincode,
  } = data;

  return await sql.begin(async (tx) => {
    // Check existing email
    const existingEmail = await tx`
      SELECT id
      FROM "Users"
      WHERE email = ${admin_email}
      LIMIT 1
    `;

    if (existingEmail.length > 0) {
      throw new ApiError(409, "Email already exists");
    }

    // Check existing phone
    const existingPhone = await tx`
      SELECT id
      FROM "Users"
      WHERE phone = ${admin_phone}
      LIMIT 1
    `;

    if (existingPhone.length > 0) {
      throw new ApiError(409, "Phone number already exists");
    }

    const password = "Password@123";
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create Organization Admin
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
        ${first_name},
        ${last_name},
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
        ${org_admin.id}
        ${slug}
      )
      RETURNING *;
    `;

    // Update organization_id in admin user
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
    };
  });
};

export const addOrgAdminService = async (data) => {
  const {
    first_name,
    last_name,
    email,
    phone,
    address,
    city,
    state,
    country,
    pincode,
    organization_id,
  } = data;

  // Check existing email
  const existingEmail = await sql`
    SELECT id
    FROM "Users"
    WHERE email = ${email}
    LIMIT 1
  `;

  if (existingEmail.length > 0) {
    throw new ApiError(409,"Email already exists");
  }

  // Check existing phone
  const existingPhone = await sql`
    SELECT id
    FROM "Users"
    WHERE phone = ${phone}
    LIMIT 1
  `;

  if (existingPhone.length > 0) {
    throw new ApiError(409,"Phone number already exists");
  }

  const password = 'Password@123';

  const hashedPassword = await bcrypt.hash(password, 10);

  const [admin] = await sql`
    INSERT INTO "Users" (
      first_name,
      last_name,
      email,
      phone,
      password,
      role,
      organization_id,
      address,
      city,
      state,
      country,
      pincode
    )
    VALUES (
      ${first_name},
      ${last_name},
      ${email},
      ${phone},
      ${hashedPassword},
      'admin',
      ${organization_id},
      ${address},
      ${city},
      ${state},
      ${country},
      ${pincode}
    )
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
    admin,
    temporaryPassword: password,
  };
};

const addPlanService = async (data) => {
  const {
    name,
    type,
    no_users,
    no_visitors,
    storage,
    price,
    features,
  } = data;

  const [plan] = await sql`
    INSERT INTO "Plans" (
      name,
      type,
      no_of_users,
      no_of_visitors,
      storage_gb,
      features,
      price
    )
    VALUES (
      ${name},
      ${type},
      ${no_users},
      ${no_visitors},
      ${storage},
      ${features},
      ${price ?? null}
    )
    RETURNING *;
  `;

  return plan;
};

const getAllPlansService = async () => {
  const plans = await sql`
    SELECT *
    FROM "Plans"
    WHERE is_active = true
    ORDER BY created_at DESC;
  `;
  // console.log(plans);
  
  return plans;
};
export{
  addOrganizationService,
  addPlanService,
  getAllPlansService
}