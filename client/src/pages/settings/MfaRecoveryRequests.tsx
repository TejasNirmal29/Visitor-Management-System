import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useGetMfaRecoveryRequestsQuery, useApproveMfaRecoveryMutation, type MfaRecoveryRequest } from "@/lib/features/auth/authApi";
import { notify as toast } from "@/lib/utils/toasts";

function ApprovalForm({ request, onDone }: { request: MfaRecoveryRequest; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [reference, setReference] = useState("");
  const [verified, setVerified] = useState(false);
  const [approve, { isLoading }] = useApproveMfaRecoveryMutation();
  return <div className="space-y-3 border rounded-lg p-4">
    <p className="font-medium">{request.first_name} {request.last_name} · {request.email}</p>
    <p className="text-sm text-muted-foreground">{request.organization_name || "Platform account"} · {request.role}</p>
    <Input placeholder="Identity verification case reference" value={reference} onChange={e => setReference(e.target.value)} />
    <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />
      I independently verified this person's identity under the support procedure.</label>
    <Input type="password" autoComplete="current-password" placeholder="Your current password" value={password} onChange={e => setPassword(e.target.value)} />
    <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="Your authenticator code" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ""))} />
    <Button disabled={!verified || !password || otp.length !== 6 || reference.length < 4 || isLoading} onClick={async () => {
      try { await approve({ id: request.id, password, otp, reference, identityVerified: verified }).unwrap();
        toast.success("Authenticator reset approved"); onDone(); }
      catch { toast.error("Approval failed. Check the request and your credentials."); }
      finally { setPassword(""); setOtp(""); }
    }}>Approve authenticator reset</Button>
  </div>;
}
export default function MfaRecoveryRequests() {
  const { data, isLoading, error, refetch } = useGetMfaRecoveryRequestsQuery();
  const [selected, setSelected] = useState("");
  return <Card className="max-w-3xl"><CardHeader><CardTitle>Authenticator recovery requests</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <p className="text-sm text-muted-foreground">Verify identity independently through the approved support process before approving. Recovery email access alone is insufficient.</p>
      {isLoading ? <p>Loading requests…</p> : error ? <p>Requests could not be loaded.</p> :
        !data?.data.length ? <p>No pending requests.</p> : data.data.map(request => selected === request.id ?
          <ApprovalForm key={request.id} request={request} onDone={() => { setSelected(""); void refetch(); }} /> :
          <div key={request.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-3">
            <span className="text-sm">{request.email} · {request.organization_name || "Platform"}</span>
            <Button variant="outline" onClick={() => setSelected(request.id)}>Review</Button>
          </div>)}
    </CardContent></Card>;
}
