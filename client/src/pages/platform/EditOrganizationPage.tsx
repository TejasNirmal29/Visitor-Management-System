import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { CustomInputField, SelectField } from "@/components/form/FormFields";
import {
  useGetAllPlansQuery,
  useGetOrganizationByIdQuery,
  useUpdateOrganizationMutation,
  type ApiOrganization,
} from "@/lib/features/platform/platformApi";
import {
  editOrganizationSchema,
  type EditOrganizationFormValues,
} from "@/schema/createOrganizationSchema";
import { notify } from "@/lib/utils/toasts";

function orgToFormValues(org: ApiOrganization): EditOrganizationFormValues {
  return {
    name: org.name,
    slug: org.slug,
    planId: org.plan_id,
    subscriptionEndsOn: org.subscription_ends_on?.slice(0, 10) || "",
    email: org.email,
    phone: org.phone,
    gstin: org.gstin || "",
    address: org.address || "",
    city: org.city,
    state: org.state,
    country: org.country,
    pincode: org.pincode || "",
  };
}

function EditOrganizationForm({ org }: { org: ApiOrganization }) {
  const navigate = useNavigate();
  const { data: plans = [], isLoading: plansLoading } = useGetAllPlansQuery();
  const [updateOrganization, { isLoading: isUpdating }] =
    useUpdateOrganizationMutation();

  const activePlans = useMemo(() => {
    const list = plans.filter((plan) => plan.is_active || plan.id === org.plan_id);
    const seen = new Set<string>();
    const unique: typeof plans = [];
    for (const p of list) {
      if (p.id === org.plan_id) {
        unique.push(p);
        seen.add(`${(p.code || p.name).toLowerCase()}_${p.billing_interval || "month"}_${p.is_public !== false}`);
        continue;
      }
      const key = `${(p.code || p.name).toLowerCase()}_${p.billing_interval || "month"}_${p.is_public !== false}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(p);
      }
    }
    return unique;
  }, [plans, org.plan_id]);

  const { control, handleSubmit, reset, watch } = useForm<EditOrganizationFormValues>({
    resolver: zodResolver(editOrganizationSchema),
    defaultValues: orgToFormValues(org),
  });

  const planId = watch("planId");
  const selectedPlan = activePlans.find((p) => p.id === planId);
  const planIncludesPreschedule = Boolean(
    selectedPlan?.features.includes("pre_schedule_check_in"),
  );
  const currentPeriodEnd = org.subscription_current_end
    ? new Date(org.subscription_current_end).getTime()
    : null;
  const savedAccessEnd = org.subscription_ends_on
    ? new Date(`${org.subscription_ends_on.slice(0, 10)}T00:00:00Z`)
    : null;
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  const savedPeriodIsActive = Boolean(savedAccessEnd && savedAccessEnd >= todayUtc);
  const providerPeriodIsActive = Boolean(
    ["authenticated", "active", "trial"].includes(org.subscription_status ?? "") &&
      (currentPeriodEnd != null
        ? currentPeriodEnd >= Date.now()
        : !savedAccessEnd || savedPeriodIsActive),
  );
  const currentPlanPeriodIsActive = savedPeriodIsActive || providerPeriodIsActive;
  const [forceOverride, setForceOverride] = useState(false);

  const selectablePlans = activePlans.filter((plan) => {
    if (plan.id === org.plan_id) return true;
    if (plan.code?.toLowerCase() === "enterprise" && plan.is_public === false && !forceOverride) return false;
    return !currentPlanPeriodIsActive || forceOverride;
  });
  const activePeriodEnd = currentPeriodEnd != null && currentPeriodEnd >= Date.now()
    ? new Date(currentPeriodEnd)
    : savedPeriodIsActive ? savedAccessEnd : null;
  const activePeriodEndLabel = activePeriodEnd
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(activePeriodEnd)
    : null;

  useEffect(() => {
    reset(orgToFormValues(org));
  }, [org, reset]);

  const onSubmit = async (data: EditOrganizationFormValues) => {
    const { slug, ...body } = data;
    void slug;
    try {
      const result = await updateOrganization({
        id: org.id,
        body: { ...body, force_plan_override: forceOverride },
      }).unwrap();
      notify.success(result.data.enterprise_upgrade_offer_reused
        ? "This Enterprise quote already has a checkout in progress. The existing offer was kept; no duplicate was created."
        : result.data.enterprise_upgrade_offer_created
        ? "Enterprise quote prepared. The organization keeps its current plan until the customer authorizes the upgrade."
        : "Organization updated successfully.");
      navigate(`/admin/organizations/${org.id}`);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      notify.error(response.data?.message || "Could not update organization.");
    }
  };

  return (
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
          <div className="space-y-1">
            <CustomInputField
              name="slug"
              label="Slug"
              control={control}
              placeholder="acme-corp"
              inputClassName="lowercase"
              disabled
            />
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
              Slug cannot be changed after create. It is used in this org&apos;s
              public visitor check-in
              {planIncludesPreschedule
                ? " and employee pre-schedule URLs."
                : " URL."}
            </p>
          </div>
          <SelectField
            name="planId"
            label="Plan"
            control={control}
            disabled={plansLoading || selectablePlans.length === 0}
            options={selectablePlans.map((p) => ({
              label: `${p.name} · ₹${Number(p.currency_prices?.INR ?? p.price).toLocaleString()} / organization / ${p.billing_interval} · ${p.no_users != null ? `Up to ${p.no_users}` : "Customized"} users · ${p.no_org_admins != null ? p.no_org_admins : "Customized"} super admins · ${p.no_visitors != null ? `${p.no_visitors.toLocaleString()} visitors/month` : "Unlimited visitors"} · Customized secure storage`,
              value: p.id,
            }))}
          />
          {currentPlanPeriodIsActive && (
            <div className="-mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 sm:col-span-2 space-y-2">
              <p>
                This organization’s current plan is still active{activePeriodEndLabel ? ` through ${activePeriodEndLabel}` : " for its current billing period"}.
              </p>
              <label className="flex items-center gap-2 cursor-pointer font-medium text-amber-950 pt-1.5 border-t border-amber-200">
                <input
                  type="checkbox"
                  checked={forceOverride}
                  onChange={(e) => setForceOverride(e.target.checked)}
                  className="rounded border-amber-400 text-maroon focus:ring-maroon size-3.5"
                />
                <span>Allow administrative plan override (e.g. offline bank payment, sponsored grant, or direct contract)</span>
              </label>
              {forceOverride && (
                <p className="text-[11px] text-amber-800">
                  ⚠️ Applying a different plan will immediately update the package limits and cancel any running automated Razorpay mandate.
                </p>
              )}
            </div>
          )}
          <div>
            <CustomInputField
              name="subscriptionEndsOn"
              label="Subscription ends on"
              type="date"
              control={control}
              required={false}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Set an end date to send renewal reminders. Leave blank for no scheduled end date.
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

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(`/admin/organizations/${org.id}`)}
          disabled={isUpdating}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isUpdating || plansLoading || activePlans.length === 0}
          className="bg-maroon hover:bg-maroon-dark text-white"
        >
          {isUpdating && <Loader2 className="animate-spin" />}
          Save changes
        </Button>
      </div>
    </form>
  );
}

export default function EditOrganizationPage() {
  const { id } = useParams<{ id: string }>();
  const {
    data: org,
    isLoading,
    isError,
  } = useGetOrganizationByIdQuery(id!, { skip: !id });

  if (!id) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/organizations"
          heading="Edit Organization"
          subh="Not found"
        />
        <p className="p-6 text-center text-muted-foreground">
          Invalid organization id.{" "}
          <Link to="/admin/organizations" className="text-maroon underline">
            Back to list
          </Link>
        </p>
      </section>
    );
  }

  if (isLoading) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/organizations"
          heading="Edit Organization"
          subh="Loading organization details"
        />
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-maroon" />
        </div>
      </section>
    );
  }

  if (isError || !org) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/organizations"
          heading="Edit Organization"
          subh="Not found"
        />
        <p className="p-6 text-center text-muted-foreground">
          Organization not found.{" "}
          <Link to="/admin/organizations" className="text-maroon underline">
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
        to={`/admin/organizations/${org.id}`}
        heading="Edit Organization"
        subh="Update organization details"
      />
      <EditOrganizationForm key={org.id} org={org} />
    </section>
  );
}
