import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { auditService } from "./audit.service.js";
import { sendVisitorCheckoutEmails, sendAppointmentCancellationEmail } from "./visitorLifecycleEmail.service.js";

const branchAppointmentAccess = (user) => sql`(
  ${user.role === "admin"}
  OR (
    (${user.branch_id ?? null}::uuid IS NULL OR a.branch_id = ${user.branch_id ?? null}::uuid)
    AND EXISTS (
      SELECT 1 FROM "BranchMemberships" bm
      WHERE bm.user_id = ${user.id} AND bm.organization_id = a.organization_id AND bm.branch_id = a.branch_id
    )
  )
)`;

const setPassIdService = async (appointment_id, data, user) => {
  const pass_id = typeof data?.pass_id === "string" ? data.pass_id.trim() : "";
  if (!pass_id) throw new ApiError(400, "Visit pass ID is required");
  if (pass_id.length > 255) throw new ApiError(400, "Visit pass ID must be 255 characters or fewer");
  if (!user?.organization_id) throw new ApiError(403, "Organization access required");
  const access = branchAppointmentAccess(user);
  const [amp] = await sql`
        UPDATE "Appointments" a
        SET "pass_id" = ${pass_id}
        WHERE id = ${appointment_id}
          AND organization_id = ${user.organization_id}
          AND ${access}
          AND is_approve IS TRUE
          AND COALESCE(is_rejected, FALSE) IS FALSE
          AND check_out IS NULL
          AND NULLIF(BTRIM(pass_id), '') IS NULL
        RETURNING *
    `;

  if (amp) return amp;

  // The conditional UPDATE is atomic: concurrent assignments cannot replace
  // the first saved pass ID. Distinguish stale clients from missing/foreign rows.
  const [current] = await sql`
    SELECT a.id, a.pass_id, a.is_approve, a.is_rejected, a.check_out, a.entry_decision,
      EXISTS (SELECT 1 FROM "VisitorBlacklist" bl WHERE bl.organization_id = a.organization_id AND bl.visitor_id = a.visitor_id AND bl.revoked_at IS NULL) AS is_blacklisted
    FROM "Appointments" a
    WHERE a.id = ${appointment_id}
      AND a.organization_id = ${user.organization_id}
      AND ${access}
  `;
  if (!current) throw new ApiError(404, "Appointment not found");
  if (current.is_rejected) throw new ApiError(409, "Rejected appointments cannot be issued visit passes.");
  if (!current.is_approve) throw new ApiError(409, "Approve the appointment before issuing a visit pass.");
  if (current.check_out) throw new ApiError(409, "Checked-out appointments cannot be issued visit passes.");
  if (typeof current.pass_id === "string" && current.pass_id.trim()) {
    throw new ApiError(409, "This appointment already has a pass ID. Refresh the appointment list.");
  }
  throw new ApiError(409, "The visit pass ID could not be assigned. Refresh the appointment list and try again.");
};

const checkOutService = async (appointment_id, user, ip) => {
  if (!user?.organization_id) throw new ApiError(403, "Organization access required");
  const access = branchAppointmentAccess(user);
  const date_time = new Date();

  const [amp] = await sql`
        UPDATE "Appointments" a
        SET "check_out" = ${date_time}
        WHERE id = ${appointment_id}
          AND organization_id = ${user.organization_id}
          AND ${access}
          AND check_in IS NOT NULL
          AND check_out IS NULL
          AND is_approve IS TRUE
          AND NULLIF(BTRIM(pass_id), '') IS NOT NULL
        RETURNING *
    `;

  if (!amp) {
    const [current] = await sql`
      SELECT a.id, a.is_approve, a.pass_id, a.check_in, a.check_out
      FROM "Appointments" a
      WHERE a.id = ${appointment_id}
        AND a.organization_id = ${user.organization_id}
        AND ${access}
    `;
    if (!current) throw new ApiError(404, "Appointment not found");
    const failureMessage = current.check_out
      ? "This visitor has already been checked out."
      : !current.pass_id?.trim()
        ? "Assign a visit pass ID before checkout."
        : !current.is_approve
          ? "Only approved appointments can be checked out."
          : !current.check_in
            ? "This visitor has not checked in yet. Visitors must check in before checking out."
            : "Could not check out this visitor. Refresh the appointment list and try again.";

    const audit_data = {
      ip: ip,
      action: "checkout_failed",
      audit_record: {
        updated_by: {
          ...user,
        },
        appointment_id,
        message: failureMessage,
      },
    };

    await auditService(audit_data, user.organization_id);
    throw new ApiError(409, failureMessage);
  }

  void sendVisitorCheckoutEmails({
    appointmentId: amp.id,
    organizationId: user.organization_id,
  }).catch(() => {});

  return amp;
};

const chekIsApproveService = async (is_approve, appointment_id, user, ip) => {
  if (!user?.organization_id) throw new ApiError(403, "Organization access required");
  const access = branchAppointmentAccess(user);
  const [amp] = await sql`
    WITH updated AS (
      UPDATE "Appointments" AS a
      SET 
        "is_approve" = ${is_approve},
        "is_rejected" = ${!is_approve},
        "pass_id" = CASE
          WHEN ${is_approve} THEN COALESCE(NULLIF(BTRIM("pass_id"), ''), 'VIS-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', '') FROM 1 FOR 16)))
          ELSE "pass_id"
        END
      WHERE "id" = ${appointment_id}
      AND organization_id = ${user.organization_id}
      AND ${access}
      AND COALESCE("is_approve", FALSE) = FALSE
      AND COALESCE("is_rejected", FALSE) = FALSE
      AND "check_out" IS NULL
      RETURNING *
    )

    SELECT 
      updated.*,

      u."first_name" AS employee_first_name,
      u."last_name" AS employee_last_name,
      u."email" AS employee_email,
      u."phone" AS employee_phone

    FROM updated
      LEFT JOIN "Employee" e 
        ON e."id" = updated."employee_id"

      LEFT JOIN "Users" u 
        ON u."id" = e."user_id" AND u.organization_id = ${user.organization_id}
  `;



  if (!amp) {
    const audit_data = {
      ip: ip,
      action: "checkin_approval_failed",
      audit_record: {
        updated_by: {
          ...user,
        },
        approval_status: is_approve,
        appointment_id: appointment_id,
        message: "Appointment not found",
      },
    };

    await auditService(audit_data,user.organization_id);
    throw new ApiError(404, "Appointment not found");
  }

  const [visitor] = await sql`
        SELECT
            CONCAT(COALESCE(v.first_name, u.first_name), ' ', COALESCE(v.last_name, u.last_name)) AS full_name,
            COALESCE(v.email, u.email) AS email,
            COALESCE(v.phone, u.phone::text) AS phone,
            v.company,
            v.position
        FROM "Visitors" v
        LEFT JOIN "Users" u ON v.user_id = u.id AND u.organization_id = ${user.organization_id}
        WHERE v.id = ${amp.visitor_id}
          AND v.organization_id = ${user.organization_id}
    `;

  if (!visitor) {
    const audit_data = {
      ip: ip,
      action: "checkin_approval_failed",
      audit_record: {
        updated_by: {
          ...user,
        },
        approval_status: is_approve,
        ...amp,
        message: "Visitor not found",
      },
    };

    await auditService(audit_data, user.organization_id);
    throw new ApiError(404, "Visitor not found");
  }

  return { amp, visitor };
};

const cancelAppointmentService = async (appointment_id, user, reason = "") => {
  if (!user?.organization_id) throw new ApiError(403, "Organization access required");
  const access = branchAppointmentAccess(user);

  const [amp] = await sql`
    UPDATE "Appointments" AS a
    SET 
      "is_approve" = FALSE,
      "is_rejected" = TRUE
    WHERE "id" = ${appointment_id}
      AND organization_id = ${user.organization_id}
      AND ${access}
      AND check_in IS NULL
      AND check_out IS NULL
      AND is_rejected IS FALSE
    RETURNING *
  `;

  if (!amp) {
    const [current] = await sql`
      SELECT id, is_approve, is_rejected, check_in, check_out
      FROM "Appointments" a
      WHERE a.id = ${appointment_id} AND a.organization_id = ${user.organization_id}
    `;
    if (!current) throw new ApiError(404, "Appointment not found");
    if (current.check_in) throw new ApiError(409, "Cannot cancel an appointment after the visitor has checked in.");
    if (current.check_out) throw new ApiError(409, "Cannot cancel a completed visit.");
    if (current.is_rejected) throw new ApiError(409, "This appointment has already been cancelled or rejected.");
    throw new ApiError(400, "Could not cancel this appointment.");
  }

  void sendAppointmentCancellationEmail({
    appointmentId: amp.id,
    organizationId: user.organization_id,
    cancellationReason: reason,
    cancelledByName: `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.email,
  }).catch(() => {});

  return amp;
};

export { setPassIdService, checkOutService, chekIsApproveService, cancelAppointmentService };
