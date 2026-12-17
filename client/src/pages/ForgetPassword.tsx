import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { strongPasswordSchema } from "@/schema/passwordSchema";
import { zodResolver } from "@hookform/resolvers/zod";
import { useResetPasswordMutation, useSendOtpMutation } from "@/lib/features/auth/authApi";
import { Button } from "@/components/ui/button";
import { CustomInputField } from "@/components/form/FormFields";
import { Spinner } from "@/components/ui/spinner";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";

const emailSchema = z.object({ email: z.string().trim().email("Enter a valid email address") });
const passwordSchema = z.object({
  newPassword: strongPasswordSchema,
  confirmPassword: z.string().min(1, "Confirm password is required"),
}).refine((values) => values.newPassword === values.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match",
});
type EmailValues = z.infer<typeof emailSchema>;
type PasswordValues = z.infer<typeof passwordSchema>;
type RecoveryStep = "email" | "sent" | "reset" | "success";

const getErrorMessage = (error: unknown, fallback: string) => {
  if (!error || typeof error !== "object") return fallback;
  const result = error as { status?: unknown; data?: unknown };
  if (result.status === "FETCH_ERROR") return "Could not connect. Check your internet connection and try again.";
  if (result.status === "TIMEOUT_ERROR") return "The request timed out. Please try again.";
  if (typeof result.status === "number" && result.status >= 500) return "Something went wrong on our side. Please try again in a moment.";
  if (result.data && typeof result.data === "object") {
    const body = result.data as { message?: unknown; error?: { message?: unknown } };
    const message = typeof body.message === "string" ? body.message : body.error?.message;
    if (typeof message === "string" && message.trim() && message.length <= 240 &&
      !/postgreserror|sqlstate|syntax error|stack trace|relation ".+" does not exist/i.test(message)) {
      return message.trim();
    }
  }
  return fallback;
};

export default function ForgetPassword() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialToken = (searchParams.get("token") ?? "").trim();
  const tokenIsWellFormed = /^[A-Za-z0-9_-]{43}$/.test(initialToken);
  const [step, setStep] = useState<RecoveryStep>(initialToken ? "reset" : "email");
  const [token, setToken] = useState(tokenIsWellFormed ? initialToken : "");
  useEffect(() => {
    if (initialToken) {
      setSearchParams(previous => {
        previous.delete("token");
        return previous;
      }, { replace: true });
    }
  }, [initialToken, setSearchParams]);
  const [email, setEmail] = useState("");
  const [error, setError] = useState(initialToken && !tokenIsWellFormed ? "This reset link is invalid. Request a new one." : "");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [sendOtp, { isLoading: sending }] = useSendOtpMutation();
  const [resetPassword, { isLoading: resetting }] = useResetPasswordMutation();
  const { handleSubmit: submitEmail, control: emailControl, reset: resetEmail } = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
  });
  const { handleSubmit: submitPassword, control: passwordControl, reset: resetPasswordForm } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const sendResetLink = async (address: string) => {
    const normalizedEmail = address.trim().toLowerCase();
    setError("");
    try {
      await sendOtp({ email: normalizedEmail, type: "reset" }).unwrap();
      setEmail(normalizedEmail);
      setStep("sent");
    } catch (requestError) {
      setError(getErrorMessage(requestError, "We could not process the request. Please try again."));
    }
  };

  const updatePassword = async (values: PasswordValues) => {
    setError("");
    try {
      await resetPassword({ token, ...values }).unwrap();
      setToken("");
      setSearchParams({}, { replace: true });
      resetPasswordForm();
      setStep("success");
    } catch (resetError) {
      setError(getErrorMessage(resetError, "Your password could not be reset. Request a new link and try again."));
    }
  };

  const requestAnotherLink = () => {
    setError("");
    setToken("");
    setSearchParams({}, { replace: true });
    resetPasswordForm();
    resetEmail(email ? { email } : { email: "" });
    setStep("email");
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-8 bg-[radial-gradient(circle_at_50%_0%,var(--color-maroon),var(--color-maroon-dark))]">
      <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-5" aria-live="polite">
        <img src={getPublicAssetUrl("/iravya-logo.png")} alt="Visit MI" width={140} height={100} className="mx-auto" />

        {step === "email" && <>
          <div>
            <h1 className="text-center text-xl font-semibold">Forgot your password?</h1>
            <p className="mt-1 text-center text-sm text-muted-foreground">Enter your primary or verified recovery email. If eligible, you’ll receive a secure reset link.</p>
          </div>
          <form className="space-y-4" onSubmit={submitEmail(({ email: address }) => sendResetLink(address))} noValidate>
            <CustomInputField<EmailValues> name="email" label="Email" type="email" autoComplete="email" placeholder="name@example.com" control={emailControl} icon={Mail} />
            <Button type="submit" disabled={sending} className="w-full bg-maroon text-white">
              {sending ? <><Spinner /> Sending link…</> : "Send reset link"}
            </Button>
          </form>
        </>}

        {step === "sent" && <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto size-11 text-emerald-600" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-semibold">Check your email</h1>
            <p className="mt-2 text-sm text-muted-foreground">If an active account uses <span className="font-medium text-foreground">{email}</span>, a password reset link is on its way. The link expires in 15 minutes and can only be used once.</p>
            <p className="mt-2 text-sm text-muted-foreground">Check your inbox and spam folder.</p>
          </div>
          <Button type="button" variant="outline" className="w-full" onClick={requestAnotherLink}>Use a different email</Button>
        </div>}

        {step === "reset" && <>
          <div>
            <h1 className="text-center text-xl font-semibold">Choose a new password</h1>
            <p className="mt-1 text-center text-sm text-muted-foreground">Enter and confirm your new password. This secure link expires in 15 minutes and works once.</p>
          </div>
          <form className="space-y-4" onSubmit={submitPassword(updatePassword)} noValidate>
            <p className="text-xs text-muted-foreground">Use at least 8 characters, including an uppercase letter, a number, and a special character.</p>
            <CustomInputField<PasswordValues>
              name="newPassword"
              label="New password"
              type={showNewPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Enter new password"
              control={passwordControl}
              icon={Lock}
              inputClassName="pr-11"
              rightElement={<button type="button" className="rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon" onClick={() => setShowNewPassword((shown) => !shown)} aria-label={showNewPassword ? "Hide new password" : "Show new password"} aria-pressed={showNewPassword}><span className="sr-only">{showNewPassword ? "Hide password" : "Show password"}</span>{showNewPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>}
            />
            <CustomInputField<PasswordValues>
              name="confirmPassword"
              label="Confirm new password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Re-enter new password"
              control={passwordControl}
              icon={Lock}
              inputClassName="pr-11"
              rightElement={<button type="button" className="rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon" onClick={() => setShowConfirmPassword((shown) => !shown)} aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"} aria-pressed={showConfirmPassword}><span className="sr-only">{showConfirmPassword ? "Hide password" : "Show password"}</span>{showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>}
            />
            <Button type="submit" disabled={resetting || !token} className="w-full bg-maroon text-white">
              {resetting ? <><Spinner /> Resetting password…</> : "Reset password"}
            </Button>
          </form>
          <Button type="button" variant="ghost" className="w-full" onClick={requestAnotherLink}>Request a new reset link</Button>
        </>}

        {step === "success" && <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-semibold">Password reset complete</h1>
            <p className="mt-2 text-sm text-muted-foreground">Your password has been updated and existing sessions have been signed out. You can now sign in with your new password.</p>
          </div>
          <Button type="button" className="w-full bg-maroon text-white" onClick={() => navigate("/", { replace: true })}>Continue to sign in</Button>
        </div>}

        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {step !== "success" && <p className="text-center text-sm"><Link to="/" className="text-maroon underline">Back to sign in</Link></p>}
      </section>
    </main>
  );
}
