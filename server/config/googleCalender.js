import {google} from 'googleapis'
import sql from '../db/database.js';
import { encryptSecret, decryptSecret } from '../utils/cryptoSecrets.js';
import { logSafeError } from '../utils/safeLogger.js';


export const createOAuth2Client = () => new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

export const oauth2Client = createOAuth2Client();

export const scheduleEvent = async ({summary,
      description,
      startDateTime,
      endDateTime,
      attendees}, employeeId) => {
        const idVal = typeof employeeId === "string" ? employeeId : employeeId?.id;
        const [employee] = await sql`
            SELECT
            *
            FROM "Users"
            WHERE id = ${idVal}
        `;

    if (!employee) {
        throw new Error('Employee not found');
    }

  if (!employee.google_calendar_connected) {
    throw new Error('Google Calendar not connected');
  } 

    const rawAccessToken = employee.google_access_token_enc
      ? decryptSecret(employee.google_access_token_enc, employee.id)
      : employee.google_access_token;

    const rawRefreshToken = employee.google_refresh_token_enc
      ? decryptSecret(employee.google_refresh_token_enc, employee.id)
      : employee.google_refresh_token;

    // Each request needs its own OAuth client. A shared client can have its
    // credentials replaced by a concurrent appointment for another user.
    const employeeOAuthClient = createOAuth2Client();
    employeeOAuthClient.setCredentials({
      access_token: rawAccessToken,
      refresh_token: rawRefreshToken,
      expiry_date: employee.google_token_expiry,
    });

    // Keep both copies synchronized in one transaction. New credential values
    // are encrypted at rest; plaintext compatibility columns are cleared.
    employeeOAuthClient.on('tokens', async (newTokens) => {
      try {
        const encAccess = newTokens.access_token ? encryptSecret(newTokens.access_token, employee.id) : null;
        const encRefresh = newTokens.refresh_token ? encryptSecret(newTokens.refresh_token, employee.id) : null;

        await sql.begin(async (tx) => {
          await tx`
            UPDATE "Users"
            SET google_access_token = NULL,
                google_access_token_enc = COALESCE(${encAccess}, google_access_token_enc),
                google_token_expiry = COALESCE(${newTokens.expiry_date ?? null}, google_token_expiry),
                google_refresh_token = NULL,
                google_refresh_token_enc = COALESCE(${encRefresh}, google_refresh_token_enc)
            WHERE id = ${employee.id}
          `;

          await tx`
            UPDATE "Employee"
            SET google_access_token = NULL,
                google_access_token_enc = COALESCE(${encAccess}, google_access_token_enc),
                google_token_expiry = COALESCE(${newTokens.expiry_date ?? null}, google_token_expiry),
                google_refresh_token = NULL,
                google_refresh_token_enc = COALESCE(${encRefresh}, google_refresh_token_enc)
            WHERE user_id = ${employee.id}
          `;
        });
      } catch (err) {
        logSafeError("oauth_refresh_persistence_failed", err, { operation: "persist_refreshed_tokens" });
      }
    });

    const calendar = google.calendar({
        version: 'v3',
        auth: employeeOAuthClient,
    });

    const event = {
        summary,
        description,

        start: {
            dateTime: startDateTime,
            timeZone: 'Asia/Kolkata',
        },

        end: {
            dateTime: endDateTime,
            timeZone: 'Asia/Kolkata',
        },

        attendees: attendees.map(email => ({ email })),

        reminders: {
            useDefault: false,
            overrides: [
            { method: 'email', minutes: 30 },
            { method: 'popup', minutes: 10 },
            ],
        },

        // conferenceData: {
        //     createRequest: {
        //     requestId: `meet-${Date.now()}`,
        //     conferenceSolutionKey: {
        //         type: 'hangoutsMeet',
        //     },
        //     },
        // },
    };


    const response = await calendar.events.insert({
      calendarId: 'primary',
      resource: event,
      conferenceDataVersion: 1,
      sendUpdates: 'all',
    });


    return response
    
}
