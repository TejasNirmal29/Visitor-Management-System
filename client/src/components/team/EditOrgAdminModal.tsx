import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserCog } from "lucide-react";
import { notify as toast } from "@/lib/utils/toasts";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CustomInputField } from "@/components/form/FormFields";
import { useUpdateOrganizationAdminMutation } from "@/lib/features/employee/employeeApi";
import type { Employee } from "@/lib/features/employee/employeeApi";
import {
  editOrgAdminSchema,
  type EditOrgAdminFormValues,
} from "@/schema/orgAdminSchema";

type EditOrgAdminModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  admin: Employee | null;
};

function toFormValues(admin: Employee): EditOrgAdminFormValues {
  const names = admin.full_name?.trim().split(/\s+/) || [];
  const birth =
    admin.birth_date && String(admin.birth_date).trim()
      ? String(admin.birth_date).slice(0, 10)
      : "";

  return {
    first_name: names[0] || "",
    last_name: names.slice(1).join(" ") || "",
    email: admin.email || "",
    phone: admin.phone || "",
    birth_date: birth,
  };
}

export default function EditOrgAdminModal({
  open,
  onOpenChange,
  admin,
}: EditOrgAdminModalProps) {
  const [updateAdmin, { isLoading }] = useUpdateOrganizationAdminMutation();

  const { control, handleSubmit, reset, setError } = useForm<EditOrgAdminFormValues>({
    resolver: zodResolver(editOrgAdminSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      email: "",
      phone: "",
      birth_date: "",
    },
  });

  useEffect(() => {
    if (open && admin) reset(toFormValues(admin));
  }, [open, admin, reset]);

  const onSubmit = async (data: EditOrgAdminFormValues) => {
    if (!admin) return;
    const adminId = admin.user_id || admin.id;

    try {
      await updateAdmin({
        id: adminId,
        body: {
          first_name: data.first_name.trim(),
          last_name: data.last_name.trim(),
          email: data.email.trim().toLowerCase(),
          phone: data.phone,
          birth_date: data.birth_date?.trim() || null,
        },
      }).unwrap();
      toast.success("Organization admin updated successfully");
      onOpenChange(false);
    } catch (error) {
      console.error("Could not update organization admin", error);
      const message = (error as { data?: { message?: string } })?.data?.message || "Could not update this admin. Please try again.";
      const field = /first name/i.test(message) ? "first_name"
        : /last name/i.test(message) ? "last_name"
          : /phone/i.test(message) ? "phone" : "email";
      setError(field, { type: "server", message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCog size={18} className="text-maroon" />
            Edit organization admin
          </DialogTitle>
          <DialogDescription>
            Update this admin&apos;s account details.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <CustomInputField
              name="first_name"
              label="First name"
              control={control}
              placeholder="Jane"
            />
            <CustomInputField
              name="last_name"
              label="Last name"
              control={control}
              placeholder="Doe"
            />
            <CustomInputField
              name="email"
              label="Email"
              type="email"
              control={control}
              placeholder="jane@acme.com"
              className="sm:col-span-2"
            />
            <CustomInputField
              name="phone"
              label="Phone"
              control={control}
              placeholder="10-digit phone"
            />
            <CustomInputField
              name="birth_date"
              label="Date of birth"
              type="date"
              control={control}
              required={false}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !admin}
              className="bg-maroon hover:bg-maroon-dark text-white"
            >
              {isLoading && <Loader2 className="animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
