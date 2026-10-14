import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import {
  User,
  Mail,
  Phone,
  Building2,
  Briefcase,
  Laptop,
  Car,
  CalendarDays,
  Clock,
  BadgeCheck,
  CheckCircle2,
  // XCircle,
  LogOut,
  // ShieldCheck,
  IdCard,
  Printer,
  type LucideIcon,
} from "lucide-react";

import { format, parseISO } from "date-fns";
import type { AppointmentRow } from "@/types";
import { resolveImageUrl } from "@/lib/utils/helperFunctions";
import SetPassIdDialog from "./SetPassIdDialog";

type Props = {
  appointment: AppointmentRow | null;
  open: boolean;
  onClose: (open: boolean) => void;
  onRequestSetPassId: (appointmentId: string) => Promise<boolean>;
};

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-3 border-b last:border-0">
      <div className="w-9 h-9 rounded-lg bg-gold flex items-center justify-center shrink-0">
        <Icon size={16} className="text-white" />
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-xs uppercase tracking-wider text-maroon font-bold mb-1">
          {label}
        </p>

        <div className="text-sm font-medium text-gray-800 wrap-break-words">
          {value || "—"}
        </div>
      </div>
    </div>
  );
}

export default function AppointmentDetailSheet(props: Props) {
  if (!props.appointment) return null;
  return <AppointmentDetailSheetContent {...props} appointment={props.appointment} />;
}

function AppointmentDetailSheetContent({
  appointment,
  open,
  onClose,
  onRequestSetPassId,
}: Props & { appointment: AppointmentRow }) {

  const visitorPassCardRef = useRef<HTMLDivElement>(null);
  const [isPassDialogOpen, setIsPassDialogOpen] = useState(false);
  const [isCheckingPassId, setIsCheckingPassId] = useState(false);

  const visitorName =
    [appointment.visitor_first_name, appointment.visitor_last_name]
      .filter(Boolean)
      .join(" ") || "Visitor";

  const employeeName = `${appointment.employee_first_name ?? ""} ${appointment.employee_last_name ?? ""}`.trim();
  const isOtherHost = Boolean(appointment.other_person_name);
  const visitorImageUrl = resolveImageUrl(appointment.visitor_img);

  function handleImageClick(url: string) {
    window.open(url, "_blank");
  }

  const handlePrintVisitorId = useReactToPrint({
    contentRef: visitorPassCardRef,
    documentTitle: `Visitor Pass ${appointment.pass_id || appointment.appointment_id.slice(0, 8)}`,
    pageStyle: `
      @page { size: A4 portrait; margin: 0; }
      @media print {
        html, body { width: 210mm !important; height: 297mm !important; margin: 0 !important; padding: 0 !important; box-sizing: border-box !important; }
        body { display: flex !important; align-items: flex-start !important; justify-content: flex-end !important; padding: 10mm !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        .visitor-id-card { flex: none !important; width: 85.6mm !important; min-width: 85.6mm !important; height: 54mm !important; max-width: none !important; aspect-ratio: auto !important; border-radius: 3mm !important; box-shadow: none !important; }
        .visitor-id-photo, .visitor-id-photo-placeholder { width: 20mm !important; max-width: 20mm !important; height: 30mm !important; }
        .visitor-id-photo { object-fit: cover !important; }
      }
    `,
  });

  const hasPassId = typeof appointment.pass_id === "string" && appointment.pass_id.trim().length > 0;
  const isRejected = appointment.is_rejected === true;
  const canAssignPassId = appointment.is_approve && !isRejected && !appointment.check_out && !hasPassId;
  const canPrintVisitorPass = appointment.is_approve && !isRejected && hasPassId;

  return (
    <>
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent className="sheet-print w-full sm:max-w-xl p-0 bg-white overflow-y-auto">
        <div>
          {/* HEADER */}
          <SheetHeader className="border-b p-4">
            <div className="flex items-center gap-4">
              <div className="min-w-0">
                <SheetTitle className="text-xl font-bold">
                  Appointment Details
                </SheetTitle>

                {/* <p className="text-sm text-gray-500 mt-1 break-all">
                                ID: {appointment.appointment_id}
                            </p> */}
              </div>

              <Badge
                className={
                  appointment.check_out
                    ? "bg-gray-100 text-gray-600"
                    : appointment.is_approve
                      ? "bg-green-100 text-green-700"
                      : appointment.is_rejected
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-700"
                }
              >
                {appointment.check_out
                  ? "Checked out"
                  : appointment.is_approve
                    ? "Approved"
                    : appointment.is_rejected
                      ? "Rejected"
                      : "Pending"}
              </Badge>
            </div>

            {/* QUICK STATS */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-5">
              <div className="rounded-xl border bg-gray-50 p-3">
                <p className="text-xs text-gray-400 mb-1">Type</p>

                <p className="text-xs font-semibold">
                  {appointment.is_preschedule ? "Pre-Schedule" : "Walk-In"}
                </p>
              </div>

              <div className="rounded-xl border bg-gray-50 p-3">
                <p className="text-xs text-gray-400 mb-1">Laptop</p>

                <p className="text-xs font-semibold">
                  {appointment.is_laptop ? "Yes" : "No"}
                </p>
              </div>

              <div className="rounded-xl border bg-gray-50 p-3">
                <p className="text-xs text-gray-400 mb-1">Vehicle</p>

                <p className="text-xs font-semibold">
                  {appointment.is_vehicle ? "Yes" : "No"}
                </p>
              </div>

              <div className="rounded-xl border bg-gray-50 p-3">
                <p className="text-xs text-gray-400 mb-1">Visit pass ID</p>

                <p className="text-xs font-semibold">
                  {appointment.pass_id?.trim() || "Not set"}
                </p>
                {canAssignPassId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-2 h-7 px-2 text-xs"
                    disabled={isCheckingPassId}
                    onClick={async () => {
                      if (isCheckingPassId) return;
                      setIsCheckingPassId(true);
                      try {
                        if (await onRequestSetPassId(appointment.appointment_id)) setIsPassDialogOpen(true);
                      } finally {
                        setIsCheckingPassId(false);
                      }
                    }}
                  >
                    Assign pass ID
                  </Button>
                )}
              </div>
            </div>
          </SheetHeader>

          <div className="p-4 bg-white">
            {/* VISITOR */}
            <section className="print-section mb-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                Visitor Information
              </h3>

              <div className="rounded-2xl border bg-white p-4 print-card">
                {appointment.visitor_img && (
                  <img
                    src={visitorImageUrl}
                    alt={`${visitorName} profile photo`}
                    width={200}
                    height={200}
                    loading="lazy"
                    decoding="async"
                    onClick={() => handleImageClick(visitorImageUrl)}
                    className="border border-gray-200 rounded-md cursor-pointer"
                  />
                )}

                <DetailRow
                  icon={User}
                  label="Visitor Name"
                  value={visitorName}
                />

                <DetailRow
                  icon={Mail}
                  label="Visitor Email"
                  value={appointment.visitor_email}
                />

                <DetailRow
                  icon={Phone}
                  label="Visitor Phone"
                  value={appointment.visitor_phone}
                />

                <DetailRow
                  icon={Briefcase}
                  label="Position"
                  value={appointment.visitor_position}
                />

                <DetailRow
                  icon={Building2}
                  label="Company"
                  value={appointment.company}
                />
              </div>
            </section>

            <section className="mb-6 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Visitor pass card
                  </h3>
                  <p className="mt-1 text-xs text-gray-500">
                    One 85.6 × 54 mm card, centered on A4 paper
                  </p>
                </div>
                {canPrintVisitorPass && (
                  <Button
                    type="button"
                    size="sm"
                    className="gap-2 bg-maroon text-white hover:bg-maroon-dark"
                    onClick={handlePrintVisitorId}
                  >
                    <Printer size={15} />
                    Print visitor pass
                  </Button>
                )}
              </div>

              {!canPrintVisitorPass ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
                  {isRejected
                    ? "This appointment was rejected. No visitor pass can be issued."
                    : !appointment.is_approve
                      ? "Approve this appointment before issuing a visitor pass card."
                      : "Assign a pass ID to create the printable visit pass."}
                </p>
              ) : (
              <div
                ref={visitorPassCardRef}
                className="visitor-id-card relative flex aspect-[1.585] w-full max-w-[340px] overflow-hidden rounded-xl border border-[#d9c3ca] bg-white text-[#35101d] shadow-sm"
                style={{
                  printColorAdjust: "exact",
                  WebkitPrintColorAdjust: "exact",
                }}
              >
                <div className="flex w-[32%] shrink-0 flex-col items-center justify-center gap-2 bg-[#6f142b] px-3 text-center text-white">
                  {visitorImageUrl ? (
                    <img
                      src={visitorImageUrl}
                      alt={`${visitorName} visitor pass photo`}
                      className="visitor-id-photo h-[58%] max-h-32 w-full rounded-md border-2 border-white/80 object-cover"
                    />
                  ) : (
                    <div className="visitor-id-photo-placeholder flex h-[58%] max-h-32 w-full items-center justify-center rounded-md border-2 border-white/80 bg-white/15">
                      <User size={36} aria-hidden="true" />
                    </div>
                  )}
                  <span className="text-[9px] font-semibold uppercase tracking-[0.18em]">
                    Visitor
                  </span>
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between p-3">
                  <div className="flex items-start justify-between gap-2 border-b border-[#eadde1] pb-2">
                    <div className="min-w-0">
                      <p className="text-[8px] font-bold uppercase tracking-[0.16em] text-[#8b1a30]">
                        VisitMI · Visitor Pass
                      </p>
                      <p className="mt-1 truncate text-base font-bold leading-tight">
                        {visitorName}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-gray-600">
                        {appointment.company || "Visitor"}
                      </p>
                      {appointment.organization_name && (
                        <p className="mt-0.5 truncate text-[8px] text-gray-500">
                          Visiting {appointment.organization_name}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 rounded-md bg-[#f7f0f2] px-2 py-1 text-right">
                      <p className="text-[7px] font-semibold uppercase tracking-wider text-gray-500">
                        Visit pass ID
                      </p>
                      <p className="text-[9px] font-bold text-[#6f142b]">
                        {appointment.pass_id?.trim()}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 py-1.5 text-[7px] leading-tight">
                    <div className="min-w-0">
                      <p className="font-semibold uppercase tracking-wider text-gray-400">Mobile</p>
                      <p className="mt-0.5 truncate font-medium">{appointment.visitor_phone || "—"}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold uppercase tracking-wider text-gray-400">Email</p>
                      <p className="mt-0.5 truncate font-medium">{appointment.visitor_email || "—"}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold uppercase tracking-wider text-gray-400">Visiting</p>
                      <p className="mt-0.5 truncate font-medium">{appointment.other_person_name || employeeName || "—"}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold uppercase tracking-wider text-gray-400">Visit date</p>
                      <p className="mt-0.5 truncate font-medium">
                        {appointment.check_in
                          ? format(parseISO(appointment.check_in), "dd MMM yyyy")
                          : appointment.date_time
                            ? format(parseISO(appointment.date_time), "dd MMM yyyy")
                            : "—"}
                      </p>
                    </div>
                    {appointment.is_vehicle && appointment.vehicle_no && (
                      <div className="col-span-2 min-w-0">
                        <p className="font-semibold uppercase tracking-wider text-gray-400">Vehicle</p>
                        <p className="mt-0.5 truncate font-medium">{appointment.vehicle_no}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-[#eadde1] pt-1.5 text-[7px] font-semibold uppercase tracking-wider text-gray-500">
                    <span>{appointment.is_preschedule ? "Scheduled visit" : "Walk-in visit"}</span>
                    <span>{appointment.check_out ? "Checked out" : appointment.check_in ? "Checked in" : "Visitor pass"}</span>
                  </div>
                </div>
              </div>
              )}
            </section>

            {/* HOST */}
            <section className="print-section mb-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                Host Information
              </h3>

              <div className="rounded-2xl border bg-white px-4 print-card">
                <DetailRow
                  icon={User}
                  label={isOtherHost ? "Person to Meet" : "Employee Name"}
                  value={employeeName}
                />

                {isOtherHost ? (
                  <>
                    {appointment.other_person_email && <DetailRow icon={Mail} label="Email" value={appointment.other_person_email} />}
                    <DetailRow icon={Phone} label="Phone" value={appointment.other_person_phone} />
                  </>
                ) : <DetailRow
                  icon={Mail}
                  label="Employee Email"
                  value={appointment.employee_email}
                />}

                {!isOtherHost && <DetailRow
                  icon={Phone}
                  label="Employee Phone"
                  value={appointment.employee_phone}
                />}

                {!isOtherHost && <DetailRow
                  icon={Briefcase}
                  label="Employee Position"
                  value={appointment.employee_position}
                />}

                {/* <DetailRow
                                icon={ShieldCheck}
                                label="Department ID"
                                value={appointment.department}
                            /> */}
              </div>
            </section>

            {/* VISIT INFO */}
            <section className="print-section mb-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                Visit Information
              </h3>

              <div className="rounded-2xl border bg-white px-4">
                <DetailRow
                  icon={CalendarDays}
                  label="Scheduled Date"
                  value={
                    appointment.date_time
                      ? format(parseISO(appointment.date_time), "dd MMM yyyy")
                      : "—"
                  }
                />

                <DetailRow
                  icon={Clock}
                  label="Scheduled Time"
                  value={
                    appointment.date_time
                      ? format(parseISO(appointment.date_time), "hh:mm a")
                      : "—"
                  }
                />

                <DetailRow
                  icon={CheckCircle2}
                  label="Check In"
                  value={
                    appointment.check_in
                      ? `${format(
                          parseISO(appointment.check_in),
                          "dd MMM yyyy hh:mm a",
                        )}`
                      : "Not checked in"
                  }
                />

                <DetailRow
                  icon={LogOut}
                  label="Check Out"
                  value={
                    appointment.check_out
                      ? `${format(
                          parseISO(appointment.check_out),
                          "dd MMM yyyy hh:mm a",
                        )}`
                      : "Not checked out"
                  }
                />

                <DetailRow
                  icon={BadgeCheck}
                  label="Approval Status"
                  value={
                    appointment.is_approve
                      ? "Approved"
                      : appointment.is_rejected
                        ? "Rejected"
                        : "Pending"
                  }
                />
              </div>
            </section>

            {/* ASSETS */}
            {(appointment.is_laptop || appointment.is_vehicle) && (
              <section className="print-section mb-6">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                  Assets
                </h3>

                <div className="rounded-2xl border bg-white px-4 print-card">
                  {appointment.is_laptop && (
                    <>
                      <DetailRow
                        icon={Laptop}
                        label="Laptop Make"
                        value={appointment.laptop_make}
                      />

                      <DetailRow
                        icon={Laptop}
                        label="Laptop Model"
                        value={appointment.laptop_model}
                      />

                      <DetailRow
                        icon={IdCard}
                        label="Laptop Serial Number"
                        value={appointment.laptop_serial_no}
                      />
                    </>
                  )}

                  {appointment.is_vehicle && (
                    <DetailRow
                      icon={Car}
                      label="Vehicle Number"
                      value={appointment.vehicle_no}
                    />
                  )}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="sticky bottom-0 border-t bg-white p-4 flex justify-end">
          <Button
            variant="outline"
            className="min-w-28"
            onClick={() => onClose(false)}
          >
            Close
          </Button>
        </div>
      </SheetContent>
    </Sheet>
    <SetPassIdDialog
      open={isPassDialogOpen}
      onOpenChange={setIsPassDialogOpen}
      appointment={appointment}
    />
    </>
  );
}
