import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar as CalendarUI } from "@/components/ui/calendar";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  Building2,
  Briefcase,
  Calendar as CalendarIcon,
  Loader2,
  User,
  Mail,
  Phone,
  CarFront,
  Plus,
  X,
} from "lucide-react";

import {
  CustomInputField,
  FormLabel,
  SelectField,
} from "@/components/form/FormFields";

import {
  useAddEmployeeMutation,
  useUpdateEmployeeMutation,
  type Employee,
  type VehiclePayload,
  useAddEmployeeVehicleMutation,
  useAddDepartmentMutation,
  useGetEmployeeVehiclesForUserQuery,
  useLazyGetEmployeeVehiclesQuery,
} from "@/lib/features/employee/employeeApi";

import { z } from "zod";

import { zodResolver } from "@hookform/resolvers/zod";
import { employeeSchema } from "@/schema/employeeSchema";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import type { Department } from "@/lib/features/visitor-check-in/visitorApi";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";
import { employeeVehicleNumberSchema } from "@/schema/staffFields";
import { notify as toast } from "@/lib/utils/toasts";


type EmployeeFormValues =
  z.infer<typeof employeeSchema>;


interface EmployeeFormSheetProps {
  open: boolean;

  onClose: (
    open: boolean
  ) => void;

  employee?: Employee | null;

  departments: Department[];

  mode?: "add" | "edit";
}

export default function EmployeeForm({
  open,
  onClose,
  employee,
  departments,
  mode = "add",
}: EmployeeFormSheetProps) {
  const isEdit =
    mode === "edit";

  const user = useSelector(selectUser);
  const organizationId = user?.organization_id ?? "";
  const { data: organization } = useGetMyOrganizationQuery(undefined, {
    skip: !organizationId,
  });
  const organizationName = organization?.name?.trim() || user?.company || "";
  const { data: branchResponse } = useGetOrganizationBranchesQuery();
  const activeBranches = (branchResponse?.data?.branches ?? []).filter((branch) => branch.is_active);
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [branchGateMap, setBranchGateMap] = useState<Record<string, string[]>>({});
  const existingAssignments = employee?.branch_assignments ?? [];

  useEffect(() => {
    if (!open) return;

    if (user?.branch_id) {
      setSelectedBranchIds([user.branch_id]);
      const branchGates = existingAssignments.find((a) => a.branch_id === user.branch_id)?.gate_ids ?? [];
      setBranchGateMap({ [user.branch_id]: branchGates });
      return;
    }

    if (isEdit) {
      const currentAssignedBranchIds = existingAssignments
        .map((a) => a.branch_id)
        .filter((bId) => activeBranches.some((b) => b.id === bId));

      if (currentAssignedBranchIds.length > 0) {
        setSelectedBranchIds(currentAssignedBranchIds);
      } else if (activeBranches.length === 1) {
        setSelectedBranchIds([activeBranches[0].id]);
      } else {
        setSelectedBranchIds([]);
      }

      const initialGateMap: Record<string, string[]> = {};
      for (const assignment of existingAssignments) {
        if (assignment.gate_ids && assignment.gate_ids.length > 0) {
          initialGateMap[assignment.branch_id] = assignment.gate_ids;
        }
      }
      setBranchGateMap(initialGateMap);
    } else {
      if (activeBranches.length === 1) {
        setSelectedBranchIds([activeBranches[0].id]);
      } else {
        setSelectedBranchIds([]);
      }
      setBranchGateMap({});
    }
  }, [open, isEdit, employee?.id, user?.branch_id, activeBranches.length]);

  const toggleBranch = (bId: string) => {
    if (user?.branch_id) return;
    const isManager = existingAssignments.some((a) => a.branch_id === bId && a.access_role === "branch_admin");
    if (isManager) return;

    setSelectedBranchIds((prev) => {
      if (prev.includes(bId)) {
        const next = prev.filter((id) => id !== bId);
        setBranchGateMap((current) => {
          const updated = { ...current };
          delete updated[bId];
          return updated;
        });
        return next;
      } else {
        return [...prev, bId];
      }
    });
  };

  const toggleGate = (bId: string, gId: string) => {
    setBranchGateMap((current) => {
      const existing = current[bId] || [];
      const updated = existing.includes(gId)
        ? existing.filter((id) => id !== gId)
        : [...existing, gId];
      return { ...current, [bId]: updated };
    });
  };
  const employeeNameParts = employee?.full_name?.trim().split(/\s+/) || [];

  const {
    control,
    handleSubmit,
    watch,
    setValue,
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(
      employeeSchema
    ),
    defaultValues: {
      first_name: isEdit ? employeeNameParts[0] || "" : "",
      last_name: isEdit ? employeeNameParts.slice(1).join(" ") || "" : "",
      birth_date: isEdit && employee?.birth_date ? new Date(employee.birth_date) : undefined,
      email: isEdit ? employee?.email || "" : "",
      phone: isEdit ? employee?.phone || "" : "",
      department: isEdit ? employee?.department || "" : "",
      position: isEdit ? employee?.position || "" : "",
      role: isEdit ? employee?.role || "employee" : "employee",
    },
  });
  const selectedAccountType = watch("role") || "employee";
  const isPromotingToOrganizationAdmin =
    isEdit && user?.role === "admin" && selectedAccountType === "admin" && employee?.role !== "admin";

  const [
    addEmployee,
    { isLoading: isAdding },
  ] = useAddEmployeeMutation();

  const [
    updateEmployee,
    { isLoading: isUpdating },
  ] = useUpdateEmployeeMutation();
  const [addEmployeeVehicle, { isLoading: isAddingVehicle }] = useAddEmployeeVehicleMutation();
  const [addDepartment, { isLoading: isAddingQuickDept }] = useAddDepartmentMutation();
  const [showQuickAddDept, setShowQuickAddDept] = useState(false);
  const [quickDeptName, setQuickDeptName] = useState("");
  const [quickDeptError, setQuickDeptError] = useState("");
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [pendingVehicles, setPendingVehicles] = useState<VehiclePayload[]>([]);
  const [vehicleDraft, setVehicleDraft] = useState<VehiclePayload>({ vehicle_type: "car", vehicle_number: "" });
  const [vehicleSaveMessage, setVehicleSaveMessage] = useState("");
  const [vehicleDraftError, setVehicleDraftError] = useState("");
  const [isCheckingVehicle, setIsCheckingVehicle] = useState(false);
  const [checkEmployeeVehicles] = useLazyGetEmployeeVehiclesQuery();
  const { data: existingVehiclesResponse, isLoading: areExistingVehiclesLoading } = useGetEmployeeVehiclesForUserQuery(employee?.id || "", {
    skip: !open || !isEdit || !employee?.id,
  });
  const existingVehicles = existingVehiclesResponse?.data || [];

  const isLoading =
    isAdding || isUpdating || isAddingVehicle || isCheckingVehicle || isAddingQuickDept;

  // ── Submit ───────────────────────────────
  const onSubmit = async (
    values: EmployeeFormValues
  ) => {
    if (selectedAccountType !== "admin" && activeBranches.length > 0 && selectedBranchIds.length === 0) {
      toast.error("Choose at least one branch for this team member.");
      return;
    }

    const branchAssignmentsPayload = selectedBranchIds.map((bId) => {
      const existing = existingAssignments.find((a) => a.branch_id === bId);
      return {
        branch_id: bId,
        access_role: existing?.access_role || "staff",
        gate_ids: selectedAccountType === "user" ? (branchGateMap[bId] || []) : [],
      };
    });

    const payload = {
      ...values,
      birth_date: values.birth_date
        ? format(values.birth_date, "yyyy-MM-dd")
        : null,
      department: values.department || null,
      position: values.position || null,
      role: values.role || "employee",
      company: organizationName || "Organization",
      ...(!isEdit && { vehicles: pendingVehicles }),
      ...(selectedAccountType !== "admin" && {
        branch_ids: selectedBranchIds,
        branch_assignments: branchAssignmentsPayload,
        branch_id: selectedBranchIds[0] || null,
        gate_ids: selectedAccountType === "user" && selectedBranchIds[0] ? (branchGateMap[selectedBranchIds[0]] || []) : [],
      }),
    };

    try {
      let employeeUserId = employee?.id;
      if (
        isEdit &&
        employee
      ) {
        await updateEmployee({
          employee_id:
            employee.id,
          ...payload,
        }).unwrap();
        employeeUserId = employee.id;
      } else {
        const created = await addEmployee(
          payload
        ).unwrap();
        employeeUserId = created.data.user_.id;
      }

      if (isEdit && employeeUserId && pendingVehicles.length) {
        for (const vehicle of pendingVehicles) {
          await addEmployeeVehicle({ userId: employeeUserId, vehicle }).unwrap();
        }
      }

      toast.success(
        isPromotingToOrganizationAdmin
          ? "Organization admin access assigned successfully"
          : isEdit
          ? "Employee updated successfully"
          : selectedAccountType === "admin"
          ? "Admin added successfully"
          : "Employee added successfully"
      );
      onClose(false);
    } catch (error) {
      console.error(error);
      const message = (error as { data?: { message?: string } })?.data?.message || "Could not save employee. Please try again.";
      // if (/phone/i.test(message)) setError("phone", { type: "server", message });
      // else if (/email/i.test(message)) setError("email", { type: "server", message });
      // else 
      toast.error(message);
    }
  };

  const handleCreateQuickDept = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickDeptName.trim();
    if (!trimmed) {
      setQuickDeptError("Department name is required");
      return;
    }
    try {
      const res = await addDepartment({ name: trimmed }).unwrap();
      const createdDept = (res as any)?.data || res;
      if (createdDept?.id) {
        setValue("department", String(createdDept.id), { shouldValidate: true });
      }
      toast.success(`Department "${trimmed}" added and selected.`);
      setQuickDeptName("");
      setQuickDeptError("");
      setShowQuickAddDept(false);
    } catch (err) {
      const msg = (err as any)?.data?.message || "Failed to add department. Please try again.";
      setQuickDeptError(msg);
    }
  };

  const handleVehicleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isCheckingVehicle || isAddingVehicle)) return;
    setVehicleDialogOpen(nextOpen);
    if (!nextOpen) {
      setVehicleDraft({ vehicle_type: "car", vehicle_number: "" });
      setVehicleDraftError("");
    } else {
      setVehicleSaveMessage("");
      setVehicleDraftError("");
    }
  };

  const saveVehicleDraft = async (addAnother: boolean) => {
    const parsedNumber = employeeVehicleNumberSchema.safeParse(vehicleDraft.vehicle_number);
    if (!parsedNumber.success) {
      setVehicleDraftError(parsedNumber.error.issues[0]?.message || "Enter a valid vehicle registration number");
      return;
    }
    const normalizedNumber = parsedNumber.data.toUpperCase().replace(/\s/g, "");
    const duplicatePending = pendingVehicles.some((vehicle) => vehicle.vehicle_number.trim().toUpperCase().replace(/\s/g, "") === normalizedNumber);
    const duplicateSaved = isEdit && existingVehicles.some((vehicle) => vehicle.vehicle_number.trim().toUpperCase().replace(/\s/g, "") === normalizedNumber);
    if (duplicatePending || duplicateSaved) {
      setVehicleDraftError("This vehicle is already listed for this employee");
      return;
    }
    const nextVehicle = { ...vehicleDraft, vehicle_number: normalizedNumber };
    try {
      setIsCheckingVehicle(true);
      const vehicleMatches = await checkEmployeeVehicles({ search: normalizedNumber, page: 1, limit: 20 }).unwrap();
      const alreadyRegistered = vehicleMatches.data?.data?.some((vehicle) => vehicle.vehicle_number.trim().toUpperCase() === normalizedNumber);
      if (alreadyRegistered) {
        setVehicleDraftError("This registration number is already active in your organization");
        return;
      }
      if (isEdit && employee) {
        await addEmployeeVehicle({ userId: employee.id, vehicle: nextVehicle }).unwrap();
        setVehicleSaveMessage(`${normalizedNumber} saved to this employee.`);
      } else {
        setPendingVehicles((items) => [...items, nextVehicle]);
        setVehicleSaveMessage(`${normalizedNumber} is queued and will be saved with the employee.`);
      }
      setVehicleDraft({ vehicle_type: "car", vehicle_number: "" });
      setVehicleDraftError("");
      if (!addAnother) setVehicleDialogOpen(false);
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message || "Could not save this vehicle. Please try again.";
      setVehicleDraftError(message);
      toast.error(message);
    } finally {
      setIsCheckingVehicle(false);
    }
  };

  const handleEmployeeOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isLoading) return;
    onClose(nextOpen);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={handleEmployeeOpenChange}
    >
      <SheetContent className="w-full overflow-hidden bg-white p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl data-[side=right]:md:max-w-3xl data-[side=right]:lg:max-w-4xl">
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="h-full flex flex-col"
        >
          <SheetHeader className="border-b border-gray-200 p-4">
            <SheetTitle>{isEdit ? "Edit Employee" : "Add Employee"}</SheetTitle>
            <SheetDescription>
              {isEdit ? "Update employee information" : "Create a new employee account"}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CustomInputField<EmployeeFormValues>
                name="first_name"
                label="First Name"
                placeholder="Rahul"
                control={control}
                icon={User}
              />
              <CustomInputField<EmployeeFormValues>
                name="last_name"
                label="Last Name"
                placeholder="Sharma"
                control={control}
                icon={User}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CustomInputField<EmployeeFormValues>
                name="email"
                label="Email"
                placeholder="rahul@gmail.com"
                control={control}
                type="email"
                icon={Mail}
              />
              <CustomInputField<EmployeeFormValues>
                name="phone"
                label="Phone"
                placeholder="9876543210"
                control={control}
                icon={Phone}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <FormLabel htmlFor="birth_date" label="Date of Birth (optional)" required={false} />
                <Controller
                  control={control}
                  name="birth_date"
                  render={({ field, fieldState }) => (
                    <div>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className={`w-full justify-start text-left font-normal ${fieldState.error ? "border-red-500" : ""}`}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {field.value ? format(field.value, "dd MMM yyyy") : "Select DOB"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CalendarUI
                            mode="single"
                            selected={field.value || undefined}
                            onSelect={field.onChange}
                            disabled={(date) => date > new Date()}
                            captionLayout="dropdown"
                          />
                        </PopoverContent>
                      </Popover>
                      {fieldState.error && <p className="text-xs text-red-500">{fieldState.error.message}</p>}
                    </div>
                  )}
                />
              </div>

              <div className="space-y-2">
                <FormLabel htmlFor="organization" label="Organization" required={false} />
                <div id="organization" className="flex h-9 items-center gap-2 rounded-md border border-input bg-muted/40 px-3 text-sm text-muted-foreground">
                  <Building2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">{organizationName || "Not assigned"}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CustomInputField<EmployeeFormValues>
                name="position"
                label="Position (optional)"
                placeholder="Software Engineer"
                control={control}
                icon={Briefcase}
                required={false}
              />
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <FormLabel
                    htmlFor="department"
                    label={selectedAccountType === "admin" ? "Department (optional)" : "Department"}
                    required={selectedAccountType !== "admin"}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs text-maroon hover:text-maroon-dark hover:bg-maroon/10 font-medium flex items-center gap-1 cursor-pointer"
                    onClick={() => setShowQuickAddDept(true)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Department
                  </Button>
                </div>
                <SelectField<EmployeeFormValues>
                  name="department"
                  label=""
                  control={control}
                  placeholder="Select department"
                  required={selectedAccountType !== "admin"}
                  className="space-y-0"
                  options={departments.map((department) => ({
                    label: department.name,
                    value: department.id,
                  }))}
                />
                <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground mt-0.5">
                  <span>
                    Department not listed?{" "}
                    <button
                      type="button"
                      onClick={() => setShowQuickAddDept(true)}
                      className="text-maroon hover:underline font-medium cursor-pointer"
                    >
                      + Add it now
                    </button>
                  </span>
                  <span className="hidden sm:inline">
                    Manage all departments in <span className="font-medium text-slate-700">Settings &gt; Departments</span>
                  </span>
                </div>
              </div>
            </div>

            <SelectField<EmployeeFormValues>
              name="role"
              label="Account type"
              control={control}
              required
              options={[
                { label: "Employee profile · no sign-in", value: "employee" },
                { label: "User account · can sign in", value: "user" },
                ...(user?.role === "admin"
                  ? [{ label: "Admin · can sign in", value: "admin" }]
                  : []),
              ]}
            />
            <p className="-mt-3 text-xs text-muted-foreground">
              {selectedAccountType === "admin"
                ? "This person will become an organization-wide admin with full dashboard access. The plan’s admin seat limit applies."
                : isEdit && employee?.role === "employee" && selectedAccountType === "user"
                ? "This keeps their employee profile and enables a dashboard login. We’ll email sign-in instructions; their existing password works, or they can use Forgot password to set a new one."
                : "Choose whether this person needs their own dashboard login."}
            </p>

            {activeBranches.length > 0 && (
              <div className="space-y-3 rounded-xl border border-gray-200 bg-slate-50/70 p-4">
                <div className="flex items-start sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="h-4 w-4 text-maroon shrink-0" />
                      <span className="text-sm font-semibold text-gray-900">
                        Assigned Branches {selectedAccountType !== "admin" && !isEdit && <span className="text-red-600">*</span>}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {user?.branch_id
                        ? "Assigned to your branch."
                        : "Select all branches this team member belongs to (e.g. cross-branch staff like HR can belong to multiple branches)."}
                    </p>
                  </div>
                  {selectedBranchIds.length > 0 && (
                    <span className="inline-flex items-center shrink-0 whitespace-nowrap rounded-full bg-maroon/10 px-3 py-1 text-xs font-semibold text-maroon border border-maroon/20 shadow-2xs">
                      {selectedBranchIds.length} {selectedBranchIds.length === 1 ? "branch" : "branches"} selected
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  {activeBranches.map((branch) => {
                    const isSelected = selectedBranchIds.includes(branch.id);
                    const isManager = existingAssignments.some(
                      (a) => a.branch_id === branch.id && a.access_role === "branch_admin"
                    );
                    const branchGates = (branch.gates ?? []).filter((g) => g.is_active);
                    const selectedGatesForBranch = branchGateMap[branch.id] || [];

                    return (
                      <div
                        key={branch.id}
                        className={`rounded-lg border p-3.5 transition-all ${
                          isSelected
                            ? "border-maroon/40 bg-white shadow-xs ring-1 ring-maroon/10"
                            : "border-gray-200 bg-white/70 hover:bg-white hover:border-gray-300"
                        }`}
                      >
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={Boolean(user?.branch_id) || isManager}
                            onChange={() => toggleBranch(branch.id)}
                            className="mt-0.5 h-4 w-4 rounded border-gray-300 text-maroon focus:ring-maroon cursor-pointer"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-gray-900">{branch.name}</span>
                              {isManager && (
                                <span className="text-[11px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                                  Branch Manager
                                </span>
                              )}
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

                        {/* If branch is selected and user account type is "user" or "admin", allow selecting check-in gates for this branch */}
                        {isSelected && (selectedAccountType === "user" || selectedAccountType === "admin") && branchGates.length > 0 && (
                          <div className="mt-3 border-t border-gray-100 pt-2.5 pl-7">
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
              </div>
            )}

            <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><CarFront className="h-4 w-4 text-maroon" />Employee vehicles</h3>
                  <p className="mt-1 text-xs text-slate-500">Register one or more vehicles assigned to this employee.</p>
                </div>
                {user?.role === "admin" && <Button type="button" variant="outline" size="sm" onClick={() => handleVehicleDialogOpenChange(true)}><Plus className="mr-1 h-4 w-4" />Add vehicle</Button>}
              </div>
              {vehicleSaveMessage && <p className="mt-3 text-xs font-medium text-emerald-700">{vehicleSaveMessage}</p>}
              {isEdit && <div className="mt-3 space-y-2">
                {areExistingVehiclesLoading ? <p className="rounded-lg bg-white px-3 py-3 text-sm text-slate-500">Loading existing vehicles…</p> : existingVehicles.length ? existingVehicles.map((vehicle) => <div key={vehicle.id} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm">
                  <span><strong>{vehicle.vehicle_number}</strong><span className="ml-2 text-slate-500">{[vehicle.make, vehicle.model].filter(Boolean).join(" ") || vehicle.vehicle_type}</span></span>
                  <span className="text-xs text-slate-500">Already saved</span>
                </div>) : <p className="rounded-lg bg-white px-3 py-3 text-sm text-slate-500">No vehicles have been added for this employee yet.</p>}
              </div>}
              {pendingVehicles.length > 0 && <div className="mt-3 space-y-2">
                {pendingVehicles.map((vehicle, index) => <div key={`${vehicle.vehicle_number}-${index}`} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm">
                  <span><strong>{vehicle.vehicle_number}</strong><span className="ml-2 text-slate-500">{[vehicle.make, vehicle.model].filter(Boolean).join(" ") || vehicle.vehicle_type}</span></span>
                  <button type="button" aria-label="Remove vehicle" className="rounded p-1 text-slate-500 hover:bg-slate-100" onClick={() => setPendingVehicles((items) => items.filter((_, itemIndex) => itemIndex !== index))}><X className="h-4 w-4" /></button>
                </div>)}
              </div>}
            </section>
          </div>

          <SheetFooter className="flex w-full flex-row items-center border-t border-gray-200 p-4">
            <Button
              type="button"
              variant="outline"
              className="basis-1/2"
              disabled={isLoading}
              onClick={() => onClose(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
              className="basis-1/2 bg-maroon hover:bg-maroon-dark"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />

                  {isEdit
                    ? "Updating..."
                    : "Adding..."}
                </>
              ) : isEdit ? (
                "Update Employee"
              ) : (
                "Add Employee"
              )}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
      <Dialog open={vehicleDialogOpen} onOpenChange={handleVehicleDialogOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Add employee vehicle</DialogTitle><DialogDescription>Vehicle details are stored separately from visitor vehicle history.</DialogDescription></DialogHeader>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label htmlFor="employee-vehicle-type" className="space-y-1 text-sm font-medium">Vehicle type<select id="employee-vehicle-type" className="h-10 w-full rounded-md border px-3 font-normal" value={vehicleDraft.vehicle_type} onChange={(e) => setVehicleDraft((v) => ({ ...v, vehicle_type: e.target.value }))}>{["car", "motorcycle", "scooter", "van", "truck", "other"].map((type) => <option key={type} value={type}>{type[0].toUpperCase() + type.slice(1)}</option>)}</select></label>
            <div className="space-y-1 text-sm font-medium"><label htmlFor="employee-vehicle-number">Vehicle registration number *</label><input id="employee-vehicle-number" autoFocus maxLength={64} aria-invalid={Boolean(vehicleDraftError)} aria-describedby={vehicleDraftError ? "employee-vehicle-number-error" : undefined} className={`h-10 w-full rounded-md border px-3 font-normal uppercase ${vehicleDraftError ? "border-red-500" : ""}`} placeholder="e.g. KA01AB1234" value={vehicleDraft.vehicle_number} onChange={(e) => { setVehicleDraftError(""); setVehicleDraft((v) => ({ ...v, vehicle_number: e.target.value.toUpperCase() })); }} />{vehicleDraftError && <p id="employee-vehicle-number-error" role="alert" className="text-xs font-normal text-red-600">{vehicleDraftError}</p>}</div>
            <label htmlFor="employee-vehicle-make" className="space-y-1 text-sm font-medium">Make<input id="employee-vehicle-make" maxLength={100} className="h-10 w-full rounded-md border px-3 font-normal" placeholder="Manufacturer" value={vehicleDraft.make || ""} onChange={(e) => setVehicleDraft((v) => ({ ...v, make: e.target.value }))} /></label>
            <label htmlFor="employee-vehicle-model" className="space-y-1 text-sm font-medium">Model<input id="employee-vehicle-model" maxLength={100} className="h-10 w-full rounded-md border px-3 font-normal" placeholder="Model" value={vehicleDraft.model || ""} onChange={(e) => setVehicleDraft((v) => ({ ...v, model: e.target.value }))} /></label>
            <label htmlFor="employee-vehicle-color" className="space-y-1 text-sm font-medium">Color<input id="employee-vehicle-color" maxLength={50} className="h-10 w-full rounded-md border px-3 font-normal" placeholder="Color" value={vehicleDraft.color || ""} onChange={(e) => setVehicleDraft((v) => ({ ...v, color: e.target.value }))} /></label>
            <label htmlFor="employee-vehicle-notes" className="space-y-1 text-sm font-medium sm:col-span-2">Notes<textarea id="employee-vehicle-notes" maxLength={500} rows={2} className="w-full rounded-md border px-3 py-2 font-normal" value={vehicleDraft.notes || ""} onChange={(e) => setVehicleDraft((v) => ({ ...v, notes: e.target.value }))} /></label>
            {vehicleSaveMessage && <p role="status" className="sm:col-span-2 text-sm text-emerald-700">{vehicleSaveMessage}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isAddingVehicle || isCheckingVehicle} onClick={() => handleVehicleDialogOpenChange(false)}>Cancel</Button>
            <Button type="button" variant="outline" disabled={!vehicleDraft.vehicle_number.trim() || isAddingVehicle || isCheckingVehicle} onClick={() => void saveVehicleDraft(true)}>{isAddingVehicle || isCheckingVehicle ? "Checking…" : "Save & Add Another"}</Button>
            <Button type="button" disabled={!vehicleDraft.vehicle_number.trim() || isAddingVehicle || isCheckingVehicle} className="bg-maroon hover:bg-maroon-dark" onClick={() => void saveVehicleDraft(false)}>{isAddingVehicle || isCheckingVehicle ? "Checking…" : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={showQuickAddDept}
        onOpenChange={(nextOpen) => {
          if (!isAddingQuickDept) {
            setShowQuickAddDept(nextOpen);
            if (!nextOpen) {
              setQuickDeptName("");
              setQuickDeptError("");
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Add New Department</DialogTitle>
            <DialogDescription>
              Create a new department for your organization. It will be immediately selected for this employee.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateQuickDept} className="space-y-4">
            <div className="space-y-2">
              <FormLabel htmlFor="quick_dept_name" label="Department Name" required />
              <Input
                id="quick_dept_name"
                value={quickDeptName}
                onChange={(e) => {
                  setQuickDeptName(e.target.value);
                  if (quickDeptError) setQuickDeptError("");
                }}
                placeholder="e.g. Sales, Marketing, IT Support"
                className={quickDeptError ? "border-red-500" : ""}
                autoFocus
              />
              {quickDeptError && (
                <p className="text-xs text-red-500">{quickDeptError}</p>
              )}
            </div>
            <DialogFooter className="flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowQuickAddDept(false);
                  setQuickDeptName("");
                  setQuickDeptError("");
                }}
                disabled={isAddingQuickDept}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isAddingQuickDept || !quickDeptName.trim()}
                className="bg-maroon hover:bg-maroon-dark text-white"
              >
                {isAddingQuickDept ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Adding...
                  </>
                ) : (
                  "Add & Select"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
