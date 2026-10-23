import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Laptop, Loader2, LogOut, Monitor, ShieldAlert, Smartphone } from "lucide-react";
import { notify as toast } from "@/lib/utils/toasts";
import { selectUser, clearUser } from "@/lib/features/auth/authSlice";
import { useGetDeviceSessionsQuery, useLogoutAllDevicesMutation, useRevokeDeviceSessionMutation } from "@/lib/features/auth/authApi";
import { api } from "@/lib/features/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const identifyDevice = (userAgent: string | null) => {
  const ua = userAgent ?? "";
  const browser = /Edg\//.test(ua) ? "Microsoft Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Google Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const platform = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Unknown device";
  const mobile = /Mobile|Android|iPhone|iPad|iPod/i.test(ua);
  return { title: `${browser} on ${platform}`, Icon: mobile ? Smartphone : /Windows|Mac OS X|Linux/.test(ua) ? Laptop : Monitor };
};

const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export default function DeviceSessionsSettings() {
  const user = useSelector(selectUser);
  const dispatch = useDispatch();
  const { data, isLoading, isError, refetch } = useGetDeviceSessionsQuery();
  const [revokeSession, revokeState] = useRevokeDeviceSessionMutation();
  const [logoutAllDevices, logoutAllState] = useLogoutAllDevicesMutation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const sessions = data?.data?.sessions ?? [];
  const isBusy = revokeState.isLoading || logoutAllState.isLoading;

  const handleRevoke = async (sessionId: string, isCurrent: boolean) => {
    try {
      await revokeSession(sessionId).unwrap();
      toast.success(isCurrent ? "This device has been signed out." : "Device signed out.");
      if (isCurrent) {
        dispatch(clearUser());
        dispatch(api.util.resetApiState());
      } else {
        void refetch();
      }
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || "Could not sign out that device.");
    }
  };

  const handleLogoutAll = async () => {
    if (!password || (user?.is_2fa_enabled && otp.length !== 6)) return;
    try {
      await logoutAllDevices({ password, ...(user?.is_2fa_enabled ? { otp } : {}) }).unwrap();
      setConfirmOpen(false);
      setPassword("");
      setOtp("");
      toast.success("All devices have been signed out.");
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || "Could not sign out all devices. Verify your credentials and try again.");
    }
  };

  return (
    <div className="space-y-5">
      <Card className="border-0 shadow-sm">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><Laptop className="size-5 text-maroon" />Devices & sessions</CardTitle>
            <CardDescription className="mt-1">Review where your account is signed in and end sessions you no longer use.</CardDescription>
          </div>
          <Button type="button" variant="outline" className="shrink-0 text-red-700 hover:bg-red-50" onClick={() => setConfirmOpen(true)} disabled={sessions.length === 0 || isBusy}>
            <LogOut className="mr-2 size-4" />Log out all devices
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading && <p className="text-sm text-slate-500">Loading device sessions…</p>}
          {isError && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><span>Could not load your active sessions.</span><Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>Try again</Button></div>}
          {!isLoading && !isError && sessions.length === 0 && <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">No active device sessions found.</p>}
          {sessions.map((session) => {
            const { title, Icon } = identifyDevice(session.user_agent);
            return (
              <div key={session.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 rounded-lg bg-maroon/5 p-2 text-maroon"><Icon className="size-5" /></span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-900">{title}</p>{session.is_current && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">This device</span>}</div>
                    <p className="mt-1 text-xs text-slate-500">{session.ip_address ? `IP ${session.ip_address} · ` : ""}Last active {formatDate(session.last_seen_at)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">Signed in {formatDate(session.created_at)}</p>
                  </div>
                </div>
                <Button type="button" size="sm" variant="ghost" className="self-start text-red-700 hover:bg-red-50 sm:self-center" onClick={() => void handleRevoke(session.id, session.is_current)} disabled={isBusy}>
                  {revokeState.isLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <LogOut className="mr-2 size-4" />}
                  {session.is_current ? "Sign out this device" : "Sign out"}
                </Button>
              </div>
            );
          })}
          <p className="flex items-start gap-2 pt-1 text-xs text-slate-500"><ShieldAlert className="mt-0.5 size-4 shrink-0" />Sessions expire automatically when their sign-in cookie expires. New devices appear after a successful sign-in.</p>
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={(open) => { setConfirmOpen(open); if (!open) { setPassword(""); setOtp(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log out all devices?</DialogTitle>
            <DialogDescription>This ends every active sign-in, including this device. You’ll need to sign in again here.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1 text-sm font-medium">Confirm your password<Input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            {user?.is_2fa_enabled && <label className="block space-y-1 text-sm font-medium">Authenticator code<Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setConfirmOpen(false)} disabled={logoutAllState.isLoading}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={() => void handleLogoutAll()} disabled={!password || (Boolean(user?.is_2fa_enabled) && otp.length !== 6) || logoutAllState.isLoading}>
              {logoutAllState.isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}Log out all devices
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
