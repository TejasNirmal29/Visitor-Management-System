import sql from "../db/database.js";
import { decryptSecret } from "../utils/cryptoSecrets.js";

try {
  await sql.begin(async (tx) => {
    const users = await tx`
      SELECT id, totp_secret, totp_secret_enc,
             google_access_token, google_access_token_enc,
             google_refresh_token, google_refresh_token_enc
      FROM "Users"
      WHERE (totp_secret IS NULL AND totp_secret_enc IS NOT NULL)
         OR (google_access_token IS NULL AND google_access_token_enc IS NOT NULL)
         OR (google_refresh_token IS NULL AND google_refresh_token_enc IS NOT NULL)
      FOR UPDATE
    `;
    for (const user of users) {
      await tx`
        UPDATE "Users"
        SET totp_secret = ${user.totp_secret ?? decryptSecret(user.totp_secret_enc, user.id)},
            google_access_token = ${user.google_access_token ?? decryptSecret(user.google_access_token_enc, user.id)},
            google_refresh_token = ${user.google_refresh_token ?? decryptSecret(user.google_refresh_token_enc, user.id)}
        WHERE id = ${user.id}
      `;
    }

    const employees = await tx`
      SELECT id, user_id, google_access_token, google_access_token_enc,
             google_refresh_token, google_refresh_token_enc
      FROM "Employee"
      WHERE (google_access_token IS NULL AND google_access_token_enc IS NOT NULL)
         OR (google_refresh_token IS NULL AND google_refresh_token_enc IS NOT NULL)
      FOR UPDATE
    `;
    for (const employee of employees) {
      const context = employee.user_id || employee.id;
      await tx`
        UPDATE "Employee"
        SET google_access_token = ${employee.google_access_token ?? decryptSecret(employee.google_access_token_enc, context)},
            google_refresh_token = ${employee.google_refresh_token ?? decryptSecret(employee.google_refresh_token_enc, context)}
        WHERE id = ${employee.id}
      `;
    }
    console.log(`Restored rollback-compatible credential fields for ${users.length} users and ${employees.length} employee rows.`);
  });
} finally {
  await sql.end();
}
