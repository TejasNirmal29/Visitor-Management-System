import { generateToken } from "../services/token.service.js"
import sendResponse from "../utils/sendResponse.js";
import ApiResponse from "../utils/ApiResponse.js";
import bcrypt from "bcryptjs";
import sql from '../db/database.js'
import asyncHandler from "../utils/asyncHandler.js"
import ApiError from "../utils/ApiError.js";
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
// import redisClient from '../config/redis.js'
import { authenticator } from "@otplib/preset-default";
import { auditService } from "../services/audit.service.js";

import { userExistbyemailService,
    registerUserService,
    loginUserService,
    getMeService,
    changePasswordService,
    updateMeService,
    verifySetupService,
    setupAuthenticatorService,
    disableMFAService,
    askAuthenticationWaysService,
    resetPasswordService,
    setAuthenticationWaysService
 } from "../services/auth.service.js";
import { sendEmail } from "../utils/mailer.js";
import { error } from "console";

const authCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
};

const setAuthCookie = (res, user) => {
    const token = generateToken(user.id, user.email, user.role);
    res.cookie("token", token, authCookieOptions);
};

const getMe = asyncHandler(async (req, res) => {
    // const responseData = await buildUserResponse(req.user)
    const user = await getMeService(req.user.id)
    // removed getMe debug log
    
    sendResponse(res, 200, user[0], "")
})

const updateMe = asyncHandler(async (req, res) => {
    const profile = await updateMeService(req.body, req.user, req.ip)
    
    if(profile){
        const audit_data = {
            "ip": req.ip,
            "action" : 'update_profile',
            "audit_record" :{
                "updated_by" : {
                    "email" :req.user.email,
                    "name" : `${req.user.first_name } ${req.user.last_name }`,
                    "phone" : req.user.phone
                },
                ...profile,
                "message" : "Data is updated successfully"
            },
        }

        await auditService(audit_data, req.user.organization_id)
        sendResponse(res, 200, profile, "Data is updated successfully")
    }else{
        const audit_data = {
            "ip": req.ip,
            "action" : 'failed_update_profile',
            "audit_record" :{
                "updated_by" : {
                    "email" :req.user.email,
                    "name" : `${req.user.first_name } ${req.user.last_name }`,
                    "phone" : req.user.phone
                },
                ...req.body,
                "error": 'Bad request'
            }
        }
        await auditService(audit_data, req.user.organization_id)
        throw new  ApiError(400, 'Bad request')
    }
})


const registerUser = asyncHandler(async (req, res) => {
    const { email } = req.body

    const userExists = await userExistbyemailService(email)
    if (userExists.length) {
        throw new ApiError(409, "Email already in use");
    }

    // Platform create-admin always creates a super_admin — never trust client role.
    const user = await registerUserService({
        ...req.body,
        role: "super_admin",
        birth_date: req.body.birth_date || null,
        phone: req.body.phone || null,
    })

    sendResponse(res, 201, user, "Platform admin registered successfully");
})

const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

const loginUser = asyncHandler(async (req, res) => {

    const { email, password } = req.body;

    // CHECK USER
    const [userExists] = await userExistbyemailService(email);

    if (!userExists) {

        const audit_data = {
            "ip": req.ip,
            "action" : 'signin_failed',
            "audit_record" :{
                "email": email,
                "error": "We couldn't find that account."
            },
        }

        await auditService(audit_data)

        throw new ApiError(
            401,
            "We couldn't find that account."
        );
    }

    // VALIDATE PASSWORD
    const user = await loginUserService(email, password, req.ip);

    

    if (!user) {
        const audit_data = {
            "ip": req.ip,
            "action" : 'signin_failed',
            "audit_record" :{
                "email": email,
                "error": "Invalid credentials"
            },
        }

        await auditService(audit_data)
        throw new ApiError(
            401,
            "Invalid credentials"
        );
    }

    setAuthCookie(res, user);

    const profile = await getMeService(user.id);

    const audit_data = {
        "ip": req.ip,
        "action" : 'signin',
        "audit_record" :{
            "updated_by" : {
                "email" :user.email,
                "name" : `${user.first_name } ${user.last_name }`,
                "phone" : user.phone,
                "last_login": user.last_login
            },
            ...user,
            
            
        },
    }

    await auditService(audit_data, user.organization_id)

    sendResponse(
        res,
        200,
        profile[0],
        `Welcome back, ${profile[0].first_name}`
    );    


    // if (!user.is_2fa_enabled) {
    //     // GENERATE OTP
    //     const otp = generateOTP();

    //     // SAVE OTP
    //     await sql`

    //         INSERT INTO "EmailOtp"
    //         (
    //             email,
    //             otp,
    //             expires_at
    //         )

    //         VALUES
    //         (
    //             ${email},
    //             ${otp},
    //             NOW() + INTERVAL '5 minutes'
    //         )

    //         ON CONFLICT (email)

    //         DO UPDATE SET
    //             otp = EXCLUDED.otp,
    //             expires_at = EXCLUDED.expires_at

    //     `;

    //     // SEND EMAIL
    //     await sendEmail({
    //         to: email,
    //         subject: "Login Verification OTP",
    //         html: `
    //             <div style="
    //                 font-family: Arial;
    //                 max-width:500px;
    //                 margin:auto;
    //                 padding:30px;
    //                 text-align:center;
    //                 border:1px solid #ddd;
    //                 border-radius:10px;
    //             ">

    //                 <h2>Login Verification</h2>

    //                 <p>Your OTP is:</p>

    //                 <h1 style="
    //                     letter-spacing:5px;
    //                     color:#2563eb;
    //                 ">
    //                     ${otp}
    //                 </h1>

    //                 <p>
    //                     Valid for 5 minutes
    //                 </p>

    //             </div>
    //         `
    //     });

    //     const audit_data = {
    //         "ip": req.ip,
    //         "action" : 'signin',
    //         "audit_record" :{
    //             "updated_by" : {
    //                 "email" :user.email,
    //                 "name" : `${user.first_name } ${user.last_name }`,
    //                 "phone" : user.phone,
    //                 "last_login": user.last_login
    //             },
    //             ...user,
                
                
    //         },
    //     }

    //     await auditService(audit_data, user.organization_id)

    //     // RETURN OTP REQUIRED
    //     sendResponse(
    //         res,
    //         200,
    //         {
    //             otpRequired: true,
    //             email
    //         },
    //         "OTP sent successfully"
    //     );
    // }else{
    //     const loginToken = jwt.sign(
    //         {
    //             userId: user.id,
    //             purpose: "2fa"
    //         },
    //         process.env.JWT_SECRET,
    //         {
    //             expiresIn: "5m"
    //         }
    //     );

    //     sendResponse(
    //         res,
    //         200,
    //         {
    //             requires2FA: true,
    //             loginToken
    //         },
    //         "Enter authenticator code"
    //     );
    // }
});

const logoutUser = asyncHandler(async (req, res) => {
    res.clearCookie("token", {
        httpOnly: authCookieOptions.httpOnly,
        secure: authCookieOptions.secure,
        sameSite: authCookieOptions.sameSite,
        path: "/",
    });

    const audit_data = {
        "ip": req.ip,
        "action" : 'logout',
        "audit_record" :{
            "updated_by" : {
                "email" :req.user.email,
                "name" : `${req.user.first_name } ${req.user.last_name }`,
                "phone" : req.user.phone
            },
            "message" : "User logged out successfully"
        },
    }

    await auditService(audit_data, req.user.organization_id)

    sendResponse(res, 200, {}, "User logged out successfully");
});

const changePassword = asyncHandler(async (req, res) => {
    const user = await changePasswordService(req.body, req.user, req.ip)
    if(user){
        const audit_data = {
            "ip": req.ip,
            "action" : 'change_password',
            "audit_record" :{
                "updated_by" : {
                    "email" :req.user.email,
                    "name" : `${req.user.first_name } ${req.user.last_name }`,
                    "phone" : req.user.phone
                },
                ...user,
                "message" : "Password Change"
            },
        }

        await auditService(audit_data, req.user.organization_id)
        sendResponse(res, 200, user, "Password Change")
    }else{
        const audit_data = {
            "ip": req.ip,
            "action" : 'change_password_failed',
            "audit_record" :{
                "updated_by" : {
                    "email" :req.user.email,
                    "name" : `${req.user.first_name } ${req.user.last_name }`,
                    "phone" : req.user.phone
                },
                ...user,
                "message" : "Bad requests"
            },
        }
        await auditService(audit_data, req.user.organization_id)
        throw new ApiError(400, "Bad request")
    }
})


const sendOtp = asyncHandler(async (req, res) => {

    const { email } = req.body;

    // CHECK USER
    const [userExist] =
        await userExistbyemailService(email);

    if (!userExist) {

        throw new ApiError(
            404,
            "User not found"
        );
    }

    // GENERATE OTP
    const otp =
        generateOTP();

    // SAVE OTP
    await sql`

        INSERT INTO "EmailOtp"
        (
            email,
            otp,
            expires_at
        )

        VALUES
        (
            ${email},
            ${otp},
            NOW() + INTERVAL '5 minutes'
        )

        ON CONFLICT (email)

        DO UPDATE SET
            otp = EXCLUDED.otp,
            expires_at = EXCLUDED.expires_at

    `;

    // SEND EMAIL
    await sendEmail({

        to: email,

        subject: "Resend OTP",

        html: `
            <div style="
                font-family: Arial;
                max-width:500px;
                margin:auto;
                padding:30px;
                text-align:center;
                border:1px solid #ddd;
                border-radius:10px;
            ">

                <h2>
                    OTP Verification
                </h2>

                <p>
                    Your OTP is:
                </p>

                <h1 style="
                    letter-spacing:5px;
                    color:#8b1a30;
                ">
                    ${otp}
                </h1>

                <p>
                    Valid for 5 minutes
                </p>

            </div>
        `
    });

    sendResponse(
        res,
        200,
        [],
        "OTP resent successfully"
    );
});


export const setupAuthenticator = asyncHandler(async (req, res) => {

    const result = await setupAuthenticatorService(
        req.user.id,
        req.user.email
    );

    sendResponse(
        res,
        200,
        result,
        "Scan QR with your authenticator app"
    );

});


export const verifySetup = asyncHandler(async (req, res) => {

    const { otp } = req.body;

    await verifySetupService(req.user.id, otp);

    sendResponse(
        res,
        200,
        {},
        "Authenticator enabled successfully"
    );

});


export const verifyAuthenticator = asyncHandler(async (req, res) => {

    const { loginToken, otp } = req.body;

    let payload;

    try {

        payload = jwt.verify(
            loginToken,
            process.env.JWT_SECRET
        );

    } catch {

        throw new ApiError(
            401,
            "Login session expired"
        );

    }

    if (payload.purpose !== "2fa") {
        throw new ApiError(
            401,
            "Invalid login token"
        );
    }

    const [user] = await sql`
        SELECT *
        FROM "Users"
        WHERE id=${payload.userId}
    `;

    if (!user || !user.is_2fa_enabled || !user.totp_secret) {
        throw new ApiError(
            401,
            "Authenticator is not enabled for this account"
        );
    }

    const valid = authenticator.verify({
        token: otp,
        secret: user.totp_secret
    });

    if (!valid) {
        throw new ApiError(
            401,
            "Invalid authenticator code"
        );
    }

    setAuthCookie(res, user);
    const profile = await getMeService(user.id);

    sendResponse(
        res,
        200,
        {
            user: profile[0]
        },
        "Login successful"
    );

});


// const verifyOtp = asyncHandler(async (req, res) => {
//     const {otp, email} = req.body

//     const result = await sql`

//         SELECT *

//         FROM email_otp

//         WHERE email = ${email}

//         AND otp = ${otp}

//         AND expires_at > NOW()

//         LIMIT 1
//     `;

//     if(result.length === 0){
        
        
//         throw new ApiError( 401, "OTP is invalid or Expired")
        
//     }
//     else{
//         sendResponse(res,200, result,"OTP is verified" )
//     }
// })

const verifyOtp = asyncHandler(async (req, res) => {

    const { otp, email } = req.body;

    // VERIFY OTP
    const result = await sql`

        SELECT *

        FROM "EmailOtp"

        WHERE email = ${email}

        AND otp = ${otp}

        AND expires_at > NOW()

        LIMIT 1

    `;

    if (result.length === 0) {

        throw new ApiError(
            401,
            "OTP is invalid or expired"
        );
    }

    // GET USER
    const [user] = await userExistbyemailService(email);

    if (!user) {
        throw new ApiError(
            404,
            "User not found"
        );
    }

    setAuthCookie(res, user);

    // DELETE OTP AFTER SUCCESS
    await sql`
        DELETE FROM "EmailOtp"
        WHERE email = ${email}
    `;

    const profile = await getMeService(user.id);

    sendResponse(
        res,
        200,
        profile[0],
        `Welcome back, ${profile[0].first_name}`
    );
});

// const calculateDBStorage = asyncHandler(async (req, res) => {
//     const storage = await calculateDBStorageService()
//     sendResponse(res, 200, storage, "Storage calculated")
// })

const disableMFA = asyncHandler(async (req, res) => {

    const { password, otp } = req.body;

    await disableMFAService(
        req.user.id,
        password,
        otp
    );

    sendResponse(
        res,
        200,
        {},
        "Authenticator MFA disabled"
    );

});

const askAuthenticationWays = asyncHandler(async (req, res) => {
    const auth_ways = await askAuthenticationWaysService(req.body)
    sendResponse(res, 201, auth_ways, "Please select an option to proceed")
})

const resetPassword = asyncHandler(async (req, res) => {
    const reset = await resetPasswordService(req.body)
    sendResponse(res, 200, reset, "Password reset successfully")
})

const verifyOTP = asyncHandler(async (req, res) => {
    const { otp, email } = req.body;

    // VERIFY OTP

    const [user] = await userExistbyemailService(email);

    if (!user) {
        throw new ApiError(
            404,
            "User not found"
        );
    }
    const result = await sql`

        SELECT *

        FROM "EmailOtp"

        WHERE email = ${email}

        AND otp = ${otp}

        AND expires_at > NOW()

        LIMIT 1

    `;

    if (result.length === 0) {

        throw new ApiError(
            401,
            "OTP is invalid or expired"
        );
    }
    // await sql`
    //     DELETE FROM "EmailOtp"
    //     WHERE email = ${email}
    // `;
    sendResponse(
        res,
        200,
        result,
        `OTP verified successfully`
    );
})

const setAuthenticationWays = asyncHandler(async (req, res) => {
    const {user_id} = req.params
    const updatedUser = await setAuthenticationWaysService(
      req.body,
      user_id
    );

    // Empty request: no response and no database update
    if (!updatedUser) {
      return;
    }
    sendResponse(res, 201, updatedUser, "Authentication settings updated successfully")
})



export{
    getMe,
    registerUser,
    loginUser,
    logoutUser,
    changePassword,
    updateMe,
    sendOtp,verifyOtp,
    disableMFA,
    askAuthenticationWays,
    resetPassword,
    verifyOTP,
    setAuthenticationWays
    
}