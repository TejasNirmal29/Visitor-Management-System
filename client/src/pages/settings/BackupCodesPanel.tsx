import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useRegenerateBackupCodesMutation } from "@/lib/features/auth/authApi";
import { notify as toast } from "@/lib/utils/toasts";

export function BackupCodesDisplay({ codes, onDismiss }: { codes: string[]; onDismiss: () => void }) {
  return <div className="rounded-xl border border-maroon/30 bg-white p-4 space-y-3 max-w-xl" role="status">
    <h3 className="font-semibold">Save your backup codes</h3>
    <p className="text-sm text-muted-foreground">Each code works once. Store them somewhere secure. They will not be shown again.</p>
    <div className="grid gap-2 font-mono text-xs sm:grid-cols-2">
      {codes.map(code => <code key={code} className="rounded bg-slate-100 p-2 break-all">{code}</code>)}
    </div>
    <div className="flex gap-2">
      <Button type="button" variant="outline" onClick={async () => {
        try { await navigator.clipboard.writeText(codes.join("\n")); toast.success("Codes copied"); }
        catch { toast.error("Copy failed. Save the codes manually."); }
      }}>Copy codes</Button>
      <Button type="button" className="bg-maroon text-white" onClick={onDismiss}>I saved them</Button>
    </div>
  </div>;
}

export default function BackupCodesPanel() {
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [regenerate, { isLoading }] = useRegenerateBackupCodesMutation();
  return <Card className="max-w-3xl">
    <CardHeader><CardTitle>Authenticator backup codes</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      {codes.length ? <BackupCodesDisplay codes={codes} onDismiss={() => setCodes([])} /> : <>
        <p className="text-sm text-muted-foreground">Generate a new set using your password and authenticator. Previous codes will stop working.</p>
        <Input type="password" autoComplete="current-password" placeholder="Current password" value={password} onChange={e => setPassword(e.target.value)} />
        <Input inputMode="numeric" autoComplete="one-time-code" placeholder="Authenticator code" maxLength={6}
          value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ""))} />
        <Button disabled={!password || otp.length !== 6 || isLoading} onClick={async () => {
          try { const response = await regenerate({ password, otp }).unwrap(); setCodes(response.data.backupCodes); }
          catch { toast.error("Could not regenerate codes. Check your credentials and current code."); }
          finally { setPassword(""); setOtp(""); }
        }}>Generate new codes</Button>
      </>}
    </CardContent>
  </Card>;
}
