import type { CellContext } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { Pencil, UserRoundCheck, ShieldCheck, ExternalLink } from "lucide-react";
import { useSelector } from "react-redux";
import { notify as toast } from "@/lib/utils/toasts";
import DeleteModal from "@/components/DeleteModal";
import { Button } from "@/components/ui/button";
import { selectUser } from "@/lib/features/auth/authSlice";
import {
  useDeleteEmployeeMutation,
  useSetOrganizationAdminStatusMutation,
  type Employee,
} from "@/lib/features/employee/employeeApi";

type TeamTableMeta = {
  setEditMember?: (employee: Employee | null) => void;
  setEditOpen?: (open: boolean) => void;
  setSheetMode?: (mode: "add" | "edit") => void;
  setEditAdmin?: (admin: Employee | null) => void;
  setEditAdminOpen?: (open: boolean) => void;
};

export default function TeamActionsCell({ row, table }: CellContext<Employee, unknown>) {
  const member = row.original;
  const currentUser = useSelector(selectUser);
  const meta = table.options.meta as TeamTableMeta | undefined;
  const isAdmin = member.role === "admin";
  const adminId = member.user_id || member.id;
  const [deleteEmployee, { isLoading: isDeletingEmployee }] = useDeleteEmployeeMutation();
  const [setOrgAdminStatus, { isLoading: isUpdatingAdminStatus }] = useSetOrganizationAdminStatusMutation();

  const canEditMember = currentUser?.role === "admin" || currentUser?.branch_access_role === "branch_admin";
  const isSelfBranchManager = currentUser?.branch_access_role === "branch_admin" && currentUser.id === adminId;
  if (!canEditMember) return null;
  // Branch managers cannot manage organization administrators
  if (isAdmin && currentUser?.role !== "admin") return null;

  const handleEdit = () => {
    if (isAdmin) {
      meta?.setEditAdmin?.(member);
      meta?.setEditAdminOpen?.(true);
      return;
    }
    meta?.setSheetMode?.("edit");
    meta?.setEditMember?.(member);
    meta?.setEditOpen?.(true);
  };

  const handleDelete = async (): Promise<boolean> => {
    try {
      await deleteEmployee(member.user_id || member.id).unwrap();
      toast.success("Team account deleted");
      return true;
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || "Could not delete team account");
      console.error("Failed to delete team account", error);
      return false;
    }
  };

  const isOwnAdmin = isAdmin && currentUser.id === adminId;
  const isInactiveAdmin = isAdmin && member.is_active === false;
  const handleActivateAdmin = async () => {
    try {
      await setOrgAdminStatus({ id: adminId, is_active: true }).unwrap();
      toast.success("Organization admin activated");
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || "Could not activate admin");
      console.error("Failed to activate admin", error);
    }
  };

  return (
    <div className="flex items-center justify-end gap-1.5">
      {!isSelfBranchManager && (
        <Button
          aria-label={`Edit ${member.full_name}`}
          variant="outline"
          size="xs"
          className="cursor-pointer hover:bg-maroon hover:text-white"
          onClick={handleEdit}
        >
          <Pencil size={14} />
        </Button>
      )}

      {isAdmin && (
        <Link
          to="/org/settings?section=admins"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 shadow-2xs hover:border-maroon/30 hover:bg-maroon/5 hover:text-maroon transition-colors"
          title="Manage administrator in Settings → Admins"
        >
          <ShieldCheck size={13} className="text-maroon shrink-0" />
          <span className="hidden xl:inline">Admins</span>
          <ExternalLink size={11} className="text-slate-400 shrink-0" />
        </Link>
      )}

      {currentUser?.role === "admin" && !isOwnAdmin && isInactiveAdmin && (
        <Button
          aria-label={`Activate ${member.full_name}`}
          variant="outline"
          size="xs"
          className="cursor-pointer hover:bg-maroon hover:text-white"
          onClick={() => void handleActivateAdmin()}
          disabled={isUpdatingAdminStatus}
        >
          <UserRoundCheck size={14} />
          Activate
        </Button>
      )}

      {!isAdmin && currentUser?.role === "admin" && !isOwnAdmin && (
        <DeleteModal
          who={member.full_name}
          m1active={
            member.role === "employee"
              ? "This permanently deletes the employee account and profile. Past appointment records are kept."
              : "This permanently deletes the user account and removes its branch access. Past appointment records are kept."
          }
          onConfirm={handleDelete}
          isLoading={isDeletingEmployee}
        />
      )}
    </div>
  );
}
