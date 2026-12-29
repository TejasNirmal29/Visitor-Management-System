import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getSocket } from "@/lib/utils/socket";
import { useLocation, useParams } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
import { Building2, CalendarDays, Car, CheckCircle2, Clock3, ExternalLink, FileText, IdCard, Laptop, LoaderCircle, Mail, Phone, Printer, RefreshCw, UserRound, type LucideIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import AdminSubHeader from "@/components/AdminSubHeader";
import SetPassIdDialog from "@/components/appointment/SetPassIdDialog";
import VisitorBlacklistAction from "@/components/appointment/VisitorBlacklistAction";
import VisitorPassCard, { VISITOR_PASS_PRINT_PAGE_STYLE } from "@/components/appointment/VisitorPassCard";
import { CategoryBadge } from "@/components/appointment/table/column";
import { appointmentApi, useGetAppointmentByIdQuery, useSetEntryDecisionMutation } from "@/lib/features/appointment/appointmentApi";
import { selectUser } from "@/lib/features/auth/authSlice";
import { resolveImageUrl } from "@/lib/utils/helperFunctions";
import { notify } from "@/lib/utils/toasts";

function InfoCard({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border bg-card p-5 shadow-sm ${className}`}>
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Info({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value?: string | null }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="break-words text-sm font-medium">{value?.trim() || "—"}</p>
      </div>
    </div>
  );
}

export default function AppointmentDetailsPage() {
  const { appointmentId = "" } = useParams();
  const location = useLocation();
  const listPath = location.pathname.replace(/\/[^/]+\/?$/, "");
  const { data, isLoading, isError, refetch } = useGetAppointmentByIdQuery(appointmentId, { skip: !appointmentId });
  const dispatch = useDispatch();
  useEffect(() => {
    const socket = getSocket();
    const refresh = () => { dispatch(appointmentApi.util.invalidateTags(["Appointments"])); };
    socket.on("appointment_updated", refresh);
    socket.on("appointment_created", refresh);
    return () => { socket.off("appointment_updated", refresh); socket.off("appointment_created", refresh); };
  }, [dispatch]);
  const [isPassDialogOpen, setIsPassDialogOpen] = useState(false);
  const passCardRef = useRef<HTMLDivElement>(null);
  const user = useSelector(selectUser);
  const isAdmin = user?.role === "admin";
  const [setEntryDecision, { isLoading: updatingEntryDecision }] = useSetEntryDecisionMutation();
  const appointment = data?.data;
  const visitorName = [appointment?.visitor_first_name, appointment?.visitor_last_name].filter(Boolean).join(" ") || "Visitor";
  const hostName = appointment?.other_person_name || [appointment?.employee_first_name, appointment?.employee_last_name].filter(Boolean).join(" ") || "—";
  const passId = appointment?.pass_id?.trim() || "";
  const blockedByBlacklist = Boolean(appointment?.is_blacklisted && appointment?.entry_decision !== "allowed");
  const canPrintPass = Boolean(appointment?.is_approve && !appointment.is_rejected && passId && !blockedByBlacklist);
  const canAssignPass = Boolean(appointment?.is_approve && !appointment.is_rejected && !appointment.check_out && !passId && !blockedByBlacklist);
  const photoUrl = appointment?.visitor_img ? resolveImageUrl(appointment.visitor_img) : "";
  const hasRegisteredItems = Boolean(
    (appointment?.id_document_type && appointment.id_document_type !== "none") ||
    appointment?.is_laptop ||
    appointment?.laptop_serial_no ||
    appointment?.laptop_make ||
    appointment?.has_no_laptop ||
    appointment?.is_vehicle ||
    appointment?.vehicle_no ||
    appointment?.has_no_vehicle
  );

  const printPass = useReactToPrint({
    contentRef: passCardRef,
    documentTitle: `Visitor Pass ${passId || appointmentId.slice(0, 8)}`,
    pageStyle: VISITOR_PASS_PRINT_PAGE_STYLE,
  });

  if (isLoading) {
    return <>
      <AdminSubHeader showBack to={listPath} heading="Appointment Details" subh="Loading appointment information" />
      <main className="mx-auto flex min-h-64 max-w-7xl items-center justify-center gap-2 p-4 text-muted-foreground sm:p-6" role="status"><LoaderCircle className="size-5 animate-spin" />Loading appointment…</main>
    </>;
  }

  if (isError || !appointment) {
    return (
      <>
        <AdminSubHeader showBack to={listPath} heading="Appointment Details" subh="Visitor and appointment information" />
        <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
        <section className="rounded-xl border p-8 text-center" role="alert">
          <h1 className="text-lg font-semibold">Appointment details unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">The appointment may have been removed, or you may not have access to it.</p>
          <Button className="mt-4" variant="outline" onClick={() => void refetch()}><RefreshCw className="size-4" />Try again</Button>
        </section>
        </main>
      </>
    );
  }

  const status = appointment.check_out ? "Checked out" : appointment.is_rejected ? "Rejected" : appointment.is_approve ? "Approved" : "Pending";
  const statusClass = appointment.check_out ? "bg-gray-100 text-gray-700" : appointment.is_rejected ? "bg-red-100 text-red-800" : appointment.is_approve ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900";

  const entryDecision = appointment.entry_decision || "pending";
  const handleEntryDecision = async (decision: "pending" | "allowed" | "denied") => {
    try {
      await setEntryDecision({ appointmentId: appointment.appointment_id, entry_decision: decision }).unwrap();
      notify.success(`Entry decision set to ${decision}`);
    } catch {
      notify.error("Could not update entry decision");
    }
  };

  return (
    <>
      <AdminSubHeader
        showBack
        to={listPath}
        heading="Appointment Details"
        subh={`${visitorName} · ${appointment.is_preschedule ? "Pre-scheduled visit" : "Walk-in visit"}`}
      />
      <main className="mx-auto max-w-7xl space-y-5 p-4 pb-10 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={statusClass}>{status}</Badge>
          {entryDecision !== "pending" && (
            <Badge className={entryDecision === "allowed" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
              Entry: {entryDecision === "allowed" ? "Allowed" : "Denied"}
            </Badge>
          )}
        </div>
        <VisitorBlacklistAction appointment={appointment} />
      </div>
      {appointment.is_blacklisted && (
        <section role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 p-5 text-red-950">
          <h2 className="text-lg font-bold">{appointment.check_out ? "Currently blacklisted visitor" : "Blacklisted visitor — do not allow entry"}</h2>
          <p className="mt-1 text-sm">{appointment.blacklist_reason}</p>
          <p className="mt-2 text-xs">Current blacklist status. This does not change the historical check-in record.</p>
          {isAdmin && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-red-200 pt-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-red-900">Entry decision: {entryDecision}</span>
              <Button size="sm" variant={entryDecision === "allowed" ? "default" : "outline"} disabled={updatingEntryDecision || entryDecision === "allowed"} onClick={() => void handleEntryDecision("allowed")}>Allow entry</Button>
              <Button size="sm" variant={entryDecision === "denied" ? "destructive" : "outline"} disabled={updatingEntryDecision || entryDecision === "denied"} onClick={() => void handleEntryDecision("denied")}>Deny entry</Button>
              {entryDecision !== "pending" && (
                <Button size="sm" variant="ghost" disabled={updatingEntryDecision} onClick={() => void handleEntryDecision("pending")}>Reset pending</Button>
              )}
            </div>
          )}
        </section>
      )}
      {appointment.blacklisted_at_check_in && !appointment.is_blacklisted && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">This visitor was blacklisted when this check-in occurred and has since been removed from the blacklist.</p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="order-2 space-y-5 lg:order-1">
          <InfoCard title="Visitor">
            <div className="flex items-center gap-4">
              {photoUrl ? <img src={photoUrl} alt={`${visitorName} visitor photo`} className="size-16 rounded-lg border object-cover" /> : <div className="flex size-16 items-center justify-center rounded-lg bg-muted"><UserRound className="size-7 text-muted-foreground" /></div>}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-words text-lg font-semibold">{visitorName}</p>
                  <CategoryBadge category={appointment.visitor_category} />
                </div>
                <p className="text-sm text-muted-foreground">{appointment.company || "Visitor"}</p>
              </div>
            </div>
            <Info icon={Mail} label="Email" value={appointment.visitor_email} />
            <Info icon={Phone} label="Phone" value={appointment.visitor_phone} />
            <Info icon={UserRound} label="Position" value={appointment.visitor_position} />
          </InfoCard>

          <InfoCard title="Host">
            <Info icon={UserRound} label={appointment.other_person_name ? "Person to meet" : "Employee"} value={hostName} />
            <Info icon={Mail} label="Email" value={appointment.other_person_email || appointment.employee_email} />
            <Info icon={Phone} label="Phone" value={appointment.other_person_phone || appointment.employee_phone} />
            {appointment.other_department && <Info icon={UserRound} label="Department" value={appointment.other_department} />}
          </InfoCard>

          <div className={hasRegisteredItems ? "grid gap-5 md:grid-cols-2" : "space-y-5"}>
            <InfoCard title="Visit" className={hasRegisteredItems ? "h-full" : ""}>
              <Info icon={Building2} label="Branch" value={appointment.branch_name} />
              <Info icon={Building2} label="Gate" value={appointment.gate_name} />
              <Info icon={CalendarDays} label="Scheduled" value={appointment.date_time ? format(parseISO(appointment.date_time), "dd MMM yyyy") : null} />
              <Info icon={Clock3} label="Time" value={appointment.date_time ? format(parseISO(appointment.date_time), "hh:mm a") : null} />
              <Info icon={Clock3} label="Checked in" value={appointment.check_in ? format(parseISO(appointment.check_in), "dd MMM yyyy, hh:mm a") : "Not checked in"} />
              <Info icon={Clock3} label="Checked out" value={appointment.check_out ? format(parseISO(appointment.check_out), "dd MMM yyyy, hh:mm a") : "Not checked out"} />
            </InfoCard>

            {hasRegisteredItems && (
              <InfoCard title="Registered items & ID Proof" className="h-full">
                {appointment.id_document_type && appointment.id_document_type !== "none" && (
                  <>
                    <Info
                      icon={IdCard}
                      label="Government ID"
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
                      <Info icon={IdCard} label="Document Number" value={appointment.id_document_number} />
                    )}
                    {appointment.id_document_url && (
                      <div className="flex items-center justify-between border-t pt-2 text-sm">
                        <span className="text-xs text-muted-foreground">Document File</span>
                        <a
                          href={resolveImageUrl(appointment.id_document_url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          <span>View Document</span>
                          <ExternalLink className="size-3" />
                        </a>
                      </div>
                    )}
                  </>
                )}
                {Boolean(appointment.is_laptop || appointment.laptop_serial_no || appointment.laptop_make) ? (
                  <>
                    <Info
                      icon={Laptop}
                      label="Laptop"
                      value={[appointment.laptop_make, appointment.laptop_model].filter(Boolean).join(" ") || "Laptop registered"}
                    />
                    {appointment.laptop_serial_no && (
                      <Info icon={Laptop} label="Serial number" value={appointment.laptop_serial_no} />
                    )}
                  </>
                ) : (
                  appointment.has_no_laptop && (
                    <Info icon={Laptop} label="Laptop" value="None carried (Affirmative declaration confirmed)" />
                  )
                )}
                {Boolean(appointment.is_vehicle || appointment.vehicle_no) ? (
                  <Info icon={Car} label="Vehicle number" value={appointment.vehicle_no || "Vehicle registered"} />
                ) : (
                  appointment.has_no_vehicle && (
                    <Info icon={Car} label="Vehicle" value="Arrived without vehicle" />
                  )
                )}
              </InfoCard>
            )}
          </div>

          {Boolean(appointment.disclaimer_accepted || (appointment.compliance_documents && appointment.compliance_documents.length > 0)) && (
            <InfoCard title="Compliance & Safety Declarations">
              {appointment.disclaimer_accepted && (
                <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-950">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-semibold text-emerald-900">Safety & Conduct Policy Acknowledged</p>
                    <p className="text-[11px] text-emerald-700">
                      {appointment.disclaimer_accepted_at
                        ? `Accepted on ${format(parseISO(appointment.disclaimer_accepted_at), "dd MMM yyyy, hh:mm a")}`
                        : "Confirmed during check-in"}
                    </p>
                  </div>
                </div>
              )}
              {appointment.compliance_documents && appointment.compliance_documents.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Uploaded Compliance Documents</p>
                  <div className="divide-y rounded-lg border bg-white">
                    {appointment.compliance_documents.map((doc, idx) => (
                      <div key={doc.id || doc.document_id || idx} className="flex items-center justify-between p-3 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="size-4 text-primary shrink-0" />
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
                            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline ml-2 shrink-0"
                          >
                            <span>View Document</span>
                            <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          <span className="text-gray-400 shrink-0">No file</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </InfoCard>
          )}
        </div>

        <div className="order-1 space-y-4 lg:order-2">
          <InfoCard title="Visitor pass">
            {appointment.is_rejected ? (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">This appointment was rejected. No visitor pass can be issued.</p>
            ) : !appointment.is_approve ? (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Approve the appointment before issuing a visitor pass.</p>
            ) : !passId ? (
              <div className="space-y-3"><p className="text-sm text-muted-foreground">No visit pass ID has been assigned to this appointment yet.</p>{canAssignPass && <Button onClick={() => setIsPassDialogOpen(true)}>Assign pass ID</Button>}</div>
            ) : (
              <>
                <VisitorPassCard appointment={appointment} cardRef={passCardRef} />
                <p className="break-all rounded-md bg-muted px-3 py-2 text-sm"><span className="font-semibold">Visit pass ID: </span>{passId}</p>
                {blockedByBlacklist ? (
                  <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900">Pass printing is blocked while this visitor is blacklisted unless an organization admin explicitly allows entry.</p>
                ) : (
                  canPrintPass && <Button variant="outline" onClick={printPass}><Printer className="size-4" />Print visitor pass</Button>
                )}
              </>
            )}
          </InfoCard>
        </div>
      </div>

      <SetPassIdDialog open={isPassDialogOpen} onOpenChange={setIsPassDialogOpen} appointment={appointment} />
      </main>
    </>
  );
}
