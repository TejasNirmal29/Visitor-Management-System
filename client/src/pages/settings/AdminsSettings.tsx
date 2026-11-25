import { useMemo, useState } from "react";
import {
  Crown,
  Loader2,
  Mail,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { notify as toast } from "@/lib/utils/toasts";
import {
  useGetAllEmployeesQuery,
  useSetOrganizationAdminStatusMutation,
  useDeleteOrganizationAdminMutation,
  useMakeMainAdminMutation,
  type Employee,
} from "@/lib/features/employee/employeeApi";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";
import AdminEditSheet from "@/components/settings/AdminEditSheet";
import AddAdminModal from "@/components/settings/AddAdminModal";

export default function AdminsSettings() {
  const { data: orgData, isLoading: orgLoading, refetch: refetchOrg } = useGetMyOrganizationQuery();
  const { data: employeeData, isLoading: adminsLoading, refetch } = useGetAllEmployeesQuery({
    role: "admin",
    limit: 100,
  });

  const [setStatus, { isLoading: isTogglingStatus }] = useSetOrganizationAdminStatusMutation();
  const [deleteAdmin, { isLoading: isDeletingAdmin }] = useDeleteOrganizationAdminMutation();
  const [makeMainAdmin, { isLoading: isTransferringOwnership }] = useMakeMainAdminMutation();

  const [selectedAdmin, setSelectedAdmin] = useState<Employee | null>(null);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [adminToDelete, setAdminToDelete] = useState<Employee | null>(null);
  const [adminToMakeOwner, setAdminToMakeOwner] = useState<Employee | null>(null);

  const organization = orgData;
  const orgAdminId = organization?.org_admin_id;

  const admins = useMemo(() => {
    const list = employeeData?.data?.data || [];
    // Sort so Main Admin appears first
    return [...list].sort((a, b) => {
      const aIsOwner = (a.id === orgAdminId || a.user_id === orgAdminId) ? 1 : 0;
      const bIsOwner = (b.id === orgAdminId || b.user_id === orgAdminId) ? 1 : 0;
      return bIsOwner - aIsOwner;
    });
  }, [employeeData, orgAdminId]);

  const activeCount = useMemo(() => admins.filter((a) => a.is_active !== false).length, [admins]);
  const adminLimit = organization?.usage?.admins?.limit ?? ((organization as Record<string, unknown>)?.no_of_admins as number | null) ?? null;
  const isAtLimit = typeof adminLimit === "number" && adminLimit > 0 && activeCount >= adminLimit;

  const handleToggleStatus = async (admin: Employee) => {
    const adminId = admin.user_id || admin.id;
    const isOwner = admin.id === orgAdminId || admin.user_id === orgAdminId;
    if (isOwner) {
      toast.error("The main organization admin (account owner) cannot be deactivated.");
      return;
    }

    const nextActive = admin.is_active === false;
    try {
      await setStatus({ id: adminId, is_active: nextActive }).unwrap();
      toast.success(nextActive ? "Administrator activated" : "Administrator deactivated");
      refetch();
    } catch (err) {
      const message =
        (err as { data?: { message?: string } })?.data?.message || "Could not update admin status.";
      toast.error(message);
    }
  };

  const handleConfirmDelete = async () => {
    if (!adminToDelete) return;
    const adminId = adminToDelete.user_id || adminToDelete.id;
    const isOwner = adminToDelete.id === orgAdminId || adminToDelete.user_id === orgAdminId;
    if (isOwner) {
      toast.error("The main organization admin (account owner) cannot be deleted.");
      setAdminToDelete(null);
      return;
    }

    try {
      await deleteAdmin(adminId).unwrap();
      toast.success("Administrator removed");
      setAdminToDelete(null);
      refetch();
      refetchOrg();
    } catch (err) {
      const message =
        (err as { data?: { message?: string } })?.data?.message || "Could not remove administrator.";
      toast.error(message);
    }
  };

  const handleConfirmTransferOwnership = async () => {
    if (!adminToMakeOwner) return;
    const targetId = adminToMakeOwner.user_id || adminToMakeOwner.id;
    try {
      await makeMainAdmin(targetId).unwrap();
      toast.success(
        `Account ownership successfully transferred to ${adminToMakeOwner.full_name || "administrator"}`
      );
      setAdminToMakeOwner(null);
      refetch();
      refetchOrg();
    } catch (err) {
      const message =
        (err as { data?: { message?: string } })?.data?.message ||
        "Could not transfer account ownership.";
      toast.error(message);
    }
  };

  const openEdit = (admin: Employee) => {
    setSelectedAdmin(admin);
    setEditSheetOpen(true);
  };

  const isLoading = orgLoading || adminsLoading;

  return (
    <section className="max-w-5xl space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <UserCog className="size-6 text-maroon" />
            <h2 className="text-xl font-bold tracking-tight text-slate-900">Admins</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage organization administrators, department allocations, branch and gate permissions, and company equipment.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {adminLimit ? (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              {activeCount} of {adminLimit} admin seats used
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              {activeCount} active {activeCount === 1 ? "admin" : "admins"}
            </span>
          )}

          <Button
            type="button"
            onClick={() => setAddModalOpen(true)}
            disabled={isAtLimit}
            className="bg-maroon text-white hover:bg-maroon-dark"
          >
            <Plus className="mr-1.5 size-4" />
            Add admin
          </Button>
        </div>
      </header>

      {isAtLimit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-center gap-2">
          <ShieldAlert className="size-4 shrink-0 text-amber-600" />
          <span>
            You have reached the maximum number of administrator seats allowed on your current plan. Upgrade your plan under Billing to add more administrators.
          </span>
        </div>
      )}

      {/* Directory Table */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border bg-white py-12 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-maroon" />
          Loading administrators…
        </div>
      ) : admins.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-muted-foreground">
          No administrators found.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-white shadow-xs">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/75">
                <TableHead>Administrator</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Assigned branches</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {admins.map((admin) => {
                const isOwner = admin.id === orgAdminId || admin.user_id === orgAdminId;
                const isActive = admin.is_active !== false;

                const mutedClass = !isActive ? "opacity-60" : "";

                return (
                  <TableRow key={admin.id} className={!isActive ? "bg-slate-50/70" : ""}>
                    {/* Administrator info */}
                    <TableCell className={mutedClass}>
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-maroon/10 font-bold text-xs text-maroon uppercase">
                          {(admin.full_name || admin.email || "A").slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-slate-900 truncate">
                            {admin.full_name || "Administrator"}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Mail className="size-3" />
                              {admin.email}
                            </span>
                            {admin.phone && (
                              <span className="flex items-center gap-1">
                                <Phone className="size-3" />
                                {admin.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    {/* Role badge */}
                    <TableCell className={mutedClass}>
                      {isOwner ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-300">
                          <Crown className="size-3 text-amber-600" />
                          Main Admin (Owner)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 border border-blue-200">
                          <ShieldCheck className="size-3 text-blue-600" />
                          Admin
                        </span>
                      )}
                    </TableCell>

                    {/* Department */}
                    <TableCell className={`text-sm ${mutedClass}`}>
                      {admin.department_name ? (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800">
                          {admin.department_name}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>

                    {/* Branches */}
                    <TableCell className={`text-sm ${mutedClass}`}>
                      {admin.branch_names && admin.branch_names.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {admin.branch_names.map((bName) => (
                            <span
                              key={bName}
                              className="inline-flex items-center rounded-full bg-maroon/5 px-2 py-0.5 text-[11px] font-medium text-maroon border border-maroon/15"
                            >
                              {bName}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500 italic">All branches (Corporate)</span>
                      )}
                    </TableCell>

                    {/* Status */}
                    <TableCell className={mutedClass}>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          isActive
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {isActive ? "Active" : "Inactive"}
                      </span>
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="h-8 w-8 p-0 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                            aria-label={`Actions for ${admin.full_name || "administrator"}`}
                          >
                            <MoreVertical className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 bg-white shadow-lg border border-slate-200">
                          <DropdownMenuItem
                            onClick={() => openEdit(admin)}
                            className="cursor-pointer gap-2 text-slate-700 hover:bg-slate-50 focus:bg-slate-50"
                          >
                            <Pencil className="size-4 text-slate-500" />
                            <span>Edit administrator</span>
                          </DropdownMenuItem>

                          {!isOwner && isActive && (
                            <DropdownMenuItem
                              onClick={() => setAdminToMakeOwner(admin)}
                              disabled={isTransferringOwnership}
                              className="cursor-pointer gap-2 text-amber-800 hover:bg-amber-50 focus:bg-amber-50 focus:text-amber-900"
                            >
                              <Crown className="size-4 text-amber-600" />
                              <span>Make Main Admin</span>
                            </DropdownMenuItem>
                          )}

                          {!isOwner && (
                            <>
                              <DropdownMenuItem
                                onClick={() => void handleToggleStatus(admin)}
                                disabled={isTogglingStatus}
                                className={
                                  isActive
                                    ? "cursor-pointer gap-2 text-slate-700 hover:bg-amber-50 focus:bg-amber-50 focus:text-amber-800"
                                    : "cursor-pointer gap-2 text-emerald-700 hover:bg-emerald-50 focus:bg-emerald-50 focus:text-emerald-800"
                                }
                              >
                                {isActive ? (
                                  <>
                                    <UserX className="size-4 text-slate-500" />
                                    <span>Deactivate</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="size-4 text-emerald-600" />
                                    <span>Activate</span>
                                  </>
                                )}
                              </DropdownMenuItem>

                              <DropdownMenuSeparator />

                              <DropdownMenuItem
                                onClick={() => setAdminToDelete(admin)}
                                disabled={isDeletingAdmin}
                                className="cursor-pointer gap-2 text-red-600 hover:bg-red-50 focus:bg-red-50 focus:text-red-700"
                              >
                                <Trash2 className="size-4 text-red-600" />
                                <span>Remove admin</span>
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Edit Admin Comprehensive Sheet */}
      {selectedAdmin && (
        <AdminEditSheet
          open={editSheetOpen}
          onOpenChange={(next) => {
            setEditSheetOpen(next);
            if (!next) {
              setSelectedAdmin(null);
              refetch();
            }
          }}
          admin={selectedAdmin}
          isMainAdmin={selectedAdmin.id === orgAdminId || selectedAdmin.user_id === orgAdminId}
        />
      )}

      {/* Add Admin Modal */}
      <AddAdminModal
        open={addModalOpen}
        onOpenChange={(next) => {
          setAddModalOpen(next);
          if (!next) refetch();
        }}
      />

      {/* Transfer Ownership Confirmation Dialog */}
      <Dialog
        open={Boolean(adminToMakeOwner)}
        onOpenChange={(open) => {
          if (!open && !isTransferringOwnership) setAdminToMakeOwner(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Crown className="size-5" />
              </div>
              <div>
                <DialogTitle>Transfer Account Ownership</DialogTitle>
                <DialogDescription>
                  Make another administrator the primary Account Owner
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-3 py-2 text-sm text-slate-700">
            <p>
              Are you sure you want to transfer ownership of{" "}
              <strong className="text-slate-900 font-semibold">{organization?.name || "your organization"}</strong>{" "}
              to <strong className="text-slate-900 font-semibold">{adminToMakeOwner?.full_name}</strong> ({adminToMakeOwner?.email})?
            </p>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
              <p className="font-semibold text-amber-950">What happens next:</p>
              <ul className="mt-1 list-disc pl-4 space-y-1">
                <li>
                  <strong>{adminToMakeOwner?.full_name}</strong> will become the <strong>Main Admin (Owner)</strong> with primary account management rights.
                </li>
                <li>
                  You and all other administrators will remain active organization administrators with full dashboard access.
                </li>
              </ul>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAdminToMakeOwner(null)}
              disabled={isTransferringOwnership}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirmTransferOwnership()}
              disabled={isTransferringOwnership}
              className="bg-amber-600 hover:bg-amber-700 text-white font-medium gap-1.5"
            >
              {isTransferringOwnership && <Loader2 className="size-4 animate-spin" />}
              {isTransferringOwnership ? "Transferring..." : "Confirm Transfer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(adminToDelete)} onOpenChange={(open) => !open && setAdminToDelete(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove Administrator</DialogTitle>
            <DialogDescription className="space-y-2 text-sm text-slate-600">
              <span>
                Are you sure you want to remove{" "}
                <strong className="text-slate-900">{adminToDelete?.full_name || adminToDelete?.email}</strong>?
                This administrator account will be permanently removed and 1 administrator seat will be released.
              </span>
              <span className="block text-xs text-slate-500">
                Visitor history, past appointments, and audit records created by this administrator will be preserved.
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isDeletingAdmin}
              onClick={() => setAdminToDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeletingAdmin}
              onClick={() => void handleConfirmDelete()}
            >
              {isDeletingAdmin && <Loader2 className="mr-2 size-4 animate-spin" />}
              Remove Admin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}