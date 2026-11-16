import { Link, useNavigate, useParams } from "react-router-dom";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/utils/toasts";
import PlanFormFields from "@/components/saas/PlanFormFields";
import {
  formToUpdatePlanBody,
  useGetPlanByIdQuery,
  useUpdatePlanMutation,
} from "@/lib/features/platform/platformApi";
import { planFormSchema, type PlanFormValues } from "@/schema/planSchema";
import type { Plan } from "@/data/saasModels";

function planToFormValues(plan: Plan): PlanFormValues {
  return {
    name: plan.name,
    type: plan.code || "basic",
    description: plan.description,
    razorpay_plan_id: plan.razorpay_plan_id ?? "",
    currency_prices: {
      EUR: plan.currency_prices?.EUR == null ? "" : String(plan.currency_prices.EUR),
      USD: plan.currency_prices?.USD == null ? "" : String(plan.currency_prices.USD),
      JPY: plan.currency_prices?.JPY == null ? "" : String(plan.currency_prices.JPY),
      GBP: plan.currency_prices?.GBP == null ? "" : String(plan.currency_prices.GBP),
    },
    price: plan.price,
    list_price: plan.list_price ?? "",
    billing_interval: plan.billing_interval,
    trial_days: plan.trial_days,
    display_order: plan.display_order,
    no_org_admins: plan.no_org_admins ?? "",
    no_users: plan.no_users ?? "",
    no_branches: plan.no_branches ?? "",
    no_visitors: plan.no_visitors ?? "",
    storage_gb: plan.storage_gb ?? "",
    support: plan.support,
    features: plan.features,
    is_public: plan.is_public,
    connect_to_razorpay: Boolean(plan.razorpay_plan_id) || Number(plan.price) > 0,
  };
}

function EditPlanForm({ plan }: { plan: Plan }) {
  const navigate = useNavigate();
  const [updatePlan, { isLoading: isUpdating }] = useUpdatePlanMutation();

  const { control, handleSubmit, reset, setValue } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: planToFormValues(plan),
  });

  useEffect(() => {
    reset(planToFormValues(plan));
  }, [plan, reset]);

  const onSubmit = async (data: PlanFormValues) => {
    const parsed = planFormSchema.parse(data);
    try {
      await updatePlan({
        id: plan.id,
        body: formToUpdatePlanBody(parsed),
      }).unwrap();
      navigate("/admin/plans");
    } catch (error) {
      console.error("Could not update plan", error);
      const message = (error as { data?: { message?: unknown } })?.data?.message;
      notify.error(
        "Could not update plan",
        typeof message === "string" ? message : "Please check the plan details and try again.",
      );
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="px-4 lg:px-10 py-6 max-w-3xl mx-auto space-y-4"
    >
      <PlanFormFields control={control} setValue={setValue} showRazorpayLinkField currencyPlanIds={plan.currency_plan_ids} />

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate("/admin/plans")}
          disabled={isUpdating}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isUpdating}
          className="bg-maroon hover:bg-maroon-dark text-white"
        >
          {isUpdating && <Loader2 className="animate-spin" />}
          Save plan
        </Button>
      </div>
    </form>
  );
}

export default function EditPlanPage() {
  const { id } = useParams<{ id: string }>();
  const {
    data: plan,
    isLoading,
    isError,
  } = useGetPlanByIdQuery(id!, { skip: !id });


  if (!id) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/plans"
          heading="Edit plan"
          subh="Not found"
        />
        <p className="p-6 text-center text-muted-foreground">
          Invalid plan id.{" "}
          <Link to="/admin/plans" className="text-maroon underline">
            Back to plans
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
          to="/admin/plans"
          heading="Edit plan"
          subh="Loading plan details"
        />
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-maroon" />
        </div>
      </section>
    );
  }

  if (isError || !plan) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/plans"
          heading="Edit plan"
          subh="Not found"
        />
        <p className="p-6 text-center text-muted-foreground">
          Plan not found.{" "}
          <Link to="/admin/plans" className="text-maroon underline">
            Back to plans
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin/plans"
        heading="Edit subscription plan"
        subh={`Update ${plan.name} limits and features`}
      />
      <div className="mx-auto mt-4 max-w-3xl px-4 lg:px-10">
        {plan.razorpay_plan_id ? (
          <p className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            Razorpay plan linked: <span className="font-mono">{plan.razorpay_plan_id}</span>. Razorpay plan definitions are immutable. Changing this plan’s name, organization price, or billing interval creates a new Razorpay plan ID for future checkouts; changing a currency price can also create a new ID for that currency. Existing subscriptions stay on their current Razorpay plan and price until separately migrated.
          </p>
        ) : (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            This plan is not linked to Razorpay yet. Saving it creates a Razorpay billing plan at the current organization price before checkout.
          </p>
        )}
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Editing keeps this as the same Visit MI plan entry. Limit and feature changes affect organizations currently assigned to it. A new Razorpay plan ID does not add another option to the organization plan selector or duplicate its Basic, Business, or Enterprise filter. Use <span className="font-semibold">Create plan</span> when you intend to add a separate selectable plan.
        </p>
      </div>
      <EditPlanForm key={plan.id} plan={plan} />
    </section>
  );
}
