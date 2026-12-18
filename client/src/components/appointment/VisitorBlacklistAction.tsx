import { useState } from "react";
import { useSelector } from "react-redux";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { selectUser } from "@/lib/features/auth/authSlice";
import { useBlacklistVisitorMutation, useUnblacklistVisitorMutation } from "@/lib/features/appointment/appointmentApi";
import { notify } from "@/lib/utils/toasts";
import type { AppointmentRow } from "@/types";

export default function VisitorBlacklistAction({ appointment }: { appointment: AppointmentRow }) {
  const user = useSelector(selectUser);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [blacklist, { isLoading: adding }] = useBlacklistVisitorMutation();
  const [remove, { isLoading: removing }] = useUnblacklistVisitorMutation();
  if (user?.role !== "admin") return null;
  const flagged = Boolean(appointment.is_blacklisted);
  const submit = async () => {
    try {
      if (flagged) await remove(appointment.visitor_id).unwrap();
      else await blacklist({ visitorId: appointment.visitor_id, reason: reason.trim() }).unwrap();
      notify.success(flagged ? "Visitor removed from blacklist" : "Visitor blacklisted");
      setOpen(false);
      setReason("");
    } catch { notify.error("Could not update visitor blacklist"); }
  };
  return <>
    <Button size="sm" variant="outline" className="h-8 text-xs text-red-700" onClick={() => setOpen(true)}>
      {flagged ? "Remove blacklist" : "Blacklist"}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{flagged ? "Remove visitor from blacklist?" : "Blacklist visitor?"}</DialogTitle>
          <DialogDescription>{appointment.visitor_first_name} {appointment.visitor_last_name} will {flagged ? "no longer show a blacklist warning" : "show a warning to staff on future visits"}. Check-in will continue as usual.</DialogDescription>
        </DialogHeader>
        {!flagged && <div className="space-y-2"><label htmlFor={`blacklist-${appointment.appointment_id}`}>Reason</label>
          <textarea id={`blacklist-${appointment.appointment_id}`} className="w-full rounded-md border p-2 text-sm" value={reason} maxLength={2000} onChange={(event) => setReason(event.target.value)} />
        </div>}
        <DialogFooter>
          <Button variant="outline" disabled={adding || removing} onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant={flagged ? "default" : "destructive"} disabled={adding || removing || (!flagged && !reason.trim())} onClick={() => void submit()}>{flagged ? "Remove blacklist" : "Confirm blacklist"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
