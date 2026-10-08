import sql from "../db/database.js";

const notifyBirthday = async (socket) => {
  const [notification] = await sql`
    SELECT message
    FROM "Notifications"
    WHERE user_id = ${socket.data.user.id}
      AND created_at >= CURRENT_DATE
      AND created_at < CURRENT_DATE + INTERVAL '1 day'
    ORDER BY created_at DESC
    LIMIT 1
  `;

  if (notification) {
    socket.emit("birthdayNotification", {
      title: "🎉 Happy Birthday!",
      message: notification.message,
    });
  }
};

export { notifyBirthday };
