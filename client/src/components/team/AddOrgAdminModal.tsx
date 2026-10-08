import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSelector } from "react-redux";
import { Eye, EyeOff, Loader2, UserPlus } from "lucide-react";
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
import { selectUser } from "@/lib/features/auth/authSlice";
import { useAddOrgAdminMutation } from "@/lib/features/platform/platformApi";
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
  password: "",
};

export default function AddOrgAdminModal({
  open,
  onOpenChange,
}: AddOrgAdminModalProps) {
  const user = useSelector(selectUser);
  const [showPassword, setShowPassword] = useState(false);
  const [addOrgAdmin, { isLoading }] = useAddOrgAdminMutation();

  const { control, handleSubmit, reset } = useForm<AddOrgAdminFormValues>({
    resolver: zodResolver(addOrgAdminSchema),
    defaultValues: emptyValues,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      reset(emptyValues);
      setShowPassword(false);
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = async (data: AddOrgAdminFormValues) => {
    const organizationId = user?.organization_id;
    if (!organizationId) return;

    try {
      await addOrgAdmin({
        first_name: data.first_name.trim(),
        last_name: data.last_name.trim(),
        email: data.email.trim().toLowerCase(),
        phone: data.phone.trim(),
        password: data.password,
        organization_id: organizationId,
      }).unwrap();
      onOpenChange(false);
    } catch (error) {
      console.error("Could not add organization admin", error);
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
            Create another admin for your organization. Credentials are emailed
            to them automatically.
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
            <CustomInputField
              name="password"
              label="Password"
              type={showPassword ? "text" : "password"}
              control={control}
              placeholder="e.g. Pass@123"
              className="sm:col-span-2"
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="flex items-center text-gray-400 hover:text-maroon"
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              }
            />
            <p className="sm:col-span-2 text-[11px] text-muted-foreground -mt-1">
              At least 6 characters, one uppercase letter, and one special
              character (!@#$%^&*).
            </p>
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
              disabled={isLoading || !user?.organization_id}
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
