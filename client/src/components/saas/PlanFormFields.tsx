import { useEffect } from "react";
import { Controller, useWatch, type Control, type UseFormSetValue } from "react-hook-form";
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
  hideSignupVisibility?: boolean;
  showTierPresets?: boolean;
  currencyPlanIds?: Partial<Record<"EUR" | "USD" | "JPY" | "GBP", string>>;
};

const FOREIGN_CURRENCIES = [
  { code: "EUR", label: "Euro", symbol: "€", step: "0.01" },
  { code: "USD", label: "US dollar", symbol: "$", step: "0.01" },
  { code: "JPY", label: "Japanese yen", symbol: "¥", step: "1" },
  { code: "GBP", label: "British pound", symbol: "£", step: "0.01" },
] as const;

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

export default function PlanFormFields({ control, setValue, showRazorpayLinkField = false, hideSignupVisibility = false, showTierPresets = true, currencyPlanIds = {} }: Props) {
  const connectToRazorpay = useWatch({ control, name: "connect_to_razorpay" }) ?? true;
  const rawPrice = useWatch({ control, name: "price" });
  const isFreePlan = rawPrice !== "" && rawPrice !== undefined && Number(rawPrice) === 0;

  useEffect(() => {
    if (isFreePlan && connectToRazorpay) {
      setValue("connect_to_razorpay", false, { shouldValidate: true });
    }
  }, [isFreePlan, connectToRazorpay, setValue]);
  const applyTierPreset = (tier: "basic" | "business" | "enterprise") => {
    const presets = {
      basic: {
        name: "Basic",
        description: "Experience Visit MI firsthand with essential visitor management features before choosing the right plan for your organization.",
        price: 999,
        list_price: 1499,
        billing_interval: "month" as const,
        trial_days: 30,
        no_org_admins: 1,
        no_users: 5,
        no_branches: "",
        no_visitors: 1000,
        storage_gb: "",
        support: "48/hrs Support" as const,
        features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "role_based_access", "mfa_security"] as PlanFeatureKey[],
      },
      business: {
        name: "Business",
        description: "Advanced modules for growing organizations that need enhanced security, automation, and operational control.",
        price: 2499,
        list_price: "",
        billing_interval: "month" as const,
        trial_days: 0,
        no_org_admins: 5,
        no_users: 25,
        no_branches: "",
        no_visitors: 5000,
        storage_gb: "",
        support: "24/hrs Support" as const,
        features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat"] as PlanFeatureKey[],
      },
      enterprise: {
        name: "Enterprise",
        description: "A comprehensive, enterprise-grade solution with advanced integrations, analytics, customization, and maximum scalability.",
        price: 4999,
        list_price: "",
        billing_interval: "month" as const,
        trial_days: 0,
        no_org_admins: "",
        no_users: "",
        no_branches: "",
        no_visitors: "",
        storage_gb: "",
        support: "8/5 Dedicated Support" as const,
        features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "vehicle_records", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat", "basic_visitor_reports"] as PlanFeatureKey[],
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
            Set the organization base price before GST per billing interval, compare-at price and trial duration.
          </p>
        </div>
        {showTierPresets && <div className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 p-3">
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
        </div>}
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
            label="Organization price (₹)"
            type="number"
            step="0.01"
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
            label="Regular price (₹, optional)"
            type="number"
            step="0.01"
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
            This is one recurring organization charge per selected billing interval. User and admin counts are plan limits, not billing quantity.
          </p>
          {showRazorpayLinkField && connectToRazorpay && !isFreePlan && <div className="sm:col-span-2">
            <CustomInputField name="razorpay_plan_id" label="Razorpay plan ID (optional)" control={control} placeholder="Leave blank to create a matching plan" required={false} />
            <p className="mt-1 text-xs text-muted-foreground">Paste a Razorpay plan ID to link it. Visit MI checks its amount, INR currency, and billing interval. If left blank, saving an active plan creates a matching Razorpay plan. Existing subscriptions keep their current Razorpay price.</p>
          </div>}
        </div>
      </div>

      {connectToRazorpay && !isFreePlan && (
        <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-gray-800">Currency base pricing (before GST)</h2>
            <p className="text-xs text-muted-foreground">
              INR uses the organization price above. Add a price for each currency you want to offer; saving creates or links its Razorpay plan for this billing interval. Leave a price blank to disable that currency for this tier.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {FOREIGN_CURRENCIES.map((currency) => (
              <Controller
                key={currency.code}
                name={`currency_prices.${currency.code}` as const}
                control={control}
                render={({ field, fieldState }) => (
                  <div className="space-y-2">
                    <FormLabel htmlFor={`currency_prices.${currency.code}`} label={`${currency.label} (${currency.code})`} />
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">{currency.symbol}</span>
                      <input
                        {...field}
                        id={`currency_prices.${currency.code}`}
                        type="number"
                        min="0"
                        step={currency.step}
                        value={field.value ?? ""}
                        onChange={(event) => field.onChange(event.target.value)}
                        placeholder="Leave blank to disable"
                        className={`w-full rounded-md border bg-[#fafafa] py-2 pl-8 pr-3 text-sm text-[#1a1a2e] placeholder:text-xs ${fieldState.error ? "border-red-500" : "border-[#e8e8f0]"}`}
                      />
                    </div>
                    {currencyPlanIds[currency.code] && (
                      <p className="text-[11px] text-muted-foreground">Linked Razorpay plan: <span className="font-mono">{currencyPlanIds[currency.code]}</span></p>
                    )}
                    {fieldState.error && <p className="text-xs text-red-500">{fieldState.error.message}</p>}
                  </div>
                )}
              />
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Limits</h2>
          <p className="text-xs text-muted-foreground">
            Set each plan limit here. A blank user, admin or visitor limit means customized or unlimited according to the plan terms. Platform admin accounts are not counted.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CustomInputField
            name="no_org_admins"
            label="Super admins"
            type="number"
            control={control}
            placeholder="Customized / unlimited"
            required={false}
          />
          <CustomInputField
            name="no_users"
            label="Users"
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
            label="Visitors per calendar month"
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

      <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Visibility & Provider linking</h2>
          <p className="text-xs text-muted-foreground">
            Configure public signup availability and Razorpay subscription provider linking.
          </p>
        </div>
        <div className="space-y-4">
          <Controller
            name="connect_to_razorpay"
            control={control}
            render={({ field }) => (
              <label className={`flex items-start gap-2 text-sm ${isFreePlan ? "opacity-75 cursor-not-allowed" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  className="accent-[var(--color-maroon)] size-4 mt-0.5"
                  checked={!isFreePlan && (field.value ?? true)}
                  disabled={isFreePlan}
                  onChange={(e) => field.onChange(e.target.checked)}
                />
                <span>
                  <span className="block font-medium text-gray-800">Connect to Razorpay recurring billing</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {isFreePlan
                      ? "Free (₹0) plans do not connect to Razorpay recurring billing. Validity dates can be set directly when assigning organizations."
                      : "Uncheck to create a custom, trial, free, or internal package without Razorpay mandate linking. You can assign the validity end date directly to each organization."}
                  </span>
                </span>
              </label>
            )}
          />

          {!hideSignupVisibility && (
            <Controller
              name="is_public"
              control={control}
              render={({ field }) => (
                <label className="flex items-start gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-[var(--color-maroon)] size-4 mt-0.5"
                    checked={field.value}
                    onChange={(e) => field.onChange(e.target.checked)}
                  />
                  <span>
                    <span className="block font-medium text-gray-800">Show on public signup</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">Private plans remain available to platform admins when assigning an organization plan.</span>
                  </span>
                </label>
              )}
            />
          )}
        </div>
      </div>
    </div>
  );
}
