import { createHash, randomBytes } from "node:crypto";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";

const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export const issueAppointmentApprovalToken = async (appointmentId, organizationId, decision, db = sql) => {
  const token = randomBytes(32).toString("base64url");
  await db`
    INSERT INTO "AppointmentApprovalTokens"
      (token_hash, appointment_id, organization_id, decision, expires_at)
    VALUES
      (${hashToken(token)}, ${appointmentId}, ${organizationId}, ${decision}, now() + interval '48 hours')
  `;
  return token;
};

export const isAppointmentApprovalTokenValid = async (appointmentId, token, decision) => {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const [row] = await sql`
    SELECT 1
    FROM "AppointmentApprovalTokens"
    WHERE token_hash = ${hashToken(token)}
      AND appointment_id = ${appointmentId}
      AND decision = ${decision}
      AND used_at IS NULL
      AND expires_at > now()
  `;
  return Boolean(row);
};

export const consumeAppointmentApproval = async ({ appointmentId, token, decision }) => {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new ApiError(403, "This approval link is invalid or expired");
  }

  return sql.begin(async (tx) => {
    const [approval] = await tx`
      UPDATE "AppointmentApprovalTokens"
      SET used_at = now()
      WHERE token_hash = ${hashToken(token)}
        AND appointment_id = ${appointmentId}
        AND decision = ${decision}
        AND used_at IS NULL
        AND expires_at > now()
      RETURNING organization_id
    `;
    if (!approval) throw new ApiError(403, "This approval link is invalid, expired, or already used");

    const [appointment] = await tx`
      UPDATE "Appointments"
      SET is_approve = ${decision},
          is_rejected = ${!decision},
          pass_id = CASE
            WHEN ${decision} THEN COALESCE(NULLIF(BTRIM(pass_id), ''), 'VIS-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', '') FROM 1 FOR 16)))
            ELSE pass_id
          END
      WHERE id = ${appointmentId}
        AND organization_id = ${approval.organization_id}
        AND COALESCE(is_approve, false) = false
        AND COALESCE(is_rejected, false) = false
        AND check_out IS NULL
      RETURNING *
    `;

    if (!appointment) {
      const [existing] = await tx`
        SELECT id, organization_id, is_approve, is_rejected
        FROM "Appointments"
        WHERE id = ${appointmentId} AND organization_id = ${approval.organization_id}
      `;
      if (existing && (existing.is_approve || existing.is_rejected)) {
        return { already_decided: true, org: { id: existing.organization_id } };
      }
      throw new ApiError(404, "Appointment not found");
    }

    const [employee] = await tx`
      SELECT u.first_name AS employee_first_name,
             u.last_name AS employee_last_name,
             u.email AS employee_email,
             u.phone AS employee_phone
      FROM "Employee" e
      LEFT JOIN "Users" u ON u.id = e.user_id AND u.organization_id = ${approval.organization_id}
      WHERE e.id = ${appointment.employee_id}
        AND e.organization_id = ${approval.organization_id}
    `;
    const [visitor] = await tx`
      SELECT CONCAT(COALESCE(v.first_name, u.first_name), ' ', COALESCE(v.last_name, u.last_name)) AS full_name,
             COALESCE(v.email, u.email) AS email,
             COALESCE(v.phone, u.phone::text) AS phone,
             v.company, v.position
      FROM "Visitors" v
      LEFT JOIN "Users" u ON u.id = v.user_id AND u.organization_id = ${approval.organization_id}
      WHERE v.id = ${appointment.visitor_id}
        AND v.organization_id = ${approval.organization_id}
    `;
    if (!visitor) throw new ApiError(404, "Visitor not found");

    return {
      amp: { ...appointment, ...employee },
      visitor,
      org: { id: approval.organization_id },
    };
  });
};
