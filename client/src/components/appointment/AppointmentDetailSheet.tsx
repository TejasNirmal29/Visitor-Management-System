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
  ExternalLink,
  Tag,
  FileText,
  type LucideIcon,
} from "lucide-react";

import { format, parseISO } from "date-fns";
import type { AppointmentRow } from "@/types";
import { resolveImageUrl } from "@/lib/utils/helperFunctions";
import SetPassIdDialog from "./SetPassIdDialog";
import VisitorPassCard, { VISITOR_PASS_PRINT_PAGE_STYLE } from "./VisitorPassCard";
import { CategoryBadge } from "./table/column";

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
    pageStyle: VISITOR_PASS_PRINT_PAGE_STYLE,
  });

  const hasPassId = typeof appointment.pass_id === "string" && appointment.pass_id.trim().length > 0;
  const isRejected = appointment.is_rejected === true;
  const canAssignPassId = appointment.is_approve && !isRejected && !appointment.check_out && !hasPassId;
  const canPrintVisitorPass = appointment.is_approve && !isRejected && hasPassId;

  return (
    <>
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent className="sheet-print w-full sm:max-w-2xl p-0 bg-white overflow-y-auto">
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
                  {appointment.is_laptop ? "Yes" : appointment.has_no_laptop ? "None (Waived)" : "No"}
                </p>
              </div>

              <div className="rounded-xl border bg-gray-50 p-3">
                <p className="text-xs text-gray-400 mb-1">Vehicle</p>

                <p className="text-xs font-semibold">
                  {appointment.is_vehicle ? "Yes" : appointment.has_no_vehicle ? "None (Waived)" : "No"}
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
                  icon={Tag}
                  label="Visitor Category"
                  value={<CategoryBadge category={appointment.visitor_category} />}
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
              <VisitorPassCard appointment={appointment} cardRef={visitorPassCardRef} />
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
                <DetailRow icon={Building2} label="Branch" value={appointment.branch_name} />
                <DetailRow icon={Building2} label="Gate" value={appointment.gate_name} />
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

            {/* ASSETS & IDENTITY DOCUMENT */}
            {Boolean(
              (appointment.id_document_type && appointment.id_document_type !== "none") ||
              appointment.is_laptop ||
              appointment.laptop_serial_no ||
              appointment.laptop_make ||
              appointment.has_no_laptop ||
              appointment.is_vehicle ||
              appointment.vehicle_no ||
              appointment.has_no_vehicle
            ) && (
              <section className="print-section mb-6">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                  Assets & Identity Document
                </h3>

                <div className="rounded-2xl border bg-white px-4 print-card">
                  {appointment.id_document_type && appointment.id_document_type !== "none" && (
                    <>
                      <DetailRow
                        icon={IdCard}
                        label="Government ID Proof"
                        value={
                          appointment.id_document_type === "aadhaar"
                            ? "Aadhaar Card"
                            : appointment.id_document_type === "pan"
                              ? "PAN Card"
                              : appointment.id_document_type === "driving_license"
                                ? "Driving License"
                                : appointment.id_document_type === "passport"
                                  ? "Passport"
                                  : appointment.id_document_type === "other"
                                    ? (appointment.id_document_name || "Other ID")
                                    : appointment.id_document_name || appointment.id_document_type
                        }
                      />
                      {appointment.id_document_number && (
                        <DetailRow
                          icon={IdCard}
                          label="Document Number"
                          value={appointment.id_document_number}
                        />
                      )}
                      {appointment.id_document_url && (
                        <div className="flex items-center justify-between py-2 border-t border-gray-100 text-sm">
                          <span className="text-gray-500 font-medium">Document File</span>
                          <a
                            href={resolveImageUrl(appointment.id_document_url)}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 font-medium text-maroon hover:underline"
                          >
                            <span>View Document</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      )}
                    </>
                  )}

                  {Boolean(appointment.is_laptop || appointment.laptop_serial_no || appointment.laptop_make) ? (
                    <>
                      {appointment.laptop_make && (
                        <DetailRow
                          icon={Laptop}
                          label="Laptop Make"
                          value={appointment.laptop_make}
                        />
                      )}

                      {appointment.laptop_model && (
                        <DetailRow
                          icon={Laptop}
                          label="Laptop Model"
                          value={appointment.laptop_model}
                        />
                      )}

                      <DetailRow
                        icon={Laptop}
                        label="Laptop Serial Number"
                        value={appointment.laptop_serial_no || "—"}
                      />
                    </>
                  ) : (
                    appointment.has_no_laptop && (
                      <DetailRow
                        icon={Laptop}
                        label="Laptop Declaration"
                        value="None carried (Affirmative declaration confirmed)"
                      />
                    )
                  )}

                  {Boolean(appointment.is_vehicle || appointment.vehicle_no) ? (
                    <DetailRow
                      icon={Car}
                      label="Vehicle Number"
                      value={appointment.vehicle_no || "—"}
                    />
                  ) : (
                    appointment.has_no_vehicle && (
                      <DetailRow
                        icon={Car}
                        label="Vehicle Declaration"
                        value="Arrived without vehicle"
                      />
                    )
                  )}
                </div>
              </section>
            )}

            {/* COMPLIANCE & SAFETY DECLARATIONS */}
            {Boolean(
              appointment.disclaimer_accepted ||
              (appointment.compliance_documents && appointment.compliance_documents.length > 0)
            ) && (
              <section className="print-section mb-6">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                  Compliance & Safety Declarations
                </h3>
                <div className="rounded-2xl border bg-white p-4 space-y-3 print-card">
                  {appointment.disclaimer_accepted && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950 font-medium">
                      <CheckCircle2 className="size-4 text-emerald-700 shrink-0" />
                      <span>
                        Safety policy acknowledged & accepted
                        {appointment.disclaimer_accepted_at
                          ? ` on ${format(parseISO(appointment.disclaimer_accepted_at), "dd MMM yyyy, hh:mm a")}`
                          : ""}
                      </span>
                    </div>
                  )}
                  {appointment.compliance_documents && appointment.compliance_documents.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                        Uploaded Compliance Documents
                      </p>
                      <div className="divide-y rounded-lg border">
                        {appointment.compliance_documents.map((doc, idx) => (
                          <div key={doc.id || doc.document_id || idx} className="flex items-center justify-between p-3 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="size-4 text-maroon shrink-0" />
                              <div className="min-w-0">
                                <p className="font-semibold text-gray-800 truncate">{doc.name || "Compliance Document"}</p>
                                {doc.uploaded_at && (
                                  <p className="text-[10px] text-gray-500">Uploaded {format(parseISO(doc.uploaded_at), "dd MMM yyyy")}</p>
                                )}
                              </div>
                            </div>
                            {doc.file_url ? (
                              <a
                                href={resolveImageUrl(doc.file_url)}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-1 font-semibold text-maroon hover:underline ml-2 shrink-0"
                              >
                                <span>View Document</span>
                                <ExternalLink className="size-3.5" />
                              </a>
                            ) : (
                              <span className="text-gray-400 shrink-0">No file</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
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
