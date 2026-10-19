import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Clock } from "lucide-react";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { getNameInitials } from "@/lib/utils/helperFunctions";
import { type Employee } from "@/lib/features/employee/employeeApi";
import TeamActionsCell from "./TeamActionsCell";

type TeamTableMeta = {
  departments?: { id: string; name: string }[];
  branches?: { id: string; name: string; is_active: boolean }[];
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

      return (
        <div className="flex items-center gap-2">
          <span>Role</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-6 min-w-20 text-[10px]"
              >
                {current === "all" ? "All roles" : roleLabel(current)}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-40 bg-white border shadow-md">
              <DropdownMenuRadioGroup
                value={current}
                onValueChange={(v) =>
                  column.setFilterValue(v === "all" ? undefined : v)
                }
              >
                <DropdownMenuRadioItem value="all" className="text-xs">
                  All roles
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="admin" className="text-xs">
                  Admin
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="employee" className="text-xs">
                  Employee
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="user" className="text-xs">
                  User
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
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

      return (
        <div className="flex items-center gap-2">
          <span>Department</span>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-6 min-w-20 text-[10px]"
              >
                {current === "all" ? "All depts" : current}
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent className="w-44 bg-white border shadow-md">
              <DropdownMenuRadioGroup
                value={current}
                onValueChange={(v) =>
                  column.setFilterValue(v === "all" ? undefined : v)
                }
              >
                <DropdownMenuRadioItem value="all" className="text-xs">
                  All departments
                </DropdownMenuRadioItem>

                {departments.map((d) => (
                  <DropdownMenuRadioItem
                    key={d.id}
                    value={d.name}
                    className="text-xs"
                  >
                    {d.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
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
      const selectedBranch = branches.find((branch) => branch.id === current);
      const label = current === "all"
        ? "All branches"
        : selectedBranch?.name || "Branch";

      return (
        <div className="flex items-center gap-2">
          <span>Branch(es)</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-6 min-w-20 text-[10px]">
                {label}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-72 w-52 overflow-y-auto border bg-white shadow-md">
              <DropdownMenuRadioGroup
                value={current}
                onValueChange={(value) => column.setFilterValue(value === "all" ? undefined : value)}
              >
                <DropdownMenuRadioItem value="all" className="text-xs">All branches</DropdownMenuRadioItem>
                {branches.map((branch) => (
                  <DropdownMenuRadioItem key={branch.id} value={branch.id} className="text-xs">
                    {branch.name}{branch.is_active ? "" : " (Archived)"}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
    cell: ({ row }) => {
      const member = row.original;
      if (member.role === "admin") {
        return <Badge className="border-0 bg-maroon/10 text-maroon text-xs font-medium">All branches</Badge>;
      }
      const branchNames = member.branch_names ?? [];
      if (branchNames.length === 0) {
        return <span className="text-xs text-gray-400">Unassigned</span>;
      }
      return (
        <div className="flex min-w-32 flex-wrap gap-1">
          {branchNames.map((name) => (
            <Badge key={name} className="border-0 bg-gray-100 text-gray-700 text-xs font-medium">
              {name}
            </Badge>
          ))}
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
