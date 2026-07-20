import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { CustomInputField } from "@/components/form/FormFields";
import { useSignUpMutation } from "@/lib/features/auth/authApi";
import {
  createPlatformAdminSchema,
  type CreatePlatformAdminFormValues,
} from "@/schema/platformAdminSchema";

export default function CreateAdminPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [signUp, { isLoading }] = useSignUpMutation();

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

  const onSubmit = async (data: CreatePlatformAdminFormValues) => {
    try {
      await signUp({
        first_name: data.first_name.trim(),
        last_name: data.last_name.trim(),
        email: data.email.trim().toLowerCase(),
        phone: data.phone.trim(),
        password: data.password,
        birth_date: data.birth_date?.trim() || null,
        role: "super_admin",
      }).unwrap();

      // toast.success(
      //   response?.message ||
      //     `Admin "${data.first_name}" created successfully`,
      // );
      navigate("/admin/admins");
    } catch (error) {
      console.error("Could not create platform admin", error);
    }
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

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/admin/admins")}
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
            Create admin
          </Button>
        </div>
      </form>
    </section>
  );
}
