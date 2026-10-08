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
  useGetEmployeeVehiclesForUserQuery,
} from "@/lib/features/employee/employeeApi";

import { z } from "zod";

import { zodResolver } from "@hookform/resolvers/zod";
import { employeeSchema } from "@/schema/employeeSchema";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import type { Department } from "@/lib/features/visitor-check-in/visitorApi";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";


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

  const {
    control,
    handleSubmit,
    reset,
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(
      employeeSchema
    ),
    defaultValues: {
      first_name: "",
      last_name: "",
      birth_date: undefined,
      email: "",
      phone: "",
      department: "",
      position: "",
      role: "employee",
    },
  });

  const [
    addEmployee,
    { isLoading: isAdding },
  ] = useAddEmployeeMutation();

  const [
    updateEmployee,
    { isLoading: isUpdating },
  ] = useUpdateEmployeeMutation();
  const [addEmployeeVehicle, { isLoading: isAddingVehicle }] = useAddEmployeeVehicleMutation();
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [pendingVehicles, setPendingVehicles] = useState<VehiclePayload[]>([]);
  const [vehicleDraft, setVehicleDraft] = useState<VehiclePayload>({ vehicle_type: "car", vehicle_number: "" });
  const [vehicleSaveMessage, setVehicleSaveMessage] = useState("");
  const { data: existingVehiclesResponse, isLoading: areExistingVehiclesLoading } = useGetEmployeeVehiclesForUserQuery(employee?.id || "", {
    skip: !open || !isEdit || !employee?.id,
  });
  const existingVehicles = existingVehiclesResponse?.data || [];

  const isLoading =
    isAdding || isUpdating || isAddingVehicle;

  // ── Prefill ───────────────────────────────
  useEffect(() => {
    if (employee && isEdit) {
      const names =
        employee.full_name?.split(
          " "
        ) || [];

      reset({
        first_name:
          names[0] || "",

        last_name:
          names[1] || "",

        email:
          employee.email || "",

        phone:
          employee.phone || "",

        birth_date: employee.birth_date
          ? new Date(employee.birth_date)
          : undefined,

        department:
          employee.department || "",

        position:
          employee.position || "",

        role:
          employee.role || "employee",
      });
      setPendingVehicles([]);
    } else {
      reset({
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        birth_date: undefined,
        department: "",
        position: "",
        role: "employee",
      });
      setPendingVehicles([]);
    }
  }, [
    employee,
    isEdit,
    reset,
    open,
  ]);

  // ── Submit ───────────────────────────────
  const onSubmit = async (
    values: EmployeeFormValues
  ) => {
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

      reset();
      setPendingVehicles([]);

      onClose(false);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onClose}
    >
      <SheetContent className="w-full overflow-hidden bg-white p-0 sm:max-w-2xl lg:max-w-3xl">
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
              <SelectField<EmployeeFormValues>
                name="department"
                label="Department (optional)"
                control={control}
                placeholder="Select department"
                required={false}
                options={departments.map((department) => ({
                  label: department.name,
                  value: department.id,
                }))}
              />
            </div>

            <SelectField<EmployeeFormValues>
              name="role"
              label="Role (optional)"
              control={control}
              required={false}
              options={[
                { label: "Employee", value: "employee" },
                { label: "User", value: "user" },
              ]}
            />

            <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><CarFront className="h-4 w-4 text-maroon" />Employee vehicles</h3>
                  <p className="mt-1 text-xs text-slate-500">Register one or more vehicles assigned to this employee.</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => { setVehicleSaveMessage(""); setVehicleDialogOpen(true); }}><Plus className="mr-1 h-4 w-4" />Add vehicle</Button>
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
      <Dialog open={vehicleDialogOpen} onOpenChange={setVehicleDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Add employee vehicle</DialogTitle><DialogDescription>Vehicle details are stored separately from visitor vehicle history.</DialogDescription></DialogHeader>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">Vehicle type<select className="h-10 w-full rounded-md border px-3 font-normal" value={vehicleDraft.vehicle_type} onChange={(e) => setVehicleDraft((v) => ({ ...v, vehicle_type: e.target.value }))}>{["car", "motorcycle", "scooter", "van", "truck", "other"].map((type) => <option key={type} value={type}>{type[0].toUpperCase() + type.slice(1)}</option>)}</select></label>
            <label className="space-y-1 text-sm font-medium">Vehicle number *<input autoFocus maxLength={64} className="h-10 w-full rounded-md border px-3 font-normal uppercase" placeholder="e.g. KA01AB1234" value={vehicleDraft.vehicle_number} onChange={(e) => setVehicleDraft((v) => ({ ...v, vehicle_number: e.target.value.toUpperCase() }))} /></label>
            <label className="space-y-1 text-sm font-medium">Make<input maxLength={100} className="h-10 w-full rounded-md border px-3 font-normal" placeholder="Manufacturer" value={vehicleDraft.make || ""} onChange={(e) => setVehicleDraft((v) => ({ ...v, make: e.target.value }))} /></label>
            <label className="space-y-1 text-sm font-medium">Model<input maxLength={100} className="h-10 w-full rounded-md border px-3 font-normal" placeholder="Model" value={vehicleDraft.model || ""} onChange={(e) => setVehicleDraft((v) => ({ ...v, model: e.target.value }))} /></label>
            <label className="space-y-1 text-sm font-medium">Color<input maxLength={50} className="h-10 w-full rounded-md border px-3 font-normal" placeholder="Color" value={vehicleDraft.color || ""} onChange={(e) => setVehicleDraft((v) => ({ ...v, color: e.target.value }))} /></label>
            <label className="space-y-1 text-sm font-medium sm:col-span-2">Notes<textarea maxLength={500} rows={2} className="w-full rounded-md border px-3 py-2 font-normal" value={vehicleDraft.notes || ""} onChange={(e) => setVehicleDraft((v) => ({ ...v, notes: e.target.value }))} /></label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isAddingVehicle} onClick={() => setVehicleDialogOpen(false)}>Close</Button>
            <Button type="button" disabled={!vehicleDraft.vehicle_number.trim() || isAddingVehicle} className="bg-maroon hover:bg-maroon-dark" onClick={async () => {
              const nextVehicle = { ...vehicleDraft, vehicle_number: vehicleDraft.vehicle_number.trim().toUpperCase() };
              if (isEdit && employee) {
                try {
                  await addEmployeeVehicle({ userId: employee.id, vehicle: nextVehicle }).unwrap();
                  setVehicleSaveMessage(`${nextVehicle.vehicle_number} saved to this employee.`);
                  setVehicleDraft({ vehicle_type: "car", vehicle_number: "" });
                } catch (error) {
                  console.error(error);
                }
                return;
              }
              setPendingVehicles((items) => [...items, nextVehicle]);
              setVehicleDraft({ vehicle_type: "car", vehicle_number: "" });
              setVehicleSaveMessage(`${nextVehicle.vehicle_number} will be saved when you add the employee.`);
            }}>{isAddingVehicle ? "Saving…" : isEdit ? "Save vehicle" : "Add vehicle"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
