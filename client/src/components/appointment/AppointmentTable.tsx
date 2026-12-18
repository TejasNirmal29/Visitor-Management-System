import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
import type { ColumnFiltersState } from "@tanstack/react-table";
import { Loader2 } from "lucide-react";
import { AppointmentDataTable } from "./table/data-table";
import { pastColumns, preScheduleColumns, walkInColumns } from "./table/column";
import AppointmentFilters from "./AppointmentFilters";
import {
  useApproveAppointmentMutation,
  useCheckOutMutation,
  useCancelAppointmentMutation,
  useGetAppointmentsQuery,
} from "@/lib/features/appointment/appointmentApi";
import type { AppointmentRow } from "@/types";
import VisitorPassCard, { VISITOR_PASS_PRINT_PAGE_STYLE } from "./VisitorPassCard";
import { useSelector } from "react-redux";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";
import { selectSelectedBranchId } from "@/lib/features/branch/activeBranchSlice";
import { selectUser } from "@/lib/features/auth/authSlice";
import { notify as toast } from "@/lib/utils/toasts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type AppointmentType = "walkin" | "prescheduled" | "past";
type AppointmentAction = "approve" | "reject" | "checkout" | "cancel";

interface PendingAction {
  type: AppointmentAction;
  appointment: AppointmentRow;
}

interface Props {
  type: AppointmentType;
  initialSearch?: string;
}

export default function AppointmentTable({ type, initialSearch = "" }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const [page, setPage] = useState(1);
  const [selectedDate, setSelectedDate] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [printAppointment, setPrintAppointment] = useState<AppointmentRow | null>(null);
  const passPrintRef = useRef<HTMLDivElement>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const actionTriggerRef = useRef<HTMLButtonElement | null>(null);
  const actionFallbackRef = useRef<HTMLDivElement | null>(null);
  const actionLock = useRef(false);
  const shouldFocusFallback = useRef(false);
  const handleColumnFiltersChange = useCallback((updater: Parameters<typeof setColumnFilters>[0]) => {
    setColumnFilters(updater);
    setPage(1);
  }, []);
  const user = useSelector(selectUser);
  const [approveAppointment, { isLoading: isApproving }] = useApproveAppointmentMutation();
  const [checkOutVisitor, { isLoading: isCheckingOut }] = useCheckOutMutation();
  const [cancelAppointment, { isLoading: isCancelling }] = useCancelAppointmentMutation();
  const isActionPending = isApproving || isCheckingOut || isCancelling;
  const printVisitorPass = useReactToPrint({
    contentRef: passPrintRef,
    documentTitle: `Visitor Pass ${printAppointment?.pass_id || printAppointment?.appointment_id.slice(0, 8) || ""}`,
    pageStyle: VISITOR_PASS_PRINT_PAGE_STYLE,
    onPrintError: () => toast.error("Could not open the print dialog. Please try again."),
  });
  const handlePrintVisitorPass = useCallback((appointment: AppointmentRow) => {
    if (!appointment.is_approve || appointment.is_rejected || !appointment.pass_id?.trim()) return;
    flushSync(() => setPrintAppointment(appointment));
    printVisitorPass();
  }, [printVisitorPass]);
  const visitorName = pendingAction
    ? `${pendingAction.appointment.visitor_first_name} ${pendingAction.appointment.visitor_last_name}`.trim()
    : "";

  const requestAction = useCallback((
    type: AppointmentAction,
    appointment: AppointmentRow,
    trigger: HTMLButtonElement,
  ) => {
    actionTriggerRef.current = trigger;
    shouldFocusFallback.current = false;
    setPendingAction({ type, appointment });
  }, []);

  const handleConfirmAction = async () => {
    if (!pendingAction || isActionPending || actionLock.current) return;
    actionLock.current = true;

    try {
      if (pendingAction.type === "checkout") {
        await checkOutVisitor(pendingAction.appointment.appointment_id).unwrap();
        toast.success(`${visitorName} has been checked out.`);
      } else if (pendingAction.type === "cancel") {
        await cancelAppointment({
          appointment_id: pendingAction.appointment.appointment_id,
        }).unwrap();
        toast.success(`Appointment with ${visitorName} has been cancelled.`);
      } else {
        await approveAppointment({
          appointment_id: pendingAction.appointment.appointment_id,
          is_approve: pendingAction.type === "approve",
          user: user ? {
            id: user.id,
            first_name: user.first_name,
            last_name: user.last_name,
            email: user.email,
            phone: user.phone,
            organization_id: user.organization_id ?? null,
          } : null,
        }).unwrap();
        toast.success(pendingAction.type === "approve" ? "Appointment approved." : "Appointment rejected.");
      }
      shouldFocusFallback.current = true;
    } catch {
      shouldFocusFallback.current = false;
      toast.error(
        pendingAction.type === "checkout"
          ? "Could not check out this visitor. Refresh the list and try again."
          : pendingAction.type === "cancel"
            ? "Could not cancel this appointment. Refresh the list and try again."
            : `Could not ${pendingAction.type} this appointment. Refresh the list and try again.`,
      );
    } finally {
      actionLock.current = false;
      setPendingAction(null);
    }
  };

  const handleDialogCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    const trigger = actionTriggerRef.current;
    if (!shouldFocusFallback.current && trigger?.isConnected && !trigger.disabled) {
      trigger.focus();
    } else {
      actionFallbackRef.current?.focus();
    }
    actionTriggerRef.current = null;
    shouldFocusFallback.current = false;
  };

  // ─────────────────────────────────────
  // Debounce Search
  // ─────────────────────────────────────

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // ─────────────────────────────────────
  // Extract Filters
  // ─────────────────────────────────────

  const filters = useMemo(() => {
    const getFilterValue = (id: string) =>
      columnFilters.find((f) => f.id === id)?.value;

    return {
      is_approve: getFilterValue("is_approve"),
      is_blacklisted: getFilterValue("is_blacklisted"),

      is_preschedule:
        type === "past"
          ? getFilterValue("is_preschedule")
          : undefined,

      date:
        type === "past"
          ? getFilterValue("date")
          : undefined,
    };
  }, [columnFilters, type]);

  // ─────────────────────────────────────
  // Query
  // ─────────────────────────────────────

  const selectedBranchId = useSelector(selectSelectedBranchId);

  useEffect(() => {
    setPage(1);
  }, [selectedBranchId]);

  const { data, isLoading, isFetching, isError, refetch } = useGetAppointmentsQuery({
    type, page, limit: 10,
    search: debouncedSearch,
    is_approve: filters.is_approve as
      | boolean
      | undefined,
    is_blacklisted: filters.is_blacklisted === "true" ? true : filters.is_blacklisted === "false" ? false : undefined,
    is_preschedule: filters.is_preschedule as
      | boolean
      | undefined,
    // The API's walk-in filter already scopes records to today in the
    // organization's timezone. Send an explicit date only when the user chose one.
    date: selectedDate || undefined,
    branch_id: selectedBranchId || undefined,
  });
  const { data: branchResponse } = useGetOrganizationBranchesQuery();

  const appointments = useMemo(() => {
    const branches = branchResponse?.data?.branches ?? [];
    const branchesById = new Map(branches.map((branch) => [branch.id, branch] as const));
    return (data?.data || []).map((appointment) => {
      const branch = appointment.branch_id ? branchesById.get(appointment.branch_id) : undefined;
      const gate = branch?.gates.find((candidate) => candidate.id === appointment.gate_id);
      return {
        ...appointment,
        branch_name: appointment.branch_name || branch?.name || null,
        gate_name: appointment.gate_name || gate?.name || null,
      };
    });
  }, [branchResponse, data]);
  const totalPages = useMemo(() => data?.pagination?.totalPages || 1, [data])
  const currentPage = useMemo(() => data?.pagination?.page || 1, [data])

  // ─────────────────────────────────────
  // Clear Search
  // ─────────────────────────────────────

  const handleClear = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedDate("");
    setPage(1);
  };

  // ─────────────────────────────────────
  // Columns
  // ─────────────────────────────────────

  const columns = {
    walkin: walkInColumns,
    prescheduled: preScheduleColumns,
    past: pastColumns,
  }[type];

  const handlePrevious = () => setPage(prev => Math.max(prev - 1, 1))
  const handleNext = () => setPage(prev => prev < totalPages ? prev + 1 : prev)


  const meta = useMemo(() => ({
    openAppointment: (appointment: AppointmentRow) => {
      const basePath = location.pathname.replace(/\/$/, "");
      navigate(`${basePath}/${appointment.appointment_id}`);
    },
    onPrintVisitorPass: handlePrintVisitorPass,
    onRequestAction: requestAction,
  }), [handlePrintVisitorPass, location.pathname, navigate, requestAction]);

  return (
    <>
      {printAppointment && <VisitorPassCard appointment={printAppointment} cardRef={passPrintRef} printRoot />}
      <Dialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open && !isActionPending && !actionLock.current) setPendingAction(null);
        }}
      >
        <DialogContent onCloseAutoFocus={handleDialogCloseAutoFocus}>
          <DialogHeader>
            <DialogTitle>
              {pendingAction?.type === "approve" ? "Approve this appointment?" :
                pendingAction?.type === "reject" ? "Reject this appointment?" :
                  pendingAction?.type === "cancel" ? "Cancel this scheduled appointment?" :
                    "Check out this visitor?"}
            </DialogTitle>
            <DialogDescription>
              {pendingAction?.type === "approve" ? `This will approve ${visitorName}’s visit request.` :
                pendingAction?.type === "reject" ? `This will reject ${visitorName}’s visit request.` :
                  pendingAction?.type === "cancel" ? `This will cancel ${visitorName}’s upcoming visit. An official cancellation notification will be emailed to the visitor.` :
                    `Confirm that ${visitorName} has left the premises.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingAction(null)} disabled={isActionPending}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={pendingAction?.type === "reject" || pendingAction?.type === "cancel" ? "destructive" : "default"}
              onClick={() => void handleConfirmAction()}
              disabled={isActionPending}
            >
              {isActionPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {pendingAction?.type === "approve" ? "Approve appointment" :
                pendingAction?.type === "reject" ? "Reject appointment" :
                  pendingAction?.type === "cancel" ? "Confirm Cancellation" :
                    "Check out visitor"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AppointmentFilters
      type={type}
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        selectedDate={selectedDate}
        setSelectedDate={setSelectedDate}
        handleClear={handleClear}
      />

      <div
        ref={actionFallbackRef}
        tabIndex={-1}
        role="region"
        aria-label="Appointment results"
        className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <AppointmentDataTable
          data={appointments}
          columns={columns}
          page={currentPage}
          meta={meta}
          setPage={setPage}
          totalPages={totalPages}
          isFetching={isFetching || isLoading}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
          columnFilters={columnFilters}
          setColumnFilters={handleColumnFiltersChange}
          onPrevious={handlePrevious}
          onNext={handleNext}
        />
      </div>
    </>
  );
}
