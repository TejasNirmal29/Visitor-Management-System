import { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import {
  ShieldAlert,
  ShieldCheck,
  Mail,
  CheckCircle2,
  Loader2,
  AlertCircle,
  KeyRound,
  Pencil,
} from "lucide-react";
import { selectUser } from "@/lib/features/auth/authSlice";
import {
  useGetRecoveryContactsQuery,
  useSendRecoveryOtpMutation,
  useVerifyRecoveryOtpMutation,
} from "@/lib/features/auth/authApi";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notify as toast } from "@/lib/utils/toasts";

export default function RecoveryAccountSettings() {
  const user = useSelector(selectUser);
  const { data: recoveryData, isLoading, refetch } = useGetRecoveryContactsQuery();
  const [sendOtp, { isLoading: isSendingOtp }] = useSendRecoveryOtpMutation();
  const [verifyOtp, { isLoading: isVerifyingOtp }] = useVerifyRecoveryOtpMutation();

  // State for Email OTP flow
  const [emailValue, setEmailValue] = useState("");
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [password, setPassword] = useState("");
  const [authenticatorCode, setAuthenticatorCode] = useState("");
  const [emailCooldown, setEmailCooldown] = useState(0);

  // Cooldown ticker
  useEffect(() => {
    if (emailCooldown <= 0) return;
    const timer = setInterval(() => {
      setEmailCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emailCooldown]);

  const isAdmin = user?.role === "admin" || user?.branch_access_role === "branch_admin";
  const mandatePending = recoveryData?.recovery_mandate_pending ?? isAdmin;

  // Handlers for Email
  const handleSendEmailOtp = async () => {
    const val = emailValue.trim().toLowerCase();
    if (!val) {
      toast.error("Please enter a recovery email address");
      return;
    }
    if (val === user?.email?.toLowerCase()) {
      toast.error("Recovery email must be different from your primary account email");
      return;
    }

    try {
      if (!password || (user?.is_2fa_enabled && !/^\d{6}$/.test(authenticatorCode))) {
        toast.error("Enter your password and current authenticator code if enabled.");
        return;
      }
      const res = await sendOtp({ type: "email", value: val, password, authenticatorCode }).unwrap();
      setPassword("");
      setAuthenticatorCode("");
      toast.success(res.message || "Verification code sent to your recovery email");
      setEmailOtpSent(true);
      setEmailCooldown(30);
    } catch (err: unknown) {
      const msg = (err as { data?: { message?: string } })?.data?.message || "Failed to send verification code";
      toast.error(msg);
    }
  };

  const handleVerifyEmailOtp = async () => {
    const otp = emailOtpCode.trim();
    if (!otp || otp.length < 6) {
      toast.error("Please enter the 6-digit verification code");
      return;
    }

    try {
      await verifyOtp({
        type: "email",
        value: emailValue.trim().toLowerCase(),
        otp,
      }).unwrap();
      toast.success("Recovery email verified successfully");
      setEmailOtpSent(false);
      setIsEditingEmail(false);
      setEmailOtpCode("");
      refetch();
    } catch (err: unknown) {
      const msg = (err as { data?: { message?: string } })?.data?.message || "Verification failed";
      toast.error(msg);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-60 items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-5 animate-spin text-maroon" />
        Loading recovery settings…
      </div>
    );
  }

  const isEmailConfigured = Boolean(recoveryData?.is_recovery_email_verified && recoveryData?.recovery_email);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-gray-900">
          Recover your account
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use a separate verified email for password reset links and account security alerts. Authenticator recovery requires a backup code or independent identity verification.
        </p>
      </div>

      {/* Admin Mandate Status Banner */}
      {isAdmin && (
        mandatePending ? (
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-amber-900">
                  Administrator recovery reminder
                </p>
                <Badge variant="outline" className="border-amber-300 bg-amber-100 text-amber-800 text-[11px]">
                  Not verified
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                Administrators and branch managers are reminded to verify a recovery email for password resets and security alerts.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 text-emerald-950">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-emerald-900">
                  Recovery email verified
                </p>
                <Badge variant="outline" className="border-emerald-300 bg-emerald-100 text-emerald-800 text-[11px]">
                  Satisfied
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                Your verified recovery email is active for password resets and security alerts.
              </p>
            </div>
          </div>
        )
      )}

      {/* Recovery Email Card */}
      <div className="max-w-2xl">
        <Card className="border border-slate-200 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-maroon">
                  <Mail className="size-5" />
                </div>
                <CardTitle className="text-base font-semibold text-gray-900">Recovery Email</CardTitle>
              </div>
              {isEmailConfigured ? (
                <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 border">
                  <CheckCircle2 className="mr-1 size-3" /> Verified
                </Badge>
              ) : (
                <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
                  <AlertCircle className="mr-1 size-3" /> Not verified
                </Badge>
              )}
            </div>
            <CardDescription className="text-xs text-muted-foreground mt-1">
              Secondary email for password reset links and security alerts. Must differ from your primary login email ({user?.email || "your account email"}).
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            {isEmailConfigured && !isEditingEmail ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active Recovery Email</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 break-all">
                    {recoveryData?.recovery_email}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full text-xs"
                  onClick={() => {
                    setEmailValue(recoveryData?.recovery_email || "");
                    setIsEditingEmail(true);
                    setEmailOtpSent(false);
                  }}
                >
                  <Pencil className="mr-1.5 size-3.5 text-slate-500" /> Change recovery email
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {!emailOtpSent ? (
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 block mb-1">
                        Recovery email address
                      </label>
                      <Input
                        type="email"
                        placeholder="e.g. backup@personal-domain.com"
                        value={emailValue}
                        onChange={(e) => setEmailValue(e.target.value)}
                        className="text-sm"
                        disabled={isSendingOtp}
                      />
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        We will send a 6-digit confirmation code to this address.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium">Current password</label>
                      <Input type="password" autoComplete="current-password" value={password}
                        onChange={e => setPassword(e.target.value)} />
                      {user?.is_2fa_enabled && <>
                        <label className="text-xs font-medium">Current authenticator code</label>
                        <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                          value={authenticatorCode} onChange={e => setAuthenticatorCode(e.target.value.replace(/\D/g, ""))} />
                      </>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="bg-maroon hover:bg-maroon-dark text-white flex-1 text-xs"
                        disabled={isSendingOtp || !emailValue.trim() || !password}
                        onClick={() => { setEmailOtpSent(false); setEmailOtpCode(""); }}
                      >
                        {isSendingOtp ? (
                          <><Loader2 className="mr-1.5 size-3.5 animate-spin" /> Sending code…</>
                        ) : (
                          "Send verification code"
                        )}
                      </Button>
                      {isEmailConfigured && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-xs text-slate-600"
                          onClick={() => {
                            setIsEditingEmail(false);
                            setEmailOtpSent(false);
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-lg border border-maroon/20 bg-rose-50/40 p-3.5">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-maroon">Enter 6-digit code</span>
                        <span className="text-slate-500 text-[11px]">Sent to {emailValue}</span>
                      </div>
                      <Input
                        type="text"
                        maxLength={6}
                        placeholder="123456"
                        value={emailOtpCode}
                        onChange={(e) => setEmailOtpCode(e.target.value.replace(/\D/g, ""))}
                        className="mt-2 text-center text-lg font-mono tracking-widest bg-white"
                        autoFocus
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="bg-maroon hover:bg-maroon-dark text-white flex-1 text-xs"
                        disabled={isVerifyingOtp || emailOtpCode.length < 6}
                        onClick={handleVerifyEmailOtp}
                      >
                        {isVerifyingOtp ? (
                          <><Loader2 className="mr-1.5 size-3.5 animate-spin" /> Verifying…</>
                        ) : (
                          "Verify and save"
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        disabled={emailCooldown > 0 || isSendingOtp}
                        onClick={handleSendEmailOtp}
                      >
                        {emailCooldown > 0 ? `${emailCooldown}s` : "Resend"}
                      </Button>
                    </div>
                    <button
                      type="button"
                      className="text-[11px] text-slate-500 hover:text-slate-700 underline block text-center w-full mt-1"
                      onClick={() => {
                        setEmailOtpSent(false);
                        setEmailOtpCode("");
                      }}
                    >
                      Change address
                    </button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Security Guidance Note */}
      <div className="max-w-2xl rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 space-y-2">
        <div className="flex items-center gap-2 text-slate-900 font-semibold">
          <KeyRound className="size-4 text-maroon" />
          <span>How does account recovery work?</span>
        </div>
        <p className="leading-relaxed">
          Enter your primary or verified recovery email on Forgot Password to receive a reset link. Your recovery email also receives security alerts. MFA stays enabled after a password reset. Keep backup codes safe to recover authenticator access.
        </p>
      </div>
    </div>
  );
}
