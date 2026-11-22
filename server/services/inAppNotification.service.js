import sql from "../db/database.js";
import { enqueueSubscriptionEmail } from "./subscriptionEmail.service.js";

const emitCreated = async (userId, notification) => {
  try {
    const { emitToUser } = await import("../config/socket.js");
    emitToUser(userId, "notification_created", notification);
  } catch {
    // The row is persisted; connected clients will receive it on their next fetch.
  }
};

export const createUserNotification = async ({
  userId,
  organizationId = null,
  branchId = null,
  type = "general",
  title,
  message,
  link = null,
}) => {
  if (!userId || !title || !message) return null;
  const [notification] = await sql`
    INSERT INTO "Notifications"
      (user_id, organization_id, branch_id, type, title, message, link)
    SELECT recipient.id, ${organizationId}, ${branchId}, ${type}, ${title}, ${message}, ${link}
    FROM "Users" recipient
    WHERE recipient.id = ${userId}
      AND recipient.is_active IS TRUE
      AND recipient.role IN ('super_admin', 'admin', 'user', 'receptionist')
      AND (${organizationId}::uuid IS NULL OR recipient.organization_id = ${organizationId}::uuid)
    RETURNING id, user_id, organization_id, branch_id, type, title, message, link, read_at, created_at
  `;
  if (notification) await emitCreated(userId, notification);
  return notification;
};

export const getOrganizationAdminIds = async (organizationId) => {
  if (!organizationId) return [];
  const users = await sql`
    SELECT id FROM "Users"
    WHERE organization_id = ${organizationId} AND role = 'admin' AND is_active IS TRUE
  `;
  return users.map(({ id }) => id);
};

export const notifyOrganizationAdmins = async ({
  organizationId,
  title,
  message,
  type = "organization_update",
  link = "/org/settings",
  excludeUserId = null,
}) => {
  const adminIds = await getOrganizationAdminIds(organizationId);
  return Promise.all(adminIds.filter((userId) => userId !== excludeUserId).map((userId) => createUserNotification({
    userId, organizationId, type, title, message, link,
  })));
};

const setOrganizationAlertActive = async ({ organizationId, alertKey, active, notification }) => {
  const [state] = await sql`
    SELECT is_active FROM "OrganizationAlertStates"
    WHERE organization_id = ${organizationId} AND alert_key = ${alertKey}
  `;

  if (!active) {
    if (state?.is_active) {
      await sql`
        UPDATE "OrganizationAlertStates"
        SET is_active = false, updated_at = now()
        WHERE organization_id = ${organizationId} AND alert_key = ${alertKey}
      `;
    }
    return;
  }
  if (state?.is_active) return;

  const created = await notifyOrganizationAdmins({
    organizationId,
    ...notification,
  });
  const platformCreated = await notifyPlatformSuperAdmins({
    ...notification,
    message: notification.message,
    link: "/admin/organizations",
  });
  if (![...created, ...platformCreated].some(Boolean)) return;

  await sql`
    INSERT INTO "OrganizationAlertStates" (organization_id, alert_key, is_active, updated_at)
    VALUES (${organizationId}, ${alertKey}, true, now())
    ON CONFLICT (organization_id, alert_key) DO UPDATE
    SET is_active = true, updated_at = now()
  `;
};

export const notifyOrganizationPlanAlerts = async () => {
  const organizations = await sql`
    SELECT o.id, o.name, o.plan_id, o.subscription_ends_on::text AS subscription_ends_on,
           (o.subscription_ends_on - CURRENT_DATE)::int AS subscription_days_remaining,
           p.name AS plan_name, p.trial_days, p.no_of_users, p.no_of_admins,
           (
             (
               o.subscription_ends_on IS NOT NULL
               AND o.subscription_ends_on >= CURRENT_DATE
               AND NOT EXISTS (
                 SELECT 1 FROM "OrganizationSubscriptions" os
                 WHERE os.organization_id = o.id
                   AND os.status = 'active'
               )
             )
             OR EXISTS (
               SELECT 1 FROM "OrganizationSubscriptions" os
               WHERE os.organization_id = o.id
                 AND os.status IN ('authenticated', 'active')
                 AND os.start_at > now()
                 AND p.trial_days > 0
             )
           ) AS is_trialing,
           EXISTS (
             SELECT 1 FROM "OrganizationSubscriptions" os
             WHERE os.organization_id = o.id AND os.cancel_at_cycle_end IS TRUE
           ) AS is_scheduled_to_end,
           p.no_of_branches, p.no_of_visitors, p.storage_gb,
           o.storage_used,
           (SELECT COUNT(*)::int FROM "Users" u
            WHERE u.organization_id = o.id AND u.is_active IS TRUE
              AND u.role IN ('user', 'employee', 'receptionist')
              AND NOT EXISTS (
                SELECT 1 FROM "BranchMemberships" bm
                WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
              )) AS users_used,
           (SELECT COUNT(*)::int FROM "Users" u
            WHERE u.organization_id = o.id AND u.is_active IS TRUE
              AND (u.role = 'admin' OR EXISTS (
                SELECT 1 FROM "BranchMemberships" bm
                WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
              ))) AS admins_used,
           (SELECT COUNT(*)::int FROM "Branches" b
            WHERE b.organization_id = o.id AND b.is_active IS TRUE) AS branches_used,
           (SELECT COUNT(*)::int FROM "Visitors" v
            WHERE v.organization_id = o.id
              AND v.created_at >= COALESCE(
                (SELECT GREATEST(date_trunc('month', CURRENT_DATE), os.current_start)
                 FROM "OrganizationSubscriptions" os
                 WHERE os.organization_id = o.id AND os.status = 'active'
                 ORDER BY os.created_at DESC LIMIT 1),
                date_trunc('month', CURRENT_DATE)
              )) AS visitors_used
    FROM "Organizations" o
    JOIN "Plans" p ON p.id = o.plan_id
    WHERE o.is_active IS TRUE AND p.is_active IS TRUE
  `;

  const metrics = [
    { key: "users", label: "staff accounts", used: "users_used", limit: "no_of_users" },
    { key: "admins", label: "admin accounts", used: "admins_used", limit: "no_of_admins" },
    { key: "branches", label: "branches", used: "branches_used", limit: "no_of_branches" },
    { key: "visitors", label: "visitors this calendar month", used: "visitors_used", limit: "no_of_visitors" },
    { key: "storage", label: "storage", used: "storage_used", limit: "storage_gb", storage: true },
  ];

  for (const organization of organizations) {
    for (const metric of metrics) {
      const limit = Number(organization[metric.limit]);
      const used = Number(organization[metric.used] ?? 0);
      if (!Number.isFinite(limit) || limit <= 0) {
        for (const threshold of [80, 100]) {
          await setOrganizationAlertActive({
            organizationId: organization.id,
            alertKey: `usage:${organization.plan_id}:${metric.key}:${threshold}`,
            active: false,
          });
        }
        continue;
      }
      const usedForLimit = metric.storage ? used / (1024 * 1024 * 1024) : used;
      const percentage = Math.floor((usedForLimit / limit) * 100);

      for (const threshold of [80, 100]) {
        const active = percentage >= threshold;
        const usedText = metric.storage
          ? `${usedForLimit.toFixed(2)} GB`
          : String(used);
        const title = threshold >= 100 ? "Plan limit reached" : "Plan usage nearing limit";
        await setOrganizationAlertActive({
          organizationId: organization.id,
          alertKey: `usage:${organization.plan_id}:${metric.key}:${threshold}`,
          active,
          notification: {
            title,
            message: `${organization.name} is using ${usedText} of ${limit}${metric.storage ? " GB" : ""} ${metric.label} (${percentage}%). Review the subscription before the limit blocks more usage.`,
            type: "usage_limit",
            link: "/org/subscription",
          },
        });
      }
    }

    if (organization.subscription_ends_on) {
      const daysRemaining = Number(organization.subscription_days_remaining);
      const reminderStage = daysRemaining < 0
        ? "expired"
        : daysRemaining <= 1
          ? "1_day"
          : daysRemaining <= 3
            ? "3_day"
            : daysRemaining <= 7
              ? "7_day"
              : daysRemaining <= 30
                ? "30_day"
                : null;
      if (reminderStage) {
        const date = new Intl.DateTimeFormat("en-IN", {
          dateStyle: "medium",
          timeZone: "UTC",
        }).format(new Date(`${organization.subscription_ends_on}T00:00:00Z`));
        const title = reminderStage === "expired" ? "Subscription end date passed" : "Subscription ending soon";
        const timing = daysRemaining < 0
          ? `ended on ${date}`
          : daysRemaining === 0
            ? `ends today (${date})`
            : `ends in ${daysRemaining} days (${date})`;
        await setOrganizationAlertActive({
          organizationId: organization.id,
          alertKey: `subscription:${organization.subscription_ends_on}:${reminderStage}`,
          active: true,
          notification: {
            title,
            message: `${organization.name}'s ${organization.plan_name || "current"} plan ${timing}. Activate your subscription in Settings > Billing to avoid interruption.`,
            type: "subscription_expiry",
            link: "/org/settings?section=billing",
          },
        });

        if ((organization.is_trialing || organization.is_scheduled_to_end) && ["7_day", "3_day", "1_day"].includes(reminderStage)) {
          await enqueueSubscriptionEmail({
            dedupeKey: `subscription-reminder:${organization.id}:${organization.subscription_ends_on}:${reminderStage}`,
            organizationId: organization.id,
            emailType: organization.is_trialing ? "trial_ending" : "subscription_ending",
            metadata: {
              daysRemaining: reminderStage === "1_day" ? daysRemaining : reminderStage === "3_day" ? 3 : 7,
              trialEndDate: date,
              planName: organization.plan_name,
            },
          });
        }
      }
    }
  }
};

export const getBranchManagerIds = async (organizationId, branchId) => {
  if (!organizationId || !branchId) return [];
  const users = await sql`
    SELECT DISTINCT u.id
    FROM "BranchMemberships" bm
    JOIN "Users" u ON u.id = bm.user_id AND u.organization_id = bm.organization_id
    JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
    WHERE bm.organization_id = ${organizationId}
      AND bm.branch_id = ${branchId}
      AND bm.access_role = 'branch_admin'
      AND u.is_active IS TRUE AND b.is_active IS TRUE
  `;
  return users.map(({ id }) => id);
};

export const notifyBranchAdministrators = async ({
  organizationId,
  branchId,
  includeTeamMembers = false,
  gateId = null,
  title,
  message,
  type = "branch_update",
  excludeUserId = null,
}) => {
  if (!organizationId || !branchId) return [];
  const [branch] = await sql`
    SELECT name FROM "Branches" WHERE id = ${branchId} AND organization_id = ${organizationId}
  `;
  const recipients = new Map();
  const admins = await sql`
    SELECT id, role FROM "Users"
    WHERE organization_id = ${organizationId} AND role = 'admin' AND is_active IS TRUE
  `;
  admins.forEach((user) => recipients.set(user.id, user));
  const managers = await sql`
    SELECT DISTINCT u.id, u.role
    FROM "BranchMemberships" bm
    JOIN "Users" u ON u.id = bm.user_id AND u.organization_id = bm.organization_id
    JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
    WHERE bm.organization_id = ${organizationId} AND bm.branch_id = ${branchId}
      AND bm.access_role = 'branch_admin' AND u.is_active IS TRUE
  `;
  managers.forEach((user) => recipients.set(user.id, user));
  if (includeTeamMembers) {
    const members = await sql`
      SELECT DISTINCT u.id, u.role
      FROM "BranchMemberships" bm
      JOIN "Users" u ON u.id = bm.user_id AND u.organization_id = bm.organization_id
      WHERE bm.organization_id = ${organizationId} AND bm.branch_id = ${branchId}
        AND u.is_active IS TRUE
    `;
    members.forEach((user) => recipients.set(user.id, user));
  }
  if (gateId) {
    const gateMembers = await sql`
      SELECT DISTINCT u.id, u.role
      FROM "GateAssignments" ga
      JOIN "Users" u ON u.id = ga.user_id AND u.organization_id = ga.organization_id
      WHERE ga.organization_id = ${organizationId} AND ga.branch_id = ${branchId}
        AND ga.gate_id = ${gateId} AND u.is_active IS TRUE
    `;
    gateMembers.forEach((user) => recipients.set(user.id, user));
  }
  return Promise.all([...recipients.values()].filter((user) => user.id !== excludeUserId).map((user) => createUserNotification({
    userId: user.id,
    organizationId,
    branchId,
    type,
    title,
    message: `${branch?.name ? `${branch.name}: ` : ""}${message}`,
    link: user.role === "admin" ? "/org/settings" : "/user/settings",
  })));
};

export const notifyPlatformSuperAdmins = async ({
  title,
  message,
  type = "platform_update",
  link = "/admin/organizations",
  excludeUserId = null,
}) => {
  const admins = await sql`
    SELECT id FROM "Users"
    WHERE role = 'super_admin' AND is_active IS TRUE
      AND (${excludeUserId}::uuid IS NULL OR id <> ${excludeUserId}::uuid)
  `;
  return Promise.all(admins.map(({ id }) => createUserNotification({
    userId: id, type, title, message, link,
  })));
};

const appointmentPathForRole = (role, appointmentId) =>
  role === "admin" ? `/org/visitors/${appointmentId}` : `/user/visitors/${appointmentId}`;

export const notifyAppointmentStakeholders = async ({
  appointmentId,
  organizationId,
  type,
  title,
  message,
  includeOrganizationAdmins = true,
  includeBranchManager = true,
  includeHost = true,
  excludeUserId = null,
  excludeEmail = null,
}) => {
  if (!appointmentId || !organizationId) return [];
  const [appointment] = await sql`
    SELECT a.id, a.branch_id, a.gate_id, a.date_time, b.name AS branch_name, g.name AS gate_name,
           CONCAT(COALESCE(v.first_name, vu.first_name, ''), ' ', COALESCE(v.last_name, vu.last_name, '')) AS visitor_name,
           host.id AS host_user_id, host.role AS host_role
    FROM "Appointments" a
    LEFT JOIN "Branches" b ON b.id = a.branch_id AND b.organization_id = a.organization_id
    LEFT JOIN "Gates" g ON g.id = a.gate_id AND g.branch_id = a.branch_id AND g.organization_id = a.organization_id
    LEFT JOIN "Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    LEFT JOIN "Users" vu ON vu.id = v.user_id AND vu.organization_id = a.organization_id
    LEFT JOIN "Employee" e ON e.id = a.employee_id
    LEFT JOIN "Users" host ON host.id = e.user_id AND host.organization_id = a.organization_id
    WHERE a.id = ${appointmentId} AND a.organization_id = ${organizationId}
  `;
  if (!appointment) return [];

  const recipients = new Map();
  const addRecipient = (user) => {
    if (!user?.id || user.id === excludeUserId || user.role === "employee") return;
    recipients.set(user.id, user);
  };

  if (includeHost && appointment.host_user_id) {
    const [host] = await sql`
      SELECT id, role, email FROM "Users"
      WHERE id = ${appointment.host_user_id} AND is_active IS TRUE
        AND (${excludeEmail}::text IS NULL OR LOWER(email) <> LOWER(${excludeEmail}::text))
    `;
    addRecipient(host);
  }
  if (includeOrganizationAdmins) {
    const admins = await sql`
      SELECT id, role FROM "Users"
      WHERE organization_id = ${organizationId} AND role = 'admin' AND is_active IS TRUE
        AND (${excludeEmail}::text IS NULL OR LOWER(email) <> LOWER(${excludeEmail}::text))
    `;
    admins.forEach(addRecipient);
  }
  if (includeBranchManager && appointment.branch_id) {
    const managers = await sql`
      SELECT DISTINCT u.id, u.role
      FROM "BranchMemberships" bm
      JOIN "Users" u ON u.id = bm.user_id AND u.organization_id = bm.organization_id
      JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id
      WHERE bm.organization_id = ${organizationId} AND bm.branch_id = ${appointment.branch_id}
        AND bm.access_role = 'branch_admin' AND u.is_active IS TRUE AND b.is_active IS TRUE
        AND (${excludeEmail}::text IS NULL OR LOWER(u.email) <> LOWER(${excludeEmail}::text))
    `;
    managers.forEach(addRecipient);
  }
  if (appointment.gate_id && appointment.branch_id) {
    const gateUsers = await sql`
      SELECT DISTINCT u.id, u.role
      FROM "GateAssignments" ga
      JOIN "BranchMemberships" bm
        ON bm.user_id = ga.user_id AND bm.organization_id = ga.organization_id AND bm.branch_id = ga.branch_id
      JOIN "Users" u ON u.id = ga.user_id AND u.organization_id = ga.organization_id
      JOIN "Gates" g ON g.id = ga.gate_id AND g.branch_id = ga.branch_id AND g.organization_id = ga.organization_id
      JOIN "Branches" b ON b.id = ga.branch_id AND b.organization_id = ga.organization_id
      WHERE ga.organization_id = ${organizationId}
        AND ga.branch_id = ${appointment.branch_id}
        AND ga.gate_id = ${appointment.gate_id}
        AND bm.access_role = 'staff'
        AND u.is_active IS TRUE AND b.is_active IS TRUE AND g.is_active IS TRUE
        AND (${excludeEmail}::text IS NULL OR LOWER(u.email) <> LOWER(${excludeEmail}::text))
    `;
    gateUsers.forEach(addRecipient);
  }

  const locationText = [appointment.branch_name, appointment.gate_name].filter(Boolean).join(" · ");
  const locationSuffix = locationText ? ` at ${locationText}` : "";
  const scheduledTime = appointment.date_time
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(appointment.date_time))
    : null;
  const body = message
    ? `${message}${locationSuffix ? ` (${locationText})` : ""}`
    : `${appointment.visitor_name?.trim() || "A visitor"}${locationSuffix}${scheduledTime ? ` is scheduled for ${scheduledTime}` : ""}.`;
  return Promise.all([...recipients.values()].map((user) => createUserNotification({
    userId: user.id,
    organizationId,
    branchId: appointment.branch_id,
    type,
    title,
    message: body,
    link: appointmentPathForRole(user.role, appointment.id),
  })));
};

export const notifyAppointmentsScheduled = async ({ appointments, organizationId, excludeUserId = null }) => {
  const rows = Array.isArray(appointments) ? appointments : appointments ? [appointments] : [];
  return Promise.all(rows.filter((appointment) => appointment?.id).map((appointment) =>
    notifyAppointmentStakeholders({
      appointmentId: appointment.id,
      organizationId,
      type: "appointment_scheduled",
      title: "Visitor meeting scheduled",
      message: null,
      includeOrganizationAdmins: true,
      includeBranchManager: true,
      includeHost: true,
      excludeUserId,
    }),
  ));
};

export const notifyApprovalRecipient = async ({ email, organizationId, branchId, visitorName, appointmentId }) => {
  if (!email || !organizationId) return null;
  const [recipient] = await sql`
    SELECT id, role FROM "Users"
    WHERE organization_id = ${organizationId} AND LOWER(email) = LOWER(${email}) AND is_active IS TRUE
    LIMIT 1
  `;
  if (!recipient || recipient.role === "employee") return null;
  const [branch] = branchId ? await sql`
    SELECT name FROM "Branches" WHERE id = ${branchId} AND organization_id = ${organizationId}
  ` : [];
  return createUserNotification({
    userId: recipient.id,
    organizationId,
    branchId,
    type: "appointment_approval_required",
    title: "Visitor approval required",
    message: `${visitorName} requested a visit${branch?.name ? ` at ${branch.name}` : ""}. Review the appointment details and respond.`,
    link: appointmentPathForRole(recipient.role, appointmentId),
  });
};
