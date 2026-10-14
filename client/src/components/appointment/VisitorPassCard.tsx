import { Car, Laptop, UserRound } from "lucide-react";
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
    .visitor-pass-print-root { position: static !important; inset: auto !important; width: 54mm !important; height: 85.6mm !important; max-width: none !important; aspect-ratio: auto !important; }
    .visitor-pass-card { box-sizing: border-box !important; display: flex !important; flex-direction: column !important; width: 54mm !important; height: 85.6mm !important; max-width: none !important; aspect-ratio: auto !important; border-radius: 3mm !important; box-shadow: none !important; }
  }
`;

interface Props {
  appointment: AppointmentRow;
  cardRef?: Ref<HTMLDivElement>;
  printRoot?: boolean;
}

const BRAND = "#6f142b";
const BRAND_DARK = "#4a0d1d";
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
  const hostName =
    appointment.other_person_name ||
    [appointment.employee_first_name, appointment.employee_last_name].filter(Boolean).join(" ") ||
    "—";
  const photoUrl = appointment.visitor_img ? resolveImageUrl(appointment.visitor_img) : "";
  const passId = appointment.pass_id?.trim() || "";
  const qrValue = JSON.stringify({
    version: 1,
    type: "visitmi_visitor_pass",
    organization_id: appointment.organization_id,
    pass_id: passId,
  });
  const status = getStatus(appointment);
  const visitDate = appointment.date_time ? format(parseISO(appointment.date_time), "dd MMM yyyy") : "—";

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "Host", value: hostName },
    { label: "Date", value: visitDate },
    { label: "Mobile", value: appointment.visitor_phone || "—" },
    { label: "Email", value: appointment.visitor_email || "—" },
  ];
  if (appointment.is_vehicle && appointment.vehicle_no) {
    rows.push({
      label: "Vehicle",
      value: (
        <>
          <Car className="mr-0.5 inline size-2.5" aria-hidden="true" />
          {appointment.vehicle_no}
        </>
      ),
    });
  }
  if (appointment.is_laptop) {
    rows.push({
      label: "Asset",
      value: (
        <>
          <Laptop className="mr-0.5 inline size-2.5" aria-hidden="true" />
          Laptop registered
        </>
      ),
    });
  }

  const card = (
    <div
      ref={cardRef}
      className="visitor-pass-card relative box-border flex w-full max-w-[250px] aspect-[0.631] flex-col overflow-hidden rounded-xl border border-[#d9c3ca] bg-white text-[#2a0c16] shadow-md"
      style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
    >
      {/* Header: lanyard slot + organisation */}
      <div className="relative flex h-9 shrink-0 flex-col items-center justify-center px-3 pb-1 text-center text-white" style={{ background: BRAND }}>
        <div className="mb-1 h-1 w-9 rounded-full" style={{ background: BRAND_DARK }} aria-hidden="true" />
        <p className="line-clamp-1 w-full text-[9px] font-bold leading-tight tracking-wide">
          {appointment.organization_name || "VisitMI"}
        </p>
        <div className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: GOLD }} aria-hidden="true" />
      </div>

      {/* Photo overlapping header */}
      <div className="-mt-4 flex shrink-0 justify-center">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={`${visitorName} visitor pass photo`}
            className="h-16 w-[52px] rounded-md border-2 border-white bg-white object-cover shadow"
            style={{ outline: `1px solid ${BRAND}` }}
          />
        ) : (
          <div
            className="flex h-16 w-[52px] items-center justify-center rounded-md border-2 border-white bg-[#f7f0f2] shadow"
            style={{ outline: `1px solid ${BRAND}`, color: BRAND }}
          >
            <UserRound className="size-8" aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Identity */}
      <div className="shrink-0 px-3 pt-1 text-center">
        <p className="line-clamp-2 text-[12px] font-bold leading-[14px]">{visitorName}</p>
        <p className="mt-0.5 line-clamp-1 text-[8px] leading-[10px] text-gray-600">
          {appointment.company || "Visitor"}
          {appointment.visitor_position ? `, ${appointment.visitor_position}` : ""}
        </p>
      </div>

      {/* Role band */}
      <div
        className="mx-3 mt-1 shrink-0 rounded-sm py-0.5 text-center text-[8px] font-bold uppercase leading-3 tracking-[0.22em] text-white"
        style={{ background: BRAND_DARK }}
      >
        Visitor
      </div>

      {/* Details */}
      <dl className="mx-3 mt-1 grid min-h-0 flex-1 grid-cols-[34px_minmax(0,1fr)] content-start gap-x-1 gap-y-0.5 overflow-hidden border-t border-[#eadde1] pt-1 text-[7px] leading-[9px]">
        {rows.map((r) => (
          <div key={r.label} className="contents">
            <dt className="font-semibold uppercase tracking-tight text-gray-500">{r.label}</dt>
            <dd className="m-0 line-clamp-2 break-all font-medium">{r.value}</dd>
          </div>
        ))}
      </dl>

      {/* QR + pass ID */}
      <div className="mx-3 mb-1.5 mt-1 flex shrink-0 items-center gap-2 border-t border-[#eadde1] pt-1.5">
        <div className="rounded-sm border border-[#eadde1] bg-white p-0.5">
          <QRCodeSVG value={qrValue} size={58} level="M" marginSize={1} title={`QR pass for ${visitorName}`} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[7px] font-semibold uppercase tracking-wide text-gray-500">Visit pass ID</p>
          <p className="break-all text-[14px] font-extrabold leading-[15px] tracking-wide" style={{ color: BRAND }}>
            {passId}
          </p>
          <p className="mt-0.5 text-[6px] leading-tight text-gray-500">Present at reception</p>
        </div>
      </div>

      {/* Status footer */}
      <div
        className="flex h-5 shrink-0 items-center justify-center gap-1.5 text-[7px] font-semibold uppercase tracking-wide text-white"
        style={{ background: BRAND }}
      >
        <span className="inline-block size-1.5 rounded-full" style={{ background: status.dot }} aria-hidden="true" />
        {status.label}
      </div>
    </div>
  );

  return printRoot ? <div className="visitor-pass-print-root fixed left-[-10000px] top-0">{card}</div> : card;
}
