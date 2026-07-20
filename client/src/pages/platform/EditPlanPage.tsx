import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import PlanFormFields from "@/components/saas/PlanFormFields";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import { planFormSchema, type PlanFormValues } from "@/schema/planSchema";
import { toast } from "sonner";
import type { Plan, PlanFeatureKey, SupportLevel } from "@/data/demoSaaS";

function planToFormValues(plan: Plan): PlanFormValues {
  return {
    name: plan.name,
    description: plan.description,
    monthly_price: plan.monthly_price,
    display_order: plan.display_order,
    no_org_admins: plan.no_org_admins ?? "",
    no_users: plan.no_users ?? "",
    no_visitors: plan.no_visitors ?? "",
    storage_gb: plan.storage_gb ?? "",
    support: plan.support,
    features: plan.features,
    is_public: plan.is_public,
  };
}

function EditPlanForm({ plan }: { plan: Plan }) {
  const navigate = useNavigate();
  const { updatePlan } = useDemoSaaS();

  const { control, handleSubmit } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: planToFormValues(plan),
  });

  const onSubmit = (data: PlanFormValues) => {
    const parsed = planFormSchema.parse(data);
    updatePlan(plan.id, {
      name: parsed.name,
      description: parsed.description ?? "",
      monthly_price: parsed.monthly_price,
      display_order: parsed.display_order,
      no_org_admins: parsed.no_org_admins,
      no_users: parsed.no_users,
      no_visitors: parsed.no_visitors,
      storage_gb: parsed.storage_gb,
      support: parsed.support as SupportLevel,
      features: parsed.features as PlanFeatureKey[],
      is_public: parsed.is_public,
      is_active: plan.is_active,
    });
    toast.success(`Plan "${parsed.name}" updated (demo)`);
    navigate("/admin/plans");
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="px-4 lg:px-10 py-6 max-w-3xl mx-auto space-y-4"
    >
      <PlanFormFields control={control} />

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate("/admin/plans")}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          className="bg-maroon hover:bg-maroon-dark text-white"
        >
          Save plan
        </Button>
      </div>
    </form>
  );
}

export default function EditPlanPage() {
  const { id } = useParams<{ id: string }>();
  const { getPlan } = useDemoSaaS();
  const plan = id ? getPlan(id) : undefined;

  if (!plan) {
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
      <EditPlanForm key={plan.id} plan={plan} />
    </section>
  );
}
