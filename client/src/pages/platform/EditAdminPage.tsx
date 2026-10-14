import { Link, useNavigate, useParams } from "react-router-dom";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { CustomInputField } from "@/components/form/FormFields";
import {
  useGetSuperAdminByIdQuery,
  useUpdateAdminMutation,
} from "@/lib/features/platform/platformApi";
import {
  editPlatformAdminSchema,
  type EditPlatformAdminFormValues,
} from "@/schema/platformAdminSchema";
import type { PlatformAdmin } from "@/data/saasModels";
import { notify } from "@/lib/utils/toasts";

function adminToFormValues(admin: PlatformAdmin): EditPlatformAdminFormValues {
  return {
    first_name: admin.first_name,
    last_name: admin.last_name,
    email: admin.email,
    phone: admin.phone,
    birth_date: admin.birth_date || "",
  };
}

function EditAdminForm({ admin }: { admin: PlatformAdmin }) {
  const navigate = useNavigate();
  const [updateAdmin, { isLoading }] = useUpdateAdminMutation();

  const { control, handleSubmit, reset, setError } = useForm<EditPlatformAdminFormValues>({
    resolver: zodResolver(editPlatformAdminSchema),
    defaultValues: adminToFormValues(admin),
  });

  useEffect(() => {
    reset(adminToFormValues(admin));
  }, [admin, reset]);

  const onSubmit = async (data: EditPlatformAdminFormValues) => {
    try {
      await updateAdmin({
        id: admin.id,
        body: {
          first_name: data.first_name.trim(),
          last_name: data.last_name.trim(),
          email: data.email.trim().toLowerCase(),
          phone: data.phone.trim(),
          birth_date: data.birth_date?.trim() || null,
        },
      }).unwrap();
      notify.success("Admin updated successfully.");
      navigate("/admin/admins");
    } catch (error) {
      console.error("Could not update platform admin", error);
      const failure = error as { status?: unknown; data?: { message?: unknown } };
      const message = typeof failure.data?.message === "string" ? failure.data.message : "";
      if (failure.status === 409) {
        setError("email", { type: "server", message: "This email or phone number is already in use." });
        setError("phone", { type: "server", message: "This email or phone number is already in use." });
      } else if (failure.status === 400 && /first name/i.test(message)) {
        setError("first_name", { type: "server", message });
      } else if (failure.status === 400 && /last name/i.test(message)) {
        setError("last_name", { type: "server", message });
      } else if (failure.status === 400 && /phone/i.test(message)) {
        setError("phone", { type: "server", message });
      } else if (failure.status === 400 && /email/i.test(message)) {
        setError("email", { type: "server", message });
      } else {
        notify.error("Could not update admin. Please try again.");
      }
    }
  };

  return (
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
          Save changes
        </Button>
      </div>
    </form>
  );
}

export default function EditAdminPage() {
  const { id } = useParams<{ id: string }>();
  const {
    data: admin,
    isLoading,
    isError,
  } = useGetSuperAdminByIdQuery(id!, { skip: !id });

  if (isLoading) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/admins"
          heading="Edit Admin"
          subh="Loading…"
        />
        <p className="p-6 text-center text-muted-foreground">Loading…</p>
      </section>
    );
  }

  if (isError || !admin) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/admins"
          heading="Edit Admin"
          subh="Not found"
        />
        <p className="p-6 text-center text-muted-foreground">
          Admin not found.{" "}
          <Link to="/admin/admins" className="text-maroon underline">
            Back to list
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin/admins"
        heading="Edit Admin"
        subh={`Update ${admin.first_name} ${admin.last_name}`}
      />
      <EditAdminForm admin={admin} />
    </section>
  );
}
