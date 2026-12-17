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
    token: string;
    newPassword: string;
    confirmPassword: string;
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

export interface RecoveryContactsResponse {
    recovery_email: string | null;
    recovery_phone: string | null;
    is_recovery_email_verified: boolean;
    is_recovery_phone_verified: boolean;
    is_admin_mandate: boolean;
    recovery_mandate_pending: boolean;
}

export interface SendRecoveryOtpPayload {
    type: "email";
    value: string;
    password: string;
    authenticatorCode?: string;
}

export interface MfaRecoveryRequest {
    id: string;
    created_at: string;
    expires_at: string;
    email: string;
    first_name: string;
    last_name: string;
    role: string;
    organization_name: string | null;
}

export interface VerifyRecoveryOtpPayload {
    type: "email" | "phone";
    value: string;
    otp: string;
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

export interface DeviceSession {
  id: string;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  is_current: boolean;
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

export type CheckoutPlan = {
  id: string;
  tier: string;
  name: string;
  type: string;
  description: string;
  price: number;
  list_price: number | null;
  billing_interval: "month" | "year";
  trial_days: number;
  no_of_users: number | null;
  no_of_admins: number | null;
  no_of_visitors: number | null;
  storage_gb: number | null;
  support: string | null;
  features: Record<string, boolean> | string[];
  currency_prices: Partial<Record<"INR" | "EUR" | "USD" | "JPY" | "GBP", number>>;
  requires_quote?: boolean;
  is_public?: boolean;
};

export type EnterpriseQuoteRequestPayload = {
  organization_name: string;
  contact_name: string;
  contact_email: string;
  phone: string;
  requested_users: number;
  requested_admins: number;
  expected_visitors_per_month: number;
  requested_storage_gb: number;
  billing_interval: "month" | "year";
  requirements?: string;
};

export type SignupCheckoutPayload = {
  name: string;
  slug: string;
  email: string;
  phone: string;
  gstin?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  planId: string;
  tier: string;
  currency: "INR" | "EUR" | "USD" | "JPY" | "GBP";
  admin_first_name: string;
  admin_last_name: string;
  admin_email: string;
  admin_phone: string;
  admin_password: string;
};

export type SignupTrialPayload = Omit<SignupCheckoutPayload, "planId" | "tier" | "currency"> & {
  planId?: string;
  tier?: string;
  currency?: "INR" | "EUR" | "USD" | "JPY" | "GBP";
};

export type SignupTrialResponse = {
  organization_id: string;
  slug: string;
  admin_email: string;
  trial_ends_on: string;
  plan_name: string;
};

export type SignupCheckoutResponse = {
  signup_id: string;
  subscription_id: string;
  razorpay_response: Record<string, unknown>;
  key_id: string;
  organization_name: string;
  plan_name: string;
  price: number;
  taxable_amount: number;
  tax_rate_bps: number;
  tax_amount: number;
  gross_amount: number;
  tax_jurisdiction: string;
  currency: "INR" | "EUR" | "USD" | "JPY" | "GBP";
  billing_interval: "month" | "year";
  quantity: number;
  trial_days: number;
  trial_previously_used: boolean;
  prefill: { name: string; email: string; contact: string };
};

interface AuthenticationWaysData {
  user_id: string;
  is_otp_authentication_email?: boolean;
}

export const authApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getSignupPlans: builder.query<CheckoutPlan[], void>({
            query: () => ({ url: "/api/v1/auth/signup/plans" }),
            transformResponse: (response: AuthApiResponse<CheckoutPlan[]>) => response.data,
            extraOptions: { skipToast: true },
        }),

        submitEnterpriseQuoteRequest: builder.mutation<{ request_id: string }, EnterpriseQuoteRequestPayload>({
            query: (body) => ({ url: "/api/v1/auth/signup/enterprise-quote", method: "POST", body }),
            transformResponse: (response: AuthApiResponse<{ request_id: string }>) => response.data,
            extraOptions: { skipToast: true },
        }),

        createTrialSignup: builder.mutation<SignupTrialResponse, SignupTrialPayload>({
            query: (body) => ({ url: "/api/v1/auth/signup/trial", method: "POST", body }),
            transformResponse: (response: AuthApiResponse<SignupTrialResponse>) => response.data,
            extraOptions: { skipToast: true },
        }),

        createSignupCheckout: builder.mutation<SignupCheckoutResponse, SignupCheckoutPayload>({
            query: (body) => ({ url: "/api/v1/auth/signup/checkout", method: "POST", body }),
            transformResponse: (response: AuthApiResponse<SignupCheckoutResponse>) => response.data,
            extraOptions: { skipToast: true },
        }),

        verifySignupPayment: builder.mutation<{ completed: boolean; processing?: boolean; failed?: boolean; reason?: string }, {
            signup_id: string;
            razorpay_payment_id: string;
            razorpay_subscription_id: string;
            razorpay_signature: string;
        }>({
            query: (body) => ({ url: "/api/v1/auth/signup/verify", method: "POST", body }),
            transformResponse: (response: AuthApiResponse<{ completed: boolean; processing?: boolean; failed?: boolean; reason?: string }>) => response.data,
            extraOptions: { skipToast: true },
        }),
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

        getDeviceSessions: builder.query<AuthApiResponse<{ sessions: DeviceSession[] }>, void>({
            query: () => ({ url: "/api/v1/auth/sessions" }),
            providesTags: ["Auth"],
        }),

        revokeDeviceSession: builder.mutation<AuthApiResponse<{ current_session_revoked: boolean }>, string>({
            query: (sessionId) => ({ url: `/api/v1/auth/sessions/${sessionId}`, method: "DELETE" }),
            invalidatesTags: ["Auth"],
        }),

        logoutAllDevices: builder.mutation<AuthApiResponse<unknown>, { password: string; otp?: string }>({
            query: (body) => ({ url: "/api/v1/auth/sessions/logout-all", method: "POST", body }),
            extraOptions: { skipToast: true },
            async onQueryStarted(_, { dispatch, queryFulfilled }) {
                try {
                    await queryFulfilled;
                    dispatch(clearUser());
                    dispatch(api.util.resetApiState());
                } catch {
                    // Keep the current page and credentials intact when verification fails.
                }
            },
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

            extraOptions: { skipToast: true },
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

        enableAuthenticator: builder.mutation<AuthApiResponse<{ backupCodes: string[] }>, { otp: string }>({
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
        backupLogin: builder.mutation<AuthApiResponse<{ user: User }>, { loginToken: string; code: string }>({
            query: body => ({ url: "/api/v1/auth/login/backup-code", method: "POST", body }),
            extraOptions: { skipToast: true },
            invalidatesTags: ["Auth"],
        }),
        requestMfaRecovery: builder.mutation<unknown, { loginToken: string }>({
            query: body => ({ url: "/api/v1/auth/login/mfa-recovery", method: "POST", body }),
            extraOptions: { skipToast: true },
        }),
        regenerateBackupCodes: builder.mutation<AuthApiResponse<{ backupCodes: string[] }>, { password: string; otp: string }>({
            query: body => ({ url: "/api/v1/auth/mfa/backup-codes", method: "POST", body }),
        }),
        getMfaRecoveryRequests: builder.query<AuthApiResponse<MfaRecoveryRequest[]>, void>({
            query: () => "/api/v1/auth/mfa/recovery-requests",
            providesTags: ["Auth"],
        }),
        approveMfaRecovery: builder.mutation<unknown, { id: string; password: string; otp: string; identityVerified: boolean; reference: string }>({
            query: ({ id, ...body }) => ({ url: `/api/v1/auth/mfa/recovery-requests/${id}/approve`, method: "POST", body }),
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
            extraOptions: { skipToast: true },
            invalidatesTags: ["Auth"]

        }),

        setAuthWays: builder.mutation<unknown, AuthenticationWaysData>({
            query: ({ user_id, ...data }) => ({
                url: `/api/v1/auth/set-authentication-ways/${user_id}`,
                method: "PATCH",
                body: data,
            }),
        }),

        getRecoveryContacts: builder.query<RecoveryContactsResponse, void>({
            query: () => "/api/v1/auth/recovery-contacts",
            transformResponse: (res: { data: RecoveryContactsResponse }) => res.data,
            providesTags: ["Auth"],
        }),

        sendRecoveryOtp: builder.mutation<{ success: boolean; message: string; preview_code?: string }, SendRecoveryOtpPayload>({
            query: (body) => ({
                url: "/api/v1/auth/recovery-contacts/send-otp",
                method: "POST",
                body,
            }),
        }),

        verifyRecoveryOtp: builder.mutation<RecoveryContactsResponse, VerifyRecoveryOtpPayload>({
            query: (body) => ({
                url: "/api/v1/auth/recovery-contacts/verify-otp",
                method: "POST",
                body,
            }),
            transformResponse: (res: { data: RecoveryContactsResponse }) => res.data,
            invalidatesTags: ["Auth"],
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
    useGetSignupPlansQuery,
    useSubmitEnterpriseQuoteRequestMutation,
    useCreateTrialSignupMutation,
    useCreateSignupCheckoutMutation,
    useVerifySignupPaymentMutation,
    useSignInMutation,
    useSignUpMutation,
    useGetMeQuery,
    useGetDeviceSessionsQuery,
    useRevokeDeviceSessionMutation,
    useLogoutAllDevicesMutation,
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
    useBackupLoginMutation,
    useRequestMfaRecoveryMutation,
    useRegenerateBackupCodesMutation,
    useGetMfaRecoveryRequestsQuery,
    useApproveMfaRecoveryMutation,
    useLazyGetMeQuery,
    useForgotPasswordMutation,
    useResetPasswordMutation,
    useSetAuthWaysMutation,
    useGetRecoveryContactsQuery,
    useSendRecoveryOtpMutation,
    useVerifyRecoveryOtpMutation,
    // useConnectGoogleCalendarMutation
} = authApi
