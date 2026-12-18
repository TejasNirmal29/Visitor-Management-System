// import bcrypt from "bcryptjs";//
import fs from "node:fs/promises";
import path from "path";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";
import { getBackendUrl } from "../config/runtimeUrls.js";
import escapeHtml from "../utils/escapeHtml.js";
import { buildBrandedEmail, emailDetailsTable } from "../utils/emailTemplate.js";
import { issueAppointmentApprovalToken } from "./appointmentApproval.service.js";
import { auditService } from "./audit.service.js";
import { normalizeIndianPhone, normalizePersonName } from "../utils/staffValidation.js";
import { logSafeError } from "../utils/safeLogger.js";
import { completeCheckInIdempotency, reserveCheckInIdempotency } from "./receptionistCheckIn.service.js";
import { notifyApprovalRecipient } from "./inAppNotification.service.js";

const PHOTO_MIME_TYPES = Object.freeze({
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
});

export const loadVisitorPhotoAttachment = async (photoRef, cid = "visitor-photo") => {
  if (!photoRef || typeof photoRef !== "string") return null;
  const trimmed = photoRef.trim();

  if (trimmed.startsWith("data:image/")) {
    const match = trimmed.match(/^data:(image\/(jpeg|png|webp));base64,(.+)$/i);
    if (match) {
      return {
        filename: `visitor-photo.${match[2].toLowerCase() === "jpeg" ? "jpg" : match[2].toLowerCase()}`,
        content: Buffer.from(match[3], "base64"),
        contentType: match[1],
        contentDisposition: "inline",
        cid,
      };
    }
  }

  const cleanRef = trimmed.split("?")[0].split("#")[0];
  const filename = path.basename(cleanRef);
  if (!/^[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(filename)) {
    return null;
  }
  const ext = path.extname(filename).toLowerCase();
  const contentType = PHOTO_MIME_TYPES[ext] || "image/jpeg";

  const searchDirs = [
    path.resolve(process.env.UPLOAD_BASE_DIR || path.join(process.cwd(), "uploads"), "visitor_photos"),
    path.resolve(process.cwd(), "server", "uploads", "visitor_photos"),
    path.resolve(process.cwd(), "uploads", "visitor_photos"),
    path.resolve(process.cwd(), "..", "uploads", "visitor_photos"),
    path.resolve(process.cwd(), "..", "server", "uploads", "visitor_photos"),
  ];

  const candidates = [];
  if (path.isAbsolute(cleanRef)) {
    candidates.push(cleanRef);
  }
  for (const dir of searchDirs) {
    const fullPath = path.resolve(dir, filename);
    if (!candidates.includes(fullPath)) {
      candidates.push(fullPath);
    }
  }

  for (const filePath of candidates) {
    try {
      const content = await fs.readFile(filePath);
      if (content && content.length > 0) {
        return {
          filename,
          content,
          contentType,
          contentDisposition: "inline",
          cid,
        };
      }
    } catch {
      // Continue to next candidate
    }
  }

  return null;
};

export const sendCheckInApprovalNotification = async ({
  created,
  input,
  org_plan,
  sendApprovalNotification = sendEmail,
}) => {
  try {
    if (org_plan?.features?.email_notifications !== true) {
      return { success: true, skipped: true };
    }
    const isOtherPerson = input.employee_id === "other";
    const hasNoHost = !input.employee_id;
    if (hasNoHost) {
      return { success: true, skipped: true };
    }
    const routeToDeskOrAdmin = isOtherPerson;
    if (!routeToDeskOrAdmin && !created.employee?.email) {
      return { success: false };
    }
    const appointment = Array.isArray(created.appointment) ? created.appointment[0] : created.appointment;
    const appointmentId = appointment.id;
    let location;
    if (appointment.branch_id) {
      [location] = await sql`
        SELECT b.name AS branch_name, g.name AS gate_name
        FROM "Branches" b
        LEFT JOIN "Gates" g ON g.id = ${appointment.gate_id ?? null}::uuid
          AND g.branch_id = b.id AND g.organization_id = ${org_plan.organization_id}
        WHERE b.id = ${appointment.branch_id} AND b.organization_id = ${org_plan.organization_id}
        LIMIT 1
      `;
    }
    let approvalRecipient = routeToDeskOrAdmin ? org_plan.organization_admin_email : created.employee.email;
    let approvalFirstName = routeToDeskOrAdmin ? org_plan.organization_admin_first_name || "Admin" : created.employee.first_name;
    if (routeToDeskOrAdmin && appointment.branch_id) {
      const [branchManager] = await sql`
        SELECT u.email, u.first_name
        FROM "BranchMemberships" bm
        JOIN "Users" u ON u.id = bm.user_id AND u.organization_id = bm.organization_id
        JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
        WHERE bm.organization_id = ${org_plan.organization_id}
          AND bm.branch_id = ${appointment.branch_id}
          AND bm.access_role = 'branch_admin'
          AND u.is_active IS TRUE
          AND b.is_active IS TRUE
        LIMIT 1
      `;
      if (branchManager?.email) {
        approvalRecipient = branchManager.email;
        approvalFirstName = branchManager.first_name || "Branch manager";
      }
    }
    if (!approvalRecipient) {
      return { success: false };
    }

    // The appointment must be committed before token insertion because token
    // rows have a composite foreign key to (Appointments.id, organization_id).
    const tokens = await sql.begin(async (tx) => {
      const approveToken = await issueAppointmentApprovalToken(appointmentId, org_plan.organization_id, true, tx);
      const rejectToken = await issueAppointmentApprovalToken(appointmentId, org_plan.organization_id, false, tx);
      return { approveToken, rejectToken };
    });

    const approveUrl = new URL(`/api/v1/employee/is-approve/${appointmentId}`, getBackendUrl());
    approveUrl.searchParams.set("is_approve", "true");
    approveUrl.searchParams.set("token", tokens.approveToken);
    const rejectUrl = new URL(`/api/v1/employee/is-approve/${appointmentId}`, getBackendUrl());
    rejectUrl.searchParams.set("is_approve", "false");
    rejectUrl.searchParams.set("token", tokens.rejectToken);

    const appointmentRow = Array.isArray(created?.appointment) ? created.appointment[0] : created?.appointment;
    const visitorRow = Array.isArray(created?.visitor) ? created.visitor[0] : created?.visitor;
    const photoRef = appointmentRow?.visitor_img
      || visitorRow?.photo
      || input?.photo_url
      || input?.photo
      || input?.file?.path
      || (typeof input?.file === "string" ? input.file : null);
    const photoAttachment = await loadVisitorPhotoAttachment(photoRef);
    const visitorFullName = `${input.first_name || ""} ${input.last_name || ""}`.trim() || "Visitor";
    const photoHtml = photoAttachment
      ? `<div style="margin:0 0 20px;text-align:center;"><img src="cid:${escapeHtml(photoAttachment.cid)}" alt="${escapeHtml(visitorFullName)}" width="120" height="120" style="display:inline-block;width:120px;height:120px;border-radius:12px;object-fit:cover;border:2px solid #eadde1;box-shadow:0 4px 12px rgba(0,0,0,0.08);" /></div>`
      : "";

    const approvalRows = [
      ["Visitor", `${input.first_name} ${input.last_name}`],
      ["Company", input.company],
      ["Email", input.email],
      ["Phone", input.phone],
      ...(isOtherPerson ? [["Person to meet", input.other_person_name], ["Host email", input.other_person_email], ["Host phone", input.other_person_phone]] : []),
      ["Branch", location?.branch_name],
      ["Gate", location?.gate_name || (location?.branch_name ? "No gate assigned" : null)],
    ];
    const text = `Hi ${approvalFirstName}, ${input.first_name} ${input.last_name} (${input.company}) requested a visit.\n\n${approvalRows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join("\n")}\n\nApprove: ${approveUrl.toString()}\nDeny: ${rejectUrl.toString()}`;
    const html = buildBrandedEmail({
      title: "Visitor approval required",
      preheader: `${input.first_name} ${input.last_name} has requested a visit.`,
      content: `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#51464a;">Hi ${escapeHtml(approvalFirstName)}, <strong>${escapeHtml(input.first_name)} ${escapeHtml(input.last_name)}</strong> has requested a visit${isOtherPerson ? " to meet someone outside the employee directory" : " with you"}.</p>${photoHtml}${emailDetailsTable(approvalRows)}<div style="margin-top:24px;"> <a href="${escapeHtml(approveUrl.toString())}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 20px;border-radius:8px;background:#147d55;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;">Approve visit</a><a href="${escapeHtml(rejectUrl.toString())}" style="display:inline-block;margin:0 0 8px;padding:12px 20px;border-radius:8px;background:#a62a35;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;">Decline</a></div><p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#7b7174;">For your security, opening either link will ask you to confirm the decision.</p>`,
      footer: "Visit MI sent this message because a visitor requested an appointment.",
    });
    await notifyApprovalRecipient({
      email: approvalRecipient,
      organizationId: org_plan.organization_id,
      branchId: appointment.branch_id,
      visitorName: `${input.first_name} ${input.last_name}`.trim(),
      appointmentId,
    }).catch(() => {});
    const result = await sendApprovalNotification({
      to: approvalRecipient,
      subject: "Visit MI | Visitor approval required",
      text,
      html,
      attachments: photoAttachment ? [photoAttachment] : undefined,
    });
    if (!result.success) logSafeError("checkin_approval_notification_failed", null, { operation: "send_checkin_approval" });
    return { success: result.success };
  } catch (error) {
    logSafeError("checkin_approval_notification_setup_failed", error, { operation: "setup_checkin_approval" });
    return { success: false };
  }
};

export const sendPreScheduleApprovalNotification = async ({ appointment, visitor, host, orgPlan, scheduledBy = null }) => {
  let resolvedVisitor = visitor;
  if (!resolvedVisitor?.email && (appointment?.visitor_id || visitor?.id)) {
    try {
      const [dbVisitor] = await sql`
        SELECT * FROM "Visitors"
        WHERE id = ${appointment?.visitor_id || visitor?.id} AND organization_id = ${orgPlan.organization_id}
        LIMIT 1
      `;
      if (dbVisitor) resolvedVisitor = dbVisitor;
    } catch {
      // Fall through to validation check below
    }
  }
  const hostEmail = String(host?.email ?? appointment?.employee_email ?? "").trim().toLowerCase();
  if (!appointment?.id || !resolvedVisitor?.email || !hostEmail) return { success: false };
  try {
    const [approveToken, rejectToken] = await sql.begin(async (tx) => {
      const approve = await issueAppointmentApprovalToken(appointment.id, orgPlan.organization_id, true, tx);
      const reject = await issueAppointmentApprovalToken(appointment.id, orgPlan.organization_id, false, tx);
      return [approve, reject];
    });
    const makeDecisionUrl = (decision, token) => {
      const url = new URL(`/api/v1/employee/is-approve/${appointment.id}`, getBackendUrl());
      url.searchParams.set("is_approve", String(decision));
      url.searchParams.set("token", token);
      return url.toString();
    };
    const approveUrl = makeDecisionUrl(true, approveToken);
    const rejectUrl = makeDecisionUrl(false, rejectToken);
    const [location] = appointment.branch_id ? await sql`
      SELECT b.name AS branch_name, g.name AS gate_name
      FROM "Branches" b
      LEFT JOIN "Gates" g ON g.id = ${appointment.gate_id ?? null}::uuid
        AND g.branch_id = b.id AND g.organization_id = ${orgPlan.organization_id}
      WHERE b.id = ${appointment.branch_id} AND b.organization_id = ${orgPlan.organization_id}
      LIMIT 1
    ` : [];
    const visitDate = new Date(appointment.date_time).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
    });
    const hostName = [host?.first_name, host?.last_name].filter(Boolean).join(" ") || "Host";
    const visitorName = [resolvedVisitor.first_name, resolvedVisitor.last_name].filter(Boolean).join(" ") || "Visitor";
    const photoRef = resolvedVisitor?.photo || appointment?.visitor_img;
    const photoAttachment = await loadVisitorPhotoAttachment(photoRef);
    const photoHtml = photoAttachment
      ? `<div style="margin:0 0 20px;text-align:center;"><img src="cid:${escapeHtml(photoAttachment.cid)}" alt="${escapeHtml(visitorName)}" width="120" height="120" style="display:inline-block;width:120px;height:120px;border-radius:12px;object-fit:cover;border:2px solid #eadde1;box-shadow:0 4px 12px rgba(0,0,0,0.08);" /></div>`
      : "";
    const details = [
      ["Visitor", visitorName], ["Company", resolvedVisitor.company], ["Email", resolvedVisitor.email],
      ["Phone", resolvedVisitor.phone], ["Date and time", visitDate],
      ["Branch", location?.branch_name], ["Gate", location?.gate_name || (location?.branch_name ? "No gate assigned" : null)],
    ].filter(([, value]) => value);

    const requesterLabel = scheduledBy?.role || "Front desk";
    const requesterName = scheduledBy?.name ? `${scheduledBy.name} (${requesterLabel})` : requesterLabel;

    const introText = scheduledBy
      ? `Hi ${escapeHtml(hostName)}, ${escapeHtml(requesterName)} has requested a scheduled visit for you with <strong>${escapeHtml(visitorName)}</strong>. Review the details and approve or decline the appointment.`
      : `Hi ${escapeHtml(hostName)}, <strong>${escapeHtml(visitorName)}</strong> requested a visit with you. Review the details and approve or decline the request.`;

    const preheader = scheduledBy
      ? `${requesterLabel} requested a scheduled visit with ${visitorName} for you.`
      : `${visitorName} requested a scheduled visit with you.`;

    const footerText = scheduledBy
      ? `This visit was scheduled from the dashboard by ${escapeHtml(requesterName)} at ${escapeHtml(orgPlan.organization_name || "your organization")}.`
      : `This request was submitted through ${escapeHtml(orgPlan.organization_name || "your organization")}’s public appointment form.`;

    const subject = scheduledBy
      ? `${orgPlan.organization_name || "Visit MI"} | Visit with ${visitorName} requested by ${requesterLabel} – Approval required`
      : `${orgPlan.organization_name || "Visit MI"} | Visitor appointment approval required`;

    const text = `Hi ${hostName}, ${scheduledBy ? `${requesterName} requested a scheduled visit for you with ${visitorName}` : `${visitorName} requested a scheduled visit with you`}.\n\n${details.map(([label, value]) => `${label}: ${value}`).join("\n")}\n\nApprove: ${approveUrl}\nDecline: ${rejectUrl}`;
    const html = buildBrandedEmail({
      title: "Visitor appointment approval required",
      preheader,
      content: `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#51464a;">${introText}</p>${photoHtml}${emailDetailsTable(details)}<div style="margin-top:24px;"><a href="${escapeHtml(approveUrl)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 20px;border-radius:8px;background:#147d55;color:#fff;text-decoration:none;font-size:14px;font-weight:700;">Approve appointment</a><a href="${escapeHtml(rejectUrl)}" style="display:inline-block;margin:0 0 8px;padding:12px 20px;border-radius:8px;background:#a62a35;color:#fff;text-decoration:none;font-size:14px;font-weight:700;">Decline</a></div><p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#7b7174;">For security, opening a button asks you to confirm your decision.</p>`,
      footer: footerText,
    });
    await notifyApprovalRecipient({
      email: hostEmail,
      organizationId: orgPlan.organization_id,
      branchId: appointment.branch_id,
      visitorName,
      appointmentId: appointment.id,
    }).catch(() => {});
    const result = await sendEmail({
      to: hostEmail,
      subject,
      text,
      html,
      attachments: photoAttachment ? [photoAttachment] : undefined,
    });
    return { success: Boolean(result.success) };
  } catch (error) {
    logSafeError("preschedule_approval_notification_failed", error, { operation: "send_preschedule_approval" });
    return { success: false };
  }
};


const updateStorageUsedSize = async (file_size, organizationId, db = sql) => {
  const bytes = Math.round(Number(file_size)) || 0;
  if (bytes <= 0) return;

  // storage_gb in Plans is in gigabytes. 1 GB = 1024 * 1024 * 1024 = 1,073,741,824 bytes
  const [organization] = await db`
    UPDATE "Organizations"
    SET storage_used = COALESCE(storage_used, 0) + ${bytes}::bigint
    WHERE id = ${organizationId}
      AND (
        (SELECT p.storage_gb FROM "Plans" p WHERE p.id = "Organizations".plan_id) IS NULL
        OR (COALESCE(storage_used, 0) + ${bytes}::bigint) <= (
          SELECT (p.storage_gb::numeric * 1073741824)::bigint
          FROM "Plans" p
          WHERE p.id = "Organizations".plan_id
        )
      )
    RETURNING id;
  `;
  if (!organization) throw new ApiError(400, "Storage limit exceeded");
};

const formatDocTypeName = (type, customName) => {
  switch (String(type || "").toLowerCase()) {
    case "aadhaar": return "Aadhaar Card";
    case "pan": return "PAN Card";
    case "passport": return "Passport";
    case "driving_license": return "Driving License";
    case "other": return customName ? String(customName).trim() : "Other ID";
    default: return customName ? String(customName).trim() : "Government ID";
  }
};

const checkInService = async (
  {
    first_name,
    last_name,
    email,
    phone,
    position = null,
    is_laptop = false,
    company = null,
    make = null,
    model = null,
    serial_no = null,
    is_vehicle = false,
    vehicle_no = null,
    has_no_laptop = false,
    no_laptop = false,
    has_no_vehicle = false,
    no_vehicle = false,
    has_no_company = false,
    is_individual = false,
    no_company = false,
    employee_id = null,
    other_person_name = null,
    other_person_phone = null,
    other_person_email = null,
    visitor_otp = null,
    visitor_profile_id = null,
    idempotency_key = null,
    request_fingerprint = null,
    update_visitor_profile = "false",
    update_visitor_email = "false",
    branch_id = null,
    gate_id = null,
    purpose = null,
    visitor_category = null,
    id_document_type = null,
    id_document_name = null,
    id_document_number = null,
    id_document_url = null,
    disclaimer_accepted = false,
    platform_terms_accepted = undefined,
    platform_terms_version = "1.0",
    compliance_files = [],
    existing_compliance_documents = null,
    loggedin_user,
  },
  file,
  ip, org_plan, transaction = null, sendApprovalNotification = sendEmail
) => {
  const checkinConfig = typeof org_plan?.checkin_form_config === "string"
    ? JSON.parse(org_plan.checkin_form_config)
    : (org_plan?.checkin_form_config || {});
  const isPhotoRequired = checkinConfig.require_visitor_photo !== false;
  if (isPhotoRequired) {
    if (!file?.path || !Number.isFinite(file.size) || file.size <= 0 || file.size > 5 * 1024 * 1024) {
      throw new ApiError(400, "A valid visitor photo of 5 MB or smaller is required to check in");
    }
  } else if (file?.path && (!Number.isFinite(file.size) || file.size <= 0 || file.size > 5 * 1024 * 1024)) {
    throw new ApiError(400, "Visitor photo file must be 5 MB or smaller");
  }

  const loggedInUserId = loggedin_user?.id ?? null;
  first_name = normalizePersonName(first_name, "First name");
  last_name = normalizePersonName(last_name, "Last name");

  const isPhoneRequired = checkinConfig.require_phone !== false;
  const rawPhone = phone ? String(phone).trim() : "";
  const normalizedVisitorPhone = rawPhone ? rawPhone.replace(/[\s().-]/g, "") : null;
  if (isPhoneRequired && (!normalizedVisitorPhone || !/^\+?[0-9]{7,15}$/.test(normalizedVisitorPhone))) {
    throw new ApiError(400, "Enter a valid phone number");
  } else if (normalizedVisitorPhone && !/^\+?[0-9]{7,15}$/.test(normalizedVisitorPhone)) {
    throw new ApiError(400, "Enter a valid phone number");
  }

  const isEmailRequired = checkinConfig.require_email !== false;
  const rawEmail = email ? String(email).trim().toLowerCase() : "";
  const normalizedEmail = rawEmail || null;
  if (isEmailRequired && !normalizedEmail) {
    throw new ApiError(400, "Visitor email address is required by organization policy");
  } else if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new ApiError(400, "Enter a valid email address");
  }

  const checkin_by = loggedin_user ?? { first_name, last_name, email: normalizedEmail, phone: normalizedVisitorPhone };
  const declaredNoLaptop = has_no_laptop === true || has_no_laptop === "true" || no_laptop === true || no_laptop === "true";
  const declaredNoVehicle = has_no_vehicle === true || has_no_vehicle === "true" || no_vehicle === true || no_vehicle === "true";
  const declaredNoCompany = has_no_company === true || has_no_company === "true" || is_individual === true || is_individual === "true" || no_company === true || no_company === "true";

  if (declaredNoLaptop) {
    is_laptop = false;
    make = null;
    model = null;
    serial_no = null;
  } else {
    is_laptop = is_laptop === true || is_laptop === "true" || Boolean(serial_no && String(serial_no).trim());
  }

  if (declaredNoVehicle) {
    is_vehicle = false;
    vehicle_no = null;
  } else {
    is_vehicle = is_vehicle === true || is_vehicle === "true" || Boolean(vehicle_no && String(vehicle_no).trim());
  }

  if (declaredNoCompany && !company?.trim()) {
    company = "Individual / Personal";
  }


  let photo_url = null;
  const fileSizeBytes = file?.size && Number.isFinite(file.size) ? Math.round(file.size) : 0;


  if (file) {
    photo_url = `/uploads/visitor_photos/${path.basename(file.path)}`;
  }

  const validDocTypes = ["passport", "aadhaar", "pan", "driving_license", "other"];
  const rawDocType = id_document_type ? String(id_document_type).trim().toLowerCase() : null;
  const customTypes = Array.isArray(checkinConfig?.custom_id_types) ? checkinConfig.custom_id_types : [];
  const customTypeMatch = customTypes.find(
    (t) => String(t).trim().toLowerCase() === String(id_document_type || "").trim().toLowerCase()
  );

  let normalizedDocType = rawDocType && rawDocType !== "none" ? rawDocType : null;
  let normalizedDocName = id_document_name ? String(id_document_name).trim().slice(0, 100) : null;
  if (customTypeMatch) {
    normalizedDocType = "other";
    normalizedDocName = normalizedDocName || customTypeMatch;
  }
  const normalizedDocNumber = id_document_number ? String(id_document_number).trim() : null;

  if (normalizedDocType && !validDocTypes.includes(normalizedDocType)) {
    throw new ApiError(400, "Invalid ID document type selected. Choose Passport, Aadhaar, PAN, Driving License, or Other.");
  }

  if (checkinConfig.require_company !== false && !company?.trim()) {
    throw new ApiError(400, "Company name is required by organization policy");
  }
  const normalizedPurpose = purpose ? String(purpose).trim() : null;
  if (checkinConfig.require_purpose !== false && !normalizedPurpose) {
    throw new ApiError(400, "Purpose of meeting is required by organization policy");
  }
  purpose = normalizedPurpose;
  const isLaptopRequired = Boolean(checkinConfig?.require_laptop);
  if (isLaptopRequired) {
    if (declaredNoLaptop) {
      // Affirmative zero-asset declaration satisfied
    } else if (is_laptop) {
      if (!serial_no?.trim()) {
        throw new ApiError(400, "Laptop serial number is required");
      }
    } else {
      throw new ApiError(400, "Please provide laptop serial number or confirm you are not carrying one");
    }
  } else if (is_laptop && !serial_no?.trim()) {
    throw new ApiError(400, "Laptop serial number is required");
  }

  const isVehicleRequired = Boolean(checkinConfig?.require_vehicle);
  if (isVehicleRequired) {
    if (declaredNoVehicle) {
      // Affirmative zero-vehicle declaration satisfied
    } else if (is_vehicle) {
      if (!vehicle_no?.trim()) {
        throw new ApiError(400, "Vehicle number is required");
      }
    } else {
      throw new ApiError(400, "Please provide vehicle registration number or confirm you brought no vehicle");
    }
  } else if (is_vehicle && !vehicle_no?.trim()) {
    throw new ApiError(400, "Vehicle number is required");
  }
  const isIdDocRequired = Boolean(checkinConfig.require_id_document || checkinConfig.require_id_document_upload);
  const isIdDocUploadRequired = Boolean(checkinConfig.require_id_document_upload);
  if (isIdDocRequired) {
    if (!normalizedDocType || !normalizedDocNumber || (normalizedDocType === "other" && !normalizedDocName)) {
      throw new ApiError(400, "Government ID document type, name, and number are required by organization policy");
    }
  }

  if (normalizedDocType === "other" && !normalizedDocName) {
    throw new ApiError(400, "Enter the document name for the other ID proof");
  }

  if (normalizedDocType && !normalizedDocNumber) {
    throw new ApiError(400, "Enter the document number for the selected ID proof");
  }

  const isDisclaimerRequired = Boolean(checkinConfig?.require_disclaimer);
  const isDisclaimerAccepted = disclaimer_accepted === true || String(disclaimer_accepted).toLowerCase() === "true";
  if (isDisclaimerRequired && !isDisclaimerAccepted) {
    throw new ApiError(400, "You must review and accept the visitor safety and security disclaimer before check-in.");
  }

  if (platform_terms_accepted === false || String(platform_terms_accepted).toLowerCase() === "false") {
    throw new ApiError(400, "Please read and accept Visit MI's Terms & Conditions before check-in.");
  }
  const isPlatformTermsAccepted = platform_terms_accepted === true || String(platform_terms_accepted).toLowerCase() === "true";
  const normalizedPlatformTermsVersion = isPlatformTermsAccepted
    ? String(platform_terms_version || "1.0").trim().slice(0, 32) || "1.0"
    : null;
  const platformTermsAcceptedAt = isPlatformTermsAccepted ? new Date() : null;

  const isComplianceDocsEnabled = Boolean(checkinConfig?.require_compliance_documents);
  const configuredComplianceSlots = Array.isArray(checkinConfig?.compliance_documents)
    ? checkinConfig.compliance_documents
    : [];

  let parsedExistingComplianceDocs = [];
  if (existing_compliance_documents) {
    try {
      let parsed = typeof existing_compliance_documents === "string"
        ? JSON.parse(existing_compliance_documents)
        : existing_compliance_documents;
      if (typeof parsed === "string") {
        parsed = JSON.parse(parsed);
      }
      parsedExistingComplianceDocs = Array.isArray(parsed) ? parsed : [];
    } catch {
      parsedExistingComplianceDocs = [];
    }
  }

  const uploadedComplianceDocs = (compliance_files || []).map((cFile) => {
    const rawFieldName = String(cFile.fieldname || "");
    const docId = rawFieldName.startsWith("compliance_file_")
      ? rawFieldName.replace(/^compliance_file_/, "")
      : rawFieldName;
    const slot = configuredComplianceSlots.find((s) => s.id === docId);
    return {
      id: docId,
      document_id: docId,
      name: slot ? slot.name : docId,
      document_name: slot ? slot.name : docId,
      file_url: `/uploads/visitor_documents/${path.basename(cFile.path)}`,
      file_name: cFile.originalname || path.basename(cFile.path),
      file_size: cFile.size || 0,
      mime_type: cFile.mimetype || "application/octet-stream",
      uploaded_at: new Date().toISOString(),
    };
  });

  const finalComplianceDocs = [...uploadedComplianceDocs];
  for (const existingDoc of parsedExistingComplianceDocs) {
    const docIdentifier = existingDoc?.document_id || existingDoc?.id;
    if (docIdentifier && !finalComplianceDocs.some((d) => d.document_id === docIdentifier || d.id === docIdentifier)) {
      finalComplianceDocs.push({
        ...existingDoc,
        id: docIdentifier,
        document_id: docIdentifier,
      });
    }
  }

  const complianceFilesBytes = (compliance_files || []).reduce(
    (acc, f) => acc + (f?.size && Number.isFinite(f.size) ? Math.round(f.size) : 0),
    0,
  );
  const totalFileSizeBytes = fileSizeBytes + complianceFilesBytes;

  if (isComplianceDocsEnabled) {
    for (const slot of configuredComplianceSlots) {
      if (slot.is_mandatory) {
        const hasDoc = finalComplianceDocs.some((d) => (d.document_id === slot.id || d.id === slot.id) && d.file_url);
        if (!hasDoc) {
          throw new ApiError(400, `Please upload the required document: ${slot.name}`);
        }
      }
    }
  }

  const isCategoryRequired = Boolean(checkinConfig.require_visitor_category);
  const rawCategory = visitor_category ? String(visitor_category).trim() : "";
  const allowedDefaults = Array.isArray(checkinConfig.enabled_default_categories) && checkinConfig.enabled_default_categories.length > 0
    ? checkinConfig.enabled_default_categories.map((c) => String(c).trim().toLowerCase())
    : ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"];
  const customCategories = Array.isArray(checkinConfig.custom_visitor_categories)
    ? checkinConfig.custom_visitor_categories.map((c) => String(c).trim().toLowerCase())
    : [];
  const allowedCategories = new Set([...allowedDefaults, ...customCategories]);

  if (isCategoryRequired) {
    if (!rawCategory) {
      throw new ApiError(400, "Visitor category is required");
    }
    if (allowedCategories.size > 0 && !allowedCategories.has(rawCategory.toLowerCase())) {
      throw new ApiError(400, "Invalid visitor category");
    }
  }

  if (visitor_profile_id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(visitor_profile_id))) {
    throw new ApiError(400, "A valid visitor profile reference is required");
  }
  const date_time = new Date();
  const isHostRequired = checkinConfig.require_host !== false;
  const normalizedEmployeeId = employee_id ? String(employee_id).trim() : null;
  if (isHostRequired && !normalizedEmployeeId) {
    throw new ApiError(400, "Please select whom to meet");
  }
  const isOtherPerson = normalizedEmployeeId === "other";
  const isNoHost = !normalizedEmployeeId;
  let normalizedOtherPersonName = other_person_name;
  let normalizedOtherPersonPhone = other_person_phone;
  let employee
  if (isNoHost) {
    employee = {
      employee_id: null,
      first_name: null,
      last_name: "",
      email: null,
      phone: null,
    };
  } else if (isOtherPerson) {
    normalizedOtherPersonName = normalizePersonName(other_person_name, "Person to meet");
    normalizedOtherPersonPhone = normalizeIndianPhone(other_person_phone);
    if (other_person_email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(other_person_email.trim())) {
      throw new ApiError(400, "Enter a valid email address for the person you are meeting");
    }
    if (!org_plan.organization_admin_email) {
      throw new ApiError(400, "Organization admin email is not configured");
    }
    employee = {
      employee_id: null,
      first_name: normalizedOtherPersonName,
      last_name: "",
      email: other_person_email?.trim() || null,
      phone: normalizedOtherPersonPhone,
    };
  } else {
  [employee] = await sql`
    SELECT
      e.id AS employee_id,
      e.department,
      e.position,
      u.role AS account_role,
      COALESCE(e.user_id, u.id) AS user_id,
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

  const isUserOnlyHost = !isOtherPerson && !isNoHost && !employee.employee_id;

  const createAppointment = async (tx) => {
    const [branch] = branch_id
      ? await tx`SELECT id FROM "Branches" WHERE id = ${branch_id} AND organization_id = ${org_plan.organization_id} AND is_active IS TRUE`
      : loggedin_user && loggedin_user.role !== "admin"
        ? await tx`
            SELECT b.id FROM "BranchMemberships" bm
            JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
            WHERE bm.user_id = ${loggedin_user.id} AND bm.organization_id = ${org_plan.organization_id}
              AND b.is_active IS TRUE
            ORDER BY b.created_at, b.id LIMIT 1
          `
        : await tx`SELECT id FROM "Branches" WHERE organization_id = ${org_plan.organization_id} AND is_active IS TRUE ORDER BY created_at, id LIMIT 1`;
    if (!branch) throw new ApiError(400, "Select an active branch in this organization.");
    let branchMembership = null;
    if (loggedin_user && loggedin_user.role !== "admin") {
      if (loggedin_user.branch_id && String(branch.id) !== String(loggedin_user.branch_id)) {
        throw new ApiError(403, "You do not have access to check in visitors at this branch.");
      }
      [branchMembership] = await tx`
        SELECT access_role FROM "BranchMemberships"
        WHERE user_id = ${loggedin_user.id} AND organization_id = ${org_plan.organization_id} AND branch_id = ${branch.id}
      `;
      if (!branchMembership) throw new ApiError(403, "You do not have access to check in visitors at this branch.");
    }
    if (!isOtherPerson && !isNoHost && employee?.user_id && employee.account_role !== "admin") {
      const [hostMembership] = await tx`
        SELECT 1 FROM "BranchMemberships"
        WHERE user_id = ${employee.user_id}
          AND organization_id = ${org_plan.organization_id}
          AND branch_id = ${branch.id}
      `;
      if (!hostMembership) throw new ApiError(404, "The selected host is not assigned to this branch.");
    }
    if (gate_id) {
      const [gate] = await tx`SELECT id FROM "Gates" WHERE id = ${gate_id} AND branch_id = ${branch.id} AND organization_id = ${org_plan.organization_id} AND is_active IS TRUE`;
      if (!gate) throw new ApiError(400, "Select an active gate for the chosen branch.");
    }
    await reserveCheckInIdempotency(tx, {
      organizationId: org_plan.organization_id,
      key: idempotency_key,
      fingerprint: request_fingerprint,
    });
    // Serialize first-time profile creation for this tenant/email across app replicas.
    const lockKey = normalizedEmail || (normalizedVisitorPhone ? `phone:${normalizedVisitorPhone}` : `anon:${Date.now()}`);
    await tx`SELECT pg_advisory_xact_lock(hashtext(${org_plan.organization_id}::text), hashtext(${lockKey}))`;

    const [visitorexist] = await tx`
      SELECT * FROM "Visitors"
      WHERE organization_id = ${org_plan.organization_id}
        AND (
          (${visitor_profile_id}::uuid IS NOT NULL AND id = ${visitor_profile_id}::uuid)
          OR (${visitor_profile_id}::uuid IS NULL AND ${normalizedEmail}::text IS NOT NULL AND LOWER(email) = ${normalizedEmail})
        )
      ORDER BY created_at, id
      LIMIT 1
    `;

    if (visitor_profile_id && !visitorexist) throw new ApiError(404, "Visitor not found in this organization");
    const existingVisitorEmail = visitorexist?.email ? visitorexist.email.trim().toLowerCase() : null;
    if (visitor_profile_id && visitorexist && existingVisitorEmail !== normalizedEmail && String(update_visitor_email).toLowerCase() !== "true") {
      throw new ApiError(409, "Verify the visitor’s current email before updating this profile.");
    }

    const effectiveDocUrl = id_document_url || (visitorexist?.id_document_url && normalizedDocType === visitorexist.id_document_type ? visitorexist.id_document_url : null);

    if (visitor_profile_id && visitorexist?.id_document_type && normalizedDocType && visitorexist.id_document_type === normalizedDocType) {
      if (visitorexist.id_document_number && normalizedDocNumber && visitorexist.id_document_number !== normalizedDocNumber) {
        throw new ApiError(400, `A different ${formatDocTypeName(normalizedDocType, visitorexist.id_document_name)} number is already registered for this visitor profile. If carrying an alternate ID today, select a different document type.`);
      }
    }

    if (isIdDocUploadRequired && normalizedDocType && normalizedDocType !== "none" && !effectiveDocUrl) {
      throw new ApiError(400, "Government ID document photo or file upload is required by organization policy");
    }

    if (!visitorexist) {
      await tx`
        SELECT id FROM "Organizations"
        WHERE id = ${org_plan.organization_id} AND is_active = true
        FOR UPDATE
      `;
      const [quota] = await tx`
        SELECT p.no_of_visitors,
               (SELECT COUNT(*)::int FROM "Visitors" v
                WHERE v.organization_id = o.id
                  AND v.created_at >= COALESCE(
                    (SELECT GREATEST(date_trunc('month', CURRENT_DATE), os.current_start)
                     FROM "OrganizationSubscriptions" os
                     WHERE os.organization_id = o.id AND os.status = 'active'
                     ORDER BY os.created_at DESC LIMIT 1),
                    date_trunc('month', CURRENT_DATE)
                  )) AS used
        FROM "Organizations" o
        JOIN "Plans" p ON p.id = o.plan_id
        WHERE o.id = ${org_plan.organization_id}
      `;
      if (!quota || (quota.no_of_visitors != null && quota.used >= quota.no_of_visitors)) {
        throw new ApiError(403, "Visitor limit reached, renew plan");
      }
    }

    let visitor = visitorexist;
    const defaultOrgCategory = checkinConfig.default_visitor_category?.trim().toLowerCase() || "guest";
    const effectiveCategory = rawCategory
      ? rawCategory.toLowerCase()
      : (visitorexist?.visitor_category ? String(visitorexist.visitor_category).trim().toLowerCase() : defaultOrgCategory) || "guest";

    if (!visitor) {
      [visitor] = await tx`
      INSERT INTO "Visitors" (
        first_name, last_name, email, phone, organization_id,
        "is_laptop", "laptop_make", "laptop_model", "laptop_serial_no",
        "is_vehicle", "vehicle_no", "position", "company", "photo",
        "id_document_type", "id_document_name", "id_document_number", "id_document_url",
        "compliance_documents", "visitor_category"
      ) VALUES (
        ${first_name}, ${last_name}, ${normalizedEmail}, ${normalizedVisitorPhone}, ${org_plan.organization_id},
        ${is_laptop}, ${make}, ${model}, ${serial_no},
        ${is_vehicle}, ${vehicle_no}, ${position}, ${company}, ${photo_url},
        ${normalizedDocType}, ${normalizedDocName}, ${normalizedDocNumber}, ${effectiveDocUrl || null},
        ${JSON.stringify(finalComplianceDocs)}::jsonb,
        ${effectiveCategory}
      )
      RETURNING *
      `;
    }

    let visitorProfileUpdated = false;
    if (visitorexist && String(update_visitor_profile).toLowerCase() === "true") {
      const [updatedProfile] = await tx`
        UPDATE "Visitors"
        SET first_name = ${first_name}, last_name = ${last_name}, phone = ${normalizedVisitorPhone},
            "position" = ${position}, "company" = ${company},
            photo = COALESCE(${photo_url}, photo),
            id_document_type = COALESCE(${normalizedDocType}, id_document_type),
            id_document_name = COALESCE(${normalizedDocName}, id_document_name),
            id_document_number = COALESCE(${normalizedDocNumber}, id_document_number),
            id_document_url = COALESCE(${effectiveDocUrl || null}, id_document_url),
            compliance_documents = COALESCE(${finalComplianceDocs.length ? JSON.stringify(finalComplianceDocs) : null}::jsonb, compliance_documents),
            visitor_category = COALESCE(${rawCategory ? rawCategory.toLowerCase() : null}, visitor_category)
        WHERE id = ${visitor.id}
          AND organization_id = ${org_plan.organization_id}
          AND LOWER(email) = ${normalizedEmail}
        RETURNING *
      `;
      visitorProfileUpdated = Boolean(updatedProfile);
      if (!visitorProfileUpdated) throw new ApiError(409, "Visitor profile changed. Verify your email and try again.");
      visitor = updatedProfile;
    }

    if (visitorexist && String(update_visitor_email).toLowerCase() === "true" && visitor.email?.trim().toLowerCase() !== normalizedEmail) {
      const [emailOwner] = await tx`
        SELECT id FROM "Visitors"
        WHERE organization_id = ${org_plan.organization_id}
          AND lower(email) = ${normalizedEmail}
          AND id <> ${visitor.id}
        LIMIT 1
      `;
      if (emailOwner) throw new ApiError(409, "This email is already linked to another visitor profile in this organization.");
      const [updatedEmail] = await tx`
        UPDATE "Visitors"
        SET email = ${normalizedEmail}
        WHERE id = ${visitor.id}
          AND organization_id = ${org_plan.organization_id}
          AND (
            email IS NULL
            OR lower(btrim(email)) = ${String(visitor.email ?? "").trim().toLowerCase()}
          )
        RETURNING id
      `;
      if (!updatedEmail) throw new ApiError(409, "Visitor profile changed. Verify the current email and try again.");
      visitor = { ...visitor, email: normalizedEmail };
      visitorProfileUpdated = true;
    }

    const [appointment] = await tx`
      INSERT INTO "Appointments" (
        "employee_id", "visitor_id", "check_in", "date_time",
        "is_laptop", "make", "model", "serial_no",
        "is_vehicle", "vehicle_no", "visitor_company", "visitor_position",
        "visitor_img", "purpose", "schedule_by", "organization_id",
        "other_person_name", "other_department", "other_person_phone", "other_person_email",
        "branch_id", "gate_id",
        "id_document_type", "id_document_name", "id_document_number", "id_document_url",
        "disclaimer_accepted", "platform_terms_accepted", "platform_terms_accepted_at", "platform_terms_version",
        "compliance_documents", "visitor_category", "blacklisted_at_check_in"
      ) VALUES (
        ${employee.employee_id}, ${visitor.id}, ${date_time}, ${date_time},
        ${is_laptop}, ${make}, ${model}, ${serial_no},
        ${is_vehicle}, ${vehicle_no}, ${company}, ${position},
        ${photo_url}, ${purpose}, ${loggedInUserId}, ${org_plan.organization_id},
        ${isOtherPerson ? normalizedOtherPersonName : isUserOnlyHost ? `${employee.first_name} ${employee.last_name}`.trim() : null}, ${null},
        ${isOtherPerson ? normalizedOtherPersonPhone : isUserOnlyHost ? String(employee.phone ?? "") : null}, ${isOtherPerson ? (other_person_email?.trim() || null) : isUserOnlyHost ? employee.email : null},
        ${branch.id}, ${gate_id || null},
        ${normalizedDocType}, ${normalizedDocName}, ${normalizedDocNumber}, ${effectiveDocUrl || null},
        ${isDisclaimerAccepted}, ${isPlatformTermsAccepted}, ${platformTermsAcceptedAt}, ${normalizedPlatformTermsVersion},
        ${JSON.stringify(finalComplianceDocs)}::jsonb,
        ${effectiveCategory},
        EXISTS (SELECT 1 FROM "VisitorBlacklist" bl WHERE bl.organization_id = ${org_plan.organization_id} AND bl.visitor_id = ${visitor.id} AND bl.revoked_at IS NULL)
      )
      RETURNING *
    `;

    await completeCheckInIdempotency(tx, {
      organizationId: org_plan.organization_id,
      key: idempotency_key,
      fingerprint: request_fingerprint,
      appointmentId: appointment.id,
    });

    if (totalFileSizeBytes > 0) {
      await updateStorageUsedSize(totalFileSizeBytes, org_plan.organization_id, tx);
    }

    return {
      visitorexist,
      visitor: [visitor],
      appointment: [appointment],
      visitor_profile_updated: visitorProfileUpdated,
    };
  };
  const created = transaction
    ? await createAppointment(transaction)
    : await sql.begin(createAppointment);

  const notificationResult = transaction
    ? { success: null }
    : await sendCheckInApprovalNotification({
        created: { ...created, employee },
        input: { first_name, last_name, email, phone, company, employee_id, other_person_name, other_person_phone, other_person_email },
        org_plan,
        sendApprovalNotification,
      });

  return { ...created, employee, email_notification_sent: notificationResult.success };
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

const canAccessVisitorPhotoService = async (photoUrl, organizationOrUser) => {
  const loginUser = typeof organizationOrUser === "object" && organizationOrUser !== null
    ? organizationOrUser
    : null;
  const organizationId = loginUser?.organization_id ?? organizationOrUser;
  const [result] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM "Appointments" a
      WHERE a.organization_id = ${organizationId} AND (a.visitor_img = ${photoUrl} OR a.id_document_url = ${photoUrl} OR a.compliance_documents::text LIKE ${'%' + photoUrl + '%'})
        AND (
          ${!loginUser || loginUser.role === "admin" || !loginUser.id}
          OR EXISTS (
            SELECT 1 FROM "BranchMemberships" bm
            WHERE bm.user_id = ${loginUser?.id ?? null}
              AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
              AND (${loginUser?.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${loginUser?.branch_id ?? null}::uuid)
          )
        )
    ) OR EXISTS (
      SELECT 1 FROM "Visitors" v
      WHERE v.organization_id = ${organizationId} AND (v.photo = ${photoUrl} OR v.id_document_url = ${photoUrl} OR v.compliance_documents::text LIKE ${'%' + photoUrl + '%'})
        AND (
          ${!loginUser || loginUser.role === "admin" || !loginUser.id}
          OR EXISTS (
            SELECT 1 FROM "Appointments" a
            JOIN "BranchMemberships" bm
              ON bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
            WHERE a.organization_id = v.organization_id AND a.visitor_id = v.id
              AND bm.user_id = ${loginUser?.id ?? null}
              AND (${loginUser?.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${loginUser?.branch_id ?? null}::uuid)
          )
        )
    ) AS allowed
  `;
  return Boolean(result?.allowed);
};

const getEmployeesService = async (dept_id, organizationId) => {
  if (!organizationId) throw new ApiError(400, "Organization is required");
  return await sql`
    SELECT
      e.id, e.position, e.department,
      u.first_name, u.last_name
    FROM "Employee" e
    JOIN "Users" u ON u.id = e.user_id
    JOIN "Departments" d ON d.id = e.department AND d.organization_id = ${organizationId}
    WHERE e.department = ${dept_id}
      AND u.organization_id = ${organizationId}
    ORDER BY u.first_name ASC
  `;
};

const getPublicBranchHostsService = async (branchId, organizationId, search) => {
  if (!organizationId || !branchId) throw new ApiError(400, "Branch and organization are required");
  const term = `%${String(search ?? "").trim()}%`;
  return sql`
    SELECT
      COALESCE(e.id, u.id) AS employee_id,
      u.first_name,
      u.last_name,
      u.email,
      u.phone::text AS phone,
      COALESCE(e.position, '') AS position,
      e.department AS department_id,
      d.name AS department_name,
      COALESCE((
        SELECT array_agg(b.name ORDER BY lower(b.name))
        FROM "BranchMemberships" bm2
        JOIN "Branches" b ON b.id = bm2.branch_id AND b.organization_id = bm2.organization_id
        WHERE bm2.user_id = u.id AND bm2.organization_id = u.organization_id AND b.is_active IS TRUE
      ), ARRAY[]::text[]) AS branch_names
    FROM "Users" u
    LEFT JOIN "Employee" e ON e.user_id = u.id
    LEFT JOIN "Departments" d ON d.id = e.department AND d.organization_id = ${organizationId}
    WHERE u.organization_id = ${organizationId}
      AND u.is_active IS TRUE
      AND u.role IN ('employee', 'user', 'admin', 'receptionist')
      AND (
        u.role = 'admin'
        OR EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          WHERE bm.user_id = u.id
            AND bm.organization_id = u.organization_id
            AND bm.branch_id = ${branchId}
        )
      )
      AND (
        CONCAT(u.first_name, ' ', u.last_name) ILIKE ${term}
        OR u.first_name ILIKE ${term}
        OR u.last_name ILIKE ${term}
        OR u.email ILIKE ${term}
        OR u.phone::text ILIKE ${term}
      )
    ORDER BY u.first_name ASC, u.last_name ASC
    LIMIT 10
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
      COALESCE(a.visitor_category, v.visitor_category, 'guest') AS visitor_category,
      a.is_laptop, a.make, a.model, a.serial_no,
      a.is_vehicle, a.vehicle_no, a.pass_id,
      COALESCE(v.first_name, u.first_name) AS visitor_first_name,
      COALESCE(v.last_name, u.last_name) AS visitor_last_name,
      COALESCE(v.email, u.email) AS visitor_email,
      COALESCE(v.phone, u.phone::text) AS visitor_phone
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    LEFT JOIN "Users" u ON u.id = v.user_id AND u.organization_id = a.organization_id
    WHERE a.id = ${appointment_id} AND a.organization_id = ${login_user.organization_id}
      AND (
        ${login_user.role === "admin" || !login_user.id}
        OR EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          WHERE bm.user_id = ${login_user.id}
            AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
            AND (${login_user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${login_user.branch_id ?? null}::uuid)
        )
      )
  `;
};

export {
  checkInService,
  formatDocTypeName,
  getOrganizationDepartmentsService,
  getEmployeesService,
  getPublicBranchHostsService,
  visitorInfoService,
  canAccessVisitorPhotoService,
};
