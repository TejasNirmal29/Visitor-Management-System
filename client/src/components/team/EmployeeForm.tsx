import { useEffect } from "react";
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
} from "@/lib/features/employee/employeeApi";

import { z } from "zod";

import { zodResolver } from "@hookform/resolvers/zod";
import { employeeSchema } from "@/schema/employeeSchema";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import type { Department } from "@/lib/features/visitor-check-in/visitorApi";
import { useGetOrganizationByIdQuery } from "@/lib/features/platform/platformApi";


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
  const { data: organization } = useGetOrganizationByIdQuery(organizationId, {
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

  const isLoading =
    isAdding || isUpdating;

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
    };
    try {
      if (
        isEdit &&
        employee
      ) {
        await updateEmployee({
          employee_id:
            employee.id,
          ...payload,
        }).unwrap();
      } else {
        await addEmployee(
          payload
        ).unwrap();
      }

      reset();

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
    </Sheet>
  );
}
