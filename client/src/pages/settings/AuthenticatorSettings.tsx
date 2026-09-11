// import { useState } from "react";
// import { useDispatch, useSelector } from "react-redux";
// import {
//   CheckCircle2,
//   Copy,
//   Eye,
//   EyeOff,
//   KeyRound,
//   Loader2,
//   ShieldCheck,
// } from "lucide-react";
// import { selectUser, updateUserProfile } from "@/lib/features/auth/authSlice";
// import {
//   useForgotPasswordMutation,
//   useSetAuthWaysMutation,
//   useDisableMFAMutation,
//   useEnableAuthenticatorMutation,
//   useSetupAuthenticatorMutation,
// } from "@/lib/features/auth/authApi";
// import { Button } from "@/components/ui/button";
// import { Input } from "@/components/ui/input";
// import {
//   Card,
//   CardContent,
//   CardDescription,
//   CardHeader,
//   CardTitle,
// } from "@/components/ui/card";
// import { Badge } from "@/components/ui/badge";
// import {
//   Dialog,
//   DialogContent,
//   DialogDescription,
//   DialogFooter,
//   DialogHeader,
//   DialogTitle,
// } from "@/components/ui/dialog";
// import { toast } from "sonner";

// type SetupDetails = {
//   qrCode: string;
//   secret: string;
// };

// export default function AuthenticatorSettings() {
//   const dispatch = useDispatch();
//   const user = useSelector(selectUser);
//   const [setupDetails, setSetupDetails] = useState<SetupDetails | null>(null);
//   const [code, setCode] = useState("");
//   const [enabledThisSession, setEnabledThisSession] = useState(false);
//   const [disableOpen, setDisableOpen] = useState(false);
//   const [disablePassword, setDisablePassword] = useState("");
//   const [disableOtp, setDisableOtp] = useState("");
//   const [showPassword, setShowPassword] = useState(false);

//   const [setupAuthenticator, { isLoading: isStarting }] =
//     useSetupAuthenticatorMutation();
//   const [enableAuthenticator, { isLoading: isEnabling }] =
//     useEnableAuthenticatorMutation();
//   const [disableMFA, { isLoading: isDisabling }] = useDisableMFAMutation();
//   const [authWays, { isLoading: isauthWaysLoading }] = useForgotPasswordMutation();
//   const [setAuthWays, { isLoading: issettigAyth }] = useSetAuthWaysMutation();

//   const isEnabled = Boolean(user?.is_2fa_enabled || enabledThisSession);

//   const beginSetup = async () => {
//     try {
//       const response = await setupAuthenticator().unwrap();
//       setSetupDetails(response.data);
//       setCode("");
//     } catch (error) {
//       console.error("Could not start Authenticator setup", error);
//     }
//   };

//   const confirmSetup = async () => {
//     if (code.length !== 6) return;

//     try {
//       await enableAuthenticator({ otp: code }).unwrap();
//       setEnabledThisSession(true);
//       setSetupDetails(null);
//       setCode("");
//       if (user) {
//         dispatch(updateUserProfile({ ...user, is_2fa_enabled: true }));
//       }
//       toast.success("Authenticator enabled");
//     } catch (error) {
//       console.error("Could not enable Authenticator", error);
//     }
//   };

//   const handleDisableMFA = async () => {
//     if (!disablePassword || disableOtp.length !== 6) return;

//     try {
//       await disableMFA({
//         password: disablePassword,
//         otp: disableOtp,
//       }).unwrap();

//       setEnabledThisSession(false);
//       setSetupDetails(null);
//       setCode("");
//       setDisableOpen(false);
//       setDisablePassword("");
//       setDisableOtp("");
//       if (user) {
//         dispatch(updateUserProfile({ ...user, is_2fa_enabled: false }));
//       }
//       // toast.success("Authenticator MFA disabled");
//     } catch (error) {
//       console.error("Could not disable MFA", error);
//     }
//   };

//   const copySecret = async () => {
//     if (!setupDetails?.secret) return;

//     try {
//       await navigator.clipboard.writeText(setupDetails.secret);
//       toast.success("Setup key copied");
//     } catch {
//       toast.error("Could not copy setup key");
//     }
//   };

//   return (
//     <div className="bg-muted/30 rounded-xl max-w-5xl space-y-6">

//       <div>
//         <p className="text-lg text-muted-foreground mt-1">
//           Protect your account with a rotating code from an authenticator app.
//         </p>
//       </div>

//       <Card className="border-0 shadow-sm max-w-3xl">
//         <CardHeader>
//           <div className="flex flex-wrap items-start justify-between gap-3">
//             <div>
//               <CardTitle className="flex items-center gap-2">
//                 <ShieldCheck size={19} className="text-maroon" />
//                 Authenticator app
//               </CardTitle>
//               <CardDescription className="mt-1">
//                 After setup, enter the six-digit code from your authenticator
//                 app whenever you sign in.
//               </CardDescription>
//             </div>
//             <Badge
//               variant="outline"
//               className={
//                 isEnabled
//                   ? "bg-green-50 text-green-700 border-green-200"
//                   : "bg-amber-50 text-amber-700 border-amber-200"
//               }
//             >
//               {isEnabled ? "Enabled" : "Not set up"}
//             </Badge>
//           </div>
//         </CardHeader>

//         <CardContent className="space-y-5">
//           {isEnabled && !setupDetails ? (
//             <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
//               <CheckCircle2 className="text-green-700 shrink-0" size={20} />
//               <div className="space-y-3 flex-1">
//                 <div>
//                   <p className="text-sm font-medium text-green-800">
//                     Authenticator MFA is enabled
//                   </p>
//                   <p className="text-xs text-green-700 mt-0.5">
//                     Your next login will ask for a code from your authenticator
//                     app.
//                   </p>
//                 </div>
//                 <Button
//                   type="button"
//                   variant="outline"
//                   className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
//                   onClick={() => setDisableOpen(true)}
//                 >
//                   Disable MFA
//                 </Button>
//               </div>
//             </div>
//           ) : !setupDetails ? (
//             <div className="space-y-4">
//               <ol className="space-y-2 text-sm text-muted-foreground list-decimal pl-5">
//                 <li>Install any authenticator app on your phone.</li>
//                 <li>Add this account and scan the QR code.</li>
//                 <li>Enter the six-digit code to confirm setup.</li>
//               </ol>
//               <Button
//                 type="button"
//                 onClick={beginSetup}
//                 disabled={isStarting}
//                 className="bg-maroon hover:bg-maroon-dark text-white"
//               >
//                 {isStarting ? (
//                   <Loader2 className="animate-spin" />
//                 ) : (
//                   <KeyRound />
//                 )}
//                 Set up Authenticator
//               </Button>
//             </div>
//           ) : (
//             <div className="space-y-5">
//               <div className="grid gap-5 md:grid-cols-[220px_1fr] md:items-center">
//                 <div className="rounded-2xl border bg-white p-4 flex justify-center">
//                   <img
//                     src={setupDetails.qrCode}
//                     alt="Authenticator setup QR code"
//                     className="w-44 h-44"
//                   />
//                 </div>

//                 <div className="space-y-4">
//                   <div>
//                     <p className="text-sm font-medium text-gray-800">
//                       1. Scan this QR code
//                     </p>
//                     <p className="text-xs text-muted-foreground mt-1">
//                       Open your authenticator app, add a new account, and scan
//                       this QR code.
//                     </p>
//                   </div>

//                   <div>
//                     <p className="text-sm font-medium text-gray-800">
//                       Can’t scan it?
//                     </p>
//                     <div className="mt-1.5 flex items-center gap-2 rounded-lg border bg-gray-50 px-3 py-2">
//                       <code className="text-xs break-all flex-1">
//                         {setupDetails.secret}
//                       </code>
//                       <Button
//                         type="button"
//                         variant="ghost"
//                         size="sm"
//                         onClick={copySecret}
//                         aria-label="Copy setup key"
//                       >
//                         <Copy size={14} />
//                       </Button>
//                     </div>
//                   </div>
//                 </div>
//               </div>

//               <div className="border-t pt-4 space-y-2">
//                 <label
//                   htmlFor="authenticator-code"
//                   className="text-sm font-medium"
//                 >
//                   2. Enter the six-digit code
//                 </label>
//                 <div className="flex flex-col sm:flex-row gap-2 max-w-sm">
//                   <Input
//                     id="authenticator-code"
//                     value={code}
//                     onChange={(event) =>
//                       setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
//                     }
//                     inputMode="numeric"
//                     autoComplete="one-time-code"
//                     placeholder="000000"
//                     className="tracking-[0.35em] text-center font-semibold"
//                   />
//                   <Button
//                     type="button"
//                     onClick={confirmSetup}
//                     disabled={code.length !== 6 || isEnabling}
//                     className="bg-maroon hover:bg-maroon-dark text-white"
//                   >
//                     {isEnabling && <Loader2 className="animate-spin" />}
//                     Enable
//                   </Button>
//                 </div>
//               </div>
//             </div>
//           )}
//         </CardContent>
//       </Card>

//       <Dialog
//         open={disableOpen}
//         onOpenChange={(open) => {
//           setDisableOpen(open);
//           if (!open) {
//             setDisablePassword("");
//             setDisableOtp("");
//             setShowPassword(false);
//           }
//         }}
//       >
//         <DialogContent>
//           <DialogHeader>
//             <DialogTitle>Disable authenticator MFA</DialogTitle>
//             <DialogDescription>
//               Confirm with your password and a current authenticator code. You
//               will need to set up MFA again to re-enable it.
//             </DialogDescription>
//           </DialogHeader>

//           <div className="space-y-3">
//             <div className="space-y-1.5">
//               <label htmlFor="disable-mfa-password" className="text-sm font-medium">
//                 Password
//               </label>
//               <div className="relative">
//                 <Input
//                   id="disable-mfa-password"
//                   type={showPassword ? "text" : "password"}
//                   value={disablePassword}
//                   onChange={(event) => setDisablePassword(event.target.value)}
//                   placeholder="Your account password"
//                   autoComplete="current-password"
//                 />
//                 <button
//                   type="button"
//                   onClick={() => setShowPassword((v) => !v)}
//                   className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-maroon"
//                   aria-label={showPassword ? "Hide password" : "Show password"}
//                 >
//                   {showPassword ? <Eye size={16} /> : <EyeOff size={16} />}
//                 </button>
//               </div>
//             </div>

//             <div className="space-y-1.5">
//               <label htmlFor="disable-mfa-otp" className="text-sm font-medium">
//                 Authenticator code
//               </label>
//               <Input
//                 id="disable-mfa-otp"
//                 value={disableOtp}
//                 onChange={(event) =>
//                   setDisableOtp(
//                     event.target.value.replace(/\D/g, "").slice(0, 6),
//                   )
//                 }
//                 inputMode="numeric"
//                 autoComplete="one-time-code"
//                 placeholder="000000"
//                 className="tracking-[0.35em] text-center font-semibold"
//               />
//             </div>
//           </div>

//           <DialogFooter>
//             <Button
//               type="button"
//               variant="outline"
//               onClick={() => setDisableOpen(false)}
//               disabled={isDisabling}
//             >
//               Cancel
//             </Button>
//             <Button
//               type="button"
//               variant="destructive"
//               onClick={handleDisableMFA}
//               disabled={
//                 !disablePassword || disableOtp.length !== 6 || isDisabling
//               }
//             >
//               {isDisabling && <Loader2 className="animate-spin" />}
//               Disable MFA
//             </Button>
//           </DialogFooter>
//         </DialogContent>
//       </Dialog>
//     </div>
//   );
// }

import { useEffect, useState } from "react";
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
  useForgotPasswordMutation,
  useSetAuthWaysMutation,
  useDisableMFAMutation,
  useEnableAuthenticatorMutation,
  useSetupAuthenticatorMutation,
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
// import { toast } from "sonner";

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

  // Local state for the selected auth ways
  const [mfaChecked, setMfaChecked] = useState<boolean>(
    Boolean(user?.is_2fa_enabled),
  );
  const [emailOtpChecked, setEmailOtpChecked] = useState<boolean>(
    Boolean(user?.is_otp_authentication_email),
  );

  const [setupAuthenticator, { isLoading: isStarting }] =
    useSetupAuthenticatorMutation();
  const [enableAuthenticator, { isLoading: isEnabling }] =
    useEnableAuthenticatorMutation();
  const [disableMFA, { isLoading: isDisabling }] = useDisableMFAMutation();
  const [authWays, { isLoading: isauthWaysLoading }] = useForgotPasswordMutation();
  const [setAuthWays, { isLoading: issettigAuth }] = useSetAuthWaysMutation();

  const isEnabled = Boolean(user?.is_2fa_enabled || enabledThisSession);

  // ---------------------------------------------------------------------------
  // Load current auth ways on mount to set default checkbox values
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;

    const loadAuthWays = async () => {
      try {
        const response = await authWays({ email: user?.email! }).unwrap();

        // Adjust the path if your API wraps the payload differently,
        // e.g. response.data or response directly.
        const data = response?.data ?? response ?? {};

        if (cancelled) return;

        const mfaEnabled = Boolean(data.is_2fa_enabled);
        const emailOtpEnabled = Boolean(data.is_otp_authentication_email);

        setMfaChecked(mfaEnabled);
        setEmailOtpChecked(emailOtpEnabled);

        // Keep redux user in sync so `isEnabled` reflects the fetched state
        if (user) {
          dispatch(
            updateUserProfile({
              ...user,
              is_2fa_enabled: mfaEnabled,
              is_otp_authentication_email: emailOtpEnabled,
            }),
          );
        }
      } catch (error) {
        console.error("Could not load authentication ways", error);
      }
    };

    if (user?.id) {
      loadAuthWays();
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // ---------------------------------------------------------------------------
  // Auth ways selection
  // ---------------------------------------------------------------------------
  /**
   * Toggling the MFA checkbox does NOT call setAuthWays directly.
   * - Turning it ON only reveals the authenticator setup card. The actual
   *   `setAuthWays({ is_2fa_enabled: true })` is fired after the user
   *   successfully verifies the OTP in `confirmSetup`.
   * - Turning it OFF opens the disable dialog. `setAuthWays({ is_2fa_enabled:
   *   false })` is fired after `disableMFA` succeeds.
   */
  const handleMfaToggle = () => {
    const next = !mfaChecked;

    if (!next && isEnabled) {
      // Currently enabled -> require password + OTP to disable
      setDisableOpen(true);
      return;
    }

    // Just reveal/hide the setup UI; no API call yet
    setMfaChecked(next);
    if (!next) {
      setEnabledThisSession(false);
      setSetupDetails(null);
      setCode("");
    }
  };

  const handleEmailOtpToggle = async () => {
    const next = !emailOtpChecked;
    setEmailOtpChecked(next);

    try {
      await setAuthWays({
        user_id: user?.id!,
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
      // toast.success(
      //   next
      //     ? "Email OTP authentication enabled"
      //     : "Email OTP authentication disabled",
      // );
    } catch (error) {
      console.error("Could not update Email OTP auth way", error);
      setEmailOtpChecked(!next);
    }
  };

  // ---------------------------------------------------------------------------
  // Authenticator setup / disable
  // ---------------------------------------------------------------------------
  const beginSetup = async () => {
    try {
      const response = await setupAuthenticator().unwrap();
      setSetupDetails(response.data);
      setCode("");
    } catch (error) {
      console.error("Could not start Authenticator setup", error);
    }
  };

  const confirmSetup = async () => {
    if (code.length !== 6) return;

    try {
      // 1. Verify the OTP with the authenticator service
      await enableAuthenticator({ otp: code }).unwrap();

      // 2. Persist the auth way as enabled
      await setAuthWays({
        user_id: user?.id!,
        is_2fa_enabled: true,
      }).unwrap();

      setEnabledThisSession(true);
      setSetupDetails(null);
      setCode("");
      if (user) {
        dispatch(updateUserProfile({ ...user, is_2fa_enabled: true }));
      }
      setMfaChecked(true);
      // toast.success("Authenticator enabled");
    } catch (error) {
      console.error("Could not enable Authenticator", error);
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

      // 2. Persist the auth way as disabled
      await setAuthWays({
        user_id: user?.id!,
        is_2fa_enabled: false,
      }).unwrap();

      setEnabledThisSession(false);
      setSetupDetails(null);
      setCode("");
      setDisableOpen(false);
      setDisablePassword("");
      setDisableOtp("");
      setMfaChecked(false);
      if (user) {
        dispatch(
          updateUserProfile({
            ...user,
            is_2fa_enabled: false,
          }),
        );
      }
      // toast.success("Authenticator MFA disabled");
    } catch (error) {
      console.error("Could not disable MFA", error);
    }
  };

  const copySecret = async () => {
    if (!setupDetails?.secret) return;

    try {
      await navigator.clipboard.writeText(setupDetails.secret);
      // toast.success("Setup key copied");
    } catch {
      // toast.error("Could not copy setup key");
    }
  };

  return (
    <div className="bg-muted/30 rounded-xl max-w-5xl space-y-6">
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
            Select one or both methods. You can change these at any time.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3">
          {isauthWaysLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
              <Loader2 className="animate-spin" size={16} />
              Loading your authentication methods…
            </div>
          ) : (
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
                  disabled={issettigAuth}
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
                  disabled={issettigAuth}
                  className="mt-1 h-4 w-4 accent-maroon"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium flex items-center gap-2">
                    <Mail size={15} className="text-maroon" />
                    Email OTP verification
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Receive a one-time code on your registered email address
                    when signing in.
                  </p>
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
          )}
        </CardContent>
      </Card>

      {/* ------------------------------------------------------------------ */}
      {/* Authenticator app integration (only when MFA is checked)            */}
      {/* ------------------------------------------------------------------ */}
      {mfaChecked && (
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
                      onChange={(event) =>
                        setCode(
                          event.target.value.replace(/\D/g, "").slice(0, 6),
                        )
                      }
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
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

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
                  onChange={(event) => setDisablePassword(event.target.value)}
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
                onChange={(event) =>
                  setDisableOtp(
                    event.target.value.replace(/\D/g, "").slice(0, 6),
                  )
                }
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                className="tracking-[0.35em] text-center font-semibold"
              />
            </div>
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