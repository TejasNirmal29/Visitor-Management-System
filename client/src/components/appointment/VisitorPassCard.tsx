import { Building2, Car, Clock3, Mail, Phone, UserRound } from "lucide-react";
import { format, parseISO } from "date-fns";
import type { Ref } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { AppointmentRow } from "@/types";
import { resolveImageUrl } from "@/lib/utils/helperFunctions";

export const VISITOR_PASS_PRINT_PAGE_STYLE = `
  @page { size: A4 portrait; margin: 0; }
  @media print {
    html, body { width: 210mm !important; height: 297mm !important; margin: 0 !important; padding: 0 !important; }
    body { box-sizing: border-box !important; display: flex !important; justify-content: flex-end !important; align-items: flex-start !important; padding: 10mm !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .visitor-pass-print-root { position: static !important; inset: auto !important; width: 85.6mm !important; height: 54mm !important; max-width: none !important; aspect-ratio: auto !important; }
    .visitor-pass-card { box-sizing: border-box !important; display: flex !important; flex-direction: column !important; width: 85.6mm !important; height: 54mm !important; max-width: none !important; aspect-ratio: auto !important; border-radius: 3mm !important; box-shadow: none !important; }
  }
`;

interface Props {
  appointment: AppointmentRow;
  cardRef?: Ref<HTMLDivElement>;
  printRoot?: boolean;
}

const BRAND = "#6f142b";
const GOLD = "#c9a24a";

function getStatus(a: AppointmentRow) {
  if (a.check_out) return { label: "Checked out", dot: "#9ca3af" };
  if (a.check_in) return { label: "Checked in", dot: "#16a34a" };
  if (a.is_preschedule) return { label: "Scheduled visit", dot: GOLD };
  return { label: "Walk-in visit", dot: GOLD };
}

export default function VisitorPassCard({ appointment, cardRef, printRoot = false }: Props) {
  const visitorName =
    [appointment.visitor_first_name, appointment.visitor_last_name].filter(Boolean).join(" ") || "Visitor";
  const hostName = appointment.other_person_name ||
    [appointment.employee_first_name, appointment.employee_last_name].filter(Boolean).join(" ").trim() || "Host not assigned";
  const hostEmail = appointment.other_person_email || appointment.employee_email;
  const hostPhone = appointment.other_person_phone || appointment.employee_phone;
  const photoUrl = appointment.visitor_img ? resolveImageUrl(appointment.visitor_img) : "";
  const passId = appointment.pass_id?.trim() || "";
  const qrValue = JSON.stringify({
    version: 1,
    type: "visitmi_visitor_pass",
    organization_id: appointment.organization_id,
    pass_id: passId,
  });
  const status = getStatus(appointment);
  const visitDate = appointment.date_time ? format(parseISO(appointment.date_time), "dd MMM yyyy, hh:mm a") : "—";

  const card = (
    <div
      ref={cardRef}
      className="visitor-pass-card relative box-border flex aspect-[1.585] w-full max-w-[420px] flex-col overflow-hidden rounded-xl border border-[#d9c3ca] bg-white text-[#2a0c16] shadow-md"
      style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
    >
      <header className="flex h-9 shrink-0 items-center justify-between gap-2 px-3 text-white" style={{ background: BRAND }}>
        <div className="min-w-0">
          <p className="truncate text-[10px] font-bold leading-tight tracking-wide">{appointment.organization_name || "Visitor pass"}</p>
          <p className="mt-0.5 text-[7px] font-semibold uppercase tracking-[0.2em] text-white/75">Visitor pass</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wider text-white border border-white/30">
            {appointment.visitor_category ? appointment.visitor_category.toUpperCase() : "GUEST"}
          </span>
          <div className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[7px] font-bold uppercase tracking-wide">
            <span className="size-1.5 rounded-full" style={{ background: status.dot }} aria-hidden="true" />
            {status.label}
          </div>
        </div>
        <div className="absolute inset-x-0 top-[34px] h-[3px]" style={{ background: GOLD }} aria-hidden="true" />
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-2 divide-x divide-[#eadde1] px-3 pb-1 pt-2">
        <section className="min-w-0 pr-2" aria-label="Visitor details">
          <p className="mb-1 text-[7px] font-bold uppercase tracking-[0.16em] text-[#8b1a30]">Visitor</p>
          <div className="flex min-w-0 items-center gap-2">
            {photoUrl ? (
              <img src={photoUrl} alt={`${visitorName} visitor pass photo`} className="size-10 shrink-0 rounded-md border border-[#eadde1] object-cover" />
            ) : (
              <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-[#f7f0f2]" style={{ color: BRAND }}>
                <UserRound className="size-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <p className="line-clamp-2 break-words text-[10px] font-bold leading-tight">{visitorName}</p>
              <p className="mt-0.5 line-clamp-2 break-words text-[7px] leading-tight text-gray-600">
                {[appointment.company, appointment.visitor_position].filter(Boolean).join(" · ") || "Visitor"}
              </p>
            </div>
          </div>
          <div className="mt-1.5 space-y-1 text-[7px] leading-tight">
            <p className="flex min-w-0 items-start gap-1.5"><Mail className="mt-px size-2.5 shrink-0 text-gray-500" aria-hidden="true" /><span className="line-clamp-2 break-all">{appointment.visitor_email || "Email not provided"}</span></p>
            <p className="flex min-w-0 items-start gap-1.5"><Phone className="mt-px size-2.5 shrink-0 text-gray-500" aria-hidden="true" /><span className="break-words">{appointment.visitor_phone || "Phone not provided"}</span></p>
          </div>
        </section>

        <section className="min-w-0 pl-2" aria-label="Host and visit details">
          <p className="mb-1 text-[7px] font-bold uppercase tracking-[0.16em] text-[#8b1a30]">Meeting host</p>
          <p className="line-clamp-1 break-words text-[10px] font-bold leading-tight">{hostName}</p>
          <div className="mt-1 space-y-1 text-[7px] leading-tight">
            <p className="flex min-w-0 items-start gap-1.5"><Mail className="mt-px size-2.5 shrink-0 text-gray-500" aria-hidden="true" /><span className="line-clamp-1 break-all">{hostEmail || "Email not provided"}</span></p>
            <p className="flex min-w-0 items-start gap-1.5"><Phone className="mt-px size-2.5 shrink-0 text-gray-500" aria-hidden="true" /><span className="break-words">{hostPhone || "Phone not provided"}</span></p>
            <p className="flex min-w-0 items-start gap-1.5"><Building2 className="mt-px size-2.5 shrink-0 text-gray-500" aria-hidden="true" /><span className="line-clamp-2 break-words">{[appointment.branch_name, appointment.gate_name].filter(Boolean).join(" · ") || "Location not assigned"}</span></p>
            <p className="flex min-w-0 items-start gap-1.5"><Clock3 className="mt-px size-2.5 shrink-0 text-gray-500" aria-hidden="true" /><span className="line-clamp-1">{visitDate}</span></p>
            {appointment.is_vehicle && appointment.vehicle_no && (
              <p className="flex min-w-0 items-start gap-1.5"><Car className="mt-px size-2.5 shrink-0 text-gray-500" aria-hidden="true" /><span className="break-words">Vehicle: {appointment.vehicle_no}</span></p>
            )}
          </div>
        </section>
      </div>

      <footer className="mx-3 mb-2 flex shrink-0 items-center gap-2 border-t border-[#eadde1] pt-1.5">
        <div className="rounded-sm border border-[#eadde1] bg-white p-0.5">
          <QRCodeSVG value={qrValue} size={42} level="M" marginSize={1} title={`QR pass for ${visitorName}`} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[7px] font-semibold uppercase tracking-wide text-gray-500">Visit pass ID</p>
          <p className="break-all text-[12px] font-extrabold leading-tight tracking-wide" style={{ color: BRAND }}>{passId}</p>
          <div className="mt-0.5 flex items-center justify-between gap-2 text-[6px] leading-tight text-gray-500">
            <span>Present this pass at reception</span>
            <span className="shrink-0 font-semibold tracking-wide text-[#6f142b]">Powered by Iravya</span>
          </div>
        </div>
      </footer>
    </div>
  );

  return printRoot ? <div className="visitor-pass-print-root fixed left-[-10000px] top-0">{card}</div> : card;
}
