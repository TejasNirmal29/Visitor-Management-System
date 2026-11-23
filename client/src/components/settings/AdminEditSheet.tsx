import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  CarFront,
  Crown,
  Laptop,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  UserCog,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { notify as toast } from "@/lib/utils/toasts";
import {
  useUpdateOrganizationAdminMutation,
  useGetEmployeeVehiclesForUserQuery,
  useAddEmployeeVehicleMutation,
  useArchiveEmployeeVehicleMutation,
  type Employee,
  type VehiclePayload,
} from "@/lib/features/employee/employeeApi";
import {
  useGetEmployeeAssetsForUserQuery,
  useAddEmployeeAssetMutation,
  useReturnEmployeeAssetMutation,
  useDeleteEmployeeAssetMutation,
  type AssetPayload,
} from "@/lib/features/asset/assetApi";
import { useGetOrganizationDepartmentsQuery } from "@/lib/features/visitor-check-in/visitorApi";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";
import { employeeVehicleNumberSchema } from "@/schema/staffFields";

type AdminEditSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  admin: Employee | null;
  isMainAdmin?: boolean;
};

export default function AdminEditSheet({
  open,
  onOpenChange,
  admin,
  isMainAdmin = false,
}: AdminEditSheetProps) {
  const adminUserId = admin?.user_id || admin?.id || "";

  // Queries
  const { data: departments = [] } = useGetOrganizationDepartmentsQuery();
  const { data: branchResponse } = useGetOrganizationBranchesQuery();
  const activeBranches = useMemo(
    () => (branchResponse?.data?.branches ?? []).filter((b) => b.is_active),
    [branchResponse],
  );

  const { data: vehiclesResponse, isLoading: vehiclesLoading } = useGetEmployeeVehiclesForUserQuery(
    adminUserId,
    { skip: !open || !adminUserId },
  );
  const vehicles = useMemo(() => vehiclesResponse?.data || [], [vehiclesResponse]);

  const { data: assetsResponse, isLoading: assetsLoading } = useGetEmployeeAssetsForUserQuery(
    adminUserId,
    { skip: !open || !adminUserId },
  );
  const assets = useMemo(() => assetsResponse?.data || [], [assetsResponse]);

  // Mutations
  const [updateAdmin, { isLoading: isUpdatingAdmin }] = useUpdateOrganizationAdminMutation();
  const [addVehicle, { isLoading: isAddingVehicle }] = useAddEmployeeVehicleMutation();
  const [archiveVehicle, { isLoading: isArchivingVehicle }] = useArchiveEmployeeVehicleMutation();
  const [addAsset, { isLoading: isAddingAsset }] = useAddEmployeeAssetMutation();
  const [returnAsset, { isLoading: isReturningAsset }] = useReturnEmployeeAssetMutation();
  const [deleteAsset, { isLoading: isDeletingAsset }] = useDeleteEmployeeAssetMutation();

  // Profile Form state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [position, setPosition] = useState("Administrator");

  // Branches & Gates state
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [gateAssignments, setGateAssignments] = useState<Record<string, string[]>>({});

  // Sub-dialog states (Vehicles & Assets)
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [vehicleDraft, setVehicleDraft] = useState<VehiclePayload>({ vehicle_type: "car", vehicle_number: "" });
  const [vehicleError, setVehicleError] = useState("");

  const [assetDialogOpen, setAssetDialogOpen] = useState(false);
  const [assetDraft, setAssetDraft] = useState<AssetPayload>({ asset_type: "laptop", serial_no: "" });
  const [assetError, setAssetError] = useState("");

  const [activeTab, setActiveTab] = useState<"profile" | "branches" | "vehicles" | "assets">("profile");

  // Initialize form when admin changes
  useEffect(() => {
    if (open && admin) {
      const names = (admin.full_name || "").trim().split(/\s+/);
      setFirstName(names[0] || "");
      setLastName(names.slice(1).join(" ") || "");
      setEmail(admin.email || "");
      setPhone(admin.phone || "");
      setBirthDate(admin.birth_date ? String(admin.birth_date).slice(0, 10) : "");
      setDepartmentId(admin.department || "");
      setPosition(admin.position || "Administrator");

      // Extract branch assignments
      if (Array.isArray(admin.branch_assignments) && admin.branch_assignments.length > 0) {
        setSelectedBranchIds(admin.branch_assignments.map((a) => a.branch_id));
        const initialGates: Record<string, string[]> = {};
        for (const a of admin.branch_assignments) {
          initialGates[a.branch_id] = Array.isArray(a.gate_ids) ? a.gate_ids : [];
        }
        setGateAssignments(initialGates);
      } else {
        setSelectedBranchIds([]);
        setGateAssignments({});
      }
    }
  }, [open, admin]);

  // Branch toggling
  const toggleBranch = (branchId: string) => {
    setSelectedBranchIds((prev) => {
      const next = prev.includes(branchId) ? prev.filter((id) => id !== branchId) : [...prev, branchId];
      if (!next.includes(branchId)) {
        setGateAssignments((g) => {
          const updated = { ...g };
          delete updated[branchId];
          return updated;
        });
      }
      return next;
    });
  };

  const toggleGate = (branchId: string, gateId: string) => {
    setGateAssignments((prev) => {
      const current = prev[branchId] || [];
      const updated = current.includes(gateId)
        ? current.filter((id) => id !== gateId)
        : [...current, gateId];
      return { ...prev, [branchId]: updated };
    });
  };

  // Submit main admin updates (Profile, Department, Branches & Gates)
  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUserId) return;

    if (!firstName.trim() || !lastName.trim()) {
      toast.error("First and last name are required");
      return;
    }
    if (!email.trim()) {
      toast.error("Valid email is required");
      return;
    }

    const branchAssignmentsPayload = selectedBranchIds.map((bId) => ({
      branch_id: bId,
      access_role: "staff" as const,
      gate_ids: gateAssignments[bId] || [],
    }));

    try {
      await updateAdmin({
        id: adminUserId,
        body: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          birth_date: birthDate.trim() || null,
          department: departmentId || null,
          position: position.trim() || "Administrator",
          branch_ids: selectedBranchIds,
          branch_assignments: branchAssignmentsPayload,
        },
      }).unwrap();

      toast.success("Administrator details updated successfully");
      onOpenChange(false);
    } catch (error) {
      const message =
        (error as { data?: { message?: string } })?.data?.message || "Failed to update administrator details.";
      toast.error(message);
    }
  };

  // Vehicle saving
  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedNumber = employeeVehicleNumberSchema.safeParse(vehicleDraft.vehicle_number);
    if (!parsedNumber.success) {
      setVehicleError(parsedNumber.error.issues[0]?.message || "Enter a valid vehicle registration number");
      return;
    }
    const cleanNumber = parsedNumber.data;
    try {
      await addVehicle({
        userId: adminUserId,
        vehicle: { ...vehicleDraft, vehicle_number: cleanNumber },
      }).unwrap();
      toast.success("Vehicle registered for admin");
      setVehicleDraft({ vehicle_type: "car", vehicle_number: "" });
      setVehicleError("");
      setVehicleDialogOpen(false);
    } catch (error) {
      const message =
        (error as { data?: { message?: string } })?.data?.message || "Could not register vehicle.";
      setVehicleError(message);
    }
  };

  const handleArchiveVehicle = async (vehicleId: string) => {
    try {
      await archiveVehicle(vehicleId).unwrap();
      toast.success("Vehicle removed");
    } catch (error) {
      toast.error((error as { data?: { message?: string } })?.data?.message || "Could not remove vehicle.");
    }
  };

  // Asset saving
  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetDraft.serial_no.trim()) {
      setAssetError("Serial number is required");
      return;
    }
    try {
      await addAsset({
        userId: adminUserId,
        asset: {
          ...assetDraft,
          serial_no: assetDraft.serial_no.trim().toUpperCase(),
        },
      }).unwrap();
      toast.success("Asset assigned to admin");
      setAssetDraft({ asset_type: "laptop", serial_no: "" });
      setAssetError("");
      setAssetDialogOpen(false);
    } catch (error) {
      const message =
        (error as { data?: { message?: string } })?.data?.message || "Could not assign asset.";
      setAssetError(message);
    }
  };

  const handleReturnAsset = async (assetId: string) => {
    try {
      await returnAsset({ assetId, return_notes: "Returned by admin" }).unwrap();
      toast.success("Asset marked as returned");
    } catch (error) {
      toast.error((error as { data?: { message?: string } })?.data?.message || "Could not return asset.");
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    try {
      await deleteAsset(assetId).unwrap();
      toast.success("Asset record deleted");
    } catch (error) {
      toast.error((error as { data?: { message?: string } })?.data?.message || "Could not delete asset.");
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-hidden bg-white p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl data-[side=right]:md:max-w-3xl data-[side=right]:lg:max-w-4xl">
          <div className="flex h-full flex-col">
            {/* Header */}
            <SheetHeader className="border-b px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <SheetTitle className="text-xl font-bold text-slate-900">
                      {admin?.full_name || "Administrator"}
                    </SheetTitle>
                    {isMainAdmin ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-300">
                        <Crown className="size-3 text-amber-600" />
                        Main Admin (Owner)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800 border border-blue-200">
                        <ShieldCheck className="size-3 text-blue-600" />
                        Admin
                      </span>
                    )}
                  </div>
                  <SheetDescription className="text-xs text-muted-foreground">
                    Manage department, branches, gate check-in, vehicles, and company assets for this administrator.
                  </SheetDescription>
                </div>
              </div>

              {/* Navigation Tabs */}
              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as typeof activeTab)}
                className="mt-3 w-full"
              >
                <TabsList className="grid w-full grid-cols-4 bg-slate-100 p-1">
                  <TabsTrigger value="profile" className="text-xs font-semibold">
                    <UserCog className="mr-1.5 size-3.5" />
                    Profile & Dept
                  </TabsTrigger>
                  <TabsTrigger value="branches" className="text-xs font-semibold">
                    <Building2 className="mr-1.5 size-3.5" />
                    Branches & Gates
                  </TabsTrigger>
                  <TabsTrigger value="vehicles" className="text-xs font-semibold">
                    <CarFront className="mr-1.5 size-3.5" />
                    Vehicles ({vehicles.length})
                  </TabsTrigger>
                  <TabsTrigger value="assets" className="text-xs font-semibold">
                    <Laptop className="mr-1.5 size-3.5" />
                    Assets ({assets.length})
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </SheetHeader>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {activeTab === "profile" && (
                <form id="admin-profile-form" onSubmit={handleSaveAdmin} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1 text-sm font-medium">
                      First name <span className="text-red-600">*</span>
                      <Input
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="First name"
                      />
                    </label>

                    <label className="space-y-1 text-sm font-medium">
                      Last name <span className="text-red-600">*</span>
                      <Input
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Last name"
                      />
                    </label>

                    <label className="space-y-1 text-sm font-medium sm:col-span-2">
                      Email address <span className="text-red-600">*</span>
                      <Input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@example.com"
                      />
                    </label>

                    <label className="space-y-1 text-sm font-medium">
                      Phone number
                      <Input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="10-digit mobile number"
                      />
                    </label>

                    <label className="space-y-1 text-sm font-medium">
                      Date of birth
                      <Input
                        type="date"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                      />
                    </label>

                    <label className="space-y-1 text-sm font-medium">
                      Department
                      <select
                        value={departmentId}
                        onChange={(e) => setDepartmentId(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-maroon/20"
                      >
                        <option value="">No department assigned</option>
                        {departments.map((dept) => (
                          <option key={dept.id} value={dept.id}>
                            {dept.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-sm font-medium">
                      Job title / Designation
                      <Input
                        value={position}
                        onChange={(e) => setPosition(e.target.value)}
                        placeholder="e.g. Managing Director, Operations Lead"
                      />
                    </label>
                  </div>
                </form>
              )}

              {activeTab === "branches" && (
                <div className="space-y-4">
                  <div className="flex items-start sm:items-center justify-between gap-3 rounded-xl border border-gray-200 bg-slate-50/70 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="h-4 w-4 text-maroon shrink-0" />
                        <span className="text-sm font-semibold text-gray-900">Assigned Branches</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Select which office locations this administrator works from or visits.
                      </p>
                    </div>
                    {selectedBranchIds.length > 0 && (
                      <span className="inline-flex items-center shrink-0 whitespace-nowrap rounded-full bg-maroon/10 px-3 py-1 text-xs font-semibold text-maroon border border-maroon/20 shadow-2xs">
                        {selectedBranchIds.length} {selectedBranchIds.length === 1 ? "branch" : "branches"} selected
                      </span>
                    )}
                  </div>

                  {activeBranches.length === 0 ? (
                    <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                      No active branches configured. Add branches under Settings &rarr; Branches & gates.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activeBranches.map((branch) => {
                        const isSelected = selectedBranchIds.includes(branch.id);
                        const branchGates = (branch.gates ?? []).filter((g) => g.is_active);
                        const selectedGatesForBranch = gateAssignments[branch.id] || [];

                        return (
                          <div
                            key={branch.id}
                            className={`rounded-xl border p-4 transition-all ${
                              isSelected
                                ? "border-maroon/40 bg-white shadow-xs ring-1 ring-maroon/10"
                                : "border-gray-200 bg-white/70 hover:bg-white hover:border-gray-300"
                            }`}
                          >
                            <label className="flex items-start gap-3 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleBranch(branch.id)}
                                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-maroon focus:ring-maroon cursor-pointer"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-gray-900">{branch.name}</span>
                                  {branch.city && (
                                    <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                      {branch.city}
                                    </span>
                                  )}
                                </div>
                                {branch.address && (
                                  <p className="mt-0.5 text-xs text-muted-foreground truncate">{branch.address}</p>
                                )}
                              </div>
                            </label>

                            {/* Gate Checkboxes */}
                            {isSelected && branchGates.length > 0 && (
                              <div className="mt-3 border-t border-gray-100 pt-3 pl-7">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-xs font-semibold text-gray-700">
                                    Usual check-in gates at {branch.name} (optional):
                                  </span>
                                  {selectedGatesForBranch.length > 0 && (
                                    <span className="text-[11px] text-muted-foreground font-medium">
                                      {selectedGatesForBranch.length} of {branchGates.length} selected
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {branchGates.map((gate) => {
                                    const isGateChecked = selectedGatesForBranch.includes(gate.id);
                                    return (
                                      <label
                                        key={gate.id}
                                        className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer transition-all ${
                                          isGateChecked
                                            ? "border-maroon bg-maroon/5 text-maroon shadow-2xs font-semibold ring-1 ring-maroon/20"
                                            : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isGateChecked}
                                          onChange={() => toggleGate(branch.id, gate.id)}
                                          className="h-3.5 w-3.5 rounded border-gray-300 text-maroon focus:ring-maroon cursor-pointer"
                                        />
                                        <span className="select-none">{gate.name}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "vehicles" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">Admin Registered Vehicles</h4>
                      <p className="text-xs text-muted-foreground">Vehicles permitted for this admin across all branches.</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setVehicleDialogOpen(true)}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Add vehicle
                    </Button>
                  </div>

                  {vehiclesLoading ? (
                    <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" />
                      Loading vehicles…
                    </div>
                  ) : vehicles.length === 0 ? (
                    <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                      No vehicles registered for this administrator yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {vehicles.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between rounded-lg border bg-white px-3.5 py-2.5 text-sm"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900">{v.vehicle_number}</span>
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs capitalize text-slate-700">
                                {v.vehicle_type}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {[v.make, v.model, v.color].filter(Boolean).join(" · ") || "No additional specs"}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => handleArchiveVehicle(v.id)}
                            disabled={isArchivingVehicle}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "assets" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">Assigned Company Assets</h4>
                      <p className="text-xs text-muted-foreground">Laptops, phones, or hardware assigned to this admin.</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setAssetDialogOpen(true)}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Assign asset
                    </Button>
                  </div>

                  {assetsLoading ? (
                    <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" />
                      Loading assets…
                    </div>
                  ) : assets.length === 0 ? (
                    <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                      No assets currently assigned to this administrator.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {assets.map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between rounded-lg border bg-white px-3.5 py-2.5 text-sm"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900">{a.serial_no}</span>
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs capitalize text-slate-700">
                                {a.asset_type}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  a.status === "assigned"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {a.status || "assigned"}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {[a.make, a.model].filter(Boolean).join(" ") || "Standard issue"}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            {a.status !== "returned" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleReturnAsset(a.id)}
                                disabled={isReturningAsset}
                              >
                                Mark returned
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => handleDeleteAsset(a.id)}
                              disabled={isDeletingAsset}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t bg-slate-50/50 px-6 py-4 flex items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={isUpdatingAdmin}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={(e) => void handleSaveAdmin(e)}
                disabled={isUpdatingAdmin}
                className="bg-maroon text-white hover:bg-maroon-dark"
              >
                {isUpdatingAdmin && <Loader2 className="mr-2 size-4 animate-spin" />}
                Save Changes
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Add Vehicle Dialog */}
      <Dialog open={vehicleDialogOpen} onOpenChange={setVehicleDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Admin Vehicle</DialogTitle>
            <DialogDescription>Register a vehicle for this administrator.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveVehicle} className="space-y-3">
            <label className="space-y-1 text-sm font-medium">
              Vehicle type
              <select
                className="h-9 w-full rounded-md border px-3 text-sm capitalize"
                value={vehicleDraft.vehicle_type}
                onChange={(e) => setVehicleDraft((v) => ({ ...v, vehicle_type: e.target.value }))}
              >
                {["car", "motorcycle", "scooter", "van", "truck", "other"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              Registration number <span className="text-red-600">*</span>
              <Input
                required
                className="uppercase font-mono"
                placeholder="e.g. MH15AB1234"
                value={vehicleDraft.vehicle_number}
                onChange={(e) => {
                  setVehicleError("");
                  setVehicleDraft((v) => ({ ...v, vehicle_number: e.target.value.toUpperCase() }));
                }}
              />
              {vehicleError && <p className="text-xs text-red-600">{vehicleError}</p>}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-sm font-medium">
                Make (optional)
                <Input
                  placeholder="e.g. Toyota"
                  value={vehicleDraft.make || ""}
                  onChange={(e) => setVehicleDraft((v) => ({ ...v, make: e.target.value }))}
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                Model (optional)
                <Input
                  placeholder="e.g. Fortuner"
                  value={vehicleDraft.model || ""}
                  onChange={(e) => setVehicleDraft((v) => ({ ...v, model: e.target.value }))}
                />
              </label>
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setVehicleDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isAddingVehicle} className="bg-maroon text-white hover:bg-maroon-dark">
                {isAddingVehicle && <Loader2 className="mr-2 size-4 animate-spin" />}
                Add Vehicle
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Asset Dialog */}
      <Dialog open={assetDialogOpen} onOpenChange={setAssetDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Company Asset</DialogTitle>
            <DialogDescription>Assign a hardware asset or device to this administrator.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAsset} className="space-y-3">
            <label className="space-y-1 text-sm font-medium">
              Asset type
              <select
                className="h-9 w-full rounded-md border px-3 text-sm capitalize"
                value={assetDraft.asset_type}
                onChange={(e) => setAssetDraft((a) => ({ ...a, asset_type: e.target.value }))}
              >
                {["laptop", "tablet", "mobile", "desktop", "other"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              Serial number / Asset ID <span className="text-red-600">*</span>
              <Input
                required
                className="uppercase font-mono"
                placeholder="e.g. C02G40ALMD6R"
                value={assetDraft.serial_no}
                onChange={(e) => {
                  setAssetError("");
                  setAssetDraft((a) => ({ ...a, serial_no: e.target.value.toUpperCase() }));
                }}
              />
              {assetError && <p className="text-xs text-red-600">{assetError}</p>}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-sm font-medium">
                Make (optional)
                <Input
                  placeholder="e.g. Apple"
                  value={assetDraft.make || ""}
                  onChange={(e) => setAssetDraft((a) => ({ ...a, make: e.target.value }))}
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                Model (optional)
                <Input
                  placeholder="e.g. MacBook Pro M3"
                  value={assetDraft.model || ""}
                  onChange={(e) => setAssetDraft((a) => ({ ...a, model: e.target.value }))}
                />
              </label>
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setAssetDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isAddingAsset} className="bg-maroon text-white hover:bg-maroon-dark">
                {isAddingAsset && <Loader2 className="mr-2 size-4 animate-spin" />}
                Assign Asset
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}