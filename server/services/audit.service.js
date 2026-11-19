import sql from "../db/database.js";
import { logSafeError } from "../utils/safeLogger.js";

const auditService = async (data, org_id = null) => {
  try {
    await sql`
        INSERT INTO "Audits"
        ("ip_address","audit_record", "action", "organization_id")
        VALUES(${data.ip}, ${data.audit_record}, ${data.action}, ${org_id})
    `;
  } catch (error) {
    logSafeError("audit_log_failed", error, { action: data?.action, organization_id: org_id });
  }
};

export {
  auditService,
};