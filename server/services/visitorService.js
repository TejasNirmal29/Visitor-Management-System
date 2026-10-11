// import bcrypt from "bcryptjs";
import path from "path";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { getBackendUrl } from "../config/runtimeUrls.js";
import escapeHtml from "../utils/escapeHtml.js";
import { issueAppointmentApprovalToken } from "./appointmentApproval.service.js";
import { auditService } from "./audit.service.js";


const updateStorageUsedSize = async (file_size, organizationId, db = sql) => {
  // if (organization.storage_used + fileSizeMB > org_plan.storage_mb) {
  //   throw new ApiError(400, "Storage limit exceeded");
  // }

  const [organization] = await db`
    UPDATE "Organizations"
    SET storage_used = storage_used + ${file_size}
    WHERE id = ${organizationId}
      AND storage_used + ${file_size} <= (
        SELECT p.storage_gb * 1024
        FROM "Plans" p
        WHERE p.id = "Organizations".plan_id
      )
    RETURNING id;
  `;
  if (!organization) throw new ApiError(400, "Storage limit exceeded");
}

const checkInService = async (
  {
    first_name,
    last_name,
    email,
    phone,
    position = null,
    is_laptop,
    company,
    make = null,
    model = null,
    serial_no = null,
    is_vehicle,
    vehicle_no = null,
    employee_id,
    other_person_name,
    other_person_phone,
    other_person_email,
    visitor_otp,
    purpose = null,
    loggedin_user,
  },
  file,
  ip, org_plan, transaction = null, sendApprovalNotification = sendEmail
) => {
  const loggedInUserId = loggedin_user?.id ?? null;
  const checkin_by = loggedin_user ?? { first_name, last_name, email, phone };
  is_laptop = is_laptop === "true";
  is_vehicle = is_vehicle === "true";


  let photo_url = null;
  const fileSizeMB = file ? file.size / (1024 * 1024) : 0;


  if (file) {
    photo_url = `/uploads/visitor_photos/${path.basename(file.path)}`;
  }


  const normalizedEmail = String(email).trim().toLowerCase();
  const date_time = new Date();
  const backendUrl = getBackendUrl();
  const isOtherPerson = employee_id === "other";
  let employee
  if (isOtherPerson) {
    if (!other_person_name?.trim() || !other_person_phone?.trim()) {
      throw new ApiError(400, "Name and phone are required for Other");
    }
    if (other_person_email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(other_person_email.trim())) {
      throw new ApiError(400, "Enter a valid email address for the person you are meeting");
    }
    if (!org_plan.organization_admin_email) {
      throw new ApiError(400, "Organization admin email is not configured");
    }
    employee = {
      employee_id: null,
      first_name: other_person_name.trim(),
      last_name: "",
      email: other_person_email?.trim() || null,
      phone: other_person_phone.trim(),
    };
  } else {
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
    FROM "Users" u
    LEFT JOIN "Employee" e ON e.user_id = u.id
    WHERE (e.id = ${employee_id} OR (e.id IS NULL AND u.id = ${employee_id}))
      AND u.organization_id = ${org_plan.organization_id}
    LIMIT 1
  `;

  if (!employee) {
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
    throw new ApiError(404, "Employee not found in this organization");
  }
  }

  const isUserOnlyHost = !isOtherPerson && !employee.employee_id;
  const approvalRecipient = isOtherPerson
    ? org_plan.organization_admin_email
    : employee.email;

  const approvalEmailHtml = async (appointmentId) => {
    const approveToken = await issueAppointmentApprovalToken(appointmentId, org_plan.organization_id, true);
    const rejectToken = await issueAppointmentApprovalToken(appointmentId, org_plan.organization_id, false);
    const approveUrl = new URL(`/api/v1/employee/is-approve/${appointmentId}`, backendUrl);
    approveUrl.searchParams.set("is_approve", "true");
    approveUrl.searchParams.set("token", approveToken);
    const rejectUrl = new URL(`/api/v1/employee/is-approve/${appointmentId}`, backendUrl);
    rejectUrl.searchParams.set("is_approve", "false");
    rejectUrl.searchParams.set("token", rejectToken);
    return `
    <p>Hi ${escapeHtml(isOtherPerson ? org_plan.organization_admin_first_name || "Admin" : employee.first_name)}${isOtherPerson ? "" : ` ${escapeHtml(employee.last_name)}`}</p>
    <p>${escapeHtml(first_name)} ${escapeHtml(last_name)} (${escapeHtml(company)}) wants to meet ${isOtherPerson ? "a person not listed as an employee" : "you"}.</p>
    ${isOtherPerson ? `<p><strong>Person to meet:</strong> ${escapeHtml(other_person_name.trim())}${other_person_email?.trim() ? `<br><strong>Email:</strong> ${escapeHtml(other_person_email.trim())}` : ""}<br><strong>Phone:</strong> ${escapeHtml(other_person_phone.trim())}</p>` : ""}
    <p><strong>Name:</strong> ${escapeHtml(first_name)} ${escapeHtml(last_name)}</p>
    <p><strong>Company:</strong> ${escapeHtml(company)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
    <div style="text-align:center; margin-top:25px;">
      <a href="${escapeHtml(approveUrl.toString())}"
        style="background:#10b981;color:#fff;text-decoration:none;padding:12px 22px;border-radius:6px;margin-right:10px;display:inline-block;font-weight:bold;">
        Approve
      </a>
      <a href="${escapeHtml(rejectUrl.toString())}"
        style="background:#ef4444;color:#fff;text-decoration:none;padding:12px 22px;border-radius:6px;display:inline-block;font-weight:bold;">
        Deny
      </a>
    </div>
    `;
  };

  const createAppointment = async (tx) => {
    // Serialize first-time profile creation for this tenant/email across app replicas.
    await tx`SELECT pg_advisory_xact_lock(hashtext(${org_plan.organization_id}::text), hashtext(${normalizedEmail}))`;

    const [visitorexist] = await tx`
      SELECT * FROM "Visitors"
      WHERE organization_id = ${org_plan.organization_id}
        AND LOWER(email) = ${normalizedEmail}
      ORDER BY created_at, id
      LIMIT 1
    `;

    if (!visitorexist) {
      await tx`
        SELECT id FROM "Organizations"
        WHERE id = ${org_plan.organization_id} AND is_active = true
        FOR UPDATE
      `;
      const [quota] = await tx`
        SELECT p.no_of_visitors,
               (SELECT COUNT(*)::int FROM "Visitors" v WHERE v.organization_id = o.id) AS used
        FROM "Organizations" o
        JOIN "Plans" p ON p.id = o.plan_id
        WHERE o.id = ${org_plan.organization_id}
      `;
      if (!quota || quota.used >= quota.no_of_visitors) {
        throw new ApiError(403, "Visitor limit reached, renew plan");
      }
    }

    let visitor = visitorexist;
    if (!visitor) {
      [visitor] = await tx`
      INSERT INTO "Visitors" (
        first_name, last_name, email, phone, organization_id,
        "is_laptop", "laptop_make", "laptop_model", "laptop_serial_no",
        "is_vehicle", "vehicle_no", "position", "company", "photo"
      ) VALUES (
        ${first_name}, ${last_name}, ${normalizedEmail}, ${String(phone)}, ${org_plan.organization_id},
        ${is_laptop}, ${make}, ${model}, ${serial_no},
        ${is_vehicle}, ${vehicle_no}, ${position}, ${company}, ${photo_url}
      )
      RETURNING *
      `;
    }

    if (visitorexist) {
      await tx`
        UPDATE "Visitors"
        SET first_name = ${first_name}, last_name = ${last_name}, phone = ${String(phone)},
            "is_laptop" = ${is_laptop}, "laptop_make" = ${make}, "laptop_model" = ${model},
            "laptop_serial_no" = ${serial_no}, "is_vehicle" = ${is_vehicle},
            "vehicle_no" = ${vehicle_no}, "position" = ${position}, "company" = ${company},
            "photo" = ${photo_url}
        WHERE id = ${visitor.id} AND organization_id = ${org_plan.organization_id}
      `;
    }

    const [appointment] = await tx`
      INSERT INTO "Appointments" (
        "employee_id", "visitor_id", "check_in", "date_time",
        "is_laptop", "make", "model", "serial_no",
        "is_vehicle", "vehicle_no", "visitor_company", "visitor_position",
        "visitor_img", "purpose", "schedule_by", "organization_id",
        "other_person_name", "other_department", "other_person_phone", "other_person_email"
      ) VALUES (
        ${employee.employee_id}, ${visitor.id}, ${date_time}, ${date_time},
        ${is_laptop}, ${make}, ${model}, ${serial_no},
        ${is_vehicle}, ${vehicle_no}, ${company}, ${position},
        ${photo_url}, ${purpose}, ${loggedInUserId}, ${org_plan.organization_id},
        ${isOtherPerson ? other_person_name.trim() : isUserOnlyHost ? `${employee.first_name} ${employee.last_name}`.trim() : null}, ${null},
        ${isOtherPerson ? other_person_phone.trim() : isUserOnlyHost ? String(employee.phone ?? "") : null}, ${isOtherPerson ? (other_person_email?.trim() || null) : isUserOnlyHost ? employee.email : null}
      )
      RETURNING *
    `;

    if (fileSizeMB) {
      await updateStorageUsedSize(fileSizeMB, org_plan.organization_id, tx);
    }

    return {
      visitorexist,
      visitor: [visitor],
      appointment: [appointment],
    };
  };
  const created = transaction
    ? await createAppointment(transaction)
    : await sql.begin(createAppointment);

  const notificationResult = await sendApprovalNotification({
      to: approvalRecipient,
      subject: "Appointment Check-In",
      html: await approvalEmailHtml(created.appointment[0].id),
    });
  const emailNotificationSent = notificationResult.success;
  if (!emailNotificationSent) {
    console.error("Check-in saved, but the approval email could not be sent:", notificationResult.error);
  }

  return { ...created, employee, email_notification_sent: emailNotificationSent };
};

const getOrganizationDepartmentsService = async (organizationId) => {
  if (!organizationId) {
    throw new Error("Organization is required to load departments");
  }

  const defaults = [
    "HR",
    "Admin",
    "Sales",
    "Marketing",
    "IT",
    "Purchase / Procurement",
    "Services",
    "Logistics",
    "Accounts",
  ];

  return await sql`
    SELECT *
    FROM "Departments"
    WHERE organization_id = ${organizationId}
    ORDER BY array_position(${sql.array(defaults)}::text[], name), name
  `;
};

const canAccessVisitorPhotoService = async (photoUrl, organizationId) => {
  const [result] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM "Appointments"
      WHERE organization_id = ${organizationId} AND visitor_img = ${photoUrl}
    ) OR EXISTS (
      SELECT 1 FROM "Visitors"
      WHERE organization_id = ${organizationId} AND photo = ${photoUrl}
    ) AS allowed
  `;
  return Boolean(result?.allowed);
};

const getEmployeesService = async (dept_id, organizationId) => {
  if (!organizationId) throw new ApiError(400, "Organization is required");
  return await sql`
    SELECT
      e.id, e.position, e.department,
      u.first_name, u.last_name, u.email, u.phone
    FROM "Employee" e
    JOIN "Users" u ON u.id = e.user_id
    JOIN "Departments" d ON d.id = e.department AND d.organization_id = ${organizationId}
    WHERE e.department = ${dept_id}
      AND u.organization_id = ${organizationId}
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
      COALESCE(v.first_name, u.first_name) AS visitor_first_name,
      COALESCE(v.last_name, u.last_name) AS visitor_last_name,
      COALESCE(v.email, u.email) AS visitor_email,
      COALESCE(v.phone, u.phone::text) AS visitor_phone
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id
    LEFT JOIN "Users" u ON u.id = v.user_id AND u.organization_id = a.organization_id
    WHERE a.id = ${appointment_id} AND a.organization_id = ${login_user.organization_id}
  `;
};

export {
  checkInService,
  getOrganizationDepartmentsService,
  getEmployeesService,
  visitorInfoService,
  canAccessVisitorPhotoService,
};
