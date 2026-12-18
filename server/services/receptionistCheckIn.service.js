import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";

const maskPhone = (value) => {
  const phone = String(value ?? "");
  if (phone.length <= 4) return "••••";
  return `${"•".repeat(Math.max(4, phone.length - 4))}${phone.slice(-4)}`;
};

const getAppointmentState = (appointment) => {
  if (appointment.check_out) return "checked_out";
  if (appointment.check_in) return "checked_in";
  if (appointment.is_rejected) return "rejected";
  if (appointment.is_approve) return "approved";
  return "pending";
};

export const lookupCheckInIdempotencyService = async (organizationId, key, fingerprint) => {
  await sql`
    DELETE FROM "VisitorCheckInIdempotency"
    WHERE organization_id = ${organizationId}
      AND idempotency_key = ${key}::uuid
      AND expires_at <= NOW()
  `;
  const [record] = await sql`
    SELECT request_fingerprint, appointment_id
    FROM "VisitorCheckInIdempotency"
    WHERE organization_id = ${organizationId}
      AND idempotency_key = ${key}::uuid
      AND expires_at > NOW()
  `;
  if (!record) return null;
  if (record.request_fingerprint !== fingerprint) throw new ApiError(409, "This check-in request key was already used for different details");
  return record.appointment_id;
};

export const reserveCheckInIdempotency = async (tx, { organizationId, key, fingerprint }) => {
  if (!key) return;
  await tx`
    DELETE FROM "VisitorCheckInIdempotency"
    WHERE organization_id = ${organizationId}
      AND idempotency_key = ${key}::uuid
      AND expires_at <= NOW()
  `;
  await tx`
    INSERT INTO "VisitorCheckInIdempotency" (organization_id, idempotency_key, request_fingerprint)
    VALUES (${organizationId}, ${key}::uuid, ${fingerprint})
    ON CONFLICT (organization_id, idempotency_key) DO NOTHING
  `;
  const [record] = await tx`
    SELECT request_fingerprint, appointment_id
    FROM "VisitorCheckInIdempotency"
    WHERE organization_id = ${organizationId} AND idempotency_key = ${key}::uuid
    FOR UPDATE
  `;
  if (record?.request_fingerprint !== fingerprint) {
    throw new ApiError(409, "This check-in request key was already used for different details");
  }
  if (record?.appointment_id) throw new ApiError(409, "This check-in request was already completed");
};

export const completeCheckInIdempotency = async (tx, { organizationId, key, fingerprint, appointmentId }) => {
  if (!key) return;
  await tx`
    UPDATE "VisitorCheckInIdempotency"
    SET appointment_id = ${appointmentId}, expires_at = NOW() + INTERVAL '24 hours'
    WHERE organization_id = ${organizationId}
      AND idempotency_key = ${key}::uuid
      AND request_fingerprint = ${fingerprint}
      AND appointment_id IS NULL
  `;
};

export const searchReceptionistVisitorsService = async ({ search, page, limit, user }) => {
  if (!user?.organization_id) throw new ApiError(403, "Organization access required");
  const term = String(search ?? "").trim();
  const digits = term.replace(/\D/g, "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(term);
  if (!uuid && (digits.length ? digits.length < 7 : term.length < 2)) {
    throw new ApiError(400, "Enter at least 2 name characters or 7 phone digits");
  }

  const currentPage = Number.isInteger(page) && page > 0 ? Math.min(page, 1000) : 1;
  const pageLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 20) : 10;
  const offset = (currentPage - 1) * pageLimit;
  const normalized = term.toLocaleLowerCase();
  const [countRow] = await sql`
    SELECT COUNT(*)::int AS total
    FROM "Visitors" v
    WHERE v.organization_id = ${user.organization_id}
      AND (
        ${user.role === "admin" || !user.id}
        OR EXISTS (
          SELECT 1 FROM "Appointments" va
          JOIN "BranchMemberships" bm
            ON bm.organization_id = va.organization_id AND bm.branch_id = va.branch_id
          WHERE va.organization_id = v.organization_id AND va.visitor_id = v.id
            AND bm.user_id = ${user.id}
            AND (${user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user.branch_id ?? null}::uuid)
        )
      )
      AND (
        (${uuid} AND v.id::text = ${term})
        OR (${!uuid && digits.length >= 7} AND strpos(regexp_replace(COALESCE(v.phone, ''), '[^0-9]', '', 'g'), ${digits}) > 0)
        OR (${!uuid && digits.length === 0} AND (
          strpos(lower(COALESCE(v.first_name, '')), ${normalized}) > 0
          OR strpos(lower(COALESCE(v.last_name, '')), ${normalized}) > 0
          OR strpos(lower(COALESCE(v.first_name, '') || ' ' || COALESCE(v.last_name, '')), ${normalized}) > 0
        ))
      )
  `;
  const rows = await sql`
    SELECT v.id AS visitor_id, v.first_name, v.last_name, v.phone, v.email, v.photo,
           (bl.visitor_id IS NOT NULL) AS is_blacklisted, bl.reason AS blacklist_reason,
           v.company, v.position, COALESCE(v.visitor_category, 'guest') AS visitor_category,
           v.id_document_type, v.id_document_name, v.id_document_number, v.id_document_url,
           recent.created_at AS last_visit_at,
           CASE
             WHEN recent.check_out IS NOT NULL THEN 'checked_out'
             WHEN recent.check_in IS NOT NULL THEN 'checked_in'
             WHEN recent.is_rejected IS TRUE THEN 'rejected'
             WHEN recent.is_approve IS TRUE THEN 'approved'
             WHEN recent.id IS NOT NULL THEN 'pending'
             ELSE 'no_visits'
           END AS last_appointment_status
    FROM "Visitors" v
    LEFT JOIN "VisitorBlacklist" bl ON bl.visitor_id = v.id AND bl.organization_id = v.organization_id AND bl.revoked_at IS NULL
    LEFT JOIN LATERAL (
      SELECT a.id, a.created_at, a.check_in, a.check_out, a.is_approve, a.is_rejected
      FROM "Appointments" a
      WHERE a.visitor_id = v.id AND a.organization_id = v.organization_id
        AND (
          ${user.role === "admin" || !user.id}
          OR EXISTS (
            SELECT 1 FROM "BranchMemberships" bm
            WHERE bm.user_id = ${user.id}
              AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
              AND (${user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user.branch_id ?? null}::uuid)
          )
        )
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 1
    ) recent ON true
    WHERE v.organization_id = ${user.organization_id}
      AND (
        ${user.role === "admin" || !user.id}
        OR EXISTS (
          SELECT 1 FROM "Appointments" va
          JOIN "BranchMemberships" bm
            ON bm.organization_id = va.organization_id AND bm.branch_id = va.branch_id
          WHERE va.organization_id = v.organization_id AND va.visitor_id = v.id
            AND bm.user_id = ${user.id}
            AND (${user.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user.branch_id ?? null}::uuid)
        )
      )
      AND (
        (${uuid} AND v.id::text = ${term})
        OR (${!uuid && digits.length >= 7} AND strpos(regexp_replace(COALESCE(v.phone, ''), '[^0-9]', '', 'g'), ${digits}) > 0)
        OR (${!uuid && digits.length === 0} AND (
          strpos(lower(COALESCE(v.first_name, '')), ${normalized}) > 0
          OR strpos(lower(COALESCE(v.last_name, '')), ${normalized}) > 0
          OR strpos(lower(COALESCE(v.first_name, '') || ' ' || COALESCE(v.last_name, '')), ${normalized}) > 0
        ))
      )
    ORDER BY lower(COALESCE(v.first_name, '') || ' ' || COALESCE(v.last_name, '')), v.id
    LIMIT ${pageLimit} OFFSET ${offset}
  `;
  const data = rows.map((row) => ({
    visitor_id: row.visitor_id,
    is_blacklisted: row.is_blacklisted,
    blacklist_reason: row.blacklist_reason,
    first_name: row.first_name,
    last_name: row.last_name,
    phone_masked: maskPhone(row.phone),
    company: row.company,
    position: row.position,
    photo: row.photo,
    id_document_type: row.id_document_type,
    id_document_name: row.id_document_name,
    id_document_number: row.id_document_number,
    id_document_url: row.id_document_url,
    last_visit_at: row.last_visit_at,
    last_appointment_status: row.last_appointment_status,
  }));
  const total = Number(countRow.total);
  return { data, pagination: { total, page: currentPage, limit: pageLimit, totalPages: Math.ceil(total / pageLimit) } };
};

export const getReceptionistVisitorService = async (visitorId, organizationId, user = null) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(visitorId ?? ""))) {
    throw new ApiError(400, "A valid visitor reference is required");
  }
  const [visitor] = await sql`
    SELECT id, lower(btrim(email)) AS email, first_name, last_name, phone, company, position, photo,
           EXISTS (SELECT 1 FROM "VisitorBlacklist" bl WHERE bl.organization_id = "Visitors".organization_id AND bl.visitor_id = "Visitors".id AND bl.revoked_at IS NULL) AS is_blacklisted,
           COALESCE(visitor_category, 'guest') AS visitor_category,
           id_document_type, id_document_name, id_document_number, id_document_url
    FROM "Visitors"
    WHERE id = ${visitorId} AND organization_id = ${organizationId}
      AND (
        ${!user || user.role === "admin" || !user.id}
        OR EXISTS (
          SELECT 1 FROM "Appointments" va
          JOIN "BranchMemberships" bm
            ON bm.organization_id = va.organization_id AND bm.branch_id = va.branch_id
          WHERE va.organization_id = "Visitors".organization_id AND va.visitor_id = "Visitors".id
            AND bm.user_id = ${user?.id ?? null}
            AND (${user?.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user?.branch_id ?? null}::uuid)
        )
      )
  `;
  if (!visitor) throw new ApiError(404, "Visitor not found");
  return visitor;
};

export const getReceptionistAppointmentService = async (reference, organizationId, { requireEligible = false, user = null } = {}) => {
  const value = String(reference ?? "").trim();
  if (!value || value.length > 255) throw new ApiError(400, "Appointment reference is required");
  const matches = await sql`
    SELECT a.id AS appointment_id, a.organization_id, a.visitor_id, a.date_time,
           (bl.visitor_id IS NOT NULL) AS is_blacklisted, bl.reason AS blacklist_reason,
           a.entry_decision, a.blacklisted_at_check_in,
           a.check_in, a.check_out, a.is_approve, a.is_rejected, a.is_preschedule,
           a.pass_id, COALESCE(a.visitor_img, v.photo) AS visitor_photo, a.is_laptop, a.make, a.model, a.serial_no,
           a.is_vehicle, a.vehicle_no, a.branch_id, a.gate_id,
           COALESCE(a.id_document_type, v.id_document_type) AS id_document_type,
           COALESCE(a.id_document_name, v.id_document_name) AS id_document_name,
           COALESCE(a.id_document_number, v.id_document_number) AS id_document_number,
           COALESCE(a.id_document_url, v.id_document_url) AS id_document_url,
           COALESCE(a.visitor_category, v.visitor_category, 'guest') AS visitor_category,
           v.first_name, v.last_name, v.phone, v.photo, v.company, v.position, v.email
    FROM "Appointments" a
    JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    LEFT JOIN "VisitorBlacklist" bl ON bl.visitor_id = v.id AND bl.organization_id = a.organization_id AND bl.revoked_at IS NULL
    JOIN "Branches" b ON b.id = a.branch_id AND b.organization_id = a.organization_id AND b.is_active IS TRUE
    WHERE a.organization_id = ${organizationId}
      AND a.is_preschedule IS TRUE
      AND (a.id::text = ${value} OR lower(btrim(COALESCE(a.pass_id, ''))) = lower(${value}))
      AND (
        ${!user || user.role === "admin"}
        OR EXISTS (
          SELECT 1 FROM "BranchMemberships" bm
          WHERE bm.user_id = ${user?.id ?? null}
            AND bm.organization_id = a.organization_id
            AND bm.branch_id = a.branch_id
            AND (${user?.branch_id ?? null}::uuid IS NULL OR bm.branch_id = ${user?.branch_id ?? null}::uuid)
        )
      )
    LIMIT 2
  `;
  if (matches.length > 1) {
    throw new ApiError(409, "Multiple appointments match this pass ID. Use the appointment reference instead.");
  }
  const appointment = matches[0];
  if (!appointment) throw new ApiError(404, "Prescheduled appointment not found");
  const status = getAppointmentState(appointment);
  const eligible = appointment.is_approve === true && appointment.is_rejected !== true && !appointment.check_in && !appointment.check_out;
  if (requireEligible && !eligible) {
    if (appointment.is_rejected) throw new ApiError(409, "Rejected appointments cannot be checked in");
    if (!appointment.is_approve) throw new ApiError(409, "Appointment approval is required before check-in");
    if (appointment.check_out) throw new ApiError(409, "This appointment has already been checked out");
    throw new ApiError(409, "This appointment has already been checked in");
  }
  const { phone, email, ...safeAppointment } = appointment;
  return {
    ...safeAppointment,
    visitor_first_name: appointment.first_name,
    visitor_last_name: appointment.last_name,
    visitor_phone: appointment.phone,
    visitor_phone_masked: maskPhone(appointment.phone),
    visitor_email: appointment.email,
    email: appointment.email,
    status,
    check_in_eligible: eligible,
  };
};

export const checkInPrescheduledAppointmentService = async (tx, {
  appointmentId,
  organizationId,
  photoUrl,
  equipment,
  idDocument = null,
  disclaimerAccepted = false,
  platformTermsAccepted = false,
  platformTermsVersion = null,
  complianceDocuments = null,
  fileSizeBytes,
  fileSizeMb,
  idempotencyKey,
  requestFingerprint,
  user,
  gateId = null,
}) => {
  await reserveCheckInIdempotency(tx, { organizationId, key: idempotencyKey, fingerprint: requestFingerprint });
  const [appointment] = await tx`
    SELECT a.id, a.branch_id, a.visitor_id FROM "Appointments" a
    JOIN "Branches" b ON b.id = a.branch_id AND b.organization_id = a.organization_id AND b.is_active IS TRUE
    WHERE a.id = ${appointmentId} AND a.organization_id = ${organizationId} AND a.is_preschedule IS TRUE
    FOR UPDATE
  `;
  if (!appointment) throw new ApiError(404, "Prescheduled appointment not found");
  if (user?.role !== "admin") {
    const [membership] = await tx`
      SELECT access_role FROM "BranchMemberships"
      WHERE user_id = ${user?.id ?? null} AND organization_id = ${organizationId} AND branch_id = ${appointment.branch_id}
        AND (${user?.branch_id ?? null}::uuid IS NULL OR branch_id = ${user?.branch_id ?? null}::uuid)
    `;
    if (!membership) throw new ApiError(403, "You do not have access to check in visitors at this branch.");
  }
  if (gateId) {
    const [gate] = await tx`
      SELECT id FROM "Gates"
      WHERE id = ${gateId} AND branch_id = ${appointment.branch_id} AND organization_id = ${organizationId} AND is_active IS TRUE
    `;
    if (!gate) throw new ApiError(400, "Select an active gate for this appointment's branch.");
  }
  const [updated] = await tx`
    UPDATE "Appointments"
    SET check_in = NOW(),
        blacklisted_at_check_in = EXISTS (
          SELECT 1 FROM "VisitorBlacklist" bl
          WHERE bl.organization_id = "Appointments".organization_id
            AND bl.visitor_id = "Appointments".visitor_id AND bl.revoked_at IS NULL
        ),
        gate_id = COALESCE(${gateId}, gate_id),
        visitor_img = ${photoUrl},
        is_laptop = ${Boolean(equipment?.is_laptop)},
        make = ${equipment?.make || null},
        model = ${equipment?.model || null},
        serial_no = ${equipment?.serial_no || null},
        is_vehicle = ${Boolean(equipment?.is_vehicle)},
        vehicle_no = ${equipment?.vehicle_no || null},
        id_document_type = COALESCE(${idDocument?.type || null}, id_document_type),
        id_document_name = COALESCE(${idDocument?.name || null}, id_document_name),
        id_document_number = COALESCE(${idDocument?.number || null}, id_document_number),
        id_document_url = COALESCE(${idDocument?.url || null}, id_document_url),
        disclaimer_accepted = COALESCE(${disclaimerAccepted !== undefined && disclaimerAccepted !== null ? Boolean(disclaimerAccepted) : null}, disclaimer_accepted),
        platform_terms_accepted = COALESCE(${platformTermsAccepted !== undefined && platformTermsAccepted !== null ? Boolean(platformTermsAccepted) : null}, platform_terms_accepted),
        platform_terms_accepted_at = CASE WHEN ${Boolean(platformTermsAccepted)} THEN NOW() ELSE platform_terms_accepted_at END,
        platform_terms_version = COALESCE(${platformTermsVersion ?? null}, platform_terms_version),
        compliance_documents = COALESCE(${complianceDocuments ? JSON.stringify(complianceDocuments) : null}::jsonb, compliance_documents)
    WHERE id = ${appointmentId}
      AND organization_id = ${organizationId}
      AND is_preschedule IS TRUE
      AND is_approve IS TRUE
      AND COALESCE(is_rejected, FALSE) IS FALSE
      AND check_in IS NULL
      AND check_out IS NULL
    RETURNING *
  `;
  if (!updated) {
    const [current] = await tx`
      SELECT id, is_approve, is_rejected, check_in, check_out
      FROM "Appointments"
      WHERE id = ${appointmentId} AND organization_id = ${organizationId} AND is_preschedule IS TRUE
    `;
    if (!current) throw new ApiError(404, "Prescheduled appointment not found");
    if (current.is_rejected) throw new ApiError(409, "Rejected appointments cannot be checked in");
    if (!current.is_approve) throw new ApiError(409, "Appointment approval is required before check-in");
    if (current.check_out) throw new ApiError(409, "This appointment has already been checked out");
    throw new ApiError(409, "This appointment has already been checked in");
  }
  if (updated.visitor_id) {
    const visitorUpdates = {};
    if (idDocument) {
      await tx`
        UPDATE "Visitors"
        SET
          id_document_type = COALESCE(${idDocument.type || null}, id_document_type),
          id_document_name = COALESCE(${idDocument.name || null}, id_document_name),
          id_document_number = COALESCE(${idDocument.number || null}, id_document_number),
          id_document_url = COALESCE(${idDocument.url || null}, id_document_url)
        WHERE id = ${updated.visitor_id} AND organization_id = ${organizationId}
      `;
    }
    if (complianceDocuments?.length) {
      await tx`
        UPDATE "Visitors"
        SET compliance_documents = ${JSON.stringify(complianceDocuments)}::jsonb
        WHERE id = ${updated.visitor_id} AND organization_id = ${organizationId}
      `;
    }
  }
  const bytes = Math.round(Number(fileSizeBytes ?? (fileSizeMb ? fileSizeMb * 1024 * 1024 : 0))) || 0;
  if (bytes > 0) {
    const [organization] = await tx`
      UPDATE "Organizations"
      SET storage_used = COALESCE(storage_used, 0) + ${bytes}::bigint
      WHERE id = ${organizationId}
        AND (
          (SELECT p.storage_gb FROM "Plans" p WHERE p.id = "Organizations".plan_id) IS NULL
          OR (COALESCE(storage_used, 0) + ${bytes}::bigint) <= (
            SELECT (p.storage_gb::numeric * 1073741824)::bigint FROM "Plans" p WHERE p.id = "Organizations".plan_id
          )
        )
      RETURNING id
    `;
    if (!organization) throw new ApiError(400, "Storage limit exceeded");
  }
  await completeCheckInIdempotency(tx, {
    organizationId,
    key: idempotencyKey,
    fingerprint: requestFingerprint,
    appointmentId: updated.id,
  });
  return updated;
};
