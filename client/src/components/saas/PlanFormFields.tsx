import { Controller, type Control, type UseFormSetValue } from "react-hook-form";
import { CustomInputField, SelectField, FormLabel } from "@/components/form/FormFields";
import {
  PLAN_FEATURE_OPTIONS,
  SUPPORT_OPTIONS,
  type PlanFeatureKey,
} from "@/data/saasModels";
import type { PlanFormValues } from "@/schema/planSchema";

type Props = {
  control: Control<PlanFormValues>;
  setValue: UseFormSetValue<PlanFormValues>;
  showRazorpayLinkField?: boolean;
};

function FeatureCheckboxes({ control }: Pick<Props, "control">) {
  const groups = PLAN_FEATURE_OPTIONS.reduce<
    Record<string, typeof PLAN_FEATURE_OPTIONS>
  >((acc, f) => {
    (acc[f.group] ||= []).push(f);
    return acc;
  }, {});

  return (
    <Controller
      name="features"
      control={control}
      render={({ field, fieldState }) => (
        <div className="space-y-3">
          {Object.entries(groups).map(([group, opts]) => (
            <div key={group}>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                {group}
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {opts.map((opt) => {
                  const checked = field.value?.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2 text-sm cursor-pointer rounded-lg border border-[#ececf5] px-3 py-2 hover:bg-muted/40"
                    >
                      <input
                        type="checkbox"
                        className="accent-[var(--color-maroon)] size-4"
                        checked={!!checked}
                        onChange={(e) => {
                          const next = new Set(field.value || []);
                          if (e.target.checked) next.add(opt.key);
                          else next.delete(opt.key);
                          field.onChange([...next] as PlanFeatureKey[]);
                        }}
                      />
                      {opt.label}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
          {fieldState.error && (
            <p className="text-xs text-red-500">{fieldState.error.message}</p>
          )}
        </div>
      )}
    />
  );
}

export default function PlanFormFields({ control, setValue, showRazorpayLinkField = false }: Props) {
  const applyTierPreset = (tier: "basic" | "business" | "enterprise") => {
    const presets = {
      basic: {
        name: "Basic",
        description: "Experience Visit MI firsthand with essential visitor management features before choosing the right plan for your organization.",
        price: 500,
        list_price: 1000,
        billing_interval: "month" as const,
        trial_days: 30,
        no_org_admins: 1,
        no_users: 10,
        no_branches: "",
        no_visitors: 1000,
        storage_gb: "",
        support: "48/hrs Support" as const,
        features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "role_based_access", "mfa_security"] as PlanFeatureKey[],
      },
      business: {
        name: "Business",
        description: "Advanced modules for growing organizations that need enhanced security, automation, and operational control.",
        price: 1000,
        list_price: 2000,
        billing_interval: "month" as const,
        trial_days: 0,
        no_org_admins: 5,
        no_users: 50,
        no_branches: "",
        no_visitors: 5000,
        storage_gb: "",
        support: "24/hrs Support" as const,
        features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat"] as PlanFeatureKey[],
      },
      enterprise: {
        name: "Enterprise",
        description: "A comprehensive, enterprise-grade solution with advanced integrations, analytics, customization, and maximum scalability.",
        price: 1500,
        list_price: 3000,
        billing_interval: "month" as const,
        trial_days: 0,
        no_org_admins: "",
        no_users: "",
        no_branches: "",
        no_visitors: "",
        storage_gb: "",
        support: "8/5 Dedicated Support" as const,
        features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat"] as PlanFeatureKey[],
      },
    };
    const preset = presets[tier];
    (Object.keys(preset) as Array<keyof typeof preset>).forEach((key) => {
      setValue(key as keyof PlanFormValues, preset[key] as never, { shouldDirty: true, shouldValidate: true });
    });
    setValue("type", tier, { shouldDirty: true, shouldValidate: true });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Plan details</h2>
          <p className="text-xs text-muted-foreground">
            Set the per-user price, billing interval, compare-at price and trial duration.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 p-3">
          <span className="text-xs text-gray-600">Fill from your tier:</span>
          {(["basic", "business", "enterprise"] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => applyTierPreset(tier)}
              className="rounded-md border border-[#e8e8f0] bg-white px-3 py-1.5 text-xs font-medium capitalize hover:border-maroon hover:text-maroon"
            >
              {tier}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <CustomInputField
            name="name"
            label="Plan name"
            control={control}
            placeholder="Basic"
            className="sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <CustomInputField
              name="type"
              label="Plan type key"
              control={control}
              placeholder="e.g. premium"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Use a lowercase identifier such as basic, business, enterprise, or premium.
            </p>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <FormLabel htmlFor="description" label="Description" />
            <Controller
              name="description"
              control={control}
              render={({ field, fieldState }) => (
                <>
                  <textarea
                    {...field}
                    id="description"
                    rows={3}
                    placeholder="Short marketing description"
                    className={`w-full rounded-md border px-3 py-2 text-sm bg-[#fafafa] ${
                      fieldState.error ? "border-red-500" : "border-[#e8e8f0]"
                    }`}
                  />
                  {fieldState.error && (
                    <p className="text-xs text-red-500">
                      {fieldState.error.message}
                    </p>
                  )}
                </>
              )}
            />
          </div>
          <CustomInputField
            name="price"
            label="Price per user (₹)"
            type="number"
            control={control}
            placeholder="0"
          />
          <SelectField
            name="billing_interval"
            label="Billing interval"
            control={control}
            options={[{ label: "Monthly", value: "month" }, { label: "Yearly", value: "year" }]}
          />
          <CustomInputField
            name="list_price"
            label="Regular price per user (₹, optional)"
            type="number"
            control={control}
            placeholder="Shown as crossed-out price"
            required={false}
          />
          <div>
            <CustomInputField
              name="trial_days"
              label="Free trial (days)"
              type="number"
              control={control}
              placeholder="0"
            />
            <p className="mt-1 text-xs text-gray-500">
              Saved with the plan. Automatic trial activation requires subscription checkout.
            </p>
          </div>
          <p className="sm:col-span-2 text-[11px] text-muted-foreground">
            The configured price is charged for each billable user for every selected billing interval.
          </p>
          {showRazorpayLinkField && <div className="sm:col-span-2">
            <CustomInputField name="razorpay_plan_id" label="Existing Razorpay plan ID (optional)" control={control} placeholder="plan_..." required={false} />
            <p className="mt-1 text-xs text-muted-foreground">Paste a plan created in your Razorpay Dashboard to link it instead of creating a duplicate. VisitMI checks its amount, currency, and billing interval before saving.</p>
          </div>}
          {/* <CustomInputField
            name="display_order"
            label="Display order"
            type="number"
            control={control}
            placeholder="1"
          /> */}
        </div>
      </div>

      <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Limits</h2>
          <p className="text-xs text-muted-foreground">
            Leave blank for no enforced cap. Enterprise admin capacity is customized; enter a negotiated cap when one applies. Platform admin accounts are not counted.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CustomInputField
            name="no_org_admins"
            label="Super admins / admin accounts"
            type="number"
            control={control}
            placeholder="Customized / unlimited"
            required={false}
          />
          <CustomInputField
            name="no_users"
            label="Users / Employees"
            type="number"
            control={control}
            placeholder="Unlimited"
            required={false}
          />
          <CustomInputField
            name="no_branches"
            label="Active branches (including main)"
            type="number"
            control={control}
            placeholder="Unlimited"
            required={false}
          />
          <div>
            <CustomInputField
              name="no_visitors"
              label="Visitor profiles per calendar month"
              type="number"
              control={control}
              placeholder="Unlimited / custom"
              required={false}
            />
            <p className="mt-1 text-xs text-gray-500">
              Counts new visitor profiles created in the current calendar month. Repeat visits by an existing profile do not use another slot.
            </p>
          </div>
          <CustomInputField
            name="storage_gb"
            label="Secure Storage (GB)"
            type="number"
            control={control}
            placeholder="Custom / unlimited"
            required={false}
          />
          <SelectField
            name="support"
            label="Support"
            control={control}
            options={SUPPORT_OPTIONS.map((s) => ({ label: s, value: s }))}
          />
        </div>
      </div>

      <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Features</h2>
          <p className="text-xs text-muted-foreground">
            Feature selections are saved with the plan. Live Chat is a catalog flag until its product module is available.
          </p>
        </div>
        <FeatureCheckboxes control={control} />
      </div>

      {/* <div className="bg-white border rounded-2xl p-4 lg:p-6">
        <Controller
          name="is_public"
          control={control}
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="accent-[var(--color-maroon)] size-4"
                checked={field.value}
                onChange={(e) => field.onChange(e.target.checked)}
              />
              Show on public pricing (Public plan)
            </label>
          )}
        />
      </div> */}
    </div>
  );
}
