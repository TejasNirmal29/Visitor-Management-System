import { useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import PlanFormFields from "@/components/saas/PlanFormFields";
import {
  formToCreatePlanBody,
  formToUpdatePlanBody,
  mapApiPlanToFrontend,
  useCreateEnterpriseOfferMutation,
  useEditEnterpriseOfferMutation,
  useGetEnterpriseOfferQuery,
  useGetOrganizationByIdQuery,
} from "@/lib/features/platform/platformApi";
import { planFormSchema, type PlanFormValues } from "@/schema/planSchema";
import type { Plan } from "@/data/saasModels";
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
};

function planToFormValues(plan: Plan): PlanFormValues {
  return {
    name: plan.name,
    type: "enterprise",
    description: plan.description,
    razorpay_plan_id: "",
    currency_prices: {
      EUR: plan.currency_prices?.EUR == null ? "" : String(plan.currency_prices.EUR),
      USD: plan.currency_prices?.USD == null ? "" : String(plan.currency_prices.USD),
      JPY: plan.currency_prices?.JPY == null ? "" : String(plan.currency_prices.JPY),
      GBP: plan.currency_prices?.GBP == null ? "" : String(plan.currency_prices.GBP),
    },
    price: plan.price,
    list_price: plan.list_price ?? "",
    billing_interval: plan.billing_interval,
    trial_days: 0,
    display_order: plan.display_order,
    no_org_admins: plan.no_org_admins ?? "",
    no_users: plan.no_users ?? "",
    no_branches: plan.no_branches ?? "",
    no_visitors: plan.no_visitors ?? "",
    storage_gb: plan.storage_gb ?? "",
    support: plan.support,
    features: plan.features,
    is_public: false,
  };
}

export default function EnterpriseOfferFormPage() {
  const { id: offerId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const organizationId = searchParams.get("organizationId");
  const navigate = useNavigate();
  const isEditing = Boolean(offerId);
  const { data: offer, isLoading: offerLoading, isError: offerError } = useGetEnterpriseOfferQuery(offerId ?? "", { skip: !offerId });
  const resolvedOrganizationId = organizationId ?? offer?.organization_id ?? "";
  const { data: organization, isLoading: organizationLoading } = useGetOrganizationByIdQuery(resolvedOrganizationId, { skip: !resolvedOrganizationId });
  const [createOffer, { isLoading: isCreating }] = useCreateEnterpriseOfferMutation();
  const [editOffer, { isLoading: isSaving }] = useEditEnterpriseOfferMutation();
  const isSavingForm = isCreating || isSaving;
  const { control, handleSubmit, reset, setValue } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (offer?.plan) reset(planToFormValues(mapApiPlanToFrontend(offer.plan)));
  }, [offer, reset]);

  const onSubmit = async (values: PlanFormValues) => {
    const parsed = planFormSchema.parse(values);
    try {
      if (isEditing && offerId) {
        await editOffer({
          id: offerId,
          body: { ...formToUpdatePlanBody(parsed), type: "enterprise", is_public: false, trial_days: 0 },
        }).unwrap();
        notify.success("Enterprise offer terms saved");
      } else {
        if (!resolvedOrganizationId) throw new Error("Choose an organization for this Enterprise offer.");
        await createOffer({
          organization_id: resolvedOrganizationId,
          ...formToCreatePlanBody({ ...parsed, type: "enterprise", is_public: false, trial_days: 0 }),
        }).unwrap();
        notify.success("Enterprise offer created as a draft. Change its status to Quoted when it is ready for the organization.");
      }
      navigate("/admin/plans#enterprise-offers");
    } catch (error) {
      const response = error as { data?: { message?: string }; message?: string };
      notify.error(response.data?.message || response.message || "Could not save the Enterprise offer.");
    }
  };

  if (offerLoading || organizationLoading) {
    return <section><AdminSubHeader showBack to="/admin/plans" heading="Enterprise offer" subh="Loading offer details" /><div className="flex justify-center py-16"><Loader2 className="size-8 animate-spin text-maroon" /></div></section>;
  }
  if ((isEditing && (offerError || !offer)) || (!isEditing && (!organization || !organizationId))) {
    return <section><AdminSubHeader showBack to="/admin/plans" heading="Enterprise offer" subh="Offer or organization not found" /><p className="p-6 text-center text-muted-foreground">Open an organization and start a new offer, or return to the offer list.</p></section>;
  }

  const backLink = organization ? `/admin/organizations/${organization.id}` : "/admin/plans#enterprise-offers";
  return (
    <section>
      <AdminSubHeader showBack to={backLink} heading={isEditing ? "Edit Enterprise offer" : "Create Enterprise offer"} subh={organization?.name ?? offer?.organization_name ?? "Configure a private offer for one organization"} />
      <div className="mx-auto mt-4 max-w-3xl px-4 lg:px-10">
        <p className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          This private Enterprise package belongs to {organization?.name ?? offer?.organization_name}. New offers start as Draft and are visible to the organization only after their status is changed to Quoted.
        </p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="px-4 py-6 lg:px-10 mx-auto max-w-3xl space-y-4">
        <PlanFormFields control={control} setValue={setValue} showRazorpayLinkField hideSignupVisibility />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(backLink)} disabled={isSavingForm}>Cancel</Button>
          <Button type="submit" disabled={isSavingForm} className="bg-maroon text-white hover:bg-maroon-dark">
            {isSavingForm && <Loader2 className="animate-spin" />}
            {isSavingForm ? "Saving…" : isEditing ? "Save offer" : "Create draft offer"}
          </Button>
        </div>
      </form>
    </section>
  );
}
