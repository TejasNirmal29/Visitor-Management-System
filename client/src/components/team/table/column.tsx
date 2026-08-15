import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Pencil, Clock, CheckCircle2, Loader2 } from "lucide-react";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { getNameInitials } from "@/lib/utils/helperFunctions";
import {
  useDeleteEmployeeMutation,
  type Employee,
} from "@/lib/features/employee/employeeApi";
import { useDeleteOrgAdminMutation } from "@/lib/features/platform/platformApi";
import { useUpdateAdminMutation } from "@/lib/features/platform/platformApi";
import DeleteModal from "@/components/DeleteModal";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  employee: "Employee",
  user: "User",
};

function roleLabel(role?: string) {
  if (!role) return "—";
  return ROLE_LABELS[role] ?? role;
}

// ── Actions cell ──────────────────────────────────────────────────────────────
function ActionsCell({ row, table }: { row: any; table: any }) {
  const member: Employee = row.original;
  const currentUser = useSelector(selectUser);

  const isAdmin = member.role === "admin";
  const adminId = member.user_id || member.id;

  const {
    setEditMember,
    setEditOpen,
    setSheetMode,
    setEditAdmin,
    setEditAdminOpen,
  } = table.options.meta || {};

  const [deleteEmployee, { isLoading: isDeletingEmployee }] =
    useDeleteEmployeeMutation();

  const [deleteOrgAdmin, { isLoading: isDeletingAdmin }] =
    useDeleteOrgAdminMutation();

  const handleEdit = () => {
    if (isAdmin) {
      setEditAdmin?.(member);
      setEditAdminOpen?.(true);
      return;
    }

    setSheetMode?.("edit");
    setEditMember?.(member);
    setEditOpen?.(true);
  };

  const handleDelete = async () => {
    try {
      // Prevent admin from deleting himself
      if (isAdmin && currentUser?.id === adminId) {
        return;
      }

      if (isAdmin) {
        await deleteOrgAdmin(adminId).unwrap();
        return;
      }

      await deleteEmployee(member.id).unwrap();
    } catch (error) {
      console.error(
        isAdmin ? "Failed to delete admin" : "Failed to delete employee",
        error,
      );
    }
  };

  const isOwnAdmin = isAdmin && currentUser?.id === adminId;

  return (
    <div className="flex items-center gap-2 justify-end">
      {/* Edit */}
      <Button
        variant="outline"
        size="xs"
        className="hover:bg-maroon hover:text-white cursor-pointer"
        onClick={handleEdit}
      >
        <Pencil size={14} />
      </Button>

      {/* Delete */}
      {!isOwnAdmin && (
        <DeleteModal
          who={member.full_name}
          m1active={
            isAdmin
              ? "This admin will be permanently deleted and will no longer be able to sign in."
              : "Employee will not be assignable for visitor appointments."
          }
          onConfirm={handleDelete}
          isLoading={isDeletingEmployee || isDeletingAdmin}
          isCancel={false}
        />
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// COLUMNS
// ════════════════════════════════════════════════════════════════════════════
export const teamColumns = [
  // ── Employee name + email ──────────────────────────────────────────────────
  {
    accessorKey: "full_name",
    header: "Employee",
    cell: ({ row }: any) => {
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
    header: ({ column }: any) => {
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
    cell: ({ row }: any) => {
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
    cell: ({ row }: any) => {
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

    header: ({ column, table }: any) => {
      const current = (column.getFilterValue() as string) || "all";

      const departments = table.options.meta?.departments || [];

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

                {departments.map((d: any) => (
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

    cell: ({ row }: any) => {
      const member = row.original;

      return (
        <Badge className="bg-gray-100 text-gray-700 border-0 text-xs font-medium">
          {member.department_name || "—"}
        </Badge>
      );
    },

    filterFn: (row: any, _id: string, value: string) => {
      if (!value) return true;

      return row.original.department_name === value;
    },
  },

  // ── Since (joined) ─────────────────────────────────────────────────────────
  {
    accessorKey: "created_at",
    header: "Since",
    cell: ({ row }: any) => {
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
    cell: ({ row }: any) => {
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
    cell: ({ row, table }: any) => <ActionsCell row={row} table={table} />,
  },
];
