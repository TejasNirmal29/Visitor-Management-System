import sql from "../db/database.js";
import { logSafeError } from "../utils/safeLogger.js";

const auditService = async (data, org_id = null) => {
  try {
    const organizationId = org_id || data?.organization_id || null;
    const ip = data?.ip || data?.ip_address || data?.req?.ip || null;
    const auditRecord = data?.audit_record || (data?.details ? { ...data.details } : null);
    await sql`
        INSERT INTO "Audits"
        ("ip_address","audit_record", "action", "organization_id")
        VALUES(${ip}, ${auditRecord}, ${data?.action}, ${organizationId})
    `;
  } catch (error) {
    logSafeError("audit_log_failed", error, { action: data?.action, organization_id: org_id || data?.organization_id });
  }
};

export {
  auditService,
};