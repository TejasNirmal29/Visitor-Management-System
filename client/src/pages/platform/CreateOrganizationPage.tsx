import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { CustomInputField, SelectField } from "@/components/form/FormFields";
import {
  useCreateOrganizationMutation,
  useGetAllPlansQuery,
} from "@/lib/features/platform/platformApi";
import {
  createOrganizationSchema,
  slugifyOrgName,
  type CreateOrganizationFormValues,
} from "@/schema/createOrganizationSchema";

export default function CreateOrganizationPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const slugTouchedRef = useRef(false);

  const { data: plans = [], isLoading: plansLoading } = useGetAllPlansQuery();
  const [createOrganization, { isLoading: isCreating }] =
    useCreateOrganizationMutation();

  const activePlans = useMemo(() => {
    const list = plans.filter((plan) => plan.is_active);
    const seen = new Set<string>();
    const unique: typeof plans = [];
    for (const p of list) {
      const key = `${(p.code || p.name).toLowerCase()}_${p.billing_interval || "month"}_${p.is_public !== false}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(p);
      }
    }
    return unique;
  }, [plans]);

  const { control, handleSubmit, setValue, watch } =
    useForm<CreateOrganizationFormValues>({
      resolver: zodResolver(createOrganizationSchema),
      defaultValues: {
        name: "",
        slug: "",
        planId: "",
        subscriptionEndsOn: "",
        email: "",
        phone: "",
        gstin: "",
        address: "",
        city: "",
        state: "",
        country: "India",
        pincode: "",
        admin_first_name: "",
        admin_last_name: "",
        admin_email: "",
        admin_phone: "",
        admin_password: "",
      },
    });

  const name = watch("name");
  const planId = watch("planId");
  const selectedPlan = activePlans.find((p) => p.id === planId);
  const planIncludesPreschedule = Boolean(
    selectedPlan?.features.includes("pre_schedule_check_in"),
  );

  useEffect(() => {
    if (slugTouchedRef.current) return;
    const next = slugifyOrgName(name || "");
    setValue("slug", next, { shouldValidate: !!next });
  }, [name, setValue]);

  useEffect(() => {
    if (!planId && activePlans.length > 0) {
      setValue("planId", activePlans[0].id, { shouldValidate: true });
    }
  }, [activePlans, planId, setValue]);

  const onSubmit = async (data: CreateOrganizationFormValues) => {
    try {
      const payload = {
        ...data,
        subscriptionEndsOn: data.subscriptionEndsOn || undefined,
      };
      const response = await createOrganization(payload).unwrap();
      const orgId = response.data?.organization?.id;
      // toast.success(
      //   response.message ||
      //     `Organization "${data.name}" created with admin ${data.admin_email}`,
      // );
      navigate(
        orgId ? `/admin/organizations/${orgId}` : "/admin/organizations",
      );
    } catch (error) {
      console.error("Could not create organization", error);
    }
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
                It becomes part of this org’s public visitor check-in
                {planIncludesPreschedule
                  ? " and employee pre-schedule URLs."
                  : " URL."}
              </p>
            </div>
            <SelectField
              name="planId"
              label="Plan"
              control={control}
              disabled={plansLoading || activePlans.length === 0}
              options={activePlans.map((p) => ({
                label: `${p.name} · ₹${Number(p.price).toLocaleString()} / organization / ${p.billing_interval} · ${p.no_users != null ? `Up to ${p.no_users}` : "Customized"} users · ${p.no_org_admins != null ? p.no_org_admins : "Customized"} super admins · ${p.no_visitors != null ? `${p.no_visitors.toLocaleString()} visitors/month` : "Unlimited visitors"} · Customized secure storage`,
                value: p.id,
              }))}
            />
            <div>
              <CustomInputField
                name="subscriptionEndsOn"
                label="Subscription ends on (optional)"
                type="date"
                control={control}
                required={false}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                {selectedPlan && Number(selectedPlan.price) === 0
                  ? "For ₹0 custom plans, leaving this blank automatically grants 1 year of active access. You can specify a custom expiry date if desired."
                  : "Set a valid-through date (e.g. 6/8/12 months ahead). If left blank, uses the plan's default trial days."}
              </p>
            </div>
            <CustomInputField
              name="email"
              label="Organization email"
              type="email"
              control={control}
              placeholder="hello@acme.com"
            />
            <CustomInputField
              name="phone"
              label="Organization phone"
              control={control}
              placeholder="Phone number"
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
              placeholder="Phone number"
            />
            <CustomInputField
              name="admin_password"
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
        </div>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/admin/organizations")}
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isCreating || plansLoading || activePlans.length === 0}
            className="bg-maroon hover:bg-maroon-dark text-white"
          >
            {isCreating && <Loader2 className="animate-spin" />}
            Create organization
          </Button>
        </div>
      </form>
    </section>
  );
}
