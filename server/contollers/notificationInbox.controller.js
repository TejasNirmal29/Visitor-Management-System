import sql from "../db/database.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/sendResponse.js";

const listNotifications = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 10, 1), 50);
  const [unread] = await sql`
    SELECT COUNT(*)::int AS count
    FROM "Notifications"
    WHERE user_id = ${req.user.id} AND read_at IS NULL AND type <> 'birthday'
  `;
  const notifications = await sql`
    SELECT id, type, title, message, link, organization_id, branch_id, read_at, created_at
    FROM "Notifications"
    WHERE user_id = ${req.user.id} AND type <> 'birthday'
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  sendResponse(res, 200, { notifications, unread_count: unread?.count ?? 0 }, "Notifications loaded");
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const [notification] = await sql`
    UPDATE "Notifications"
    SET read_at = COALESCE(read_at, now())
    WHERE id = ${req.params.notificationId} AND user_id = ${req.user.id}
    RETURNING id, read_at
  `;
  if (!notification) throw new ApiError(404, "Notification not found");
  sendResponse(res, 200, notification, "Notification marked as read");
});

const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await sql`
    UPDATE "Notifications" SET read_at = now()
    WHERE user_id = ${req.user.id} AND read_at IS NULL
    RETURNING id
  `;
  sendResponse(res, 200, { updated: result.length }, "Notifications marked as read");
});

export { listNotifications, markNotificationRead, markAllNotificationsRead };
