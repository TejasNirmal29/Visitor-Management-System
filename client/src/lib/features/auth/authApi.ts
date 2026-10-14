import { api } from "../api";
import { clearUser } from "./authSlice";
import type { User } from "@/types";

interface AuthApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data: T;
}

export interface AuthWaysPayload {
  email: string;
}

export interface AuthWaysResponse {
  statusCode: number;
  data: {
    
    id: string;
    email: string;
    is_otp_authentication_email: boolean;
    is_2fa_enabled: boolean;
  };
  message: string;
  success: boolean;
}

 export interface ResetPasswordPayload{
    otp?: string,
    newPassword?: string
    confirmPassword? : string
    email: string
 }
export interface ChangePasswordPayload {
    old_pass: string;
    new_pass: string;
}

export interface UpdateMePayload {
    first_name?: string;
    last_name?: string;
    phone?: string;
    birth_date?: string | null;
    position?: string;
    company?: string;
    department?: string;
}

export interface ProfileResponse {
    statusCode: number;
    success: boolean;
    message: string;

    data: {
        id: string;
        name: string;
        email: string;
        phone: string;
        birth_date: string | null;
        role: string;

        position?: string;
        company?: string;
        department?: string;
    };
}

export interface VerifyOtpPayload {
    email: string;
    otp: string;
    loginToken?: string;
     type?: string;
}

export interface SendOtpPayload {
    email: string;
    loginToken?: string;
     type?: string;
}

export interface SendOtpResponse {
    statusCode: number;
    success: boolean;
    message: string;
   
    data: [];
}

export interface AuthenticatorSetupResponse {
    statusCode: number;
    success: boolean;
    message: string;
    data: {
        qrCode: string;
        secret: string;
    };
}

export interface AuthenticatorVerifyPayload {
    loginToken: string;
    otp: string;
}

export interface SignUpPayload {
    first_name: string;
    last_name: string;
    email: string;
    password: string;
    phone?: string;
    birth_date?: string | null;
    role?: "super_admin";
}

interface AuthenticationWaysData {
  user_id: string;
  is_otp_authentication_email?: boolean;
}

export const authApi = api.injectEndpoints({
    endpoints: (builder) => ({
        signIn: builder.mutation<AuthApiResponse<User & { otpRequired?: boolean; requires2FA?: boolean; loginToken?: string }>, { email: string; password: string }>({
            query: (credentials) => ({
                url: "/api/v1/auth/signin",
                method: "POST",
                body: credentials,
            }),
            extraOptions: { skipToast: true },
            invalidatesTags: ['Auth']
        }),

        signUp: builder.mutation<unknown, SignUpPayload>({
            query: (body) => ({
                url: "/api/v1/auth/signup",
                method: "POST",
                body,
            }),
            invalidatesTags: ["PlatformAdmins"],
        }),

        getMe: builder.query({
            query: () => ({
                url: "/api/v1/auth/me"
            }),
            extraOptions: {
                skipToast: true
            },
            providesTags: ['Auth']
        }),

        signOut: builder.mutation<unknown, void>({
            query: () => ({
                url: "/api/v1/auth/signout",
                method: "POST"
            }),
            async onQueryStarted(_, { dispatch, queryFulfilled }) {
                try {
                    await queryFulfilled;
                    dispatch(clearUser());
                    // Purge all cached queries (including getMe) so stale
                    // data can't re-authenticate the user or leak to the next login.
                    dispatch(api.util.resetApiState());
                } catch (error) {
                    console.error("Logout failed:", error);
                }
            },

        }),

        verifyOtp: builder.mutation<
            AuthApiResponse<User>,
            VerifyOtpPayload
        >({
            query: (body) => ({
                url: "/api/v1/auth/verify-otp",
                method: "POST",
                body,
            }),
            extraOptions: { skipToast: true },

            invalidatesTags: ['Auth']
        }),

        OtpVerify: builder.mutation<
            unknown,
            VerifyOtpPayload
        >({
            query: (body) => ({
                url: "/api/v1/auth/otp-verify",
                method: "POST",
                body,
            }),

            invalidatesTags: ['Auth']
        }),

        // CHANGE PASSWORD
        changePassword: builder.mutation<
            ProfileResponse,
            ChangePasswordPayload
        >({
            query: (body) => ({
                url: "/api/v1/auth/change-password",
                method: "POST",
                body,
            }),
            extraOptions: { skipToast: true },
        }),

        // UPDATE PROFILE
        updateMe: builder.mutation<
            ProfileResponse,
            UpdateMePayload
        >({
            query: (body) => ({
                url: "/api/v1/auth/update-me",
                method: "PUT",
                body,
            }),
            extraOptions: { skipToast: true },
            invalidatesTags: ['Auth']
        }),


        sendOtp: builder.mutation<
            SendOtpResponse,
            SendOtpPayload
        >({
            query: (body) => ({
                url: "/api/v1/auth/send-otp",
                method: "POST",
                body,
            }),
            extraOptions: { skipToast: true },
        }),

        reauthenticateMfaSetup: builder.mutation<AuthApiResponse<{ reauthToken: string }>, { password: string }>({
            query: (body) => ({ url: "/api/v1/auth/2fa/reauthenticate", method: "POST", body }),
            extraOptions: { skipToast: true },
        }),
        setupAuthenticator: builder.mutation<AuthenticatorSetupResponse, { reauthToken: string }>({
            query: (body) => ({
                url: "/api/v1/auth/2fa/setup",
                method: "POST",
                body,
            }),
        }),
        cancelAuthenticatorSetup: builder.mutation<unknown, void>({
            query: () => ({ url: "/api/v1/auth/2fa/cancel-setup", method: "POST" }),
        }),

        enableAuthenticator: builder.mutation<unknown, { otp: string }>({
            query: (body) => ({
                url: "/api/v1/auth/2fa/enable",
                method: "POST",
                body,
            }),
            invalidatesTags: ["Auth"],
        }),

        disableMFA: builder.mutation<
            unknown,
            { password: string; otp: string }
        >({
            query: (body) => ({
                url: "/api/v1/auth/mfa/disable",
                method: "POST",
                body,
            }),
            invalidatesTags: ["Auth"],
        }),

        verifyAuthenticator: builder.mutation<AuthApiResponse<{ user?: User }>, AuthenticatorVerifyPayload>({
            query: (body) => ({
                url: "/api/v1/auth/login/verify",
                method: "POST",
                body,
            }),
            extraOptions: { skipToast: true },
            invalidatesTags: ["Auth"],
        }),

        ForgotPassword: builder.mutation<AuthWaysResponse, AuthWaysPayload>({
            query: (body) => ({
                url: "/api/v1/auth/ask-auth-ways",
                method: "POST",
                body,
            }),
            invalidatesTags: ["Auth"]
        }),

        ResetPassword: builder.mutation<unknown,ResetPasswordPayload>({
            query: (body) =>({
                url:"/api/v1/auth/reset-password",
                method: "PUT",
                body,
            }),
            invalidatesTags: ["Auth"]

        }),

        setAuthWays: builder.mutation<unknown, AuthenticationWaysData>({
            query: ({ user_id, ...data }) => ({
                url: `/api/v1/auth/set-authentication-ways/${user_id}`,
                method: "PATCH",
                body: data,
            }),
        }),

        // connectGoogleCalendar: builder.mutation<
        //     { url: string },
        //     string
        // >({
        //     query: (empEmail) => ({
        //         url: `/?email=${empEmail}`,
        //         method: "GET",
        //     }),
        // }),


    })
})

export const {
    useSignInMutation,
    useSignUpMutation,
    useGetMeQuery,
    useSignOutMutation,
    useChangePasswordMutation,
    useUpdateMeMutation,
    useVerifyOtpMutation,
    useOtpVerifyMutation,
    useSendOtpMutation,
    useSetupAuthenticatorMutation,
    useReauthenticateMfaSetupMutation,
    useCancelAuthenticatorSetupMutation,
    useEnableAuthenticatorMutation,
    useDisableMFAMutation,
    useVerifyAuthenticatorMutation,
    useLazyGetMeQuery,
    useForgotPasswordMutation,
    useResetPasswordMutation,
    useSetAuthWaysMutation
    // useConnectGoogleCalendarMutation
} = authApi
