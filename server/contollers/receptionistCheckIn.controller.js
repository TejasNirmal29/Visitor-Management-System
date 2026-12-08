import fs from "node:fs/promises";
import path from "node:path";
import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";
import { auditService } from "../services/audit.service.js";
import { getPlanDetailsBySlugService, requirePlanFeature } from "../services/token.service.js";
import { sendVerificationCodeEmail } from "../utils/mailer.js";
import { emitToOrganization } from "../config/socket.js";
import { notifyAppointmentStakeholders } from "../services/inAppNotification.service.js";
import { sendVisitorArrivalEmail } from "../services/visitorLifecycleEmail.service.js";
import {
  checkInPrescheduledAppointmentService,
  lookupCheckInIdempotencyService,
  getReceptionistAppointmentService,
  getReceptionistVisitorService,
  searchReceptionistVisitorsService,
} from "../services/receptionistCheckIn.service.js";
import { getCheckInRequestIdentity } from "../utils/checkInIdempotency.js";
import {
  consumeEmailOtp,
  extendEmailOtp,
  generateEmailOtp,
  issueEmailOtp,
  releaseUndeliveredEmailOtp,
} from "../services/emailOtp.service.js";

const RECEPTIONIST_VERIFIED_GRANT_SECONDS = 15 * 60;

const getEnabledOrgPlan = async (organizationId, feature = "walk_in_check_in") => {
  const [organization] = await sql`
    SELECT slug FROM "Organizations" WHERE id = ${organizationId} AND is_active IS TRUE
  `;
  if (!organization) throw new ApiError(404, "Organization is unavailable");
  const plan = await getPlanDetailsBySlugService(organization.slug);
  if (!plan?.organization_is_active || !plan?.plan_is_active) throw new ApiError(404, "Organization is unavailable");
  requirePlanFeature(plan, feature);
  return plan;
};

const getTargetEmail = async (kind, reference, organizationId, requestedEmail = "", user = null) => {
  if (kind === "visitor") {
    const profile = await getReceptionistVisitorService(reference, organizationId, user);
    return String(requestedEmail || profile.email || "").trim().toLowerCase();
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(reference ?? ""))) {
    throw new ApiError(400, "A valid appointment reference is required");
  }
  const [row] = await sql`
    SELECT lower(btrim(v.email)) AS email
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    JOIN "Branches" b ON b.id = a.branch_id AND b.organization_id = a.organization_id AND b.is_active IS TRUE
    WHERE a.id = ${reference}
      AND a.organization_id = ${organizationId}
      AND a.is_preschedule IS TRUE
      AND a.is_approve IS TRUE
      AND COALESCE(a.is_rejected, FALSE) IS FALSE
      AND a.check_in IS NULL AND a.check_out IS NULL
      AND (
        ${!user || user.role === "admin"}
        OR EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          WHERE bm.user_id = ${user?.id ?? null}
            AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
            AND (${user?.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user?.branch_id ?? null}::uuid)
        )
      )
  `;
  if (!row) {
    await getReceptionistAppointmentService(reference, organizationId, { requireEligible: true, user });
    throw new ApiError(404, "Prescheduled appointment not found");
  }
  return row.email;
};

const getOtpPurpose = (kind, reference) => `receptionist_${kind}_check_in:${reference}`;

export const searchReceptionistVisitors = asyncHandler(async (req, res) => {
  await getEnabledOrgPlan(req.user.organization_id, "walk_in_check_in");
  const page = Number.parseInt(String(req.query.page ?? "1"), 10);
  const limit = Number.parseInt(String(req.query.limit ?? "10"), 10);
  const result = await searchReceptionistVisitorsService({
    search: req.query.search,
    page,
    limit,
    user: req.user,
  });
  sendResponse(res, 200, result, "Visitors found");
});

export const lookupPrescheduledAppointment = asyncHandler(async (req, res) => {
  await getEnabledOrgPlan(req.user.organization_id, "pre_schedule_check_in");
  const result = await getReceptionistAppointmentService(req.query.reference, req.user.organization_id, { user: req.user });
  sendResponse(res, 200, result, "Appointment found");
});

export const sendReceptionistCheckInOtp = asyncHandler(async (req, res) => {
  const kind = req.params.visitor_id ? "visitor" : "appointment";
  const reference = req.params.visitor_id || req.params.appointment_id;
  await getEnabledOrgPlan(req.user.organization_id, kind === "appointment" ? "pre_schedule_check_in" : "walk_in_check_in");
  const email = await getTargetEmail(kind, reference, req.user.organization_id, kind === "visitor" ? req.body?.email : "", req.user);
  if (!email) throw new ApiError(400, "A verified visitor email is required for check-in");
  const otp = generateEmailOtp();
  const purpose = getOtpPurpose(kind, reference);
  const issue = await issueEmailOtp(email, otp, req.user.organization_id, purpose);
  const result = await sendVerificationCodeEmail({ to: email, code: otp, purpose: "visitor_check_in" });
  if (!result.success) {
    await releaseUndeliveredEmailOtp(issue);
    throw new ApiError(503, "Could not send a verification code. Please try again.");
  }
  sendResponse(res, 200, { sent: true }, "Verification code sent to the visitor");
});

export const verifyReceptionistCheckInOtp = asyncHandler(async (req, res) => {
  const kind = req.params.visitor_id ? "visitor" : "appointment";
  const reference = req.params.visitor_id || req.params.appointment_id;
  await getEnabledOrgPlan(req.user.organization_id, kind === "appointment" ? "pre_schedule_check_in" : "walk_in_check_in");
  const email = await getTargetEmail(kind, reference, req.user.organization_id, kind === "visitor" ? req.body?.email : "", req.user);
  const verified = await extendEmailOtp(
    email,
    req.body.otp,
    req.user.organization_id,
    getOtpPurpose(kind, reference),
    kind === "visitor" ? { verifiedTtlSeconds: RECEPTIONIST_VERIFIED_GRANT_SECONDS } : {},
  );
  if (!verified) throw new ApiError(401, "Verification code is invalid or expired");
  sendResponse(res, 200, { otpVerified: true }, "Visitor email verified");
});

export const prepareProfileCheckIn = asyncHandler(async (req, res, next) => {
  try {
    const visitor = await getReceptionistVisitorService(req.params.visitor_id, req.user.organization_id, req.user);
    const plan = await getEnabledOrgPlan(req.user.organization_id);
    req.params.slug = plan.slug;
    const requestedEmail = String(req.body.visitor_email ?? "").trim().toLowerCase();
    req.body.email = requestedEmail || visitor.email;
    req.body.visitor_profile_id = req.params.visitor_id;
    req.body.first_name = visitor.first_name;
    req.body.last_name = visitor.last_name;
    req.body.phone = visitor.phone;
    req.body.company = req.body.company || visitor.company || "";
    req.body.position = req.body.position || visitor.position || "";
    const idDocType = req.body.id_document_type ? String(req.body.id_document_type).trim().toLowerCase() : (visitor.id_document_type || "none");
    const idDocName = req.body.id_document_name ? String(req.body.id_document_name).trim() : (visitor.id_document_name || "");
    const idDocNumber = req.body.id_document_number ? String(req.body.id_document_number).trim() : (visitor.id_document_number || "");
    req.body.id_document_type = idDocType;
    req.body.id_document_name = idDocName;
    req.body.id_document_number = idDocNumber;
    const hasDocUpdates = Boolean(req.idDocumentFile || (idDocType && idDocType !== "none" && idDocType !== visitor.id_document_type));
    req.body.update_visitor_profile = hasDocUpdates ? "true" : "false";
    req.body.update_visitor_email = requestedEmail && requestedEmail !== visitor.email ? "true" : "false";
    next();
  } catch (error) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    if (req.idDocumentFile?.path) await fs.unlink(req.idDocumentFile.path).catch(() => {});
    throw error;
  }
});

export const checkInPrescheduledAppointment = asyncHandler(async (req, res) => {
  const appointmentId = req.params.appointment_id;
  const organizationId = req.user.organization_id;
  let appointment;
  let requestIdentity;
  try {
    const plan = await getEnabledOrgPlan(organizationId, "pre_schedule_check_in");
    const checkinConfig = plan?.checkin_form_config || {};

    const declaredNoLaptop = req.body.has_no_laptop === true || req.body.has_no_laptop === "true" || req.body.no_laptop === true || req.body.no_laptop === "true";
    const declaredNoVehicle = req.body.has_no_vehicle === true || req.body.has_no_vehicle === "true" || req.body.no_vehicle === true || req.body.no_vehicle === "true";

    const isLaptop = !declaredNoLaptop && (req.body.is_laptop === true || req.body.is_laptop === "true");
    const isVehicle = !declaredNoVehicle && (req.body.is_vehicle === true || req.body.is_vehicle === "true");
    const serialNo = declaredNoLaptop ? "" : String(req.body.serial_no ?? "").trim();
    const vehicleNo = declaredNoVehicle ? "" : String(req.body.vehicle_no ?? "").trim();

    if (checkinConfig.require_laptop) {
      if (!declaredNoLaptop) {
        if (!isLaptop || !serialNo) {
          throw new ApiError(400, "Laptop serial number is required by organization policy");
        }
      }
    } else if (isLaptop && !serialNo) {
      throw new ApiError(400, "Laptop serial number is required by organization policy");
    }

    if (checkinConfig.require_vehicle) {
      if (!declaredNoVehicle) {
        if (!isVehicle || !vehicleNo) {
          throw new ApiError(400, "Vehicle number is required by organization policy");
        }
      }
    } else if (isVehicle && !vehicleNo) {
      throw new ApiError(400, "Vehicle number is required by organization policy");
    }

    const rawType = req.body.id_document_type ? String(req.body.id_document_type).trim() : null;
    const customIdTypes = Array.isArray(checkinConfig.custom_id_types) ? checkinConfig.custom_id_types : [];
    const isCustomId = rawType && customIdTypes.some((t) => t.toLowerCase() === rawType.toLowerCase());

    let idDocType = rawType ? rawType.toLowerCase() : null;
    let idDocName = req.body.id_document_name ? String(req.body.id_document_name).trim() : null;
    if (isCustomId) {
      idDocType = "other";
      idDocName = customIdTypes.find((t) => t.toLowerCase() === rawType.toLowerCase()) || rawType;
    }
    const idDocNumber = req.body.id_document_number ? String(req.body.id_document_number).trim() : null;
    const idDocUrl = req.idDocumentFile ? `/uploads/visitor_documents/${req.idDocumentFile.filename}` : null;

    const isIdDocRequired = Boolean(checkinConfig.require_id_document || checkinConfig.require_id_document_upload);
    const isIdDocUploadRequired = Boolean(checkinConfig.require_id_document_upload);

    if (isIdDocRequired) {
      if (!idDocType || idDocType === "none" || !idDocNumber || (idDocType === "other" && !idDocName)) {
        throw new ApiError(400, "Government ID document type, name, and number are required by organization policy");
      }
    }
    if (isIdDocUploadRequired && idDocType && idDocType !== "none" && !idDocUrl) {
      const [existingDoc] = await sql`
        SELECT COALESCE(a.id_document_url, v.id_document_url) AS doc_url
        FROM "Appointments" a
        JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
        WHERE a.id = ${appointmentId} AND a.organization_id = ${organizationId}
      `;
      if (!existingDoc?.doc_url) {
        throw new ApiError(400, "Government ID document photo or file upload is required by organization policy");
      }
    }

    if (idDocType === "other" && !idDocName) {
      throw new ApiError(400, "Enter the document name for the other ID proof");
    }
    if (idDocType && idDocType !== "none" && !idDocNumber) {
      throw new ApiError(400, "Enter the document number for the selected ID proof");
    }

    const isDisclaimerRequired = Boolean(checkinConfig.require_disclaimer);
    const isDisclaimerAccepted = req.body.disclaimer_accepted === true || req.body.disclaimer_accepted === "true" || String(req.body.disclaimer_accepted).toLowerCase() === "true";
    if (isDisclaimerRequired && !isDisclaimerAccepted) {
      throw new ApiError(400, "Please review and accept the visitor safety declaration before check-in");
    }

    if (req.body.platform_terms_accepted === false || String(req.body.platform_terms_accepted ?? "").toLowerCase() === "false") {
      throw new ApiError(400, "Please read and accept Visit MI's Terms & Conditions before check-in");
    }
    const isPlatformTermsAccepted = req.body.platform_terms_accepted === true || String(req.body.platform_terms_accepted ?? "").toLowerCase() === "true";
    const platformTermsVersion = isPlatformTermsAccepted
      ? String(req.body.platform_terms_version || "1.0").trim().slice(0, 32) || "1.0"
      : null;

    const isComplianceDocsEnabled = Boolean(checkinConfig.require_compliance_documents);
    const configuredComplianceSlots = Array.isArray(checkinConfig.compliance_documents)
      ? checkinConfig.compliance_documents
      : [];

    let parsedExistingComplianceDocs = [];
    if (req.body.existing_compliance_documents) {
      try {
        let parsed = typeof req.body.existing_compliance_documents === "string"
          ? JSON.parse(req.body.existing_compliance_documents)
          : req.body.existing_compliance_documents;
        if (typeof parsed === "string") parsed = JSON.parse(parsed);
        parsedExistingComplianceDocs = Array.isArray(parsed) ? parsed : [];
      } catch {
        parsedExistingComplianceDocs = [];
      }
    }

    const complianceFiles = req.complianceFiles || (Array.isArray(req.files) ? req.files.filter((f) => f.fieldname.startsWith("compliance_file_") || f.fieldname === "compliance_files") : []);
    const uploadedComplianceDocs = (complianceFiles || []).map((cFile) => {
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

    const [existingApptDocs] = await sql`
      SELECT COALESCE(a.compliance_documents, v.compliance_documents, '[]'::jsonb) AS docs
      FROM "Appointments" a
      LEFT JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
      WHERE a.id = ${appointmentId} AND a.organization_id = ${organizationId}
    `;
    const dbSavedDocs = Array.isArray(existingApptDocs?.docs) ? existingApptDocs.docs : [];

    const finalComplianceDocs = [...uploadedComplianceDocs];
    const allCandidateExisting = [...parsedExistingComplianceDocs, ...dbSavedDocs];
    for (const existingDoc of allCandidateExisting) {
      const docIdentifier = existingDoc?.document_id || existingDoc?.id;
      if (docIdentifier && !finalComplianceDocs.some((d) => d.document_id === docIdentifier || d.id === docIdentifier)) {
        finalComplianceDocs.push({
          ...existingDoc,
          id: docIdentifier,
          document_id: docIdentifier,
        });
      }
    }

    const complianceFilesBytes = (complianceFiles || []).reduce(
      (acc, f) => acc + (f?.size && Number.isFinite(f.size) ? Math.round(f.size) : 0),
      0,
    );

    if (isComplianceDocsEnabled) {
      for (const slot of configuredComplianceSlots) {
        if (slot.is_mandatory) {
          const hasDoc = finalComplianceDocs.some((d) => (d.document_id === slot.id || d.id === slot.id) && d.file_url);
          if (!hasDoc) {
            throw new ApiError(400, `Please upload the required compliance document: ${slot.name}`);
          }
        }
      }
    }

    requestIdentity = await getCheckInRequestIdentity(req, { kind: "prescheduled", appointmentId });
    const replayAppointmentId = await lookupCheckInIdempotencyService(organizationId, requestIdentity.key, requestIdentity.fingerprint);
    if (replayAppointmentId) {
      await fs.unlink(req.file.path).catch(() => {});
      if (req.idDocumentFile?.path) await fs.unlink(req.idDocumentFile.path).catch(() => {});
      const [replayedAppointment] = await sql`
        SELECT * FROM "Appointments" a
        WHERE a.id = ${replayAppointmentId} AND a.organization_id = ${organizationId}
          AND (
            ${req.user.role === "admin"}
            OR EXISTS (
              SELECT 1 FROM "BranchMemberships" bm
              WHERE bm.user_id = ${req.user.id}
                AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
                AND (${req.user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${req.user.branch_id ?? null}::uuid)
            )
          )
      `;
      if (!replayedAppointment) throw new ApiError(404, "Prescheduled appointment not found");
      return sendResponse(res, 200, { ...replayedAppointment, idempotent_replay: true }, "Check-in request already completed");
    }
    const isPhotoRequired = checkinConfig.require_visitor_photo !== false;
    if (isPhotoRequired && !req.file?.filename) {
      throw new ApiError(400, "A visitor photo is required by organization policy");
    }
    const photoUrl = req.file?.filename ? `/uploads/visitor_photos/${req.file.filename}` : null;
    const fileSizeBytes = (req.file?.size && Number.isFinite(req.file.size) ? Math.round(req.file.size) : 0) +
      (req.idDocumentFile?.size && Number.isFinite(req.idDocumentFile.size) ? Math.round(req.idDocumentFile.size) : 0) +
      complianceFilesBytes;
    const equipment = {
      is_laptop: !declaredNoLaptop && (isLaptop || Boolean(serialNo)),
      make: declaredNoLaptop ? "" : String(req.body.make ?? "").trim(),
      model: declaredNoLaptop ? "" : String(req.body.model ?? "").trim(),
      serial_no: declaredNoLaptop ? null : (serialNo || null),
      is_vehicle: !declaredNoVehicle && (isVehicle || Boolean(vehicleNo)),
      vehicle_no: declaredNoVehicle ? null : (vehicleNo || null),
    };
    const idDocument = idDocType && idDocType !== "none" ? {
      type: idDocType,
      name: idDocName,
      number: idDocNumber,
      url: idDocUrl,
    } : null;

    const isEmailRequired = checkinConfig.require_email !== false;
    const hasOtp = Boolean(req.body.visitor_otp && String(req.body.visitor_otp).trim());

    if (isEmailRequired || hasOtp) {
      const email = await getTargetEmail("appointment", appointmentId, organizationId, "", req.user);
      if (!email) throw new ApiError(400, "A verified visitor email is required for check-in");
      const consumed = await consumeEmailOtp(
        email,
        req.body.visitor_otp,
        organizationId,
        getOtpPurpose("appointment", appointmentId),
        (tx) => checkInPrescheduledAppointmentService(tx, {
          appointmentId,
          organizationId,
          photoUrl,
          equipment,
          idDocument,
          disclaimerAccepted: isDisclaimerAccepted,
          platformTermsAccepted: isPlatformTermsAccepted,
          platformTermsVersion,
          complianceDocuments: finalComplianceDocs,
          fileSizeBytes,
          idempotencyKey: requestIdentity.key,
          requestFingerprint: requestIdentity.fingerprint,
          user: req.user,
          gateId: req.body.gate_id || null,
        }),
      );
      if (!consumed) throw new ApiError(401, "Verification code is invalid or expired");
      appointment = consumed.value;
    } else {
      appointment = await sql.begin((tx) => checkInPrescheduledAppointmentService(tx, {
        appointmentId,
        organizationId,
        photoUrl,
        equipment,
        idDocument,
        disclaimerAccepted: isDisclaimerAccepted,
        platformTermsAccepted: isPlatformTermsAccepted,
        platformTermsVersion,
        complianceDocuments: finalComplianceDocs,
        fileSizeBytes,
        idempotencyKey: requestIdentity.key,
        requestFingerprint: requestIdentity.fingerprint,
        user: req.user,
        gateId: req.body.gate_id || null,
      }));
    }
  } catch (error) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    if (req.idDocumentFile?.path) await fs.unlink(req.idDocumentFile.path).catch(() => {});
    const compFiles = req.complianceFiles || (Array.isArray(req.files) ? req.files.filter((f) => f.fieldname.startsWith("compliance_file_") || f.fieldname === "compliance_files") : []);
    for (const f of compFiles) {
      if (f?.path) await fs.unlink(f.path).catch(() => {});
    }
    if (requestIdentity) {
      const replayId = await lookupCheckInIdempotencyService(organizationId, requestIdentity.key, requestIdentity.fingerprint).catch(() => null);
      if (replayId) {
        const [replayedAppointment] = await sql`
          SELECT * FROM "Appointments" a
          WHERE a.id = ${replayId} AND a.organization_id = ${organizationId}
            AND (
              ${req.user.role === "admin"}
              OR EXISTS (
                SELECT 1 FROM "BranchMemberships" bm
                WHERE bm.user_id = ${req.user.id}
                  AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
                  AND (${req.user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${req.user.branch_id ?? null}::uuid)
              )
            )
        `;
        if (replayedAppointment) return sendResponse(res, 200, { ...replayedAppointment, idempotent_replay: true }, "Check-in request already completed");
      }
    }
    throw error;
  }

  await auditService({
    ip: req.ip,
    action: "checkin",
    audit_record: {
      updated_by: { id: req.user.id, role: req.user.role },
      appointment_id: appointment.id,
      visitor_id: appointment.visitor_id,
      message: "Prescheduled appointment checked in",
    },
  }, organizationId);
  await notifyAppointmentStakeholders({
    appointmentId: appointment.id,
    organizationId,
    type: "visitor_arrived",
    title: "Visitor arrived",
    message: "A scheduled visitor has checked in and is waiting for their host.",
    excludeUserId: req.user.id,
  }).catch(() => {});
  await sendVisitorArrivalEmail({ appointmentId: appointment.id, organizationId }).catch(() => {});
  emitToOrganization(organizationId, "appointment_updated", { type: "prescheduled_checked_in" });
  sendResponse(res, 200, appointment, "Prescheduled visitor checked in");
});
