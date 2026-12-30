import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { auditService } from "./audit.service.js";
import { authenticator } from "@otplib/preset-default";
import QRCode from "qrcode";
import escapeHtml from "../utils/escapeHtml.js";
import { sendEmail } from "../utils/mailer.js";
import { getPublicAppUrl } from "../config/runtimeUrls.js";
import { buildBrandedEmail, emailButton, emailDetailsTable } from "../utils/emailTemplate.js";
import { encryptSecret, decryptSecret } from "../utils/cryptoSecrets.js";
import { verifyAuthenticatorOtp } from "./emailOtp.service.js";
import { consumeRecoveryToken, createBackupCodes, clearBackupCodes, enqueueSecurityNotice, takeSecurityAttempt } from "./accountRecoverySecurity.service.js";
import { logSafeError } from "../utils/safeLogger.js";
import { assertPasswordPolicy } from "../utils/passwordPolicy.js";

const getMeService = async (id) => {
  const me = await sql`
        SELECT 
            u.id,
            u.first_name, 
            u.last_name,
            u.email,
            u.last_login,
            u.created_at,
            u.google_calendar_connected,
            u.phone,
            DATE(u.birth_date AT TIME ZONE 'Asia/Kolkata') AS birth_date,
            u.role,
            (SELECT bm.branch_id FROM "BranchMemberships" bm JOIN "Branches" b ON b.id = bm.branch_id AND b.is_active IS TRUE WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin' ORDER BY bm.created_at, bm.branch_id LIMIT 1) AS branch_id,
            (SELECT bm.access_role FROM "BranchMemberships" bm JOIN "Branches" b ON b.id = bm.branch_id AND b.is_active IS TRUE WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin' ORDER BY bm.created_at, bm.branch_id LIMIT 1) AS branch_access_role,
            (SELECT b.name FROM "BranchMemberships" bm JOIN "Branches" b ON b.id = bm.branch_id AND b.is_active IS TRUE WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin' ORDER BY bm.created_at, bm.branch_id LIMIT 1) AS branch_name,
            u.organization_id,
            o.org_admin_id,
            (u.role = 'admin' AND o.org_admin_id = u.id) AS is_main_admin,
            o.name AS organization_name,
            u.is_2fa_enabled,
            u.mfa_enrollment_required,
            u.is_otp_authentication_email,
            u.recovery_email,
            u.recovery_phone,
            COALESCE(u.is_recovery_email_verified, false) AS is_recovery_email_verified,
            COALESCE(u.is_recovery_phone_verified, false) AS is_recovery_phone_verified,
            (
              (
                u.role = 'admin'
                OR EXISTS (
                  SELECT 1 FROM "BranchMemberships" bm
                  JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id AND b.is_active IS TRUE
                  WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
                )
              )
              AND NOT COALESCE(u.is_recovery_email_verified, false)
            ) AS recovery_mandate_pending,
            p.features,
            (
              u.organization_id IS NOT NULL
              AND (
                (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE)
                OR p.id IS NULL
                OR p.is_active IS FALSE
                OR (o.subscription_ends_on IS NULL AND p.is_public IS FALSE)
                OR EXISTS (
                  SELECT 1 FROM "OrganizationSubscriptions" history
                  WHERE history.organization_id = o.id
                )
              )
              AND NOT EXISTS (
                SELECT 1 FROM "OrganizationSubscriptions" os
                WHERE os.organization_id = o.id
                  AND (
                    (os.status IN ('authenticated', 'active', 'pending', 'halted') AND (
                      os.current_end >= now()
                      OR (os.current_end IS NULL
                        AND (o.subscription_ends_on IS NULL OR o.subscription_ends_on >= CURRENT_DATE)
                        AND (os.start_at IS NULL OR os.start_at <= os.created_at + interval '60 seconds'
                          OR os.start_at >= now()
                          OR o.subscription_ends_on >= CURRENT_DATE))
                    ))
                    OR (os.status IN ('cancelled', 'completed', 'expired') AND (
                      os.current_end >= now()
                      OR (os.current_end IS NULL AND o.subscription_ends_on >= CURRENT_DATE)
                    ))
                  )
              )
            ) AS billing_only,
            to_char(o.subscription_ends_on, 'YYYY-MM-DD') AS subscription_ends_on,
            CASE
              WHEN p.is_public IS TRUE AND COALESCE(p.price, 0) > 0
                AND o.subscription_ends_on >= CURRENT_DATE
                AND EXISTS (
                  SELECT 1 FROM "PendingOrganizationSignups" trial_signup
                  WHERE trial_signup.organization_id = o.id
                    AND trial_signup.plan_id = o.plan_id
                    AND trial_signup.status = 'completed'
                    AND (
                      trial_signup.details @> '{"is_free_trial": true}'::jsonb
                      OR COALESCE(trial_signup.details->>'trial_days_for_checkout', '0') ~ '^[1-9][0-9]*$'
                    )
                )
                AND NOT EXISTS (
                  SELECT 1 FROM "OrganizationSubscriptions" os
                  WHERE os.organization_id = o.id
                    AND os.status IN ('active', 'authenticated')
                )
                THEN GREATEST(0, (o.subscription_ends_on - CURRENT_DATE)::int)
              ELSE NULL
            END AS trial_days_remaining,
            (
              u.organization_id IS NOT NULL
              AND o.subscription_ends_on IS NOT NULL
              AND o.subscription_ends_on >= CURRENT_DATE
              AND p.is_public IS TRUE
              AND COALESCE(p.price, 0) > 0
              AND EXISTS (
                SELECT 1 FROM "PendingOrganizationSignups" trial_signup
                WHERE trial_signup.organization_id = o.id
                  AND trial_signup.plan_id = o.plan_id
                  AND trial_signup.status = 'completed'
                  AND (
                    trial_signup.details @> '{"is_free_trial": true}'::jsonb
                    OR COALESCE(trial_signup.details->>'trial_days_for_checkout', '0') ~ '^[1-9][0-9]*$'
                  )
              )
              AND NOT EXISTS (
                SELECT 1 FROM "OrganizationSubscriptions" os
                WHERE os.organization_id = o.id
                  AND os.status IN ('active', 'authenticated')
              )
            ) AS is_trial,
            o.slug,
            e.position,
            e.company,

            d.id AS department_id,
            d.name AS department
            
        FROM "Users" u

        LEFT JOIN "Employee" e
            ON u.id = e.user_id

        LEFT JOIN "Departments" d
            ON d.id = e.department AND d.organization_id = u.organization_id

        LEFT JOIN "Organizations" o
        ON o.id = u.organization_id

        LEFT JOIN "Plans" p
        ON p.id = o.plan_id

        WHERE u.id = ${id}
    `;

  return me;
};

const registerUserService = async (userData) => {
  const { first_name, last_name, password, role, phone, birth_date } =
    userData;
  assertPasswordPolicy(password);
  const email = String(userData.email ?? "").trim().toLowerCase();

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  // Insert user
  const [newUser] = await sql`
        INSERT INTO "Users" ("email", "first_name", "last_name", "password", "role", "phone", "birth_date")
    VALUES (${email}, ${first_name}, ${last_name}, ${hashedPassword}, ${role}, ${phone}, ${birth_date})
    ON CONFLICT DO NOTHING
    RETURNING "id", "first_name", "last_name", "email", "role", "phone"
    `;
  if (!newUser) throw new ApiError(409, "This email is already registered");
  try {
    await sendEmail({
      to: email,
      subject: "Welcome to Visit MI | Account created",
      text: `Welcome ${first_name}. Your account is ready. Sign in with the credentials provided by your organization administrator: ${getPublicAppUrl()}`,
      html: buildBrandedEmail({
        title: `Welcome, ${first_name}`,
        preheader: "Your Visit MI account has been created.",
        content: `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#51464a;">Your account is ready. Sign in with the credentials provided by your organization administrator.</p>${emailDetailsTable([["Name", `${first_name} ${last_name}`], ["Email", email]])}<div style="margin-top:24px;">${emailButton(getPublicAppUrl(), "Sign in to your account")}</div>`,
      }),
    });
  } catch (error) {
    logSafeError("account_welcome_email_failed", error, { operation: "send_welcome_email" });
  }
  return newUser;
};

const loginUserService = async (email, password, ip) => {
  const users = await sql`
        SELECT 
            u.*,
            to_char(o.subscription_ends_on, 'YYYY-MM-DD') AS subscription_ends_on,
            CASE
              WHEN p.is_public IS TRUE AND COALESCE(p.price, 0) > 0
                AND o.subscription_ends_on >= CURRENT_DATE
                AND EXISTS (
                  SELECT 1 FROM "PendingOrganizationSignups" trial_signup
                  WHERE trial_signup.organization_id = o.id
                    AND trial_signup.plan_id = o.plan_id
                    AND trial_signup.status = 'completed'
                    AND (
                      trial_signup.details @> '{"is_free_trial": true}'::jsonb
                      OR COALESCE(trial_signup.details->>'trial_days_for_checkout', '0') ~ '^[1-9][0-9]*$'
                    )
                )
                AND NOT EXISTS (
                  SELECT 1 FROM "OrganizationSubscriptions" os
                  WHERE os.organization_id = o.id
                    AND os.status IN ('active', 'authenticated')
                )
                THEN GREATEST(0, (o.subscription_ends_on - CURRENT_DATE)::int)
              ELSE NULL
            END AS trial_days_remaining,
            (
              u.organization_id IS NOT NULL
              AND o.subscription_ends_on IS NOT NULL
              AND o.subscription_ends_on >= CURRENT_DATE
              AND p.is_public IS TRUE
              AND COALESCE(p.price, 0) > 0
              AND EXISTS (
                SELECT 1 FROM "PendingOrganizationSignups" trial_signup
                WHERE trial_signup.organization_id = o.id
                  AND trial_signup.plan_id = o.plan_id
                  AND trial_signup.status = 'completed'
                  AND (
                    trial_signup.details @> '{"is_free_trial": true}'::jsonb
                    OR COALESCE(trial_signup.details->>'trial_days_for_checkout', '0') ~ '^[1-9][0-9]*$'
                  )
              )
              AND NOT EXISTS (
                SELECT 1 FROM "OrganizationSubscriptions" os
                WHERE os.organization_id = o.id
                  AND os.status IN ('active', 'authenticated')
              )
            ) AS is_trial,
            o.slug,
            o.is_active AS organization_is_active,
            (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE) AS subscription_expired,
            (
              u.organization_id IS NOT NULL
              AND (
                (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE)
                OR p.id IS NULL
                OR p.is_active IS FALSE
                OR (o.subscription_ends_on IS NULL AND p.is_public IS FALSE)
                OR EXISTS (
                  SELECT 1 FROM "OrganizationSubscriptions" history
                  WHERE history.organization_id = o.id
                )
              )
              AND NOT EXISTS (
                SELECT 1 FROM "OrganizationSubscriptions" os
                WHERE os.organization_id = o.id
                  AND (
                    (os.status IN ('authenticated', 'active', 'pending', 'halted') AND (
                      os.current_end >= now()
                      OR (os.current_end IS NULL
                        AND (o.subscription_ends_on IS NULL OR o.subscription_ends_on >= CURRENT_DATE)
                        AND (os.start_at IS NULL OR os.start_at <= os.created_at + interval '60 seconds'
                          OR os.start_at >= now()
                          OR o.subscription_ends_on >= CURRENT_DATE))
                    ))
                    OR (os.status IN ('cancelled', 'completed', 'expired') AND (
                      os.current_end >= now()
                      OR (os.current_end IS NULL AND o.subscription_ends_on >= CURRENT_DATE)
                    ))
                  )
              )
            ) AS billing_only,
            p.is_active AS plan_is_active
        FROM "Users" u
        LEFT JOIN "Organizations" o
        ON o.id = u.organization_id
        LEFT JOIN "Plans" p ON p.id = o.plan_id
        WHERE LOWER(u.email) = LOWER(${String(email ?? "").trim()})
    `;
  // const users = await sql`
  //   SELECT
  //     u.*,
  //     o.*
  //   FROM "Users" u
  //   LEFT JOIN "Organizations" o
  //     ON o.id = u.organization_id
  //   WHERE
  //     u.email = ${email}
      
  // `;

  

  if (!users || users.length === 0) {
    const audit_data = {
      ip: ip,
      action: "signin_failed",
      audit_record: {
        email,
        error: "Invalid credentials",
      },
      message: "Invalid credentials",
    };

    await auditService(audit_data);
    throw new ApiError(401, "Invalid credentials");
  }

  // if((users.role === "admin" || users.role === "user") && user.organization_id !== null){
  //   const audit_data = {
  //     ip: ip,
  //     action: "signin_failed",
  //     audit_record: {
  //       email,
  //       error: "Not allowed to use this app",
  //     },
  //     message: "Not allowed to use this app",
  //   };

  //   await auditService(audit_data, user.organization_id);
  //   throw new ApiError(403, "Not allowed to use this app");
  // }

  const passwordMatches = [];
  for (const candidate of users) {
    if (await bcrypt.compare(password, candidate.password)) passwordMatches.push(candidate);
  }
  if (passwordMatches.length === 0) {
    const audit_data = {
      ip: ip,
      action: "signin_failed",
      audit_record: {
        email: email,
        error: "Invalid credentials",
      },
    };
    await auditService(audit_data);
    throw new ApiError(401, "Invalid credentials");
  }

  if (passwordMatches.length > 1) {
    throw new ApiError(409, "Unable to select an account for these credentials. Contact support.");
  }
  const user = passwordMatches[0];
  if (!user.is_active) {
    throw new ApiError(403, "This account is inactive. Contact your organization administrator.");
  }
  if (user.organization_id && !user.organization_is_active) {
    throw new ApiError(403, "Organization access is unavailable. Contact Visit MI support.");
  }
  if (user.organization_id && user.billing_only && user.role !== "admin") {
    throw new ApiError(403, "Your organization needs an active subscription. Contact your organization administrator.");
  }

  const isFirstLogin = !user.last_login;

  await sql`
    UPDATE "Users"
    SET "last_login" = NOW()
    WHERE "id" = ${user.id}
`;

  const [userData] = await sql`
    SELECT 
        u.id,
        u.first_name,
        u.last_name,
        u.email,
        u.role,
        o.org_admin_id,
        (u.role = 'admin' AND o.org_admin_id = u.id) AS is_main_admin,
        (SELECT bm.branch_id FROM "BranchMemberships" bm JOIN "Branches" b ON b.id = bm.branch_id AND b.is_active IS TRUE WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin' ORDER BY bm.created_at, bm.branch_id LIMIT 1) AS branch_id,
        (SELECT bm.access_role FROM "BranchMemberships" bm JOIN "Branches" b ON b.id = bm.branch_id AND b.is_active IS TRUE WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin' ORDER BY bm.created_at, bm.branch_id LIMIT 1) AS branch_access_role,
        (SELECT b.name FROM "BranchMemberships" bm JOIN "Branches" b ON b.id = bm.branch_id AND b.is_active IS TRUE WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin' ORDER BY bm.created_at, bm.branch_id LIMIT 1) AS branch_name,
        u.google_calendar_connected,
        u.phone,
        u.birth_date,
        u.last_login,
        u.created_at,
        u.organization_id,
        o.name AS organization_name,
        u.session_version,
        u.mfa_enrollment_required,
        u.is_2fa_enabled,
        u.is_otp_authentication_email,
        u.recovery_email,
        u.recovery_phone,
        COALESCE(u.is_recovery_email_verified, false) AS is_recovery_email_verified,
        COALESCE(u.is_recovery_phone_verified, false) AS is_recovery_phone_verified,
        (
          (
            u.role = 'admin'
            OR EXISTS (
              SELECT 1 FROM "BranchMemberships" bm
              JOIN "Branches" b ON b.id = bm.branch_id AND b.organization_id = bm.organization_id AND b.is_active IS TRUE
              WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin'
            )
          )
          AND NOT COALESCE(u.is_recovery_email_verified, false)
        ) AS recovery_mandate_pending,
        p.features,
        (
          u.organization_id IS NOT NULL
          AND (
            (o.subscription_ends_on IS NOT NULL AND o.subscription_ends_on < CURRENT_DATE)
            OR p.id IS NULL
            OR p.is_active IS FALSE
            OR (o.subscription_ends_on IS NULL AND p.is_public IS FALSE)
            OR EXISTS (
              SELECT 1 FROM "OrganizationSubscriptions" history
              WHERE history.organization_id = o.id
            )
          )
          AND NOT EXISTS (
            SELECT 1 FROM "OrganizationSubscriptions" os
            WHERE os.organization_id = o.id
              AND (
                (os.status IN ('authenticated', 'active', 'pending', 'halted') AND (
                  os.current_end >= now()
                  OR (os.current_end IS NULL
                    AND (o.subscription_ends_on IS NULL OR o.subscription_ends_on >= CURRENT_DATE)
                    AND (os.start_at IS NULL OR os.start_at <= os.created_at + interval '60 seconds'
                      OR os.start_at >= now()
                      OR o.subscription_ends_on >= CURRENT_DATE))
                ))
                OR (os.status IN ('cancelled', 'completed', 'expired') AND (
                  os.current_end >= now()
                  OR (os.current_end IS NULL AND o.subscription_ends_on >= CURRENT_DATE)
                ))
              )
          )
        ) AS billing_only,
        to_char(o.subscription_ends_on, 'YYYY-MM-DD') AS subscription_ends_on,
        CASE
          WHEN p.is_public IS TRUE AND COALESCE(p.price, 0) > 0
            AND o.subscription_ends_on >= CURRENT_DATE
            AND EXISTS (
              SELECT 1 FROM "PendingOrganizationSignups" trial_signup
              WHERE trial_signup.organization_id = o.id
                AND trial_signup.plan_id = o.plan_id
                AND trial_signup.status = 'completed'
                AND (
                  trial_signup.details @> '{"is_free_trial": true}'::jsonb
                  OR COALESCE(trial_signup.details->>'trial_days_for_checkout', '0') ~ '^[1-9][0-9]*$'
                )
            )
            AND NOT EXISTS (
              SELECT 1 FROM "OrganizationSubscriptions" os
              WHERE os.organization_id = o.id
                AND os.status IN ('active', 'authenticated')
            )
            THEN GREATEST(0, (o.subscription_ends_on - CURRENT_DATE)::int)
          ELSE NULL
        END AS trial_days_remaining,
        (
          u.organization_id IS NOT NULL
          AND o.subscription_ends_on IS NOT NULL
          AND o.subscription_ends_on >= CURRENT_DATE
          AND p.is_public IS TRUE
          AND COALESCE(p.price, 0) > 0
          AND EXISTS (
            SELECT 1 FROM "PendingOrganizationSignups" trial_signup
            WHERE trial_signup.organization_id = o.id
              AND trial_signup.plan_id = o.plan_id
              AND trial_signup.status = 'completed'
              AND (
                trial_signup.details @> '{"is_free_trial": true}'::jsonb
                OR COALESCE(trial_signup.details->>'trial_days_for_checkout', '0') ~ '^[1-9][0-9]*$'
              )
          )
          AND NOT EXISTS (
            SELECT 1 FROM "OrganizationSubscriptions" os
            WHERE os.organization_id = o.id
              AND os.status IN ('active', 'authenticated')
          )
        ) AS is_trial,
        o.slug,

        e.position,
        e.company,

        d.id AS department_id,
        d.name AS department

    FROM "Users" u

    LEFT JOIN "Employee" e
        ON u.id = e.user_id

    LEFT JOIN "Departments" d
        ON d.id = e.department AND d.organization_id = u.organization_id
    
    LEFT JOIN "Organizations" o
        ON o.id = u.organization_id

    LEFT JOIN "Plans" p
        ON p.id = o.plan_id

    WHERE u.id = ${user.id}
`;
  return { ...userData, is_first_login: isFirstLogin };
};

const userExistbyemailService = async (email) => {
  const userExists = await sql`
        SELECT * FROM "Users" WHERE LOWER(BTRIM("email")) = LOWER(BTRIM(${String(email ?? "").trim()}))
    `;
  if (userExists.length > 1) {
    throw new ApiError(409, "This email is linked to multiple accounts. Contact support to resolve it.");
  }
  return userExists;
};

const changePasswordService = async ({ old_pass, new_pass }, user, ip) => {
  assertPasswordPolicy(new_pass);
  const user_ = await sql`
        SELECT password
        FROM "Users"
        WHERE id = ${user.id}
    `;

  if (!user_ || user_.length === 0) {
    const audit_data = {
      ip: ip,
      action: "change_password_failed",
      audit_record: {
        updated_by: {
          email: user.email,
          name: `${user.first_name} ${user.last_name}`,
          phone: user.phone,
        },
        message: "User not found",
      },
    };
    await auditService(audit_data, user.organization_id);
    throw new ApiError(404, "User not found");
  }

  const isPasswordCorrect = await bcrypt.compare(old_pass, user_[0].password);

  if (!isPasswordCorrect) {
    const audit_data = {
      ip: ip,
      action: "change_password_failed",
      audit_record: {
        updated_by: {
          email: user.email,
          name: `${user.first_name} ${user.last_name}`,
          phone: user.phone,
        },
        message: "Old password is incorrect",
      },
    };
    await auditService(audit_data, user.organization_id);
    throw new ApiError(400, "Old password is incorrect");
  }

  if (await bcrypt.compare(new_pass, user_[0].password)) {
    const audit_data = {
      ip: ip,
      action: "change_password_failed",
      audit_record: {
        updated_by: {
          email: user.email,
          name: `${user.first_name} ${user.last_name}`,
          phone: user.phone,
        },
        message: "New password matches the current password",
      },
    };
    await auditService(audit_data, user.organization_id);
    throw new ApiError(400, "New password must be different from your current password");
  }

  const hashedPassword = await bcrypt.hash(new_pass, 10);

  const user__ = await sql.begin(async tx => {
    const [locked] = await tx`SELECT * FROM "Users" WHERE id = ${user.id} FOR UPDATE`;
    if (!locked || locked.password !== user_[0].password) throw new ApiError(401, "Sign in again");
    const updated = await tx`UPDATE "Users" SET password = ${hashedPassword}, session_version = session_version + 1
      WHERE id = ${user.id} RETURNING "first_name", "last_name", "email", "phone", session_version`;
    await tx`UPDATE "AuthSessions" SET revoked_at = now() WHERE user_id = ${user.id} AND id IS DISTINCT FROM ${user.session_id ?? null}::uuid AND revoked_at IS NULL`;
    await tx`DELETE FROM "PasswordRecoveryTokens" WHERE user_id = ${user.id}`;
    await enqueueSecurityNotice(tx, locked, "password_changed");
    return updated;
  });
  return user__;
};

const updateMeService = async (data, user, ip) => {
  const {
    first_name = null,
    last_name = null,
    phone = null,
    birth_date = null,
    position = null,
    company = null,
    department = null,
  } = data;
  const hasDepartmentUpdate = Object.prototype.hasOwnProperty.call(data, "department");
  const normalizedDepartment = department || null;

  const user_ = await sql`
        SELECT id, role
        FROM "Users"
        WHERE id = ${user.id}
    `;

  if (!user_.length) {
    const audit_data = {
      ip: ip,
      action: "update_profile",
      audit_record: {
        updated_by: {
          email: user.email,
          name: `${user.first_name} ${user.last_name}`,
          phone: user.phone,
        },
        ...data,

        error: "User not found",
      },
    };

    await auditService(audit_data, user.organization_id);
    throw new ApiError(404, "User not found");
  }

  if ((user.role === "user" || user.role === "employee") && hasDepartmentUpdate && normalizedDepartment) {
    const [departmentExists] = await sql`
      SELECT id FROM "Departments"
      WHERE id = ${normalizedDepartment}
        AND organization_id = ${user.organization_id}
    `;
    if (!departmentExists) throw new ApiError(400, "Select a department in this organization");
  }

 await sql`
        UPDATE "Users"
        SET
            first_name = COALESCE(${first_name}, first_name),
            last_name = COALESCE(${last_name}, last_name),
            phone = COALESCE(${phone}, phone),
            birth_date = COALESCE(${birth_date}, birth_date)
        WHERE id = ${user.id}
    `;
    
  if (user.role === "user" || user.role === "employee") {
    if (hasDepartmentUpdate) {
      await sql`
        UPDATE "Employee"
        SET position = COALESCE(${position}, position),
            company = COALESCE(${company}, company),
            department = ${normalizedDepartment}
        WHERE user_id = ${user.id}
          AND EXISTS (
            SELECT 1 FROM "Users" u
            WHERE u.id = "Employee".user_id
              AND u.organization_id = ${user.organization_id}
          )
      `;
    } else {
      await sql`
        UPDATE "Employee"
        SET position = COALESCE(${position}, position),
            company = COALESCE(${company}, company)
        WHERE user_id = ${user.id}
          AND EXISTS (
            SELECT 1 FROM "Users" u
            WHERE u.id = "Employee".user_id
              AND u.organization_id = ${user.organization_id}
          )
      `;
    }
  }

  const profile = await sql`
        SELECT 
            u.id,
            CONCAT(u.first_name, ' ', u.last_name) AS name,
            u.email,
            u.phone,
            DATE(u.birth_date AT TIME ZONE 'Asia/Kolkata') AS birth_date,
            u.role,

            e.position,
            e.company,

            d.id AS department_id,
            d.name AS department

        FROM "Users" u

        LEFT JOIN "Employee" e
            ON u.id = e.user_id

        LEFT JOIN "Departments" d
            ON d.id = e.department AND d.organization_id = u.organization_id

        WHERE u.id = ${user.id}
    `;

  return profile[0];
};

export const setupAuthenticatorService = async (userId, email, secret, secretEnc) => {
    const [user] = await sql`
        UPDATE "Users"
        SET totp_pending_secret_enc = ${secretEnc},
            totp_pending_expires_at = NOW() + INTERVAL '10 minutes'
        WHERE id = ${userId} AND is_2fa_enabled = false
        RETURNING id
    `;
    if (!user) throw new ApiError(409, "Disable authenticator MFA before setting up a new authenticator");

    const otpauth = authenticator.keyuri(
        email,
        "Visitor Management System",
        secret
    );

    const qrCode = await QRCode.toDataURL(otpauth);

    return {
        qrCode,
        secret
    };
};

export const verifySetupService = async (userId, otp) => {
    const result = await verifyAuthenticatorOtp(userId, otp, "totp_setup", async (tx, user) => {
      const [enabled] = await tx`
        UPDATE "Users"
        SET is_2fa_enabled = true,
            mfa_enrollment_required = false,
            totp_secret_enc = totp_pending_secret_enc,
            totp_pending_secret_enc = NULL,
            totp_pending_expires_at = NULL,
            totp_secret = NULL,
            session_version = session_version + 1
        WHERE id = ${user.id} AND is_2fa_enabled = false
        RETURNING id, session_version
      `;
      if (!enabled) throw new ApiError(409, "Authenticator setup is no longer available");
      await tx`UPDATE "AuthSessions" SET revoked_at = now() WHERE user_id = ${user.id} AND revoked_at IS NULL`;
      const [account] = await tx`SELECT * FROM "Users" WHERE id = ${user.id}`;
      const backupCodes = await createBackupCodes(tx, user.id);
      await enqueueSecurityNotice(tx, account, "mfa_enabled");
      return { sessionVersion: Number(enabled.session_version), backupCodes };
    });
    return result.value;
};

export const cancelAuthenticatorSetupService = async (userId) => {
  await sql`UPDATE "Users" SET totp_pending_secret_enc = NULL, totp_pending_expires_at = NULL WHERE id = ${userId} AND is_2fa_enabled = false`;
};

// const calculateDBStorageService = async (params) => {
//   const storage = await sql`
  
//   `
// }

const disableMFAService = async (userId, password, otp) => {
    await takeSecurityAttempt(userId, "mfa_disable_password");
    if (!password || typeof password !== "string") {
        throw new ApiError(401, "Invalid password");
    }

    const [user] = await sql`
        SELECT id, password, session_version
        FROM "Users"
        WHERE id=${userId}
    `;

    if (!user) {
        throw new ApiError(404, "User not found");
    }

    const validPassword = await bcrypt.compare(
        password,
        user.password
    );

    if (!validPassword) {
        throw new ApiError(401, "Invalid password");
    }

    const result = await verifyAuthenticatorOtp(userId, otp, "totp_disable", async (tx, currentUser) => {
      if (Number(currentUser.session_version) !== Number(user.session_version)) throw new ApiError(401, "Sign in again");
      const [disabled] = await tx`
        UPDATE "Users"
        SET
            is_2fa_enabled = false,
            totp_secret = NULL,
            totp_secret_enc = NULL,
            totp_pending_secret_enc = NULL,
            totp_pending_expires_at = NULL,
            session_version = session_version + 1
        WHERE id = ${currentUser.id} AND is_2fa_enabled = true
        RETURNING id, session_version
      `;
      if (!disabled) throw new ApiError(409, "Authenticator is already disabled");
      await tx`UPDATE "AuthSessions" SET revoked_at = now() WHERE user_id = ${currentUser.id} AND revoked_at IS NULL`;
      await clearBackupCodes(tx, currentUser.id);
      const [account] = await tx`SELECT * FROM "Users" WHERE id = ${currentUser.id}`;
      await enqueueSecurityNotice(tx, account, "mfa_disabled");
      return { sessionVersion: Number(disabled.session_version) };
    });

    return result.value;
};

const askAuthenticationWaysService = async (data) => {
  const users = await sql`
    SELECT
      id,
      email,
      is_otp_authentication_email,
      is_2fa_enabled,
      (
        is_2fa_enabled
        AND (totp_secret IS NOT NULL OR totp_secret_enc IS NOT NULL)
      ) AS is_2fa_active
    FROM "Users"
    WHERE LOWER(BTRIM(email)) = LOWER(BTRIM(${String(data.email ?? "").trim()}))
  `;
  if (users.length > 1) {
    throw new ApiError(409, "This email is linked to multiple accounts. Contact support to resolve it.");
  }
  const [user] = users;

  if (!user) {
    throw new ApiError(401, "Invalid or expired password-reset verification");
  }

  return user
  
};

const resetPasswordService = async (data) => {
  const {
    token,
    newPassword,
    confirmPassword,
  } = data;

  if (!token || !newPassword || !confirmPassword) {
    throw new ApiError(
      400,
      "Reset link, new password and confirm password are required"
    );
  }
  assertPasswordPolicy(newPassword);

  // Check password confirmation
  if (newPassword !== confirmPassword) {
    throw new ApiError(400, "Passwords do not match");
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const user = await consumeRecoveryToken(token, passwordHash);
  return { user, message: "Password reset successfully" };
};



const setAuthenticationWaysService = async (data, userId) => {
  if (data.is_2fa_enabled !== undefined) {
    throw new ApiError(400, "Use authenticator setup or disable to change authenticator MFA");
  }
  if (data.is_otp_authentication_email === undefined) return null;
  const [updated] = await sql`UPDATE "Users" SET is_otp_authentication_email = ${data.is_otp_authentication_email}
    WHERE id = ${userId} RETURNING id, is_2fa_enabled, is_otp_authentication_email`;
  if (!updated) throw new ApiError(404, "User not found");
  return updated;
};

export {
  registerUserService,
  userExistbyemailService,
  loginUserService,
  getMeService,
  changePasswordService,
  updateMeService,
  disableMFAService,
  askAuthenticationWaysService,
  resetPasswordService,
  setAuthenticationWaysService
};
