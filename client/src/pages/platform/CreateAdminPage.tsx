import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { CustomInputField } from "@/components/form/FormFields";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import {
  createPlatformAdminSchema,
  type CreatePlatformAdminFormValues,
} from "@/schema/platformAdminSchema";
import { toast } from "sonner";

export default function CreateAdminPage() {
  const navigate = useNavigate();
  const { createPlatformAdmin, platformAdmins } = useDemoSaaS();
  const [showPassword, setShowPassword] = useState(false);

  const { control, handleSubmit } = useForm<CreatePlatformAdminFormValues>({
    resolver: zodResolver(createPlatformAdminSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      email: "",
      phone: "",
      password: "",
      birth_date: "",
    },
  });

  const onSubmit = (data: CreatePlatformAdminFormValues) => {
    if (
      platformAdmins.some(
        (a) => a.email.toLowerCase() === data.email.toLowerCase(),
      )
    ) {
      toast.error("An admin with this email already exists");
      return;
    }

    const admin = createPlatformAdmin({first_name: data.first_name, last_name: data.last_name, email: data.email, phone: data.phone, birth_date: data.birth_date || "", password: data.password});
    toast.success(`Admin "${admin.first_name}" created (demo)`);
    navigate("/admin/admins");
  };

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin/admins"
        heading="Create Admin"
        subh="Add a platform super admin account"
      />

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="px-4 lg:px-10 py-6 max-w-2xl mx-auto space-y-4"
      >
        <div className="bg-white border rounded-2xl p-4 lg:p-6 grid gap-3 sm:grid-cols-2">
          <CustomInputField
            name="first_name"
            label="First name"
            control={control}
            placeholder="Platform"
          />
          <CustomInputField
            name="last_name"
            label="Last name"
            control={control}
            placeholder="Admin"
          />
          <CustomInputField
            name="email"
            label="Email"
            type="email"
            control={control}
            placeholder="admin@iravya.com"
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
          <CustomInputField
            name="password"
            label="Password"
            type={showPassword ? "text" : "password"}
            control={control}
            placeholder="Min 6 characters"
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
        </div>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/admin/admins")}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            className="bg-maroon hover:bg-maroon-dark text-white"
          >
            Create admin
          </Button>
        </div>
      </form>
    </section>
  );
}
