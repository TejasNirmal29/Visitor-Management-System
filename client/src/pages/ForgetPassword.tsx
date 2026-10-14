import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { strongPasswordSchema } from "@/schema/passwordSchema";
import { zodResolver } from "@hookform/resolvers/zod";
import { useOtpVerifyMutation, useResetPasswordMutation, useSendOtpMutation } from "@/lib/features/auth/authApi";
import { Button } from "@/components/ui/button";
import { CustomInputField } from "@/components/form/FormFields";
import { Spinner } from "@/components/ui/spinner";
import OTPVerification from "@/components/OTPVerification/index";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";

const emailSchema = z.object({ email: z.string().email("Enter a valid email address") });
const passwordSchema = z.object({
  newPassword: strongPasswordSchema,
  confirmPassword: z.string().min(1, "Confirm password is required"),
}).refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });
type EmailValues = z.infer<typeof emailSchema>;
type PasswordValues = z.infer<typeof passwordSchema>;

export default function ForgetPassword() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "reset">("email");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [verified, setVerified] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [error, setError] = useState("");
  const [sendOtp, { isLoading: sending }] = useSendOtpMutation();
  const [verifyOtp, { isLoading: verifying }] = useOtpVerifyMutation();
  const [resetPassword, { isLoading: resetting }] = useResetPasswordMutation();
  const { handleSubmit: submitEmail, control: emailControl } = useForm<EmailValues>({ resolver: zodResolver(emailSchema) });
  const { handleSubmit: submitPassword, control: passwordControl } = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema) });

  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = window.setTimeout(() => setResendTimer((current) => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendTimer]);

  const sendCode = async (address: string) => {
    setError("");
    try {
      await sendOtp({ email: address, type: "reset" }).unwrap();
      setVerified(false);
      setOtp(["", "", "", "", "", ""]);
      setEmail(address);
      setStep("reset");
      setResendTimer(30);
    } catch {
      setError("We could not process that request. Please try again.");
    }
  };

  const verifyCode = async () => {
    setError("");
    try {
      await verifyOtp({ email, otp: otp.join(""), type: "reset" }).unwrap();
      setVerified(true);
    } catch {
      setError("That code is invalid or expired. Request a new code and try again.");
    }
  };

  const updatePassword = async (values: PasswordValues) => {
    if (!verified) return setError("Verify the email code before changing your password.");
    setError("");
    try {
      await resetPassword({ email, otp: otp.join(""), ...values }).unwrap();
      navigate("/", { replace: true });
    } catch {
      setError("Password could not be reset. Verify the code and password requirements, then try again.");
    }
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-8 bg-[radial-gradient(circle_at_50%_0%,var(--color-maroon),var(--color-maroon-dark))]">
      <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-5">
        {step === "email" ? <>
          <img src={getPublicAssetUrl("/iravya-logo.png")} alt="Iravya logo" width={140} height={100} className="mx-auto" />
          <div><h1 className="text-center text-xl font-semibold">Reset your password</h1><p className="mt-1 text-center text-sm text-muted-foreground">We’ll send a one-time recovery code if this account is eligible.</p></div>
          <form className="space-y-4" onSubmit={submitEmail(({ email: address }) => sendCode(address))}>
            <CustomInputField<EmailValues> name="email" label="Email" type="email" placeholder="name@example.com" control={emailControl} icon={Mail} />
            <Button type="submit" disabled={sending} className="w-full bg-maroon text-white">{sending ? <><Spinner /> Sending…</> : "Send recovery code"}</Button>
          </form>
        </> : <>
          <div><h1 className="text-center text-xl font-semibold">Verify and reset password</h1><p className="mt-1 text-center text-sm text-muted-foreground">Enter the code sent to {email}. This code can reset your password only; it cannot sign you in.</p></div>
          <OTPVerification otp={otp} setOtp={setOtp} handleVerifyOtp={verifyCode} handleResendOtp={() => sendCode(email)} verifyButtonText="Verify recovery code" verifyOtpLoading={verifying} resendLoading={sending} resendTimer={resendTimer} showResend />
          <form className="space-y-4" onSubmit={submitPassword(updatePassword)}>
            <CustomInputField<PasswordValues> name="newPassword" label="New password" type="password" placeholder="Enter new password" control={passwordControl} icon={Lock} disabled={!verified} />
            <CustomInputField<PasswordValues> name="confirmPassword" label="Confirm password" type="password" placeholder="Confirm new password" control={passwordControl} icon={Lock} disabled={!verified} />
            <Button type="submit" disabled={!verified || resetting} className="w-full bg-maroon text-white">{resetting ? <><Spinner /> Resetting…</> : "Reset password"}</Button>
          </form>
        </>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <p className="text-center text-sm"><Link to="/" className="text-maroon underline">Back to sign in</Link></p>
      </section>
    </main>
  );
}
