import { Controller, type Control } from "react-hook-form";
import { CustomInputField, SelectField, FormLabel } from "@/components/form/FormFields";
import {
  PLAN_FEATURE_OPTIONS,
  SUPPORT_OPTIONS,
  type PlanFeatureKey,
} from "@/data/saasModels";
import type { PlanFormValues } from "@/schema/planSchema";

type Props = {
  control: Control<PlanFormValues>;
};

function FeatureCheckboxes({ control }: Props) {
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

export default function PlanFormFields({ control }: Props) {
  return (
    <div className="space-y-4">
      <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Plan details</h2>
          <p className="text-xs text-muted-foreground">
            Name, pricing and display order
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <CustomInputField
            name="name"
            label="Plan name"
            control={control}
            placeholder="Basic"
            className="sm:col-span-2"
          />
          <SelectField
            name="type"
            label="Plan type"
            control={control}
            placeholder="Select a plan type"
            options={[
              { label: "Basic", value: "basic" },
              { label: "Business", value: "business" },
              { label: "Enterprise", value: "enterprise" },
            ]}
            className="sm:col-span-2"
          />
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
            name="monthly_price"
            label="Monthly price (₹)"
            type="number"
            control={control}
            placeholder="0"
          />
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
            Leave a limit blank for Unlimited / Custom
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CustomInputField
            name="no_org_admins"
            label="Admin accounts (organization + branch)"
            type="number"
            control={control}
            placeholder="Unlimited"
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
          <CustomInputField
            name="no_visitors"
            label="Visitors"
            type="number"
            control={control}
            placeholder="Unlimited"
            required={false}
          />
          <CustomInputField
            name="storage_gb"
            label="Secure Storage (GB)"
            type="number"
            control={control}
            placeholder="Custom"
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
            Capabilities included in this plan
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
