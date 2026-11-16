import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import PlanFormFields from "@/components/saas/PlanFormFields";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  formToCreatePlanBody,
  useCreateEnterpriseOfferMutation,
  useGetOrganizationsPaginatedQuery,
} from "@/lib/features/platform/platformApi";
import { planFormSchema, type PlanFormValues } from "@/schema/planSchema";
import { notify } from "@/lib/utils/toasts";

const DEFAULT_VALUES: PlanFormValues = {
  name: "Enterprise",
  type: "enterprise",
  description: "Custom Enterprise package",
  razorpay_plan_id: "",
  currency_prices: { EUR: "", USD: "", JPY: "", GBP: "" },
  price: 0,
  list_price: "",
  billing_interval: "month",
  trial_days: 0,
  display_order: 0,
  no_org_admins: "",
  no_users: "",
  no_branches: "",
  no_visitors: "",
  storage_gb: "",
  support: "8/5 Dedicated Support",
  features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "audit_logs", "role_based_access", "mfa_security", "smart_reports", "live_chat"],
  is_public: false,
  connect_to_razorpay: false,
};

export default function CreateEnterpriseOfferDialog() {
  const [open, setOpen] = useState(false);
  const [organizationSearch, setOrganizationSearch] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [createOffer, { isLoading }] = useCreateEnterpriseOfferMutation();
  const search = organizationSearch.trim();
  const { data: basicOrganizations, isFetching: basicFetching } = useGetOrganizationsPaginatedQuery({
    page: 1, limit: 100, plan_type: "basic", search,
  }, { skip: !open });
  const { data: businessOrganizations, isFetching: businessFetching } = useGetOrganizationsPaginatedQuery({
    page: 1, limit: 100, plan_type: "business", search,
  }, { skip: !open });
  const organizations = useMemo(() => [
    ...(basicOrganizations?.organizations ?? []),
    ...(businessOrganizations?.organizations ?? []),
  ].sort((a, b) => a.name.localeCompare(b.name)), [basicOrganizations, businessOrganizations]);
  const organizationOptions = useMemo(() => organizations.map((organization) => ({
    value: organization.id,
    label: organization.name,
    description: `${organization.plan_type ?? "Current plan"}${organization.contact ? ` · ${organization.contact}` : ""}`,
  })), [organizations]);
  const { control, handleSubmit, reset, setValue } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!open) {
      setOrganizationId("");
      setOrganizationSearch("");
      reset(DEFAULT_VALUES);
    }
  }, [open, reset]);

  const onSubmit = async (values: PlanFormValues) => {
    const parsed = planFormSchema.parse(values);
    if (!organizationId) {
      notify.error("Choose an organization for this Enterprise offer.");
      return;
    }
    try {
      await createOffer({
        organization_id: organizationId,
        ...formToCreatePlanBody({ ...parsed, type: "enterprise", is_public: false, trial_days: 0 }),
      }).unwrap();
      notify.success("Enterprise offer created as a draft. Change its status to Quoted when it is ready for the organization.");
      setOpen(false);
    } catch (error) {
      const response = error as { data?: { message?: string }; message?: string };
      notify.error(response.data?.message || response.message || "Could not create the Enterprise offer.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="border-maroon text-maroon hover:bg-maroon/5">
          <Plus className="size-4" />
          Create Enterprise offer
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Prepare a private Enterprise offer</DialogTitle>
          <DialogDescription>
            Choose the organization and set its negotiated Enterprise price, billing period, limits, and features. The offer stays private until you mark it Quoted.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Organization <span className="text-destructive">*</span></label>
            <SearchableSelect
              value={organizationId}
              options={organizationOptions}
              onValueChange={setOrganizationId}
              onSearchChange={setOrganizationSearch}
              isLoading={basicFetching || businessFetching}
              placeholder="Choose an organization"
              searchPlaceholder="Search organizations…"
              emptyMessage="No Basic or Business organizations match this search."
              ariaLabel="Organization"
              minContentWidth={360}
            />
          </div>
          <PlanFormFields control={control} setValue={setValue} showRazorpayLinkField hideSignupVisibility showTierPresets={false} />
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isLoading}>Cancel</Button>
            <Button type="submit" className="bg-maroon text-white hover:bg-maroon-dark" disabled={isLoading || !organizationId}>
              {isLoading && <Loader2 className="size-4 animate-spin" />}
              {isLoading ? "Creating offer…" : "Create draft offer"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
