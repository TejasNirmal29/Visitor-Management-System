import type { CellContext } from "@tanstack/react-table";
import { Pencil, UserRoundCheck } from "lucide-react";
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
      if (isAdmin && currentUser.id === adminId) return false;
      if (isAdmin) {
        await setOrgAdminStatus({ id: adminId, is_active: false }).unwrap();
        toast.success("Organization admin deactivated");
        return true;
      }
      await deleteEmployee(member.user_id || member.id).unwrap();
      toast.success("Team account deleted");
      return true;
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || (isAdmin ? "Could not deactivate admin" : "Could not delete team account"));
      console.error(isAdmin ? "Failed to deactivate admin" : "Failed to delete team account", error);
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
    <div className="flex items-center justify-end gap-2">
      {!isSelfBranchManager && <Button aria-label={`Edit ${member.full_name}`} variant="outline" size="xs" className="cursor-pointer hover:bg-maroon hover:text-white" onClick={handleEdit}>
        <Pencil size={14} />
      </Button>}
      {currentUser?.role === "admin" && !isOwnAdmin && isInactiveAdmin && <Button
        aria-label={`Activate ${member.full_name}`}
        variant="outline"
        size="xs"
        className="cursor-pointer hover:bg-maroon hover:text-white"
        onClick={() => void handleActivateAdmin()}
        disabled={isUpdatingAdminStatus}
      >
        <UserRoundCheck size={14} />
        Activate
      </Button>}
      {currentUser?.role === "admin" && !isOwnAdmin && !isInactiveAdmin && <DeleteModal
        who={member.full_name}
        m1active={isAdmin
          ? "This admin will be deactivated and will no longer be able to sign in."
          : member.role === "employee"
            ? "This permanently deletes the employee account and profile. Past appointment records are kept."
            : "This permanently deletes the user account and removes its branch access. Past appointment records are kept."}
        onConfirm={handleDelete}
        isLoading={isDeletingEmployee || isUpdatingAdminStatus}
        isCancel={isAdmin}
      />}
    </div>
  );
}
