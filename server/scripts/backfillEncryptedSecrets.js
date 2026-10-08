import sql from "../db/database.js";
import { decryptSecret, encryptSecret } from "../utils/cryptoSecrets.js";

const upgrade = (encrypted, legacy, context) => {
  if (legacy !== null && legacy !== undefined && legacy !== "") {
    return encryptSecret(legacy, context);
  }
  if (encrypted) {
    const plaintext = decryptSecret(encrypted, context);
    return encrypted.startsWith("v2:") ? encrypted : encryptSecret(plaintext, context);
  }
  return null;
};

try {
  await sql.begin(async (tx) => {
    const users = await tx`
      SELECT id, totp_secret, totp_secret_enc,
             google_access_token, google_access_token_enc,
             google_refresh_token, google_refresh_token_enc
      FROM "Users"
      WHERE totp_secret IS NOT NULL OR totp_secret_enc IS NOT NULL
         OR google_access_token IS NOT NULL OR google_access_token_enc IS NOT NULL
         OR google_refresh_token IS NOT NULL OR google_refresh_token_enc IS NOT NULL
      FOR UPDATE
    `;

    for (const user of users) {
      const totp = upgrade(user.totp_secret_enc, user.totp_secret, user.id);
      const access = upgrade(user.google_access_token_enc, user.google_access_token, user.id);
      const refresh = upgrade(user.google_refresh_token_enc, user.google_refresh_token, user.id);
      await tx`
        UPDATE "Users"
        SET totp_secret = NULL,
            totp_secret_enc = ${totp},
            google_access_token = NULL,
            google_access_token_enc = ${access},
            google_refresh_token = NULL,
            google_refresh_token_enc = ${refresh}
        WHERE id = ${user.id}
      `;
    }

    const employees = await tx`
      SELECT id, user_id, google_access_token, google_access_token_enc,
             google_refresh_token, google_refresh_token_enc
      FROM "Employee"
      WHERE google_access_token IS NOT NULL OR google_access_token_enc IS NOT NULL
         OR google_refresh_token IS NOT NULL OR google_refresh_token_enc IS NOT NULL
      FOR UPDATE
    `;
    for (const employee of employees) {
      const context = employee.user_id || employee.id;
      const access = upgrade(employee.google_access_token_enc, employee.google_access_token, context);
      const refresh = upgrade(employee.google_refresh_token_enc, employee.google_refresh_token, context);
      await tx`
        UPDATE "Employee"
        SET google_access_token = NULL,
            google_access_token_enc = ${access},
            google_refresh_token = NULL,
            google_refresh_token_enc = ${refresh}
        WHERE id = ${employee.id}
      `;
    }
    console.log(`Encrypted legacy credential fields for ${users.length} users and ${employees.length} employee rows.`);
  });
} finally {
  await sql.end();
}
