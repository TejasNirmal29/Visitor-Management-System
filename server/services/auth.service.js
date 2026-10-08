import bcrypt from "bcryptjs";
import sql from "../db/database.js";
import ApiError from "../utils/ApiError.js";
import { auditService } from "./audit.service.js";
import { authenticator } from "@otplib/preset-default";
import QRCode from "qrcode";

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
            u.organization_id,
            u.is_2fa_enabled,
            p.features,
            o.slug,
            e.position,
            e.company,

            d.id AS department_id,
            d.name AS department
            
        FROM "Users" u

        LEFT JOIN "Employee" e
            ON u.id = e.user_id

        LEFT JOIN "Departments" d
            ON d.id = e.department

        LEFT JOIN "Organizations" o
        ON o.id = u.organization_id

        LEFT JOIN "Plans" p
        ON p.id = o.plan_id

        WHERE u.id = ${id}
    `;

  return me;
};

const registerUserService = async (userData) => {
  const { first_name, last_name, email, password, role, phone, birth_date } =
    userData;

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  // Insert user
  const newUser = await sql`
        INSERT INTO "Users" ("email", "first_name", "last_name", "password", "role", "phone", "birth_date")
    VALUES (${email}, ${first_name}, ${last_name}, ${hashedPassword}, ${role}, ${phone}, ${birth_date})
    RETURNING "id", "first_name", "last_name", "email", "role", "phone"
    `;
  await sendEmail({
      to: email,
      subject: "Welcome to VisitMI | Account Creation",
      html: `
          <h2>Welcome ${first_name}</h2>
          <p>Thank you for registering with VMS. Your account has been created successfully.
          Below are the details you submitted during signup — please keep them safe and do not share your credentials
          with anyone.</p>
          <p>Your Signup Details</p>
          <p>Name: ${first_name} ${last_name}</p>
          <p>Email: ${email}</p>
          <p>Password: ${password}</p>
          <div >
              <a href="${getPublicAppUrl()}">Signin to Your Account →</a>
          </div>
      `
  })
  return newUser[0];
};

const loginUserService = async (email, password, ip) => {
  const users = await sql`
        SELECT 
            u.*,
            o.slug
        FROM "Users" u
        LEFT JOIN "Organizations" o
        ON o.id = u.organization_id
        WHERE u.email = ${email}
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

  const user = users[0];

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    const audit_data = {
      ip: ip,
      action: "signin_failed",
      audit_record: {
        email: email,
        error: "Invalid credentials",
      },
    };
    await auditService(audit_data, user.organization_id);
    throw new ApiError(401, "Invalid credentials");
  }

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
        u.google_calendar_connected,
        u.phone,
        u.birth_date,
        u.last_login,
        u.created_at,
        u.organization_id,
        u.is_2fa_enabled,
        p.features,

        e.position,
        e.company,

        d.id AS department_id,
        d.name AS department

    FROM "Users" u

    LEFT JOIN "Employee" e
        ON u.id = e.user_id

    LEFT JOIN "Departments" d
        ON d.id = e.department
    
    LEFT JOIN "Organizations" o
        ON o.id = u.organization_id

    LEFT JOIN "Plans" p
        ON p.id = o.plan_id

    WHERE u.id = ${user.id}
`;
  return userData;
};

const userExistbyemailService = async (email) => {
  const userExists = await sql`
        SELECT * FROM "Users" WHERE "email" = ${email}
    `;
  return userExists;
};

const changePasswordService = async ({ old_pass, new_pass }, user, ip) => {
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
        old_pass: old_pass,
        new_pass: new_pass,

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
        old_pass: old_pass,
        new_pass: new_pass,

        message: "Old password is incorrect",
      },
    };
    await auditService(audit_data, user.organization_id);
    throw new ApiError(400, "Old password is incorrect");
  }

  if (old_pass === new_pass) {
    const audit_data = {
      ip: ip,
      action: "change_password_failed",
      audit_record: {
        updated_by: {
          email: user.email,
          name: `${user.first_name} ${user.last_name}`,
          phone: user.phone,
        },
        old_pass: old_pass,
        new_pass: new_pass,

        message: "Old and new password should not be the same",
      },
    };
    await auditService(audit_data, user.organization_id);
    throw new ApiError(400, "Old and new password should not be the same");
  }

  const hashedPassword = await bcrypt.hash(new_pass, 10);

  const user__ = await sql`
        UPDATE "Users"
        SET password = ${hashedPassword}
        WHERE id = ${user.id}
        RETURNING "first_name", "last_name", "email", "phone"
    `;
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

  const user_ = await sql`
        SELECT id, role
        FROM "Users"
        WHERE id = ${user.id}
    `;

  console.log("user_", user_);
  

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
    await sql`
        UPDATE "Employee"
        SET
            position = COALESCE(${position}, position),
            company = COALESCE(${company}, company),
            department = COALESCE(${department}, department)
        WHERE user_id = ${user.id}
    `;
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
            ON d.id = e.department

        WHERE u.id = ${user.id}
    `;

  return profile[0];
};

export const setupAuthenticatorService = async (userId, email) => {

    const secret = authenticator.generateSecret();

    await sql`
        UPDATE "Users"
        SET
            totp_secret = ${secret},
            is_2fa_enabled = false
        WHERE id = ${userId}
    `;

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

    const [user] = await sql`
        SELECT totp_secret
        FROM "Users"
        WHERE id=${userId}
    `;

    const valid = authenticator.verify({
        token: otp,
        secret: user.totp_secret
    });

    if (!valid) {
        throw new ApiError(401, "Invalid Code");
    }

    await sql`
        UPDATE "Users"
        SET is_2fa_enabled=true
        WHERE id=${userId}
    `;

    return true;
};

// const calculateDBStorageService = async (params) => {
//   const storage = await sql`
  
//   `
// }

const disableMFAService = async (userId, password, otp) => {

    const [user] = await sql`
        SELECT *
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

    console.log(otp, user.totp_secret);
    

    const validOTP = authenticator.verify({
        token: otp,
        secret: user.totp_secret
    });

    if (!validOTP) {
        throw new ApiError(401, "Invalid authenticator code");
    }

    await sql`
        UPDATE "Users"
        SET
            is_2fa_enabled = false,
            totp_secret = NULL
        WHERE id=${userId}
    `;

    return true;
};

const askAuthenticationWaysService = async (data) => {
  const [user] = await sql`
    SELECT
      id,
      email,
      is_otp_authentication_email,
      is_2fa_enabled,
      (
        is_2fa_enabled
        AND totp_secret IS NOT NULL
      ) AS is_2fa_active
    FROM "Users"
    WHERE email = ${data.email}
    LIMIT 1;
  `;

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return user
  
};

const resetPasswordService = async (data) => {
  const {
    email,
    otp,
    newPassword,
    confirmPassword,
  } = data;

  // Validate input
  if (!email || !otp || !newPassword || !confirmPassword) {
    throw new ApiError(
      400,
      "Email, OTP, new password and confirm password are required"
    );
  }

  // Check password confirmation
  if (newPassword !== confirmPassword) {
    throw new ApiError(400, "Passwords do not match");
  }

  // Find user
  const [user] = await sql`
    SELECT id, email, organization_id
    FROM "Users"
    WHERE email = ${email}
    LIMIT 1;
  `;

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  // Find valid OTP
  const [otpRecord] = await sql`
    SELECT id, email, otp, expires_at, organization_id
    FROM "EmailOtp"
    WHERE email = ${email}
      AND otp = ${Number(otp)}
      AND expires_at > NOW()
    LIMIT 1;
  `;

  if (!otpRecord) {
    throw new ApiError(400, "Invalid or expired OTP");
  }

  // Hash new password
  const hashedPassword = await bcrypt.hash(newPassword, 10);

  // Update password
  await sql`
    UPDATE "Users"
    SET password = ${hashedPassword}
    WHERE id = ${user.id};
  `;

  // Delete OTP after successful password reset
  await sql`
    DELETE FROM "EmailOtp"
    WHERE id = ${otpRecord.id};
  `;

  return {
    user,
    message: "Password reset successfully",
  };
};



const setAuthenticationWaysService = async (data, user_id) => {
  const {
    is_2fa_enabled,
    is_otp_authentication_email,
  } = data;

  // Empty request: do not update anything
  if (
    is_2fa_enabled === undefined &&
    is_otp_authentication_email === undefined
  ) {
    return null;
  }

  let updatedUser;

  // Both fields provided
  if (
    is_2fa_enabled !== undefined &&
    is_otp_authentication_email !== undefined
  ) {
    [updatedUser] = await sql`
      UPDATE "Users"
      SET
        is_2fa_enabled = ${is_2fa_enabled},
        is_otp_authentication_email = ${is_otp_authentication_email}
      WHERE id = ${user_id}
      RETURNING
        id,
        is_2fa_enabled,
        is_otp_authentication_email
    `;
  }

  // Only 2FA provided
  else if (is_2fa_enabled !== undefined) {
    [updatedUser] = await sql`
      UPDATE "Users"
      SET is_2fa_enabled = ${is_2fa_enabled}
      WHERE id = ${user_id}
      RETURNING
        id,
        is_2fa_enabled,
        is_otp_authentication_email
    `;
  }

  // Only email OTP provided
  else if (is_otp_authentication_email !== undefined) {
    [updatedUser] = await sql`
      UPDATE "Users"
      SET is_otp_authentication_email = ${is_otp_authentication_email}
      WHERE id = ${user_id}
      RETURNING
        id,
        is_2fa_enabled,
        is_otp_authentication_email
    `;
  }

  if (!updatedUser) {
    throw new ApiError(404, "User not found");
  }

  return updatedUser;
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
