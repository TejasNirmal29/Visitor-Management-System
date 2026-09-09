import {
  Eye,
  EyeOff,
  UserRound,
  Lock,
  Mail,
  Shield,
  KeyRound,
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
import OTPVerification from "@/components/OTPVerification";

// Schema for forget password
const forgotPasswordSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

// Schema for reset password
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

export default function ForgetPassword() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // UI States
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [selectedOption, setSelectedOption] = useState<OptionType | null>(null);
  const [step, setStep] = useState<StepType>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [resendTimer, setResendTimer] = useState(30);
  const [loginToken, setLoginToken] = useState("");
  const [userData, setUserData] = useState<
    ForgotPasswordResponse["data"] | null
  >(null);

  // API Hooks
  const [sendOtp, { isLoading: sendOtpLoading }] = useSendOtpMutation();
  const [verifyOtp, { isLoading: verifyOtpLoading }] = useVerifyOtpMutation();
  const [verifyAuthenticator, { isLoading: authenticatorLoading }] =
    useVerifyAuthenticatorMutation();
  const [forgotPassword, { isLoading: forgotLoading }] =
    useForgotPasswordMutation();
  const [resetPassword, { isLoading: resetLoading }] =
    useResetPasswordMutation();
  const [getMe] = useLazyGetMeQuery();

  // Forms
  const { handleSubmit: handleForgotSubmit, control: forgotControl } =
    useForm<ForgotFormValues>({
      resolver: zodResolver(forgotPasswordSchema),
      defaultValues: {
        email: "",
      },
    });

  const { handleSubmit: handleResetSubmit, control: resetControl } =
    useForm<ResetFormValues>({
      resolver: zodResolver(resetPasswordSchema),
      defaultValues: {
        newPassword: "",
        confirmPassword: "",
      },
    });

  // Handle email submission - call forgot password API
  const handleEmailSubmit = async (data: ForgotFormValues) => {
    try {
      const response = (await forgotPassword({
        email: data.email,
      }).unwrap()) as ForgotPasswordResponse;

      if (response.success) {
        setEmail(data.email);
        setUserData(response.data);
        setStep("options");
        toast.success("Please select an option to proceed");
      }
    } catch (err) {
      console.error("Failed to process email:", err);
      toast.error("Failed to process request. Please try again.");
    }
  };

  // Handle option selection
  const handleOptionSelect = (option: OptionType) => {
    setSelectedOption(option);
    setOtp(["", "", "", "", "", ""]);
    setResendTimer(30);

    if (option === "reset-password" || option === "send-otp") {
      setStep("otp");
      // Send OTP for reset-password or send-otp
      handleSendOtpForOption(option);
    } else if (option === "mfa") {
      // For MFA, we need to get login token first
      handleMFAInitiation();
    }
  };

  // Send OTP for specific option
  const handleSendOtpForOption = async (option: OptionType) => {
    try {
      await sendOtp({
        email,
        type: option === "reset-password" ? "reset" : "verification",
      }).unwrap();

      toast.success("OTP sent successfully to your email");
    } catch (err) {
      console.error("Failed to send OTP:", err);
      toast.error("Failed to send OTP. Please try again.");
    }
  };

  // Initiate MFA flow
  const handleMFAInitiation = async () => {
    try {
      // You might need a separate API to get login token for MFA
      // For now, we'll simulate
      setLoginToken("demo-login-token");
      setStep("authenticator");
      toast.info("Please enter your authenticator code");
    } catch (err) {
      console.error("Failed to initiate MFA:", err);
      toast.error("Failed to initiate MFA. Please try again.");
    }
  };

  // Verify OTP
  const handleVerifyOtp = async () => {
    try {
      const response = await verifyOtp({
        email,
        otp: otp.join(""),
        type: selectedOption === "reset-password" ? "reset" : "verification",
      }).unwrap();

      if (selectedOption === "reset-password") {
        // For reset password, move to reset step
        setStep("reset");
        toast.success("OTP verified. Please set your new password.");
      } else if (selectedOption === "send-otp") {
        // For send OTP, show success and navigate
        toast.success("OTP verified successfully!");
        // You might want to navigate to dashboard or show success message
        // You could also navigate back to login
        setTimeout(() => {
          navigate("/login");
        }, 2000);
      }
    } catch (err) {
      console.error("OTP verification failed", err);
      toast.error("Invalid OTP. Please try again.");
    }
  };

  // Handle MFA verification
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
          // Handle error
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
      navigate(homePathForRole(user.role), { replace: true });
    } catch (err) {
      console.error("Authenticator verification failed", err);
      toast.error("Invalid authenticator code. Please try again.");
    }
  };

  // Reset password
  const handleResetPassword = async (data: ResetFormValues) => {
    try {
      await resetPassword({
        email,
        otp: otp.join(""),
        newPassword: data.newPassword,
      }).unwrap();

      toast.success(
        "Password reset successfully! Please login with your new password.",
      );
      navigate("/login", { replace: true });
    } catch (err) {
      console.error("Password reset failed", err);
      toast.error("Failed to reset password. Please try again.");
    }
  };

  // Resend OTP
  const handleResendOtp = async () => {
    try {
      await sendOtp({
        email,
        type: selectedOption === "reset-password" ? "reset" : "verification",
      }).unwrap();

      setOtp(["", "", "", "", "", ""]);
      setResendTimer(30);
      toast.success("OTP resent successfully");
    } catch (err) {
      console.error("Failed to resend OTP:", err);
      toast.error("Failed to resend OTP. Please try again.");
    }
  };

  // Timer effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if ((step === "otp" || step === "authenticator") && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [step, resendTimer]);

  // Check if options should be shown based on user data
  const shouldShowOption = (option: OptionType) => {
    if (option === "reset-password") return true; // Always show reset password
    if (option === "send-otp")
      return userData?.is_otp_authentication_email === true;
    if (option === "mfa") return userData?.is_2fa_enabled === true;
    return false;
  };

  // Get available options
  const getAvailableOptions = () => {
    const options = [];
    if (shouldShowOption("reset-password")) {
      options.push({
        id: "reset-password",
        title: "Reset Password",
        description: "Reset via email OTP verification",
        icon: KeyRound,
      });
    }
    if (shouldShowOption("send-otp")) {
      options.push({
        id: "send-otp",
        title: "Send OTP on Email",
        description: "Get verification code via email",
        icon: Mail,
      });
    }
    if (shouldShowOption("mfa")) {
      options.push({
        id: "mfa",
        title: "MFA Verification",
        description: "Authenticator app verification",
        icon: Shield,
      });
    }
    return options;
  };

  // Options Selection Component
  const OptionsSelection = () => {
    const availableOptions = getAvailableOptions();

    if (availableOptions.length === 0) {
      return (
        <div className="space-y-4">
          <p className="text-center text-[#7a7a8a]">
            No authentication methods available for this account.
          </p>
          <Button
            onClick={() => {
              setStep("email");
              setUserData(null);
            }}
            className="w-full py-3.5 text-white text-sm font-semibold rounded-[10px]"
            style={{
              background: "linear-gradient(135deg, #8b1a30, #6b1223)",
            }}
          >
            Go Back
          </Button>
        </div>
      );
    }

    return (
      <>
        <p className="text-lg text-[#7a7a8a] text-center mb-6 font-normal">
          How would you like to reset your password?
        </p>

        <div className="space-y-3">
          {availableOptions.map((option) => (
            <button
              key={option.id}
              onClick={() => handleOptionSelect(option.id as OptionType)}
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
          onClick={() => {
            setStep("email");
            setUserData(null);
          }}
          className="block mx-auto text-xs font-medium text-[#7a7a8a] hover:text-maroon transition-colors mt-4"
        >
          ← Back to email
        </button>
      </>
    );
  };

  // Email Input Component
  const EmailInput = () => (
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

  // OTP Component using OTPVerification
  // OTP Component using OTPVerification with wrapper
  const OTPComponent = () => {
    // For MFA flow, we don't show resend
    const isMFA = selectedOption === "mfa";

    return (
      <div>
        <OTPVerification
          otp={otp}
          setOtp={setOtp}
          handleVerifyOtp={isMFA ? handleVerifyAuthenticator : handleVerifyOtp}
          handleResendOtp={!isMFA ? handleResendOtp : undefined}
          verifyButtonText={isMFA ? "Verify and sign in" : "Verify"}
          verifyOtpLoading={isMFA ? authenticatorLoading : verifyOtpLoading}
          resendLoading={sendOtpLoading}
          resendTimer={resendTimer}
          showResend={!isMFA}
          className="border-0 p-0 justify-center text-center"
        />

        {/* Back button outside OTPVerification */}
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setStep("options");
              setOtp(["", "", "", "", "", ""]);
            }}
            className="text-xs font-medium text-[#7a7a8a] hover:text-maroon transition-colors"
          >
            ← Back to options
          </button>
        </div>
      </div>
    );
  };

  // Reset Password Form
  const ResetPasswordForm = () => (
    <form
      onSubmit={handleResetSubmit(handleResetPassword)}
      className="space-y-4"
    >
      <div>
        <h3 className="text-center font-semibold text-lg">Set New Password</h3>
        <p className="text-center text-sm text-[#7a7a8a] leading-5 mt-1">
          Create a new password for your account
        </p>
      </div>

      <CustomInputField<ResetFormValues>
        name="newPassword"
        label="New Password"
        type={showPw ? "text" : "password"}
        placeholder="Enter new password"
        control={resetControl}
        icon={Lock}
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

      <Button
        type="submit"
        disabled={resetLoading}
        className="w-full py-3.5 text-white text-sm font-semibold rounded-[10px] tracking-wide cursor-pointer border-none transition-all duration-150"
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
        onClick={() => {
          setStep("otp");
        }}
        className="block mx-auto text-xs font-medium text-[#7a7a8a] hover:text-maroon transition-colors"
      >
        ← Back to OTP
      </button>
    </form>
  );

  return (
    <div
      className="w-full min-h-screen flex flex-col items-center justify-center relative overflow-hidden px-4 py-6"
      style={{
        background: `
          radial-gradient(
            circle at 50% 0%,
            var(--color-maroon) 0%,
            var(--color-maroon-dark) 100%
          )
        `,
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

        {/* Dynamic Content Based on Step */}
        {step === "email" && <EmailInput />}
        {step === "options" && <OptionsSelection />}
        {step === "otp" && <OTPComponent />}
        {step === "authenticator" && <OTPComponent />}
        {step === "reset" && <ResetPasswordForm />}

        {/* Footer */}
        <p className="text-xs text-center font-semibold text-muted-foreground mt-5">
          Powered by <span className="text-maroon-dark">Iravya</span>
        </p>
      </div>
    </div>
  );
}
