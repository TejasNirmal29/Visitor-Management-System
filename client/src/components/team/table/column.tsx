import { Badge } from "@/components/ui/badge";
import type { ColumnDef } from "@tanstack/react-table";
import { ColumnFilterMenu } from "@/components/ui/column-filter-menu";
import { Clock } from "lucide-react";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { getNameInitials } from "@/lib/utils/helperFunctions";
import { type Employee } from "@/lib/features/employee/employeeApi";
import TeamActionsCell from "./TeamActionsCell";

type TeamTableMeta = {
  departments?: { id: string; name: string }[];
  branches?: { id: string; name: string; is_active: boolean; gates: { id: string; name: string; is_active: boolean }[] }[];
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  employee: "Employee",
  user: "User",
};

function roleLabel(role?: string) {
  if (!role) return "—";
  return ROLE_LABELS[role] ?? role;
}

// ════════════════════════════════════════════════════════════════════════════
// COLUMNS
// ════════════════════════════════════════════════════════════════════════════
export const teamColumns: ColumnDef<Employee, unknown>[] = [
  // ── Employee name + email ──────────────────────────────────────────────────
  {
    accessorKey: "full_name",
    header: "Employee",
    cell: ({ row }) => {
      const member: Employee = row.original;
      return (
        <div className="flex items-center gap-3">
          <div
            className={
              "w-9 h-9 rounded-full flex items-center justify-center uppercase text-sm font-semibold p-1 bg-gold text-white"
            }
          >
            {getNameInitials(
              member.full_name.split(" ")[0] || "",
              member.full_name.split(" ")[1] || "",
            )}
          </div>
          <div className="-space-y-0.5">
            <p className="font-medium text-sm">{member.full_name}</p>
            <p className="text-xs text-gray-400">{member.email}</p>
            <p className="text-xs text-gray-400">
              {member.birth_date &&
                `DOB: ${format(new Date(member.birth_date), "dd MMM yyyy")}`}
            </p>
          </div>
        </div>
      );
    },
  },

  // ── Role (with filter) ─────────────────────────────────────────────────────
  {
    accessorKey: "role",
    header: ({ column }) => {
      const current = (column.getFilterValue() as string) || "all";
      return <ColumnFilterMenu label="Role" value={current} options={[
        { value: "all", label: "All roles" },
        { value: "admin", label: "Admin" },
        { value: "employee", label: "Employee" },
        { value: "user", label: "User" },
      ]} onValueChange={(value) => column.setFilterValue(value === "all" ? undefined : value)} contentClassName="w-40" />;
    },
    cell: ({ row }) => {
      const member: Employee = row.original;
      const role = member.role || "";
      const tone =
        role === "admin"
          ? "bg-rose-50 text-rose-700"
          : role === "user"
            ? "bg-amber-50 text-amber-700"
            : "bg-gray-100 text-gray-700";

      return (
        <div className="space-y-1">
          <Badge className={`${tone} border-0 text-xs font-medium`}>
            {roleLabel(role)}
          </Badge>
          {member.is_active === false && (
            <p className="text-[10px] max-w-fit ms-2 text-red-500">Inactive</p>
          )}
        </div>
      );
    },
    // Server-side filter via ManageTeam; keep client filter as passthrough
    filterFn: () => true,
  },

  // ── Position ───────────────────────────────────────────────────────────────
  {
    accessorKey: "position",
    header: "Position",
    cell: ({ row }) => {
      const member: Employee = row.original;
      return (
        <div className="-space-y-0.5">
          <p className="text-sm font-medium">{member.position || "—"}</p>
          <p className="text-xs text-gray-400">{member.phone}</p>
        </div>
      );
    },
  },

  // ── Department (with filter) ───────────────────────────────────────────────
  {
    accessorKey: "department_name",

    header: ({ column, table }) => {
      const current = (column.getFilterValue() as string) || "all";

      const departments = (table.options.meta as TeamTableMeta | undefined)?.departments || [];
      return <ColumnFilterMenu label="Department" value={current} options={[
        { value: "all", label: "All departments" },
        ...departments.map((department) => ({ value: department.name, label: department.name })),
      ]} onValueChange={(value) => column.setFilterValue(value === "all" ? undefined : value)} contentClassName="w-48" />;
    },

    cell: ({ row }) => {
      const member = row.original;

      return (
        <Badge className="bg-gray-100 text-gray-700 border-0 text-xs font-medium">
          {member.department_name || "—"}
        </Badge>
      );
    },

    filterFn: (row, _id, value) => {
      if (!value) return true;

      return row.original.department_name === value;
    },
  },

  // ── Branch assignments ────────────────────────────────────────────────────
  {
    accessorKey: "branch_names",
    header: ({ column, table }) => {
      const current = (column.getFilterValue() as string) || "all";
      const branches = (table.options.meta as TeamTableMeta | undefined)?.branches || [];
      return <ColumnFilterMenu label="Branch / gate" value={current} options={[
        { value: "all", label: "All branches" },
        ...branches.map((branch) => ({ value: branch.id, label: `${branch.name}${branch.is_active ? "" : " (Archived)"}` })),
      ]} onValueChange={(value) => column.setFilterValue(value === "all" ? undefined : value)} contentClassName="w-52" />;
    },
    cell: ({ row, table }) => {
      const member = row.original;
      if (member.role === "admin") {
        return <Badge className="border-0 bg-maroon/10 text-maroon text-xs font-medium">All branches</Badge>;
      }
      const assignments = member.branch_assignments ?? [];
      if (assignments.length === 0) {
        const branchNames = member.branch_names ?? [];
        if (branchNames.length) return <div className="flex min-w-32 flex-wrap gap-1">{branchNames.map((name) => <Badge key={name} className="border-0 bg-gray-100 text-gray-700 text-xs font-medium">{name}</Badge>)}</div>;
        return <span className="text-xs text-gray-400">Unassigned</span>;
      }
      const branches = (table.options.meta as TeamTableMeta | undefined)?.branches ?? [];
      return (
        <div className="min-w-40 space-y-1.5">
          {assignments.map((assignment) => {
            const branch = branches.find((item) => item.id === assignment.branch_id);
            const gateNames = branch?.gates
              .filter((gate) => assignment.gate_ids.includes(gate.id))
              .map((gate) => gate.name) ?? [];
            return <div key={assignment.branch_id} className="flex flex-col items-start gap-0.5">
              <Badge className={`border-0 text-xs font-medium ${assignment.access_role === "branch_admin" ? "bg-maroon/10 text-maroon" : "bg-gray-100 text-gray-700"}`}>
                {assignment.branch_name}{assignment.access_role === "branch_admin" ? " · Manager" : ""}
              </Badge>
              {assignment.access_role !== "branch_admin" && <span className="pl-1 text-[11px] text-gray-500">
                {gateNames.length ? `Usual gate${gateNames.length > 1 ? "s" : ""}: ${gateNames.join(", ")}` : "No usual gate"}
              </span>}
            </div>;
          })}
        </div>
      );
    },
    filterFn: () => true,
  },

  // ── Since (joined) ─────────────────────────────────────────────────────────
  {
    accessorKey: "created_at",
    header: "Since",
    cell: ({ row }) => {
      const { created_at } = row.original as Employee;
      return (
        <span className="text-sm text-gray-500">
          {created_at ? format(parseISO(created_at), "MMM yyyy") : "—"}
        </span>
      );
    },
  },

  // ── Last active ────────────────────────────────────────────────────────────
  {
    accessorKey: "last_login",
    header: "Last active",
    cell: ({ row }) => {
      const { last_login } = row.original as Employee;
      if (!last_login)
        return <span className="text-gray-300 text-xs">Never logged in</span>;
      return (
        <div className="flex items-center gap-1.5 text-gray-500">
          <Clock size={12} className="shrink-0" />
          <span className="text-xs">
            {formatDistanceToNow(parseISO(last_login), { addSuffix: true })}
          </span>
        </div>
      );
    },
  },

  // ── Actions ────────────────────────────────────────────────────────────────
  {
    id: "actions",
    cell: (context) => <TeamActionsCell {...context} />,
  },
];
