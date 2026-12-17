import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { selectUser, updateUserProfile } from "@/lib/features/auth/authSlice";
import {
  useSetAuthWaysMutation,
  useDisableMFAMutation,
  useEnableAuthenticatorMutation,
  useSetupAuthenticatorMutation,
  useReauthenticateMfaSetupMutation,
  useCancelAuthenticatorSetupMutation,
} from "@/lib/features/auth/authApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { notify as toast } from "@/lib/utils/toasts";
import BackupCodesPanel, { BackupCodesDisplay } from "./BackupCodesPanel";

type SetupDetails = {
  qrCode: string;
  secret: string;
};

export default function AuthenticatorSettings() {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const [setupDetails, setSetupDetails] = useState<SetupDetails | null>(null);
  const [code, setCode] = useState("");
  const [enabledThisSession, setEnabledThisSession] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");
  const [disableOtp, setDisableOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthPassword, setReauthPassword] = useState("");
  const [showReauthPassword, setShowReauthPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);

  // Keep user-driven edits locally while the server remains the initial source.
  const [mfaCheckedOverride, setMfaCheckedOverride] = useState<boolean | null>(null);
  const [emailOtpCheckedOverride, setEmailOtpCheckedOverride] = useState<boolean | null>(null);
  const mfaChecked = mfaCheckedOverride ?? Boolean(user?.is_2fa_enabled);
  const emailOtpChecked = emailOtpCheckedOverride ?? Boolean(user?.is_otp_authentication_email);

  const [setupAuthenticator, { isLoading: isStarting }] =
    useSetupAuthenticatorMutation();
  const [reauthenticateMfaSetup, { isLoading: isReauthenticating }] = useReauthenticateMfaSetupMutation();
  const [cancelAuthenticatorSetup] = useCancelAuthenticatorSetupMutation();
  const [enableAuthenticator, { isLoading: isEnabling }] =
    useEnableAuthenticatorMutation();
  const [disableMFA, { isLoading: isDisabling }] = useDisableMFAMutation();
  const [setAuthWays, { isLoading: issettigAuth }] = useSetAuthWaysMutation();

  const isEnabled = Boolean(user?.is_2fa_enabled || enabledThisSession);
  const mfaAllowed = user?.role === "super_admin" || user?.features?.mfa_security === true || user?.mfa_enrollment_required === true;

  const handleMfaToggle = () => {
    if (!mfaAllowed && !isEnabled) return;
    const next = !mfaChecked;

    if (!next && isEnabled) {
      // Currently enabled -> require password + OTP to disable
      setAuthError("");
      setDisableOpen(true);
      return;
    }

    // Just reveal/hide the setup UI; no API call yet
    setMfaCheckedOverride(next);
    if (!next) {
      setEnabledThisSession(false);
      setSetupDetails(null);
      setCode("");
      setAuthError("");
    }
  };

  const handleEmailOtpToggle = async () => {
    if (!user?.id) return;
    if (!mfaAllowed && !emailOtpChecked) return;
    const next = !emailOtpChecked;
    setEmailOtpCheckedOverride(next);

    try {
      await setAuthWays({
        user_id: user.id,
        is_otp_authentication_email: next,
      }).unwrap();
      if (user) {
        dispatch(
          updateUserProfile({
            ...user,
            is_otp_authentication_email: next,
          }),
        );
      }
      toast.success(
        next
          ? "Email OTP authentication enabled"
          : "Email OTP authentication disabled",
      );
    } catch {
      setEmailOtpCheckedOverride(!next);
      toast.error("Could not update email OTP setting. Try again.");
    }
  };

  const beginSetup = () => {
    setAuthError("");
    setReauthPassword("");
    setShowReauthPassword(false);
    setReauthOpen(true);
  };

  const confirmReauthentication = async () => {
    try {
      const proof = await reauthenticateMfaSetup({ password: reauthPassword }).unwrap();
      const response = await setupAuthenticator({ reauthToken: proof.data.reauthToken }).unwrap();
      setSetupDetails(response.data);
      setCode("");
      setReauthOpen(false);
      setReauthPassword("");
      setShowReauthPassword(false);
      setAuthError("");
    } catch (err: any) {
      setAuthError(err?.data?.message || "Could not verify your password or start setup. Check your password and try again.");
    }
  };

  const cancelPendingSetup = async () => {
    try {
      await cancelAuthenticatorSetup().unwrap();
      setSetupDetails(null);
      setCode("");
      setAuthError("");
    } catch (err: any) {
      setAuthError(err?.data?.message || "Could not cancel authenticator setup. Try again.");
    }
  };

  const confirmSetup = async () => {
    if (code.length !== 6) return;

    try {
      // 1. Verify the OTP with the authenticator service
      const result = await enableAuthenticator({ otp: code }).unwrap();
      setBackupCodes(result.data.backupCodes);

      setEnabledThisSession(true);
      setSetupDetails(null);
      setCode("");
      setAuthError("");
      if (user) {
        dispatch(updateUserProfile({ ...user, is_2fa_enabled: true, mfa_enrollment_required: false }));
      }
      setMfaCheckedOverride(true);
      toast.success("Authenticator app enabled successfully");
    } catch (err: any) {
      setAuthError(err?.data?.message || "That code could not be verified. Check the current code or restart setup if it expired.");
      setCode("");
    }
  };

  const handleDisableMFA = async () => {
    if (!disablePassword || disableOtp.length !== 6) return;

    try {
      // 1. Disable the authenticator MFA
      await disableMFA({
        password: disablePassword,
        otp: disableOtp,
      }).unwrap();

      setEnabledThisSession(false);
      setSetupDetails(null);
      setCode("");
      setAuthError("");
      setDisableOpen(false);
      setDisablePassword("");
      setDisableOtp("");
      setShowPassword(false);
      setMfaCheckedOverride(false);
      if (user) {
        dispatch(
          updateUserProfile({
            ...user,
            is_2fa_enabled: false,
          }),
        );
      }
      toast.success("Authenticator MFA disabled successfully");
    } catch (err: any) {
      setAuthError(err?.data?.message || "MFA could not be disabled. Verify your password and current authenticator code.");
      setDisableOtp("");
    }
  };

  const copySecret = async () => {
    if (!setupDetails?.secret) return;

    try {
      await navigator.clipboard.writeText(setupDetails.secret);
      toast.success("Setup key copied to clipboard");
    } catch {
      toast.error("Could not copy setup key");
    }
  };

  return (
    <div className="bg-muted/30 rounded-xl max-w-5xl space-y-6">
      {backupCodes.length > 0 && <BackupCodesDisplay codes={backupCodes} onDismiss={() => setBackupCodes([])} />}
      {isEnabled && !backupCodes.length && <BackupCodesPanel />}
      <div>
        <p className="text-lg text-muted-foreground mt-1">
          Choose how you want to protect your account and verify your identity
          during sign-in.
        </p>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Authentication ways selection                                        */}
      {/* ------------------------------------------------------------------ */}
      <Card className="border-0 shadow-sm max-w-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck size={19} className="text-maroon" />
            Authentication methods
          </CardTitle>
          <CardDescription className="mt-1">
            Email codes are requested only after password verification. When authenticator MFA is enabled, its code is required for every sign-in.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3">
          <>
              {/* MFA checkbox */}
              <label
                htmlFor="auth-way-mfa"
                className="flex items-start gap-3 rounded-xl border p-4 cursor-pointer hover:bg-muted/40 transition-colors"
              >
                <input
                  id="auth-way-mfa"
                  type="checkbox"
                  checked={mfaChecked}
                  onChange={handleMfaToggle}
                  disabled={issettigAuth || (!mfaAllowed && !isEnabled)}
                  className="mt-1 h-4 w-4 accent-maroon"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium flex items-center gap-2">
                    <KeyRound size={15} className="text-maroon" />
                    Authenticator app (MFA)
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Use a rotating six-digit code from an authenticator app when
                    signing in.
                  </p>
                  {!mfaAllowed && !isEnabled && (
                    <p className="text-xs text-amber-700 mt-1">
                      Authenticator MFA is available on a higher subscription plan.
                    </p>
                  )}
                </div>
                <Badge
                  variant="outline"
                  className={
                    isEnabled
                      ? "bg-green-50 text-green-700 border-green-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }
                >
                  {isEnabled ? "Enabled" : "Not set up"}
                </Badge>
              </label>

              {/* Email OTP checkbox */}
              <label
                htmlFor="auth-way-email-otp"
                className="flex items-start gap-3 rounded-xl border p-4 cursor-pointer hover:bg-muted/40 transition-colors"
              >
                <input
                  id="auth-way-email-otp"
                  type="checkbox"
                  checked={emailOtpChecked}
                  onChange={handleEmailOtpToggle}
                  disabled={issettigAuth || (!mfaAllowed && !emailOtpChecked)}
                  className="mt-1 h-4 w-4 accent-maroon"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium flex items-center gap-2">
                    <Mail size={15} className="text-maroon" />
                    Email OTP verification
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Receive a one-time code after your password when authenticator MFA is disabled. Email codes cannot replace your password or authenticator code.
                  </p>
                  {!mfaAllowed && !emailOtpChecked && (
                    <p className="text-xs text-amber-700 mt-1">
                      Email OTP verification is available on a higher subscription plan.
                    </p>
                  )}
                </div>
                <Badge
                  variant="outline"
                  className={
                    emailOtpChecked
                      ? "bg-green-50 text-green-700 border-green-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }
                >
                  {emailOtpChecked ? "Enabled" : "Disabled"}
                </Badge>
              </label>
          </>
        </CardContent>
      </Card>

      {/* ------------------------------------------------------------------ */}
      {/* Authenticator app integration (only when MFA is checked)            */}
      {/* ------------------------------------------------------------------ */}
      {mfaChecked && (mfaAllowed || isEnabled) && (
        <Card className="border-0 shadow-sm max-w-3xl">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck size={19} className="text-maroon" />
                  Authenticator app
                </CardTitle>
                <CardDescription className="mt-1">
                  After setup, enter the six-digit code from your authenticator
                  app whenever you sign in.
                </CardDescription>
              </div>
              <Badge
                variant="outline"
                className={
                  isEnabled
                    ? "bg-green-50 text-green-700 border-green-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }
              >
                {isEnabled ? "Enabled" : "Not set up"}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {authError && (
              <p
                role="alert"
                className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-2.5"
              >
                {authError}
              </p>
            )}
            {isEnabled && !setupDetails ? (
              <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
                <CheckCircle2 className="text-green-700 shrink-0" size={20} />
                <div className="space-y-3 flex-1">
                  <div>
                    <p className="text-sm font-medium text-green-800">
                      Authenticator MFA is enabled
                    </p>
                    <p className="text-xs text-green-700 mt-0.5">
                      Your next login will ask for a code from your
                      authenticator app.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                    onClick={() => setDisableOpen(true)}
                  >
                    Disable MFA
                  </Button>
                </div>
              </div>
            ) : !setupDetails ? (
              <div className="space-y-4">
                <ol className="space-y-2 text-sm text-muted-foreground list-decimal pl-5">
                  <li>Install any authenticator app on your phone.</li>
                  <li>Add this account and scan the QR code.</li>
                  <li>Enter the six-digit code to confirm setup.</li>
                </ol>
                <Button
                  type="button"
                  onClick={beginSetup}
                  disabled={isStarting}
                  className="bg-maroon hover:bg-maroon-dark text-white"
                >
                  {isStarting ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <KeyRound />
                  )}
                  Set up Authenticator
                </Button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="grid gap-5 md:grid-cols-[220px_1fr] md:items-center">
                  <div className="rounded-2xl border bg-white p-4 flex justify-center">
                    <img
                      src={setupDetails.qrCode}
                      alt="Authenticator setup QR code"
                      className="w-44 h-44"
                    />
                  </div>

                  <div className="space-y-4">
                    <div>
                      <p className="text-sm font-medium text-gray-800">
                        1. Scan this QR code
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Open your authenticator app, add a new account, and scan
                        this QR code.
                      </p>
                    </div>

                    <div>
                      <p className="text-sm font-medium text-gray-800">
                        Can’t scan it?
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 rounded-lg border bg-gray-50 px-3 py-2">
                        <code className="text-xs break-all flex-1">
                          {setupDetails.secret}
                        </code>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={copySecret}
                          aria-label="Copy setup key"
                        >
                          <Copy size={14} />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t pt-4 space-y-2">
                  <label
                    htmlFor="authenticator-code"
                    className="text-sm font-medium"
                  >
                    2. Enter the six-digit code
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2 max-w-sm">
                    <Input
                      id="authenticator-code"
                      value={code}
                      onChange={(event) => {
                        setAuthError("");
                        setCode(
                          event.target.value.replace(/\D/g, "").slice(0, 6),
                        );
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          code.length === 6 &&
                          !isEnabling &&
                          !issettigAuth
                        ) {
                          confirmSetup();
                        }
                      }}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="000000"
                      className="tracking-[0.35em] text-center font-semibold"
                    />
                    <Button
                      type="button"
                      onClick={confirmSetup}
                      disabled={code.length !== 6 || isEnabling || issettigAuth}
                      className="bg-maroon hover:bg-maroon-dark text-white"
                    >
                      {(isEnabling || issettigAuth) && (
                        <Loader2 className="animate-spin" />
                      )}
                      Enable
                    </Button>
                  </div>
                  <Button type="button" variant="outline" onClick={cancelPendingSetup}>Cancel setup</Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Reauthenticate for setup dialog                                      */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={reauthOpen}
        onOpenChange={(open) => {
          setReauthOpen(open);
          if (!open) {
            setReauthPassword("");
            setShowReauthPassword(false);
            setAuthError("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm your password</DialogTitle>
            <DialogDescription>
              Enter your current password to start a 10-minute authenticator setup.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="mfa-reauth-password" className="text-sm font-medium">
                Current password
              </label>
              <div className="relative">
                <Input
                  id="mfa-reauth-password"
                  type={showReauthPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={reauthPassword}
                  onChange={(event) => {
                    setAuthError("");
                    setReauthPassword(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      reauthPassword &&
                      !isReauthenticating &&
                      !isStarting
                    ) {
                      confirmReauthentication();
                    }
                  }}
                  placeholder="Your account password"
                />
                <button
                  type="button"
                  onClick={() => setShowReauthPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-maroon"
                  aria-label={showReauthPassword ? "Hide password" : "Show password"}
                >
                  {showReauthPassword ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              </div>
            </div>
            {authError && (
              <p
                role="alert"
                className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-2.5"
              >
                {authError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReauthOpen(false)}
              disabled={isReauthenticating || isStarting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={confirmReauthentication}
              disabled={!reauthPassword || isReauthenticating || isStarting}
              className="bg-maroon hover:bg-maroon-dark text-white"
            >
              {(isReauthenticating || isStarting) && <Loader2 className="animate-spin" />} Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Disable MFA dialog                                                   */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={disableOpen}
        onOpenChange={(open) => {
          setDisableOpen(open);
          if (!open) {
            setDisablePassword("");
            setDisableOtp("");
            setShowPassword(false);
            setAuthError("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable authenticator MFA</DialogTitle>
            <DialogDescription>
              Confirm with your password and a current authenticator code. You
              will need to set up MFA again to re-enable it.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="disable-mfa-password"
                className="text-sm font-medium"
              >
                Password
              </label>
              <div className="relative">
                <Input
                  id="disable-mfa-password"
                  type={showPassword ? "text" : "password"}
                  value={disablePassword}
                  onChange={(event) => {
                    setAuthError("");
                    setDisablePassword(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      disablePassword &&
                      disableOtp.length === 6 &&
                      !isDisabling
                    ) {
                      handleDisableMFA();
                    }
                  }}
                  placeholder="Your account password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-maroon"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="disable-mfa-otp" className="text-sm font-medium">
                Authenticator code
              </label>
              <Input
                id="disable-mfa-otp"
                value={disableOtp}
                onChange={(event) => {
                  setAuthError("");
                  setDisableOtp(
                    event.target.value.replace(/\D/g, "").slice(0, 6),
                  );
                }}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    disablePassword &&
                    disableOtp.length === 6 &&
                    !isDisabling
                  ) {
                    handleDisableMFA();
                  }
                }}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                className="tracking-[0.35em] text-center font-semibold"
              />
            </div>

            {authError && (
              <p
                role="alert"
                className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-2.5"
              >
                {authError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDisableOpen(false)}
              disabled={isDisabling}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDisableMFA}
              disabled={
                !disablePassword || disableOtp.length !== 6 || isDisabling
              }
            >
              {isDisabling && <Loader2 className="animate-spin" />}
              Disable MFA
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
