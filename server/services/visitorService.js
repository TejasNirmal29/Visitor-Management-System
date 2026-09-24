// import bcrypt from "bcryptjs";
import path from "path";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { userExistbyemailService } from "./auth.service.js";
import { getBackendUrl } from "../config/runtimeUrls.js";
import escapeHtml from "../utils/escapeHtml.js";
import { auditService } from "./audit.service.js";


const updateStorageUsedSize = async (file_size, organizationId) => {
  // if (organization.storage_used + fileSizeMB > org_plan.storage_mb) {
  //   throw new ApiError(400, "Storage limit exceeded");
  // }

  await sql`
    UPDATE "Organizations"
    SET storage_used = storage_used + ${file_size}
    WHERE id = ${organizationId};
  `;
}

const checkInService = async (
  {
    first_name,
    last_name,
    email,
    phone,
    position,
    is_laptop,
    company,
    make,
    model,
    serial_no,
    is_vehicle,
    vehicle_no,
    employee_id,
    purpose,
    loggedin_user,
  },
  file,
  ip, org_plan
) => {
  const loggedInUserId = loggedin_user?.id ?? null;
  const checkin_by = loggedin_user ?? { first_name, last_name, email, phone };
  is_laptop = is_laptop === "true";
  is_vehicle = is_vehicle === "true";

  console.log(employee_id);
  

  let photo_url = null;


  if (file) {
    photo_url = `/uploads/visitor_photos/${path.basename(file.path)}`;
  }


  const [visitorexist] = await userExistbyemailService(email);
  const date_time = new Date();
  const backendUrl = getBackendUrl();
  let employee
  [employee] = await sql`
    SELECT
      e.id AS employee_id,
      e.user_id,
      e.department,
      e.position,
      u.id AS user_id,
      u.first_name,
      u.last_name,
      u.email,
      u.phone
    FROM "Employee" e
    JOIN "Users" u ON u.id = e.user_id
    WHERE e.id = ${employee_id}
  `;

  if (!employee) {

    const [user] = await sql`
      SELECT
        id AS user_id,
        first_name,
        last_name,
        email,
        phone
      FROM "Users"
      
      WHERE id = ${employee_id}
    `;
    
    [employee] = await sql`
      INSERT INTO "Employee"
        ("company", "position", "user_id")
      VALUES
        (
          ${org_plan.organization_name},
          ${"Admin"},
          ${user.user_id}
        )
      RETURNING
        id AS employee_id,
        position,
        company,
        department;
    `;
    if(!employee){
      await auditService({
        ip,
        action: "checkin",
        audit_record: {
          updated_by: checkin_by,
          first_name,
          last_name,
          email,
          phone,
          position,
          is_laptop,
          company,
          make,
          model,
          serial_no,
          is_vehicle,
          vehicle_no,
          employee_id,
          purpose,
          message: "Employee not found",
        },
      }, org_plan.organization_id);
      throw new ApiError(404, "Employee not found");
    }
  }

  const approvalEmailHtml = (appointmentId) => `
    <p>Hi ${escapeHtml(employee.first_name)} ${escapeHtml(employee.last_name)}</p>
    <p>${escapeHtml(first_name)} ${escapeHtml(last_name)} (${escapeHtml(company)}) wants to meet you.</p>
    <p><strong>Name:</strong> ${escapeHtml(first_name)} ${escapeHtml(last_name)}</p>
    <p><strong>Company:</strong> ${escapeHtml(company)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
    ${photo_url ? `<img src="${escapeHtml(backendUrl)}${photo_url}" alt="Visitor photo" style="max-width:200px;">` : ""}
    <div style="text-align:center; margin-top:25px;">
      <a href="${escapeHtml(backendUrl)}/api/v1/employee/is-approve/${appointmentId}?is_approve=true&&org_slug=${org_plan.slug}"
        style="background:#10b981;color:#fff;text-decoration:none;padding:12px 22px;border-radius:6px;margin-right:10px;display:inline-block;font-weight:bold;">
        Approve
      </a>
      <a href="${escapeHtml(backendUrl)}/api/v1/employee/is-approve/${appointmentId}?is_approve=false&&org_slug=${org_plan.slug}"
        style="background:#ef4444;color:#fff;text-decoration:none;padding:12px 22px;border-radius:6px;display:inline-block;font-weight:bold;">
        Deny
      </a>
    </div>
  `;

  let appointment, visitor;

  if (visitorexist) {
    
    
    visitor = await sql`
      UPDATE "Visitors"
      SET
        "is_laptop"        = ${is_laptop},
        "laptop_make"      = ${make},
        "laptop_model"     = ${model},
        "laptop_serial_no" = ${serial_no},
        "is_vehicle"       = ${is_vehicle},
        "vehicle_no"       = ${vehicle_no},
        "position"         = ${position},
        "company"          = ${company},
        "photo"            = ${photo_url}
      WHERE "user_id" = ${visitorexist.id}
      RETURNING *
    `;

    appointment = await sql`
      INSERT INTO "Appointments" (
        "employee_id", "visitor_id", "check_in", "date_time",
        "is_laptop", "make", "model", "serial_no",
        "is_vehicle", "vehicle_no", "visitor_company", "visitor_position",
        "visitor_img", "purpose", "schedule_by", "organization_id"
      ) VALUES (
        ${employee.employee_id}, ${visitor[0].id}, ${date_time}, ${date_time},
        ${is_laptop}, ${make}, ${model}, ${serial_no},
        ${is_vehicle}, ${vehicle_no}, ${company}, ${position},
        ${photo_url}, ${purpose}, ${loggedInUserId}, ${org_plan.organization_id}
      )
      RETURNING *
    `;
    await updateStorageUsedSize(file.size/ (1024 * 1024),org_plan.organization_id)
    

    await sendEmail({
      to: employee.email,
      subject: "Appointment Check-In",
      html: approvalEmailHtml(appointment[0].id),
    });


    return { visitorexist, visitor, appointment, employee };
  } else {
    const user = await sql`
      INSERT INTO "Users" ("email", "first_name", "last_name", "role", "phone", "organization_id")
      VALUES (${email}, ${first_name}, ${last_name}, ${"visitor"}, ${phone}, ${org_plan.organization_id})
      RETURNING "id", "first_name", "last_name", "email", "role", "phone", "organization_id"
    `;

    visitor = await sql`
      INSERT INTO "Visitors" (
        "is_laptop", "laptop_make", "laptop_model", "laptop_serial_no",
        "is_vehicle", "vehicle_no", "position", "company", "user_id", "photo"
      ) VALUES (
        ${is_laptop}, ${make}, ${model}, ${serial_no},
        ${is_vehicle}, ${vehicle_no}, ${position}, ${company}, ${user[0].id}, ${photo_url}
      )
      RETURNING *
    `;

    appointment = await sql`
      INSERT INTO "Appointments" (
        "employee_id", "visitor_id", "check_in", "date_time",
        "is_laptop", "make", "model", "serial_no",
        "is_vehicle", "vehicle_no", "visitor_company", "visitor_position",
        "visitor_img", "schedule_by", "organization_id"
      ) VALUES (
        ${employee.employee_id}, ${visitor[0].id}, ${date_time}, ${date_time},
        ${is_laptop}, ${make}, ${model}, ${serial_no},
        ${is_vehicle}, ${vehicle_no}, ${company}, ${position},
        ${photo_url}, ${loggedInUserId}, ${org_plan.organization_id}
      )
      RETURNING *
    `;
    await updateStorageUsedSize(file.size/ (1024 * 1024),org_plan.organization_id)

    await sendEmail({
      to: employee.email,
      subject: "Appointment Check-In",
      html: approvalEmailHtml(appointment[0].id),
    });

    return { user, visitor, appointment, employee };
  }
};

const getAllDepartmentsService = async () => {
  return await sql`SELECT * FROM "Departments"`;
};

const getEmployeesService = async (dept_id) => {
  return await sql`
    SELECT
      e.id, e.position, e.department,
      u.first_name, u.last_name, u.email, u.phone
    FROM "Employee" e
    JOIN "Users" u ON u.id = e.user_id
    WHERE e.department = ${dept_id}
    ORDER BY u.first_name ASC
  `;
};

const visitorInfoService = async (appointment_id, login_user) => {
  return await sql`
    SELECT
      a.id AS appointment_id,
      a.created_at AS appointment_created_at,
      a.check_in, a.check_out, a.date_time,
      a.is_preschedule, a.is_approve,
      v.id AS visitor_id,
      a.visitor_position, a.visitor_company,
      a.is_laptop, a.make, a.model, a.serial_no,
      a.is_vehicle, a.vehicle_no, a.pass_id,
      u.first_name AS visitor_first_name,
      u.last_name  AS visitor_last_name,
      u.email      AS visitor_email,
      u.phone      AS visitor_phone
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id
    JOIN "Users"    u ON u.id = v.user_id
    WHERE a.id = ${appointment_id} AND a.organization_id = ${login_user.organization_id}
  `;
};

export {
  checkInService,
  getAllDepartmentsService,
  getEmployeesService,
  visitorInfoService,
};
