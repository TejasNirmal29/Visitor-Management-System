import { authorize } from "./authoriseRoleMiddleware.js";

// Organization staff-management mutations intentionally remain unavailable to
// receptionist/user roles and platform-admin routes stay separately guarded.
export const organizationAdminOnly = authorize("admin");
