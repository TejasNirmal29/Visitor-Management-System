import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import PlanFormFields from "@/components/saas/PlanFormFields";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import { planFormSchema, type PlanFormValues } from "@/schema/planSchema";
import { toast } from "sonner";
import type { PlanFeatureKey, SupportLevel } from "@/data/demoSaaS";

export default function CreatePlanPage() {
  const navigate = useNavigate();
  const { createPlan, plans } = useDemoSaaS();

  const { control, handleSubmit } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: {
      name: "",
      description: "",
      monthly_price: 0,
      display_order: plans.length + 1,
      no_org_admins: 2,
      no_users: 5,
      no_visitors: 1000,
      storage_gb: 10,
      support: "48/hrs Support",
      features: [
        "walk_in_check_in",
        "email_notifications",
        "audit_logs",
        "role_based_access",
        "mfa_security",
      ],
      is_public: true,
    },
  });

  const onSubmit = (data: PlanFormValues) => {
    const parsed = planFormSchema.parse(data);
    const plan = createPlan({
      name: parsed.name,
      description: parsed.description || "",
      monthly_price: parsed.monthly_price,
      display_order: parsed.display_order,
      no_org_admins: parsed.no_org_admins,
      no_users: parsed.no_users,
      no_visitors: parsed.no_visitors,
      storage_gb: parsed.storage_gb,
      support: parsed.support as SupportLevel,
      features: parsed.features as PlanFeatureKey[],
      is_public: parsed.is_public,
    });
    toast.success(`Plan "${plan.name}" created (demo)`);
    navigate("/admin/plans");
  };

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin/plans"
        heading="Create subscription plan"
        subh="Define limits, support and included features"
      />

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
            Create plan
          </Button>
        </div>
      </form>
    </section>
  );
}
