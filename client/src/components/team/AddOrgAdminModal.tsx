import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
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
import { useAddOrganizationAdminMutation } from "@/lib/features/employee/employeeApi";
import {
  addOrgAdminSchema,
  type AddOrgAdminFormValues,
} from "@/schema/orgAdminSchema";

type AddOrgAdminModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const emptyValues: AddOrgAdminFormValues = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
};

function getFieldError(error: unknown) {
  const message = (error as { data?: { message?: string } })?.data?.message || "Could not save this admin. Please try again.";
  const field = /first name/i.test(message) ? "first_name"
    : /last name/i.test(message) ? "last_name"
      : /phone/i.test(message) ? "phone" : "email";
  return { field: field as "first_name" | "last_name" | "phone" | "email", message };
}

export default function AddOrgAdminModal({
  open,
  onOpenChange,
}: AddOrgAdminModalProps) {
  const [addOrgAdmin, { isLoading }] = useAddOrganizationAdminMutation();

  const { control, handleSubmit, reset, setError } = useForm<AddOrgAdminFormValues>({
    resolver: zodResolver(addOrgAdminSchema),
    defaultValues: emptyValues,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      reset(emptyValues);
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = async (data: AddOrgAdminFormValues) => {
    try {
      await addOrgAdmin({
        first_name: data.first_name.trim(),
        last_name: data.last_name.trim(),
        email: data.email.trim().toLowerCase(),
        phone: data.phone,
      }).unwrap();
      toast.success("Organization admin created successfully");
      onOpenChange(false);
    } catch (error) {
      console.error("Could not add organization admin", error);
      const fieldError = getFieldError(error);
      setError(fieldError.field, { type: "server", message: fieldError.message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus size={18} className="text-maroon" />
            Add organization admin
          </DialogTitle>
          <DialogDescription>
            Create another admin for your organization. They will receive an
            email with instructions to set their password.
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
              // className="sm:col-span-2"
            />
            <CustomInputField
              name="phone"
              label="Phone"
              control={control}
              placeholder="10-digit phone"
              // className="sm:col-span-2"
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
              disabled={isLoading}
              className="bg-maroon hover:bg-maroon-dark text-white"
            >
              {isLoading && <Loader2 className="animate-spin" />}
              Add admin
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
