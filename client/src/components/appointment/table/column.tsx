import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp, ArrowUpDown, Clock, Eye, Printer } from "lucide-react";
import { format, parseISO } from "date-fns";
import type { AppointmentRow } from '@/types';
import type { ColumnDef, RowData } from "@tanstack/react-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
      action: "approve" | "reject" | "checkout",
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
  const id = value.trim();
  const displayId = id.length > 20 ? `${id.slice(0, 11)}…${id.slice(-7)}` : id;
  return (
    <span
      className="inline-block max-w-36 truncate rounded bg-gray-100 px-2 py-0.5 text-xs"
      title={id}
      aria-label={`Visit pass ID ${id}`}
    >
      {displayId}
    </span>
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

// ════════════════════════════════════════════════════════════════════════════
// WALK-IN COLUMNS
// ════════════════════════════════════════════════════════════════════════════
export const walkInColumns: ColumnDef<AppointmentRow>[] = [
  {
    accessorKey: "visitor_first_name",
    header: "Visitor",
    cell: ({ row }) => <VisitorCell row={row} />,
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
    header: "Status",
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
    header: "Visitor",
    cell: ({ row }) => <VisitorCell row={row} />,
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
    header: "Status",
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

      if (value === "checked_out") {
        return !!a.check_out;
      }

      if (value === "approved") {
        return a.is_approve && !a.check_out;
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
    header: "Visitor",
    cell: ({ row }) => <VisitorCell row={row} />,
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
    const current =
      column.getFilterValue() || "all";

    return (
      <div className="flex items-center gap-2">
        <span>Type</span>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-6 min-w-20 text-[10px]"
            >
              {current === "all"
                ? "All"
                : current === "true"
                ? "Pre-scheduled"
                : "Walk-in"}
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent className="w-40 bg-white border shadow-md">
            <DropdownMenuRadioGroup
              value={String(current)}
              onValueChange={(v) =>
                column.setFilterValue(
                  v === "all"
                    ? undefined
                    : v
                )
              }
            >
              <DropdownMenuRadioItem
                value="all"
                className="text-xs"
              >
                All
              </DropdownMenuRadioItem>

              <DropdownMenuRadioItem
                value="false"
                className="text-xs"
              >
                Walk-in
              </DropdownMenuRadioItem>

              <DropdownMenuRadioItem
                value="true"
                className="text-xs"
              >
                Pre-scheduled
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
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
