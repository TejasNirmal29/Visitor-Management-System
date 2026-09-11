import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  Shield,
  KeyRound,
  ArrowLeft,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useLazyGetMeQuery,
  useSendOtpMutation,
  useVerifyOtpMutation,
  useOtpVerifyMutation,
  useVerifyAuthenticatorMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
} from "@/lib/features/auth/authApi";
import { useDispatch } from "react-redux";
import { setUser } from "@/lib/features/auth/authSlice";
import { homePathForRole } from "@/contants";
import type { User } from "@/types";
import { Button } from "@/components/ui/button";
import { CustomInputField } from "@/components/form/FormFields";
import { Spinner } from "@/components/ui/spinner";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";
import { toast } from "sonner";
import OTPVerification from "@/components/OTPVerification/index";

// ==================== SCHEMAS ====================
const forgotPasswordSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

const resetPasswordSchema = z
  .object({
    newPassword: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z
      .string()
      .min(8, "Password must be at least 8 characters"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

type ForgotFormValues = z.infer<typeof forgotPasswordSchema>;
type ResetFormValues = z.infer<typeof resetPasswordSchema>;

type OptionType = "reset-password" | "send-otp" | "mfa";
type StepType = "email" | "options" | "otp" | "reset" | "authenticator";

interface ForgotPasswordResponse {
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

// ==================== SESSION STORAGE KEYS ====================
const STORAGE_KEY = "forgot_password_state";

interface PersistedState {
  step: StepType;
  email: string;
  selectedOption: OptionType | null;
  userData: ForgotPasswordResponse["data"] | null;
  isOTPVerified: boolean;
  loginToken: string;
}

// ==================== COMPONENT ====================
export default function ForgetPassword() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // ==================== UI STATES ====================
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [selectedOption, setSelectedOption] = useState<OptionType | null>(null);
  const [step, setStep] = useState<StepType>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [resendTimer, setResendTimer] = useState(30);
  const [loginToken, setLoginToken] = useState("");
  const [isOTPVerified, setIsOTPVerified] = useState(false);
  const [userData, setUserData] = useState<
    ForgotPasswordResponse["data"] | null
  >(null);
  const [isRestoring, setIsRestoring] = useState(true);

  // ==================== API HOOKS ====================
  const [sendOtp, { isLoading: sendOtpLoading }] = useSendOtpMutation();
  const [verifyOtp, { isLoading: verifyOtpLoading }] = useVerifyOtpMutation();
  const [OtpVerify, { isLoading: OtpverifyLoading }] = useOtpVerifyMutation();
  const [verifyAuthenticator, { isLoading: authenticatorLoading }] =
    useVerifyAuthenticatorMutation();
  const [forgotPassword, { isLoading: forgotLoading }] =
    useForgotPasswordMutation();
  const [resetPassword, { isLoading: resetLoading }] =
    useResetPasswordMutation();
  const [getMe] = useLazyGetMeQuery();

  // ==================== FORMS ====================
  const { handleSubmit: handleForgotSubmit, control: forgotControl } =
    useForm<ForgotFormValues>({
      resolver: zodResolver(forgotPasswordSchema),
      defaultValues: { email: "" },
    });

  const { handleSubmit: handleResetSubmit, control: resetControl } =
    useForm<ResetFormValues>({
      resolver: zodResolver(resetPasswordSchema),
      defaultValues: { newPassword: "", confirmPassword: "" },
    });

  // ==================== PERSISTENCE: RESTORE ====================
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved: PersistedState = JSON.parse(raw);
        setStep(saved.step);
        setEmail(saved.email);
        setSelectedOption(saved.selectedOption);
        setUserData(saved.userData);
        setIsOTPVerified(saved.isOTPVerified);
        setLoginToken(saved.loginToken);
      }
    } catch (err) {
      console.error("Failed to restore forgot password state", err);
    } finally {
      setIsRestoring(false);
    }
  }, []);

  // ==================== PERSISTENCE: SAVE ====================
  useEffect(() => {
    if (isRestoring) return;

    if (step === "email" && !email) {
      sessionStorage.removeItem(STORAGE_KEY);
      return;
    }

    const state: PersistedState = {
      step,
      email,
      selectedOption,
      userData,
      isOTPVerified,
      loginToken,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [
    step,
    email,
    selectedOption,
    userData,
    isOTPVerified,
    loginToken,
    isRestoring,
  ]);

  // ==================== RESET STATE HELPER ====================
  const resetAllState = () => {
    setStep("email");
    setEmail("");
    setSelectedOption(null);
    setUserData(null);
    setIsOTPVerified(false);
    setLoginToken("");
    setOtp(["", "", "", "", "", ""]);
    sessionStorage.removeItem(STORAGE_KEY);
  };

  // ==================== HANDLE EMAIL SUBMISSION ====================
  const handleEmailSubmit = async (data: ForgotFormValues) => {
    try {
      const response = (await forgotPassword({
        email: data.email,
      }).unwrap()) as ForgotPasswordResponse;

      if (response.success) {
        setEmail(data.email);
        setUserData(response.data);
        setStep("options");
        // toast.success("Please select an option to proceed");
      }
    } catch (err) {
      console.error("Failed to process email:", err);
      // toast.error("Failed to process request. Please try again.");
    }
  };

  // ==================== HANDLE OPTION SELECTION ====================
  const handleOptionSelect = (option: OptionType) => {
    setSelectedOption(option);
    setOtp(["", "", "", "", "", ""]);
    setResendTimer(30);
    setIsOTPVerified(false);

    if (option === "reset-password") {
      // Go straight to the reset form, which includes OTP input at top
      setStep("reset");
      handleSendOtpForOption("reset-password");
    } else if (option === "send-otp") {
      setStep("otp");
      handleSendOtpForOption("send-otp");
    } else if (option === "mfa") {
      handleMFAInitiation();
    }
  };

  // ==================== SEND OTP ====================
  const handleSendOtpForOption = async (option: OptionType) => {
    try {
      await sendOtp({
        email,
        type: option === "reset-password" ? "reset" : "verification",
      }).unwrap();
      // toast.success("OTP sent successfully to your email");
    } catch (err) {
      console.error("Failed to send OTP:", err);
      // /toast.error("Failed to send OTP. Please try again.");
    }
  };

  // ==================== MFA INITIATION ====================
  const handleMFAInitiation = async () => {
    try {
      setLoginToken("demo-login-token");
      setStep("authenticator");
      // toast.info("Please enter your authenticator code");
    } catch (err) {
      console.error("Failed to initiate MFA:", err);
      // toast.error("Failed to initiate MFA. Please try again.");
    }
  };

  // ==================== VERIFY OTP (for send-otp) ====================
  const handleVerifyOtp = async () => {
    try {
      const otpValue = otp.join("");

      await verifyOtp({
        email,
        otp: otpValue,
        type: "verification",
      }).unwrap();

      setIsOTPVerified(true);
      // toast.success("OTP verified successfully!");
      setTimeout(() => {
        resetAllState();
        navigate("/");
      }, 1500);
    } catch (err) {
      console.error("OTP verification failed", err);
      // toast.error("Invalid OTP. Please try again.");
    }
  };

  // ==================== VERIFY OTP (for reset-password) ====================
  const handleVerifyOtpForReset = async () => {
    try {
      const otpValue = otp.join("");

      await OtpVerify({
        email,
        otp: otpValue,
        type: "reset",
      }).unwrap();

      setIsOTPVerified(true);
      // toast.success("OTP verified. Please set your new password.");
    } catch (err) {
      console.error("OTP verification failed", err);
      // toast.error("Invalid OTP. Please try again.");
    }
  };

  // ==================== VERIFY AUTHENTICATOR ====================
  const handleVerifyAuthenticator = async () => {
    try {
      const response = await verifyAuthenticator({
        loginToken,
        otp: otp.join(""),
      }).unwrap();

      let authenticatedUser = response?.data?.user;
      if (!authenticatedUser) {
        try {
          const meResponse = await getMe(undefined).unwrap();
          authenticatedUser = meResponse?.data;
        } catch {
          // ignore
        }
      }

      if (!authenticatedUser?.role) {
        toast.error(
          "Authenticator was verified, but the server did not establish an authenticated session.",
        );
        return;
      }

      const user = authenticatedUser as User;
      dispatch(setUser(user));
      sessionStorage.removeItem(STORAGE_KEY);
      navigate(homePathForRole(user.role), { replace: true });
    } catch (err) {
      console.error("Authenticator verification failed", err);
      // toast.error("Invalid authenticator code. Please try again.");
    }
  };

  // ==================== RESET PASSWORD ====================
  const handleResetPassword = async (data: ResetFormValues) => {
    try {
      if (!isOTPVerified) {
        toast.error("Please verify the OTP before resetting your password.");
        return;
      }

      await resetPassword({
        email,
        otp: otp.join(""),
        newPassword: data.newPassword,
        confirmPassword: data.confirmPassword,
      }).unwrap();

      // toast.success(
      //   "Password reset successfully! Please login with your new password.",
      // );
      resetAllState();
      navigate("/", { replace: true });
    } catch (err) {
      console.error("Password reset failed", err);
      // toast.error("Failed to reset password. Please try again.");
    }
  };

  // ==================== RESEND OTP ====================
  const handleResendOtp = async () => {
    try {
      await sendOtp({
        email,
        type: selectedOption === "reset-password" ? "reset" : "verification",
      }).unwrap();

      setOtp(["", "", "", "", "", ""]);
      setResendTimer(30);
      // toast.success("OTP resent successfully");
    } catch (err) {
      console.error("Failed to resend OTP:", err);
      // toast.error("Failed to resend OTP. Please try again.");
    }
  };

  // ==================== TIMER ====================
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if ((step === "otp" || step === "authenticator" || step === "reset") && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [step, resendTimer]);

  // ==================== OPTIONS LOGIC ====================
  const shouldShowOption = (option: OptionType) => {
    if (option === "reset-password") return true;
    if (option === "send-otp")
      return userData?.is_otp_authentication_email === true;
    if (option === "mfa") return userData?.is_2fa_enabled === true;
    return false;
  };

  const getAvailableOptions = () => {
    const options = [];
    if (shouldShowOption("reset-password")) {
      options.push({
        id: "reset-password" as OptionType,
        title: "Reset Password",
        description: "Verify OTP and set a new password",
        icon: KeyRound,
      });
    }
    if (shouldShowOption("send-otp")) {
      options.push({
        id: "send-otp" as OptionType,
        title: "Send OTP on Email",
        description: "Get verification code via email",
        icon: Mail,
      });
    }
    if (shouldShowOption("mfa")) {
      options.push({
        id: "mfa" as OptionType,
        title: "MFA Verification",
        description: "Authenticator app verification",
        icon: Shield,
      });
    }
    return options;
  };

  // ==================== RENDER: LOADING (RESTORING) ====================
  if (isRestoring) {
    return (
      <div
        className="w-full min-h-screen flex flex-col items-center justify-center px-4 py-6"
        style={{
          background: `radial-gradient(circle at 50% 0%, var(--color-maroon) 0%, var(--color-maroon-dark) 100%)`,
        }}
      >
        <div className="bg-white rounded-2xl w-full max-w-sm min-h-[450px] flex flex-col items-center justify-center p-6">
          <Spinner className="text-maroon" />
          <p className="text-sm text-[#7a7a8a] mt-3">Loading...</p>
        </div>
      </div>
    );
  }

  // ==================== RENDER FUNCTIONS (NOT COMPONENTS) ====================

  // ----- Options Selection -----
  const renderOptionsSelection = () => {
    const availableOptions = getAvailableOptions();

    if (availableOptions.length === 0) {
      return (
        <div className="space-y-4">
          <p className="text-center text-[#7a7a8a]">
            No authentication methods available for this account.
          </p>
          <Button
            onClick={resetAllState}
            className="w-full py-3.5 text-white text-sm font-semibold rounded-[10px]"
            style={{ background: "linear-gradient(135deg, #8b1a30, #6b1223)" }}
          >
            Go Back
          </Button>
        </div>
      );
    }

    return (
      <>
        <div>
          <h3 className="text-center font-semibold text-lg">
            Choose Verification Method
          </h3>
          <p className="text-center text-sm text-[#7a7a8a] leading-5 mt-1 mb-6">
            Select how you'd like to verify your identity for{" "}
            <span className="font-medium text-[#1a1a2e]">{email}</span>
          </p>
        </div>

        <div className="space-y-3">
          {availableOptions.map((option) => (
            <button
              key={option.id}
              onClick={() => handleOptionSelect(option.id)}
              className="w-full flex items-center gap-3 p-4 border-2 border-[#e8e8f0] rounded-xl hover:border-maroon transition-all group"
            >
              <div className="p-2 rounded-lg bg-maroon/10 text-maroon group-hover:bg-maroon group-hover:text-white transition-colors">
                <option.icon size={20} />
              </div>
              <div className="text-left">
                <p className="font-semibold text-sm text-[#1a1a2e]">
                  {option.title}
                </p>
                <p className="text-xs text-[#7a7a8a]">{option.description}</p>
              </div>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={resetAllState}
          className="block mx-auto text-xs font-medium text-[#7a7a8a] hover:text-maroon transition-colors mt-4"
        >
          ← Use a different email
        </button>
      </>
    );
  };

  // ----- Email Input -----
  const renderEmailInput = () => (
    <form
      onSubmit={handleForgotSubmit(handleEmailSubmit)}
      className="space-y-4"
    >
      <div>
        <h3 className="text-center font-semibold text-lg">Forgot Password</h3>
        <p className="text-center text-sm text-[#7a7a8a] leading-5 mt-1">
          Enter your email to find available authentication methods
        </p>
      </div>

      <CustomInputField<ForgotFormValues>
        name="email"
        label="Email"
        type="email"
        placeholder="arjun.j@gmail.com"
        control={forgotControl}
        icon={Mail}
      />

      <Button
        type="submit"
        disabled={forgotLoading}
        className="w-full py-3.5 text-white text-sm font-semibold rounded-[10px] tracking-wide cursor-pointer border-none transition-all duration-150"
        style={{
          background: "linear-gradient(135deg, #8b1a30, #6b1223)",
          boxShadow: "0 4px 18px rgba(139,26,48,0.32)",
        }}
      >
        {forgotLoading ? (
          <div className="flex items-center justify-center gap-2">
            <Spinner className="text-white" />
            Checking...
          </div>
        ) : (
          "Continue"
        )}
      </Button>

      <div className="text-center">
        <Link
          to="/"
          className="text-xs text-[#7a7a8a] hover:text-maroon transition-colors"
        >
          ← Back to Sign In
        </Link>
      </div>
    </form>
  );

  // ----- OTP Screen (for send-otp) -----
  const renderOTPScreen = () => (
    <div className="flex flex-col gap-2">
      <div className="mb-1">
        <h3 className="text-center font-semibold text-lg">Verify OTP</h3>
        <p className="text-center text-sm text-[#7a7a8a] leading-5 mt-1">
          Enter the 6-digit OTP sent to{" "}
          <span className="font-medium text-[#1a1a2e]">{email}</span>
        </p>
      </div>

      <OTPVerification
        otp={otp}
        setOtp={setOtp}
        handleVerifyOtp={handleVerifyOtp}
        handleResendOtp={handleResendOtp}
        verifyButtonText="Verify"
        verifyOtpLoading={verifyOtpLoading}
        resendLoading={sendOtpLoading}
        resendTimer={resendTimer}
        showResend={true}
      />

      <div className="mt-2 text-center">
        <button
          type="button"
          onClick={() => setStep("options")}
          className="text-xs font-medium text-[#7a7a8a] hover:text-maroon transition-colors"
        >
          ← Back to options
        </button>
      </div>
    </div>
  );

  // ----- Authenticator Screen (for MFA) -----
  const renderAuthenticatorScreen = () => (
    <div className="flex flex-col gap-2">
      <div className="mb-1">
        <h3 className="text-center font-semibold text-lg">
          Authenticator Verification
        </h3>
        <p className="text-center text-sm text-[#7a7a8a] leading-5 mt-1">
          Open your authenticator app and enter the 6-digit code for{" "}
          <span className="font-medium text-[#1a1a2e]">{email}</span>
        </p>
      </div>

      <OTPVerification
        otp={otp}
        setOtp={setOtp}
        handleVerifyOtp={handleVerifyAuthenticator}
        verifyButtonText="Verify & Sign In"
        verifyOtpLoading={authenticatorLoading}
        showResend={false}
      />

      <div className="mt-2 text-center">
        <button
          type="button"
          onClick={() => setStep("options")}
          className="text-xs font-medium text-[#7a7a8a] hover:text-maroon transition-colors"
        >
          ← Back to options
        </button>
      </div>
    </div>
  );

  // ----- Reset Password Form (with OTP inline) -----
  const renderResetPasswordForm = () => (
    <form
      onSubmit={handleResetSubmit(handleResetPassword)}
      className="space-y-4"
    >
      <div>
        <h3 className="text-center font-semibold text-lg">Reset Password</h3>
        <p className="text-center text-sm text-[#7a7a8a] leading-5 mt-1">
          Verify the OTP sent to{" "}
          <span className="font-medium text-[#1a1a2e]">{email}</span> and set
          your new password
        </p>
      </div>

      {/* OTP Input - inline in reset form */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-[#1a1a2e] text-center">
          Enter OTP
        </p>
        <OTPVerification
          otp={otp}
          setOtp={setOtp}
          handleVerifyOtp={handleVerifyOtpForReset}
          handleResendOtp={handleResendOtp}
          verifyButtonText="Verify OTP"
          verifyOtpLoading={OtpverifyLoading}
          resendLoading={sendOtpLoading}
          resendTimer={resendTimer}
          showResend={true}
        />
      </div>

      {/* Divider */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-[#e8e8f0]" />
        <span className="text-xs font-semibold text-[#b0b0c0]">
          {isOTPVerified ? "OTP VERIFIED" : "VERIFY OTP TO ENABLE"}
        </span>
        <div className="flex-1 h-px bg-[#e8e8f0]" />
      </div>

      {/* Password fields - disabled until OTP verified */}
      <div className="space-y-3">
        <CustomInputField<ResetFormValues>
          name="newPassword"
          label="New Password"
          type={showPw ? "text" : "password"}
          placeholder="Enter new password"
          control={resetControl}
          icon={Lock}
          disabled={!isOTPVerified}
          rightElement={
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="flex items-center text-gray-400 hover:text-maroon"
            >
              {showPw ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
          }
        />

        <CustomInputField<ResetFormValues>
          name="confirmPassword"
          label="Confirm Password"
          type={showConfirmPw ? "text" : "password"}
          placeholder="Confirm new password"
          control={resetControl}
          icon={Lock}
          disabled={!isOTPVerified}
          rightElement={
            <button
              type="button"
              onClick={() => setShowConfirmPw((v) => !v)}
              className="flex items-center text-gray-400 hover:text-maroon"
            >
              {showConfirmPw ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
          }
        />
      </div>

      <Button
        type="submit"
        disabled={resetLoading || !isOTPVerified}
        className="w-full py-3.5 text-white text-sm font-semibold rounded-[10px] tracking-wide cursor-pointer border-none transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "linear-gradient(135deg, #8b1a30, #6b1223)",
          boxShadow: "0 4px 18px rgba(139,26,48,0.32)",
        }}
      >
        {resetLoading ? (
          <div className="flex items-center justify-center gap-2">
            <Spinner className="text-white" />
            Resetting...
          </div>
        ) : (
          "Reset Password"
        )}
      </Button>

      <button
        type="button"
        onClick={() => setStep("options")}
        className="block mx-auto text-xs font-medium text-[#7a7a8a] hover:text-maroon transition-colors"
      >
        ← Back to options
      </button>
    </form>
  );

  // ==================== MAIN RENDER ====================
  return (
    <div
      className="w-full min-h-screen flex flex-col items-center justify-center relative overflow-hidden px-4 py-6"
      style={{
        background: `radial-gradient(circle at 50% 0%, var(--color-maroon) 0%, var(--color-maroon-dark) 100%)`,
      }}
    >
      <div className="bg-white rounded-2xl w-full max-w-sm min-h-[450px] animate-fade-up flex flex-col p-6">
        {/* Logo */}
        {step === "email" && (
          <img
            src={getPublicAssetUrl("/iravya-logo.png")}
            alt="Iravya logo"
            width={140}
            height={140}
            loading="eager"
            decoding="async"
            className="text-center mx-auto mb-4"
          />
        )}

        {/* Back button (for non-email steps) */}
        {step !== "email" && (
          <button
            type="button"
            onClick={() => {
              if (step === "options") resetAllState();
              else setStep("options");
            }}
            className="flex items-center gap-1 text-xs font-medium text-[#7a7a8a] hover:text-maroon transition-colors mb-4 self-start"
          >
            <ArrowLeft size={14} />
            Back
          </button>
        )}

        {/* Dynamic Content - called as functions, NOT rendered as <Components /> */}
        {step === "email" && renderEmailInput()}
        {step === "options" && renderOptionsSelection()}
        {step === "otp" && renderOTPScreen()}
        {step === "authenticator" && renderAuthenticatorScreen()}
        {step === "reset" && renderResetPasswordForm()}

        {/* Footer */}
        <p className="text-xs text-center font-semibold text-muted-foreground mt-5">
          Powered by <span className="text-maroon-dark">Iravya</span>
        </p>
      </div>
    </div>
  );
}