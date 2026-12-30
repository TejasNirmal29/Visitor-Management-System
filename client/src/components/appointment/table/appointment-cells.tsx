import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { X, Check, LogOut, Car, Laptop, Eye, Printer, Ban } from "lucide-react";
import type { AppointmentRow } from "@/types";
import type { Row, Table } from "@tanstack/react-table";
import VisitorBlacklistAction from "../VisitorBlacklistAction";
// ── Helpers ───────────────────────────────────────────────────────────────────
// const AVATAR_COLORS = [
//   "bg-violet-500", "bg-cyan-600", "bg-amber-600",
//   "bg-rose-500", "bg-green-600", "bg-sky-600",
// ];
// function avatarColor(name: string) {
//   let h = 0;
//   for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffff;
//   return AVATAR_COLORS[h % AVATAR_COLORS.length];
// }
function initials(first: string, last: string) {
  return `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase();
}

// ── Approve badge ─────────────────────────────────────────────────────────────
export function ApproveBadge({
  is_approve,
  is_rejected,
  check_out,
  check_in,
}: {
  is_approve: boolean;
  is_rejected: boolean;
  check_out: string | null;
  check_in?: string | null;
}) {

  if (check_out) {
    return (
      <Badge className="bg-gray-100 text-gray-500 border-0 text-xs">
        Checked out
      </Badge>
    );
  }

  if (check_in) {
    return (
      <Badge className="bg-blue-100 text-blue-700 border-0 text-xs">
        Checked in
      </Badge>
    );
  }

  if (is_approve) {
    return (
      <Badge className="bg-green-100 text-green-700 border-0 text-xs">
        Approved
      </Badge>
    );
  }

  if (is_rejected) {
    return (
      <Badge className="bg-red-100 text-red-700 border-0 text-xs">
        Rejected
      </Badge>
    );
  }

  return (
    <Badge className="bg-amber-100 text-amber-700 border-0 text-xs">
      Pending
    </Badge>
  );
}


export function ActionsCell({
  row,
  table
}: {
  row: Row<AppointmentRow>;
  table: Table<AppointmentRow>;
}) {
  const appt: AppointmentRow = row.original;
  const { openAppointment, onRequestAction, onPrintVisitorPass } = table.options.meta || {};
  const visitorName = `${appt.visitor_first_name} ${appt.visitor_last_name}`.trim();
  const hasPassId = typeof appt.pass_id === "string" && appt.pass_id.trim().length > 0;

  return (
    <>
      <div className="flex items-center justify-end gap-2 flex-wrap">

        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          onClick={() => {
              openAppointment?.(appt)
          }}
        >
          <Eye size={12} />
          View
        </Button>
        <VisitorBlacklistAction appointment={appt} />

        {appt.is_approve && !appt.is_rejected && hasPassId && !(appt.is_blacklisted && appt.entry_decision !== "allowed") && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => onPrintVisitorPass?.(appt)}
            aria-label={`Print visitor pass for ${visitorName}`}
            title="Print visitor pass"
          >
            <Printer size={13} aria-hidden="true" />
            Print Pass
          </Button>
        )}


        {/* Pending */}
        {
          !appt.is_approve &&
          !appt.is_rejected &&
          !appt.check_out && (
            <>
              <Button
                size="sm"
                className="bg-green-700 hover:bg-green-800 text-white rounded-lg size-9"
                onClick={(event) => onRequestAction?.("approve", appt, event.currentTarget)}
                aria-label={`Approve appointment for ${visitorName}`}
                title="Approve appointment"
              >
                <Check size={16} aria-hidden="true" />
              </Button>

              <Button
                size="sm"
                variant="destructive"
                className="rounded-lg size-9"
                onClick={(event) => onRequestAction?.("reject", appt, event.currentTarget)}
                aria-label={`Reject appointment for ${visitorName}`}
                title="Reject appointment"
              >
                <X size={16} aria-hidden="true" />
              </Button>
            </>
          )}

        {/* Approved */}
        {
          appt.is_approve &&
          !appt.check_out && (
            <>
              {!appt.check_in ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                  onClick={(event) => onRequestAction?.("cancel", appt, event.currentTarget)}
                  aria-label={`Cancel appointment for ${visitorName}`}
                  title="Cancel this scheduled appointment"
                >
                  <Ban size={12} className="mr-1" />
                  Cancel
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs"
                  onClick={(event) => onRequestAction?.("checkout", appt, event.currentTarget)}
                  disabled={!hasPassId || !appt.check_in}
                  aria-label={`Check out ${visitorName}`}
                  title={
                    !hasPassId
                      ? "Assign a visit pass ID before checkout"
                      : "Check out visitor"
                  }
                >
                  <LogOut size={12} className="mr-1" />
                  Check Out
                </Button>
              )}
            </>
          )}

        {/* {appt.is_rejected && (
          <Badge className="bg-red-100 text-red-700">
            Rejected
          </Badge>
        )} */}
      </div>
    </>

  );
}

// ── Visitor cell (shared) ─────────────────────────────────────────────────────
export function VisitorCell({ row }: { row: Row<AppointmentRow> }) {
  const appt: AppointmentRow = row.original;
  const name = `${appt.visitor_first_name} ${appt.visitor_last_name}`;
  return (
    <div className="flex items-center gap-3">
      <div
      className={"w-9 h-9 rounded-full flex items-center justify-center uppercase text-sm font-semibold p-1 bg-gold text-white"}
        // className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 ${avatarColor(name)}`}
        // className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 ${avatarColor(name)}`}
      >
        {initials(appt.visitor_first_name, appt.visitor_last_name)}
      </div>
      <div className="-space-y-0.5">
        <p className="font-medium text-sm">{name}</p>
        {appt.is_blacklisted && <span role="alert" className="inline-block rounded bg-red-700 px-2 py-0.5 text-xs font-bold text-white">{appt.check_out ? "Currently blacklisted" : "Blacklisted · Do not allow entry"}</span>}
        <p className="text-xs text-gray-400">
          {appt.company ? `${appt.company} · ${appt.visitor_position} - ` : ""}
          {appt.visitor_phone}
        </p>
      </div>
    </div>
  );
}

// ── Host cell (shared) ────────────────────────────────────────────────────────
export function HostCell({ row }: { row: Row<AppointmentRow> }) {
  const appt: AppointmentRow = row.original;
  return (
    <div className="-space-y-0.5">
      <p className="text-sm font-medium">
        {appt.employee_first_name} {appt.employee_last_name}
      </p>
      <p className="text-xs text-gray-400">{appt.employee_position}</p>
    </div>
  );
}

// ── Extras badges (laptop / vehicle) ─────────────────────────────────────────
export function ExtrasCell({ row }: { row: Row<AppointmentRow> }) {
  const appt: AppointmentRow = row.original;
  return (
    <div className="flex flex-col gap-1.5">
      {appt.is_laptop && (
        <span className="inline-flex w-fit items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-medium text-purple-700">
          <Laptop size={10} /> Laptop
        </span>
      )}
      {appt.is_vehicle && (
        <span className="inline-flex w-fit items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
          <Car size={10} /> Vehicle
        </span>
      )}
      {!appt.is_laptop && !appt.is_vehicle && (
        <span className="text-gray-300 text-xs">—</span>
      )}
    </div>
  );
}
