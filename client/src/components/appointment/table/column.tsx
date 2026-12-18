import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import VisitorBlacklistAction from "../VisitorBlacklistAction";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Clock, Copy, Eye, Printer } from "lucide-react";
import { format, parseISO } from "date-fns";
import type { AppointmentRow } from '@/types';
import type { ColumnDef, RowData } from "@tanstack/react-table";
import { ColumnFilterMenu } from "@/components/ui/column-filter-menu";
import { notify } from "@/lib/utils/toasts";
import {
  ActionsCell,
  ApproveBadge,
  ExtrasCell,
  HostCell,
  VisitorCell,
} from "./appointment-cells";

declare module "@tanstack/react-table" {
  interface TableMeta<TData extends RowData> {
    updatePage?: (newPage: number) => void;
    openAppointment?: (appointment: TData) => void;
    onRequestAction?: (
      action: "approve" | "reject" | "checkout" | "cancel",
      appointment: TData,
      trigger: HTMLButtonElement,
    ) => void;
    onPrintVisitorPass?: (appointment: TData) => void;
  }
}

function fmtTime(iso: string | null) {
  return iso ? format(parseISO(iso), "hh:mm a") : null;
}

function PassIdValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const id = value.trim();
  const displayId = id.length > 20 ? `${id.slice(0, 11)}…${id.slice(-7)}` : id;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(id);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = id;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }
      setCopied(true);
      notify.success(`Visit pass ID ${id} copied to clipboard`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify.error("Could not copy pass ID");
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="group inline-flex items-center gap-1.5 rounded-md bg-slate-100 hover:bg-slate-200 active:bg-slate-300 px-2 py-0.5 text-xs font-mono font-medium text-slate-800 transition-colors cursor-pointer border border-slate-200/80 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      title={`Click to copy visit pass ID: ${id}`}
      aria-label={`Copy visit pass ID ${id}`}
    >
      <span className="truncate max-w-36">{displayId}</span>
      {copied ? (
        <Check className="size-3 text-emerald-600 shrink-0" aria-hidden="true" />
      ) : (
        <Copy className="size-3 text-slate-400 group-hover:text-slate-700 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
}

function PassIdHeader({ column }: { column: import("@tanstack/react-table").Column<AppointmentRow> }) {
  const sorted = column.getIsSorted();
  const SortIcon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => column.toggleSorting(sorted === "asc")}
      aria-label={`Sort visit pass ID${sorted ? ` ${sorted === "asc" ? "descending" : "ascending"}` : " ascending"}`}
      title="Sort by visit pass ID"
    >
      Visit pass ID
      <SortIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
    </button>
  );
}

function renderLocationCell(appointment: AppointmentRow) {
  if (!appointment.branch_name && !appointment.gate_name) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  return (
    <div className="min-w-28 space-y-0.5">
      <p className="text-sm">{appointment.branch_name || "Branch unavailable"}</p>
      <p className="text-xs text-muted-foreground">{appointment.gate_name || "No gate assigned"}</p>
    </div>
  );
}

const CATEGORY_STYLES: Record<string, string> = {
  guest: "bg-emerald-50 text-emerald-700 border-emerald-200",
  contractor: "bg-amber-50 text-amber-700 border-amber-200",
  vendor: "bg-blue-50 text-blue-700 border-blue-200",
  technician: "bg-cyan-50 text-cyan-700 border-cyan-200",
  auditor: "bg-purple-50 text-purple-700 border-purple-200",
  consultant: "bg-teal-50 text-teal-700 border-teal-200",
  interviewee: "bg-rose-50 text-rose-700 border-rose-200",
  delivery: "bg-zinc-100 text-zinc-700 border-zinc-200",
};

export function CategoryBadge({ category }: { category?: string | null }) {
  const cat = (category || "guest").toLowerCase().trim();
  const style = CATEGORY_STYLES[cat] || "bg-indigo-50 text-indigo-700 border-indigo-200";
  const label = cat.charAt(0).toUpperCase() + cat.slice(1);
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide capitalize ${style}`}>
      {label}
    </span>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// WALK-IN COLUMNS
// ════════════════════════════════════════════════════════════════════════════
function VisitorFilterHeader({ table }: { table: import("@tanstack/react-table").Table<AppointmentRow> }) {
  const current = String(table.getState().columnFilters.find((filter) => filter.id === "is_blacklisted")?.value ?? "all");
  return <ColumnFilterMenu label="Visitor" value={current} options={[
    { value: "all", label: "All visitors" },
    { value: "true", label: "Show blacklisted" },
    { value: "false", label: "Show non blacklisted" },
  ]} onValueChange={(value) => table.setColumnFilters((previous) => [
    ...previous.filter((filter) => filter.id !== "is_blacklisted"),
    ...(value === "all" ? [] : [{ id: "is_blacklisted", value }]),
  ])} contentClassName="w-48" />;
}

export const walkInColumns: ColumnDef<AppointmentRow>[] = [
  {
    accessorKey: "visitor_first_name",
    header: ({ table }) => <VisitorFilterHeader table={table} />,
    cell: ({ row }) => <VisitorCell row={row} />,
  },
  {
    accessorKey: "visitor_category",
    header: "Category",
    cell: ({ row }) => <CategoryBadge category={row.original.visitor_category} />,
  },
  {
    accessorKey: "employee_first_name",
    header: "Host",
    cell: ({ row }) => <HostCell row={row} />,
  },
  {
    id: "location",
    accessorFn: (row) => [row.branch_name, row.gate_name].filter(Boolean).join(" "),
    header: "Branch / Gate",
    cell: ({ row }) => renderLocationCell(row.original),
  },
  {
    accessorKey: "check_in",
    header: "Check-in/Scheduled",
    cell: ({ row }) => {
      const t = row.original.check_in;
      const appt: AppointmentRow = row.original;
      return t ? (
        <div className="-space-y-0.5">
          <p className="text-sm">{format(parseISO(t), "dd MMM yyyy")}</p>
          <p className="flex items-center gap-1 text-xs text-gray-400"><Clock size={13} className="text-gray-400" />{format(parseISO(t), "hh:mm a")}</p>
        </div>
        // <div className="flex items-center gap-1.5">
        //   <Clock size={13} className="text-gray-400" />
        //   <span className="text-sm">{t}</span>
        // </div>
      ) : (
        // <span className="text-gray-300 text-sm">—</span>
        <div className="-space-y-0.5">
          <p className="text-sm">{format(parseISO(appt.date_time), "dd MMM yyyy")}</p>
          <p className="text-xs text-gray-400">{format(parseISO(appt.date_time), "hh:mm a")}</p>
        </div>
      );
    },
  },
  {
    accessorKey: "is_laptop",
    header: "Extras",
    cell: ({ row }) => <ExtrasCell row={row} />,
  },
  {
    accessorKey: "pass_id",
    header: ({ column }) => <PassIdHeader column={column} />,
    cell: ({ row }) => {
      const p = row.original.pass_id?.trim();
      return p ? (
        <PassIdValue value={p} />
      ) : (
        <span className="text-gray-300 text-xs">Not set</span>
      );
    },
  },
  {
    accessorKey: "is_approve",
    header: ({ column }) => {
      const current = String(column.getFilterValue() ?? "all");
      return <ColumnFilterMenu label="Status" value={current} options={[
        { value: "all", label: "All statuses" },
        { value: "true", label: "Approved" },
        { value: "false", label: "Not approved" },
      ]} onValueChange={(value) => column.setFilterValue(value === "all" ? undefined : value)} contentClassName="w-44" />;
    },
    cell: ({ row }) => (
      <ApproveBadge
        is_approve={row.original.is_approve}
        is_rejected={row.original.is_rejected}
        check_out={row.original.check_out}
      />
    ),
    filterFn: (row, _, value) => {
      if (!value || value === "all") return true;
      const a: AppointmentRow = row.original;
      if (value === "true") return a.is_approve === true;
      if (value === "false") return a.is_approve !== true;
      if (value === "checked_out") return !!a.check_out;
      if (value === "approved") return a.is_approve && !a.check_out;
      if (value === "pending") return !a.is_approve && !a.check_out;
      return true;
    },
  },
  {
    id: "actions",
    cell: ({ row, table }) => <ActionsCell row={row} table={table}/>,
  },
];

// ════════════════════════════════════════════════════════════════════════════
// PRE-SCHEDULE COLUMNS
// ════════════════════════════════════════════════════════════════════════════
export const preScheduleColumns: ColumnDef<AppointmentRow>[] = [
  {
    accessorKey: "visitor_first_name",
    header: ({ table }) => <VisitorFilterHeader table={table} />,
    cell: ({ row }) => <VisitorCell row={row} />,
  },
  {
    accessorKey: "visitor_category",
    header: "Category",
    cell: ({ row }) => <CategoryBadge category={row.original.visitor_category} />,
  },
  {
    accessorKey: "employee_first_name",
    header: "Host",
    cell: ({ row }) => <HostCell row={row} />,
  },
  {
    id: "location",
    accessorFn: (row) => [row.branch_name, row.gate_name].filter(Boolean).join(" "),
    header: "Branch / Gate",
    cell: ({ row }) => renderLocationCell(row.original),
  },
  {
    accessorKey: "date_time",
    header: "Scheduled",
    cell: ({ row }) => {
      const appt: AppointmentRow = row.original;
      return (
        <div className="-space-y-0.5">
          <p className="text-sm">{format(parseISO(appt.date_time), "dd MMM yyyy")}</p>
          <p className="text-xs text-gray-400">{format(parseISO(appt.date_time), "hh:mm a")}</p>
        </div>
      );
    },
  },
  {
    accessorKey: "is_laptop",
    header: "Extras",
    cell: ({ row }) => <ExtrasCell row={row} />,
  },
  {
    accessorKey: "pass_id",
    header: ({ column }) => <PassIdHeader column={column} />,
    cell: ({ row }) => {
      const p = row.original.pass_id?.trim();
      return p ? (
        <PassIdValue value={p} />
      ) : (
        <span className="text-gray-300 text-xs">Not set</span>
      );
    },
  },
  {
    accessorKey: "is_approve",
    header: ({ column }) => {
      const current = String(column.getFilterValue() ?? "all");
      return <ColumnFilterMenu label="Status" value={current} options={[
        { value: "all", label: "All statuses" },
        { value: "true", label: "Approved" },
        { value: "false", label: "Not approved" },
        { value: "checked_in", label: "Checked in" },
        { value: "checked_out", label: "Checked out" },
      ]} onValueChange={(value) => column.setFilterValue(value === "all" ? undefined : value)} contentClassName="w-44" />;
    },
    cell: ({ row }) => (
      <ApproveBadge
        is_approve={row.original.is_approve}
        is_rejected={row.original.is_rejected}
        check_out={row.original.check_out}
        check_in={row.original.check_in}
      />
    ),
    filterFn: (row, _, value) => {
      if (!value || value === "all") return true;

      const a: AppointmentRow = row.original;
      if (value === "true") return a.is_approve === true;
      if (value === "false") return a.is_approve !== true;

      if (value === "checked_out") {
        return !!a.check_out;
      }

      if (value === "checked_in") {
        return !!a.check_in && !a.check_out;
      }

      if (value === "approved") {
        return a.is_approve && !a.check_out && !a.check_in;
      }

      if (value === "rejected") {
        return a.is_rejected;
      }

      if (value === "pending") {
        return (
          !a.is_approve &&
          !a.is_rejected &&
          !a.check_out
        );
      }

      return true;
    },
  },
  {
    id: "actions",
    cell: ({ row, table }) => <ActionsCell row={row} table={table}/>,
  },
];

// ════════════════════════════════════════════════════════════════════════════
// PAST COLUMNS (read-only — no actions dropdown for mutations)
// ════════════════════════════════════════════════════════════════════════════
export const pastColumns: ColumnDef<AppointmentRow>[] = [
  {
    accessorKey: "visitor_first_name",
    header: ({ table }) => <VisitorFilterHeader table={table} />,
    cell: ({ row }) => <VisitorCell row={row} />,
  },
  {
    accessorKey: "visitor_category",
    header: "Category",
    cell: ({ row }) => <CategoryBadge category={row.original.visitor_category} />,
  },
  {
    accessorKey: "employee_first_name",
    header: "Host",
    cell: ({ row }) => <HostCell row={row} />,
  },
  {
    id: "location",
    accessorFn: (row) => [row.branch_name, row.gate_name].filter(Boolean).join(" "),
    header: "Branch / Gate",
    cell: ({ row }) => renderLocationCell(row.original),
  },
  {
    accessorKey: "date_time",
    header: "Date",
    cell: ({ row }) => (
      <div className="-space-y-0.5">
        <p className="text-sm">{format(parseISO(row.original.date_time), "dd MMM yyyy")}</p>
        <p className="text-xs text-gray-400">{format(parseISO(row.original.date_time), "hh:mm a")}</p>
      </div>
    ),
  },
  {
    accessorKey: "check_in",
    header: "Check-in / out",
    cell: ({ row }) => {
      const a: AppointmentRow = row.original;
      return (
        <div className="-space-y-0.5">
          <p className="text-xs text-gray-500">In: {fmtTime(a.check_in) ?? "—"}</p>
          <p className="text-xs text-gray-400">Out: {fmtTime(a.check_out) ?? "—"}</p>
        </div>
      );
    },
  },
  {
    accessorKey: "is_laptop",
    header: "Extras",
    cell: ({ row }) => <ExtrasCell row={row} />,
  },
  // {
  //   accessorKey: "is_preschedule",
  //   header: "Type",
  //   cell: ({ row }) => (
  //     <Badge
  //       className={
  //         row.original.is_preschedule
  //           ? "bg-violet-100 text-violet-700 border-0 text-xs"
  //           : "bg-cyan-100 text-cyan-700 border-0 text-xs"
  //       }
  //     >
  //       {row.original.is_preschedule ? "Pre-scheduled" : "Walk-in"}
  //     </Badge>
  //   ),
  //   filterFn: (row, _, value) => {
  //     if (!value || value === "all") return true;
  //     return String(row.original.is_preschedule) === value;
  //   },
  // },
  {
  accessorKey: "is_preschedule",

  header: ({ column }) => {
    const current = String(column.getFilterValue() ?? "all");
    return <ColumnFilterMenu label="Type" value={current} options={[
      { value: "all", label: "All types" },
      { value: "false", label: "Walk-in" },
      { value: "true", label: "Pre-scheduled" },
    ]} onValueChange={(value) => column.setFilterValue(value === "all" ? undefined : value)} contentClassName="w-44" />;
  },

  cell: ({ row }) => (
    <Badge
      className={
        row.original.is_preschedule
          ? "bg-violet-100 text-violet-700 border-0 text-xs"
          : "bg-cyan-100 text-cyan-700 border-0 text-xs"
      }
    >
      {row.original.is_preschedule
        ? "Pre-scheduled"
        : "Walk-in"}
    </Badge>
  ),

  filterFn: (
    row,
    _: string,
    value: string
  ) => {
    if (!value || value === "all")
      return true;

    return (
      String(
        row.original.is_preschedule
      ) === value
    );
  },
},
  {
  id: "actions",
  cell: ({ row, table }) => {
    const appointment = row.original;
    const canPrintPass = appointment.is_approve && !appointment.is_rejected && Boolean(appointment.pass_id?.trim());

    return (
      <div className="flex items-center justify-end gap-2">
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          onClick={() => table.options.meta?.openAppointment?.(appointment)}
        >
          <Eye size={12} />
          View
        </Button>
        <VisitorBlacklistAction appointment={appointment} />
        {canPrintPass && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => table.options.meta?.onPrintVisitorPass?.(appointment)}
            aria-label={`Print visitor pass for ${appointment.visitor_first_name} ${appointment.visitor_last_name}`}
            title="Print visitor pass"
          >
            <Printer size={13} aria-hidden="true" />
            Print Pass
          </Button>
        )}
      </div>
    );
  },
}
];
