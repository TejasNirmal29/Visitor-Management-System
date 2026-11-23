import type { CellContext } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { Pencil, ShieldCheck, ExternalLink } from "lucide-react";
import { useSelector } from "react-redux";
import { notify as toast } from "@/lib/utils/toasts";
import DeleteModal from "@/components/DeleteModal";
import { Button } from "@/components/ui/button";
import { selectUser } from "@/lib/features/auth/authSlice";
import {
  useDeleteEmployeeMutation,
  type Employee,
} from "@/lib/features/employee/employeeApi";

type TeamTableMeta = {
  setEditMember?: (employee: Employee | null) => void;
  setEditOpen?: (open: boolean) => void;
  setSheetMode?: (mode: "add" | "edit") => void;
};

export default function TeamActionsCell({ row, table }: CellContext<Employee, unknown>) {
  const member = row.original;
  const currentUser = useSelector(selectUser);
  const meta = table.options.meta as TeamTableMeta | undefined;
  const isAdmin = member.role === "admin";
  const memberId = member.user_id || member.id;
  const [deleteEmployee, { isLoading: isDeletingEmployee }] = useDeleteEmployeeMutation();

  const canEditMember = currentUser?.role === "admin" || currentUser?.branch_access_role === "branch_admin";
  const isSelfBranchManager = currentUser?.branch_access_role === "branch_admin" && currentUser.id === memberId;
  if (!canEditMember) return null;

  // Branch managers cannot manage or view admin management links
  if (isAdmin && currentUser?.role !== "admin") return null;

  const handleEdit = () => {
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

  const isOwnAccount = currentUser.id === memberId;

  return (
    <div className="flex items-center justify-end gap-1.5">
      {isAdmin ? (
        currentUser?.role === "admin" ? (
          <Link
            to="/org/settings?section=admins"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:border-maroon/40 hover:bg-maroon/5 hover:text-maroon transition-all"
            title="Manage administrator in Settings → Admins"
          >
            <ShieldCheck size={13} className="text-maroon shrink-0" />
            <span>Manage in Admins</span>
            <ExternalLink size={11} className="text-slate-400 shrink-0" />
          </Link>
        ) : null
      ) : (
        <>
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

          {currentUser?.role === "admin" && !isOwnAccount && (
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
        </>
      )}
    </div>
  );
}
