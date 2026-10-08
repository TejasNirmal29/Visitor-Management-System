import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { sendEmail } from "../utils/mailer.js";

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

    for(const u of users){
        let message = `
            🎉Wish Happy Birthday ${u.name}! 🎉 \n
            (${u.position} - ${u.department})
        `;
        await sql`
            INSERT INTO "Notifications" ("user_id", "message", "organization_id")
            VALUES (${u.id}, ${message}, ${u.organization_id})
        `;
    }
  return users;
};

export { processtBirthdayService };
