import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
// import {
//     DropdownMenu,
//     DropdownMenuContent,
//     DropdownMenuItem,
//     DropdownMenuTrigger,
// } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Eye } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useState } from "react";
import { ColumnFilterMenu } from "@/components/ui/column-filter-menu";

export interface AuditRecord {
  id: string;
  created_at: string;
  ip_address: string;
  audit_record: Record<string, any>;
  action: string;
}

// Action badge config
const ACTION_STYLES: Record<
  string,
  {
    className: string;
    label?: string;
  }
> = {
  signin: {
    className: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  },

  signin_failed: {
    className: "bg-red-100 text-red-800 border border-red-200",
  },

  logout: {
    className: "bg-slate-100 text-slate-700 border border-slate-200",
  },

  checkin: {
    className: "bg-sky-100 text-sky-800 border border-sky-200",
  },

  checkin_approval: {
    className: "bg-green-100 text-green-800 border border-green-200",
  },

  checkin_reject: {
    className: "bg-rose-100 text-rose-800 border border-rose-200",
  },

  checkout: {
    className: "bg-orange-100 text-orange-800 border border-orange-200",
  },

  preschedule: {
    className: "bg-violet-100 text-violet-800 border border-violet-200",
  },

  add_employee: {
    className: "bg-cyan-100 text-cyan-800 border border-cyan-200",
  },

  update_employee: {
    className: "bg-amber-100 text-amber-800 border border-amber-200",
  },

  delete_employee: {
    className: "bg-red-100 text-red-800 border border-red-200",
  },

  employee_bulk_import: {
    className: "bg-indigo-100 text-indigo-800 border border-indigo-200",
  },

  update_profile: {
    className: "bg-blue-100 text-blue-800 border border-blue-200",
  },

  failed_update_profile: {
    className: "bg-pink-100 text-pink-800 border border-pink-200",
  },

  change_password: {
    className: "bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200",
  },

  change_password_failed: {
    className: "bg-red-100 text-red-800 border border-red-200",
  },

  checkin_approval_failed: {
    className: "bg-red-100 text-red-800 border border-red-200",
  },

  preschedule_failed: {
    className: "bg-red-100 text-red-800 border border-red-200",
  },

  checkout_failed: {
    className: "bg-red-100 text-red-800 border border-red-200",
  },

  organization_admin_ownership_transferred: {
    className: "bg-purple-100 text-purple-800 border border-purple-200",
  },

  set_organization_admin_status: {
    className: "bg-amber-100 text-amber-800 border border-amber-200",
  },

  update_organization_admin: {
    className: "bg-amber-100 text-amber-800 border border-amber-200",
  },

  organization_updated: {
    className: "bg-teal-100 text-teal-800 border border-teal-200",
  },

  checkin_rules_updated: {
    className: "bg-violet-100 text-violet-800 border border-violet-200",
  },

  employee_vehicle_added: {
    className: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  },

  employee_vehicle_archived: {
    className: "bg-slate-100 text-slate-700 border border-slate-200",
  },

  employee_asset_added: {
    className: "bg-sky-100 text-sky-800 border border-sky-200",
  },

  employee_asset_updated: {
    className: "bg-blue-100 text-blue-800 border border-blue-200",
  },

  employee_asset_returned: {
    className: "bg-orange-100 text-orange-800 border border-orange-200",
  },

  employee_asset_deleted: {
    className: "bg-red-100 text-red-800 border border-red-200",
  },

  branch_created: {
    className: "bg-cyan-100 text-cyan-800 border border-cyan-200",
  },

  branch_updated: {
    className: "bg-sky-100 text-sky-800 border border-sky-200",
  },

  gate_created: {
    className: "bg-teal-100 text-teal-800 border border-teal-200",
  },

  gate_updated: {
    className: "bg-sky-100 text-sky-800 border border-sky-200",
  },

  gate_deleted: {
    className: "bg-rose-100 text-rose-800 border border-rose-200",
  },

  mfa_enabled: {
    className: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  },

  mfa_disabled: {
    className: "bg-amber-100 text-amber-800 border border-amber-200",
  },

  sessions_revoked: {
    className: "bg-slate-100 text-slate-700 border border-slate-200",
  },
};

// Format action text
const formatActionText = (action: string) => {
  return action
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

// Badge component helper
const ActionBadge = ({ action }: { action: string }) => {
  const style = ACTION_STYLES[action.toLowerCase()] ?? {
    className: "bg-gray-100 text-gray-700 border border-gray-200",
  };

  return (
    <Badge
      className={`
                font-medium
                shadow-none
                hover:${style.className}
                ${style.className}
            `}
    >
      {formatActionText(action)}
    </Badge>
  );
};

// Parse audit_record JSON safely
// const parseAuditRecord = (record: any) => {
//   return record || {};
// };

// Get action badge color
// const getActionBadgeVariant = (action: string): "default" | "secondary" | "destructive" | "outline" => {
//     switch (action.toLowerCase()) {
//         case "signin":
//             return "default";
//         case "logout":
//             return "secondary";
//         case "update_profile":
//             return "outline";
//         case "delete":
//             return "destructive";
//         default:
//             return "default";
//     }
// };

// Format action text
// const formatActionText = (action: string) => {
//     return action
//         .split("_")
//         .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
//         .join(" ");
// };

// Details Dialog Component
function AuditDetailsDialog({ audit }: { audit: AuditRecord }) {
  const [open, setOpen] = useState(false);
  const auditData = audit.audit_record;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 w-8 p-0"
        aria-label="View audit log details"
      >
        <Eye className="h-4 w-4" />
        <span className="sr-only">View details</span>
      </Button>

      <DialogContent className="w-[calc(100vw-32px)] sm:max-w-2xl max-h-[85vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Audit Log Details</DialogTitle>
          <DialogDescription>
            Detailed information about this audit action
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Basic Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-b pb-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-gray-500">ID</p>
              <p className="text-xs sm:text-sm text-gray-900 break-all font-mono">
                {audit.id}
              </p>
            </div>
            <div>
              <p className="text-xs sm:text-sm font-medium text-gray-500 mb-1">Action</p>
              <ActionBadge action={audit.action} />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-medium text-gray-500">Timestamp</p>
              <p className="text-xs sm:text-sm text-gray-900">
                {format(new Date(audit.created_at), "PPpp")}
              </p>
            </div>
            <div>
              <p className="text-xs sm:text-sm font-medium text-gray-500">IP Address</p>
              <p className="text-xs sm:text-sm text-gray-900 font-mono">
                {audit.ip_address}
              </p>
            </div>
          </div>

          {/* Audit Record Data */}
          <div className="w-full">
            <p className="text-xs sm:text-sm font-medium text-gray-500 mb-2">Audit Data</p>
            <div className="bg-gray-50 rounded-lg p-3 sm:p-4 border">
              <pre
                className="
        text-xs
        whitespace-pre-wrap
        break-all
        overflow-x-auto
      "
              >
                {JSON.stringify(auditData, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const getAuditUserInfo = (auditRecord: any) => {
  const updatedBy = auditRecord?.updated_by;
  const source =
    updatedBy?.email && typeof updatedBy.email === "object"
      ? updatedBy.email
      : updatedBy ||
        auditRecord?.performed_by ||
        auditRecord?.actor ||
        auditRecord?.profile ||
        auditRecord?.login_user ||
        (auditRecord?.email ? { name: auditRecord.name, email: auditRecord.email } : null);

  if (!source || typeof source !== "object") return null;

  const name =
    (typeof source.name === "string" && source.name) ||
    [source.first_name, source.last_name]
      .filter((value) => typeof value === "string" && value)
      .join(" ");
  const email = typeof source.email === "string" ? source.email : "";
  const phone =
    typeof source.phone === "string" || typeof source.phone === "number"
      ? String(source.phone)
      : "";

  return name || email || phone ? { name, email, phone } : null;
};

export const auditColumns = [
  {
    accessorKey: "created_at",
    header: "Date & Time",
    cell: ({ row }: any) => {
      const rawDate = row.getValue("created_at");
      if (!rawDate) return <span className="text-gray-400">-</span>;
      const date = new Date(rawDate);
      return (
        <div className="flex flex-col gap-0.5 text-xs sm:text-sm whitespace-nowrap">
          <span className="font-medium text-gray-900">
            {format(date, "dd MMM yyyy")}
          </span>
          <span className="text-[11px] text-gray-500">
            {format(date, "hh:mm:ss a")}
          </span>
        </div>
      );
    },
  },
  // {
  //   accessorKey: "action",
  //   header: "Action",
  //   cell: ({ row }: any) => {
  //     const action = row.getValue("action") as string;
  //     return <ActionBadge action={action} />;
  //   },
  // },
  {
    accessorKey: "action",

    header: ({ table }: any) => {
      const action = table.options.meta?.action || "";

      const setAction = table.options.meta?.setAction;

      // Configured action types for audit filtering
      const actions = [
        "signin",
        "signin_failed",
        "logout",
        "checkin",
        "checkout",
        "checkin_approval",
        "checkin_reject",
        "preschedule",
        "add_employee",
        "update_employee",
        "delete_employee",
        "employee_bulk_import",
        "update_profile",
        "failed_update_profile",
        "change_password",
        "change_password_failed",
        "checkin_approval_failed",
        "preschedule_failed",
        "checkout_failed",
        "organization_admin_ownership_transferred",
        "set_organization_admin_status",
        "update_organization_admin",
        "organization_updated",
        "checkin_rules_updated",
        "employee_vehicle_added",
        "employee_vehicle_archived",
        "employee_asset_added",
        "employee_asset_updated",
        "employee_asset_returned",
        "employee_asset_deleted",
        "branch_created",
        "branch_updated",
        "gate_created",
        "gate_updated",
        "gate_deleted",
        "mfa_enabled",
        "mfa_disabled",
        "sessions_revoked",
      ];

      return <ColumnFilterMenu
        label="Action"
        value={action || "all"}
        options={[
          { value: "all", label: "All actions" },
          ...actions.map((value) => ({ value, label: formatActionText(value) })),
        ]}
        onValueChange={(value) => setAction(value === "all" ? "" : value)}
        contentClassName="w-56"
      />;
    },

    cell: ({ row }: any) => {
      const action = row.getValue("action") as string;

      return <ActionBadge action={action} />;
    },
  },
  {
    id: "user",
    // accessorKey: "audit_record",
    header: "User",
    accessorFn: (row: AuditRecord) => {
      return row.audit_record?.updated_by?.name || "";
    },
    cell: ({ row }: any) => {
      const auditRecord = row.original.audit_record;

      const user = getAuditUserInfo(auditRecord);

      if (!user) {
        return <span className="text-gray-400">-</span>;
      }

      return (
        <div className="flex flex-col gap-0.5 min-w-[150px] max-w-[220px]">
          <p className="font-medium text-sm text-gray-900 truncate" title={user.name}>{user.name}</p>

          <p className="text-xs text-gray-500 truncate" title={user.email}>{user.email}</p>

          {user.phone && (
            <p className="text-xs text-gray-400 truncate">+91 {user.phone}</p>
          )}
        </div>
      );
    },
  },
  {
    id: "message",
    // accessorKey: "audit_record",
    accessorFn: (row: AuditRecord) => {
      return row.audit_record?.message || "";
    },

    header: "Message",
    cell: ({ row }: any) => {
      const auditRecord = row.original.audit_record;
      const message = auditRecord?.message;

      return (
        <p className="text-sm text-gray-600 min-w-[140px] max-w-[260px] truncate" title={message || ""}>
          {message || "-"}
        </p>
      );
    },
  },
  {
    accessorKey: "ip_address",
    header: "IP Address",
    cell: ({ row }: any) => (
      <span className="text-sm text-gray-600 font-mono whitespace-nowrap">
        {row.getValue("ip_address")}
      </span>
    ),
  },
  {
    id: "actions",
    cell: ({ row }: any) => {
      return (
        <div className="flex items-center justify-end gap-2">
          <AuditDetailsDialog audit={row.original} />
          {/* <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="ghost"
                                className="h-8 w-8 p-0"
                            >
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                onClick={() => {
                                    navigator.clipboard.writeText(row.original.id);
                                }}
                            >
                                Copy ID
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={() => {
                                    const auditData = parseAuditRecord(
                                        row.original.audit_record
                                    );
                                    navigator.clipboard.writeText(
                                        JSON.stringify(auditData, null, 2)
                                    );
                                }}
                            >
                                Copy Data
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu> */}
        </div>
      );
    },
  },
];
