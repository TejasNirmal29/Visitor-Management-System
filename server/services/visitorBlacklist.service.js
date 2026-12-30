import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { emitToOrganization } from "../config/socket.js";

const requireAdmin = (user) => {
  if (!user?.organization_id || user.role !== "admin") throw new ApiError(403, "Organization admin access required");
};
const requireUuid = (value) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value ?? ""))) {
    throw new ApiError(400, "A valid reference is required");
  }
};

export const setVisitorBlacklist = async (user, visitorId, reason) => {
  requireAdmin(user);
  requireUuid(visitorId);
  const cleanReason = String(reason ?? "").trim();
  if (!cleanReason || cleanReason.length > 2000) throw new ApiError(400, "Enter a reason of 1 to 2000 characters");
  const result = await sql.begin(async (tx) => {
    const [visitor] = await tx`
      SELECT id FROM "Visitors" WHERE id = ${visitorId} AND organization_id = ${user.organization_id} FOR UPDATE
    `;
    if (!visitor) throw new ApiError(404, "Visitor not found");
    const [active] = await tx`
      SELECT visitor_id FROM "VisitorBlacklist"
      WHERE visitor_id = ${visitorId} AND organization_id = ${user.organization_id} AND revoked_at IS NULL
    `;
    if (active) throw new ApiError(409, "Visitor is already blacklisted");
    const [record] = await tx`
      INSERT INTO "VisitorBlacklist" (organization_id, visitor_id, reason, created_by, created_at, revoked_by, revoked_at)
      VALUES (${user.organization_id}, ${visitorId}, ${cleanReason}, ${user.id}, now(), NULL, NULL)
      ON CONFLICT (organization_id, visitor_id) DO UPDATE SET
        reason = EXCLUDED.reason, created_by = EXCLUDED.created_by, created_at = now(), revoked_by = NULL, revoked_at = NULL
      RETURNING *
    `;
    await tx`
      INSERT INTO "VisitorBlacklistEvents" (organization_id, visitor_id, action, reason, actor_id)
      VALUES (${user.organization_id}, ${visitorId}, 'blacklisted', ${cleanReason}, ${user.id})
    `;
    return record;
  });
  emitToOrganization(user.organization_id, "appointment_updated", { type: "visitor_blacklist_changed" });
  return result;
};

export const removeVisitorBlacklist = async (user, visitorId) => {
  requireAdmin(user);
  requireUuid(visitorId);
  const result = await sql.begin(async (tx) => {
    const [visitor] = await tx`
      SELECT id FROM "Visitors" WHERE id = ${visitorId} AND organization_id = ${user.organization_id} FOR UPDATE
    `;
    if (!visitor) throw new ApiError(404, "Visitor not found");
    const [record] = await tx`
      UPDATE "VisitorBlacklist" SET revoked_at = now(), revoked_by = ${user.id}
      WHERE organization_id = ${user.organization_id} AND visitor_id = ${visitorId} AND revoked_at IS NULL
      RETURNING *
    `;
    if (!record) throw new ApiError(409, "Visitor is not currently blacklisted");
    await tx`
      INSERT INTO "VisitorBlacklistEvents" (organization_id, visitor_id, action, reason, actor_id)
      VALUES (${user.organization_id}, ${visitorId}, 'unblacklisted', NULL, ${user.id})
    `;
    return record;
  });
  emitToOrganization(user.organization_id, "appointment_updated", { type: "visitor_blacklist_changed" });
  return result;
};

export const getBlacklistEvents = async (user, visitorId) => {
  requireAdmin(user);
  requireUuid(visitorId);
  const [visitor] = await sql`
    SELECT id FROM "Visitors" WHERE id = ${visitorId} AND organization_id = ${user.organization_id}
  `;
  if (!visitor) throw new ApiError(404, "Visitor not found");
  return sql`
    SELECT action, reason, actor_id, created_at FROM "VisitorBlacklistEvents"
    WHERE organization_id = ${user.organization_id} AND visitor_id = ${visitorId}
    ORDER BY created_at DESC, id DESC
  `;
};

const VALID_ENTRY_DECISIONS = new Set(["pending", "allowed", "denied"]);

export const setAppointmentEntryDecision = async (user, appointmentId, decision) => {
  requireAdmin(user);
  requireUuid(appointmentId);
  const cleanDecision = String(decision ?? "").trim().toLowerCase();
  if (!VALID_ENTRY_DECISIONS.has(cleanDecision)) {
    throw new ApiError(400, "Entry decision must be pending, allowed, or denied");
  }
  const [updated] = await sql`
    UPDATE "Appointments"
    SET entry_decision = ${cleanDecision},
        entry_decided_by = ${cleanDecision === "pending" ? null : user.id},
        entry_decided_at = ${cleanDecision === "pending" ? null : sql`now()`}
    WHERE id = ${appointmentId}
      AND organization_id = ${user.organization_id}
    RETURNING id, entry_decision, entry_decided_by, entry_decided_at
  `;
  if (!updated) throw new ApiError(404, "Appointment not found");
  emitToOrganization(user.organization_id, "appointment_updated", {
    type: "entry_decision_changed",
    appointment_id: appointmentId,
    entry_decision: cleanDecision,
  });
  return updated;
};

