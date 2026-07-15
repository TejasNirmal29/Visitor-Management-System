import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { CustomInputField, SelectField } from "@/components/form/FormFields";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import {
  createOrganizationSchema,
  slugifyOrgName,
  type CreateOrganizationFormValues,
} from "@/schema/createOrganizationSchema";
import { toast } from "sonner";

export default function CreateOrganizationPage() {
  const navigate = useNavigate();
  const { createOrganization, plans } = useDemoSaaS();
  const [showPassword, setShowPassword] = useState(false);
  const slugTouchedRef = useRef(false);

  const { control, handleSubmit, setValue, watch } =
    useForm<CreateOrganizationFormValues>({
      resolver: zodResolver(createOrganizationSchema),
      defaultValues: {
        name: "",
        slug: "",
        contact: "",
        phone: "",
        address: "",
        city: "",
        state: "",
        country: "India",
        pincode: "",
        gstin: "",
        plan_id: "plan-basic",
        admin_first_name: "",
        admin_last_name: "",
        admin_email: "",
        admin_phone: "",
        admin_password: "",
      },
    });

  const name = watch("name");
  const plan_id = watch("plan_id");
  console.log(plan_id);
  

  useEffect(() => {
    if (slugTouchedRef.current) return;
    const next = slugifyOrgName(name || "");
    setValue("slug", next, { shouldValidate: !!next });
  }, [name, setValue]);

  const onSubmit = (data: CreateOrganizationFormValues) => {
    const org = createOrganization({
      name: data.name,
      slug: data.slug,
      contact: data.contact,
      phone: data.phone,
      address: data.address || "",
      city: data.city,
      state: data.state,
      country: data.country,
      pincode: data.pincode,
      gstin: data.gstin || "",
      plan_id: data.plan_id,
      admin: {
        first_name: data.admin_first_name,
        last_name: data.admin_last_name,
        email: data.admin_email,
        phone: data.admin_phone,
      },
    });

    toast.success(
      `Organization "${org.name}" created with admin ${data.admin_email} (demo)`,
    );
    navigate(`/admin/organizations/${org.id}`);
  };

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin/organizations"
        heading="Create Organization"
        subh="Organization details and first org admin account"
      />

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="px-4 lg:px-10 py-6 max-w-3xl mx-auto space-y-4"
      >
        {/* Organization details */}
        <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-gray-800">
              Organization details
            </h2>
            <p className="text-xs text-muted-foreground">
              Company info and subscription plan
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <CustomInputField
              name="name"
              label="Organization name"
              control={control}
              placeholder="Acme Corp"
              className="sm:col-span-2"
            />
            <div
              className="space-y-1"
              onFocusCapture={() => {
                slugTouchedRef.current = true;
              }}
            >
              <CustomInputField
                name="slug"
                label="Slug"
                control={control}
                placeholder="acme-corp"
                inputClassName="lowercase"
              />
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
                Choose carefully — you won’t be able to change the slug later.
                It becomes part of this org’s public visitor check-in and
                employee pre-schedule URLs.
              </p>
            </div>
            <SelectField
              name="plan_id"
              label="Plan"
              control={control}
              options={plans
                .filter((p) => p.is_active)
                .map((p) => ({
                  label: `${p.name} - ${p.no_users != null ? p.no_users : "Unlimited"} users - ${p.storage_gb != null ? p.storage_gb + " GB" : "Custom"} storage`,
                  value: p.id,
                }))}
            />
            <CustomInputField
              name="contact"
              label="Contact person"
              control={control}
              placeholder="Full name"
            />
            <CustomInputField
              name="phone"
              label="Organization phone"
              control={control}
              placeholder="10-digit phone"
            />
            <CustomInputField
              name="gstin"
              label="GSTIN"
              control={control}
              placeholder="Optional"
              required={false}
            />
            <CustomInputField
              name="address"
              label="Address"
              control={control}
              placeholder="Street address"
              className="sm:col-span-2"
              required={false}
            />
            <CustomInputField name="city" label="City" control={control} />
            <CustomInputField name="state" label="State" control={control} />
            <CustomInputField name="country" label="Country" control={control} />
            <CustomInputField name="pincode" label="Pincode" control={control} />
          </div>
        </div>

        {/* Org admin details */}
        <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-gray-800">
              Org admin details
            </h2>
            <p className="text-xs text-muted-foreground">
              First admin account for this organization
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <CustomInputField
              name="admin_first_name"
              label="First name"
              control={control}
              placeholder="Aman"
            />
            <CustomInputField
              name="admin_last_name"
              label="Last name"
              control={control}
              placeholder="Shah"
            />
            <CustomInputField
              name="admin_email"
              label="Email"
              type="email"
              control={control}
              placeholder="admin@acme.com"
            />
            <CustomInputField
              name="admin_phone"
              label="Phone"
              control={control}
              placeholder="10-digit phone"
            />
            <CustomInputField
              name="admin_password"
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
        </div>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/admin/organizations")}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            className="bg-maroon hover:bg-maroon-dark text-white"
          >
            Create organization
          </Button>
        </div>
      </form>
    </section>
  );
}
