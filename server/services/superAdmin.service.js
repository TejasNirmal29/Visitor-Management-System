import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { auditService } from "./audit.service.js";

const addOrganizationService = async (data) => {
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
    org_admin
  } = data;

  const [organization] = await sql`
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
      org_admin_id
    )
    VALUES (
      ${name},
      ${phone},
      ${email},
      ${gstin},
      ${address},
      ${city},
      ${state},
      ${country},
      ${pincode},
      ${planId},
      ${org_admin}
    )
    RETURNING *;
  `;

  return organization;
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
export{
  addOrganizationService
}