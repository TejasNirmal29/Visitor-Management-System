import sql from "../db/database.js";
import { createUserNotification } from "./inAppNotification.service.js";

const processtBirthdayService = async () => {
  const users = await sql`
        SELECT 
            u.id,
            u.organization_id,
            CONCAT(u.first_name, ' ', u.last_name) AS name,
            e.position,
            e.company,
            d.name AS department
        FROM "Users" u
        LEFT JOIN "Employee" e
            ON u.id = e.user_id

        LEFT JOIN "Departments" d
            ON d.id = e.department AND d.organization_id = u.organization_id
        
        WHERE
            EXTRACT(DAY FROM birth_date) = EXTRACT(DAY FROM CURRENT_DATE)
            AND
            EXTRACT(MONTH FROM birth_date) = EXTRACT(MONTH FROM CURRENT_DATE)
        AND role='user'
    `;

    for (const u of users) {
      const [existing] = await sql`
        SELECT id FROM "Notifications"
        WHERE user_id = ${u.id} AND type = 'birthday'
          AND created_at >= CURRENT_DATE AND created_at < CURRENT_DATE + INTERVAL '1 day'
        LIMIT 1
      `;
      if (existing) continue;
      const message = `Wish ${u.name} a happy birthday!${u.position || u.department ? ` (${[u.position, u.department].filter(Boolean).join(" · ")})` : ""}`;
      await createUserNotification({
        userId: u.id,
        organizationId: u.organization_id,
        type: "birthday",
        title: "Birthday today",
        message,
      });
    }
  return users;
};

export { processtBirthdayService };
