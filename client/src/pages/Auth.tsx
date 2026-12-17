import { Eye, EyeOff, UserRound, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useLazyGetMeQuery,
  useSendOtpMutation,
  useSignInMutation,
  useVerifyAuthenticatorMutation,
  useVerifyOtpMutation,
  useBackupLoginMutation,
  useRequestMfaRecoveryMutation,
} from "@/lib/features/auth/authApi";
import { useDispatch } from "react-redux";
import { setUser } from "@/lib/features/auth/authSlice";
import { homePathForRole } from "@/contants";
import type { User } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomInputField } from "@/components/form/FormFields";
import { Spinner } from "@/components/ui/spinner";
import { signInSchema } from "@/schema/signInSchema";
import OTPVerification from "@/components/OTPVerification";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";
import { notify as toast } from "@/lib/utils/toasts";

type SignFormValues = z.infer<typeof signInSchema>;

const getSignInErrorMessage = (error: unknown) => {
  const message = (error as { data?: { message?: unknown } } | null)?.data?.message;
  return typeof message === "string" && message.trim()
    ? message
    : "Sign in failed. Check your credentials and try again.";
};

export default function Auth() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const emailParam = (searchParams.get("email") ?? "").trim();

  const dispatch = useDispatch();

  const [showPw, setShowPw] = useState(false);

  // MFA STATES
  const [step, setStep] = useState<"login" | "otp" | "authenticator">("login");

  const [email, setEmail] = useState(emailParam);

  const [otp, setOtp] = useState(["", "", "", "", "", ""]);

  const [resendTimer, setResendTimer] = useState(30);
  const [loginToken, setLoginToken] = useState("");
  const [backupMode, setBackupMode] = useState(false);
  const [backupCode, setBackupCode] = useState("");
  const [recoveryRequested, setRecoveryRequested] = useState(false);
  const [backupLogin, { isLoading: backupLoading }] = useBackupLoginMutation();
  const [requestRecovery, { isLoading: recoveryLoading }] = useRequestMfaRecoveryMutation();

  // API
  const [login, { isLoading }] = useSignInMutation();

  const [verifyOtp, { isLoading: verifyOtpLoading }] = useVerifyOtpMutation();

  const [resendOtp, { isLoading: resendLoading }] = useSendOtpMutation();
  const [verifyAuthenticator, { isLoading: authenticatorLoading }] =
    useVerifyAuthenticatorMutation();
  const [getMe] = useLazyGetMeQuery();

  const getDestinationPath = (role: string) => {
    const redirectTo = searchParams.get("redirectTo");
    if (redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")) {
      return redirectTo;
    }
    return homePathForRole(role);
  };

  // FORM
  const { handleSubmit, control, setValue } = useForm<SignFormValues>({
    resolver: zodResolver(signInSchema),

    defaultValues: {
      email: emailParam || "",
      password: "",
    },
  });

  useEffect(() => {
    if (emailParam) {
      setValue("email", emailParam);
      setEmail(emailParam);
    }
  }, [emailParam, setValue]);

  // LOGIN
  async function onSubmit(data: SignFormValues) {
    try {
      const response = await login(data).unwrap();
      if (response?.data?.otpRequired) {
        setEmail(data.email);
        setLoginToken(response.data.loginToken ?? "");

        setStep("otp");

        setResendTimer(30);
        return;
      }

      else if (response?.data?.requires2FA && response.data.loginToken) {
        setEmail(data.email);
        setLoginToken(response.data.loginToken);
        setOtp(["", "", "", "", "", ""]);
        setStep("authenticator");
      }
      else{
        dispatch(setUser(response.data));
        navigate(getDestinationPath(response.data.role), { replace: true });
      }
    } catch (error) {
      toast.error(getSignInErrorMessage(error));
    }
  }

  // VERIFY OTP
  const handleVerifyOtp = async () => {
    try {
      const response = await verifyOtp({
        email,
        otp: otp.join(""),
        loginToken,
      }).unwrap();

      const user = response.data as User;
      dispatch(setUser(user));
      navigate(getDestinationPath(user.role), { replace: true });
    } catch {
      toast.error("The verification code could not be accepted. Check it and try again.");
    }
  };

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
          // If the response omits the profile, let the session check decide.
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
      navigate(getDestinationPath(user.role), { replace: true });
    } catch {
      toast.error("Authenticator verification failed. Check the code and try again.");
    }
  };

  // RESEND OTP
  const handleResendOtp = async () => {
    try {
      await resendOtp({
        email,
        loginToken,
      }).unwrap();

      // clear otp
      setOtp(["", "", "", "", "", ""]);

      // restart timer
      setResendTimer(30);

      // focus first input
      const firstInput = document.getElementById("otp-0") as HTMLInputElement;

      firstInput?.focus();
    } catch {
      toast.error("Could not resend the code. Please try again.");
    }
  };

  // TIMER
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (step === "otp" && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }

    return () => clearInterval(interval);
  }, [step, resendTimer]);

  return (
    <div
      className="
                w-full
                min-h-screen
                bg-linear-to-br
                from-maroon
                to-maroon-dark
                flex
                flex-col
                items-center
                justify-center
                bg-maroon
                relative
                overflow-hidden
                px-4
                py-6
            "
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
      {/* CARD */}
      <div
        className="
                    bg-white
                    rounded-2xl
                    w-full
                    max-w-sm
                    min-h-[450px]
                    animate-auth-card-zoom
                    flex flex-col justify-center
                    p-6
                "
      >
        {step === "login" && (
          <img
            src={getPublicAssetUrl("/iravya-logo.png")}
            alt="Iravya logo"
            width={140}
            height={140}
            loading="eager"
            decoding="async"
            className="text-center mx-auto"
          />
        )}

        {/* LOGIN STEP */}
        {step === "login" && (
          <>
            <p
              className="
                                text-lg
                                text-[#7a7a8a]
                                text-center
                                mb-7
                                font-normal
                            "
            >
              Enter your credentials to continue
            </p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-2">
              {/* EMAIL */}
              <CustomInputField<SignFormValues>
                name="email"
                label="Email"
                type="email"
                placeholder="arjun.j@gmail.com"
                control={control}
                icon={UserRound}
              />

              {/* PASSWORD */}
              <CustomInputField<SignFormValues>
                name="password"
                label="Password"
                type={showPw ? "text" : "password"}
                placeholder="Password"
                control={control}
                icon={Lock}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="
                                            flex
                                            items-center
                                            text-gray-400
                                            hover:text-maroon
                                        "
                  >
                    {showPw ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                }
              />

              <div className="text-end text-maroon">
              <Link to="/forget-password">
                <p>Forget Password</p>
              </Link>
            </div>

              {/* SUBMIT */}
              <Button
                type="submit"
                disabled={isLoading}
                className="
                                    btn-signin
                                    w-full
                                    py-3.5
                                    text-white
                                    text-sm
                                    font-semibold
                                    rounded-[10px]
                                    mt-3
                                    tracking-wide
                                    cursor-pointer
                                    border-none
                                    transition-all
                                    duration-150
                                "
                style={{
                  background: "linear-gradient(135deg, #8b1a30, #6b1223)",

                  boxShadow: "0 4px 18px rgba(139,26,48,0.32)",
                }}
              >
                {isLoading ? (
                  <div className="flex items-center justify-center gap-2">
                    <Spinner className="text-white" />
                    Signing in...
                  </div>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>

            <div className="mt-5 border-t border-gray-100 pt-4 text-center text-sm text-gray-600">
              New to Visit MI?{" "}
              <Link
                to="/create-account"
                className="font-semibold text-maroon hover:underline"
              >
                Create an account
              </Link>
            </div>

            


          </>
        )}

        {/* OTP STEP */}
        {step === "otp" && (
          <div
            className={`
                rounded-2xl
                border
                bg-white
                p-5
                space-y-5
            `}
          >
            <div>
              <h3 className={`text-center font-semibold text-lg`}>
                Verify OTP
              </h3>

              <p
                className={`text-center text-sm text-muted-foreground leading-5`}
              >
                Enter the 6 digit OTP sent to {email}
              </p>
            </div>

            <OTPVerification
              otp={otp}
              setOtp={setOtp}
              // title="Verify OTP"

              // description={`
              //     Enter the 6 digit OTP
              //     sent to ${email}
              // `}

              handleVerifyOtp={handleVerifyOtp}
              handleResendOtp={handleResendOtp}
              verifyButtonText="Verify"
              verifyOtpLoading={verifyOtpLoading}
              resendLoading={resendLoading}
              resendTimer={resendTimer}
              className="
                            border-0
                            p-0
                            justify-center
                            text-center
                        "
            />

            <button
              type="button"
              onClick={() => {
                setStep("login");
                setOtp(["", "", "", "", "", ""]);
                setLoginToken("");
              }}
              className="block mx-auto text-xs font-medium text-maroon hover:underline"
            >
              Back to sign in
            </button>
          </div>
        )}

        {/* AUTHENTICATOR STEP */}
        {step === "authenticator" && (
          <div className="rounded-2xl border bg-white p-5 space-y-5">
            <div>
              <h3 className="text-center font-semibold text-lg">
                Authenticator app
              </h3>
              <p className="text-center text-sm text-muted-foreground leading-5 mt-1">
                Open your authenticator app and enter the six-digit code for{" "}
                {email}.
              </p>
            </div>

            {backupMode ? <div className="space-y-3">
              <Input placeholder="Backup code" autoComplete="off" value={backupCode} onChange={e => setBackupCode(e.target.value)} />
              <Button className="w-full bg-maroon text-white" disabled={!backupCode || backupLoading} onClick={async () => {
                try {
                  const result = await backupLogin({ loginToken, code: backupCode }).unwrap();
                  dispatch(setUser(result.data.user));
                  navigate(getDestinationPath(result.data.user.role), { replace: true });
                } catch { toast.error("Backup code is invalid, expired or already used. Sign in again if needed."); }
              }}>Sign in with backup code</Button>
            </div> : <OTPVerification
              otp={otp}
              setOtp={setOtp}
              handleVerifyOtp={handleVerifyAuthenticator}
              verifyButtonText="Verify and sign in"
              verifyOtpLoading={authenticatorLoading}
              showResend={false}
              className="border-0 p-0 justify-center text-center"
            />}

            <div className="space-y-2 text-center">
              <button type="button" className="block mx-auto text-sm text-maroon hover:underline"
                onClick={() => { setBackupMode(!backupMode); setBackupCode(""); }}>
                {backupMode ? "Use authenticator code" : "Use a backup code"}
              </button>
              {recoveryRequested ? <p className="text-sm text-muted-foreground">Contact VisitMi support to complete identity verification. Your authenticator remains enabled until approval.</p> :
                <button type="button" disabled={recoveryLoading} className="text-sm text-maroon hover:underline" onClick={async () => {
                  try { await requestRecovery({ loginToken }).unwrap(); setRecoveryRequested(true); }
                  catch { toast.error("Could not request recovery. Sign in again or contact support."); }
                }}>Lost authenticator?</button>}
            </div>



            <button
              type="button"
              onClick={() => {
                setStep("login");
                setOtp(["", "", "", "", "", ""]);
                setLoginToken("");
                setBackupMode(false);
                setBackupCode("");
                setRecoveryRequested(false);
              }}
              className="block mx-auto text-xs font-medium text-maroon hover:underline"
            >
              Back to sign in
            </button>
          </div>
        )}

        {/* FOOTER */}
        <p
          className="
                        text-xs
                        text-center
                        font-semibold
                        text-muted-foreground
                        mt-5
                    "
        >
          Powered by
          <span className="text-maroon-dark"> Iravya</span>
        </p>
      </div>
    </div>
  );
}
