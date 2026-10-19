import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import PlanFormFields from "@/components/saas/PlanFormFields";
import {
  formToCreatePlanBody,
  useCreatePlanMutation,
} from "@/lib/features/platform/platformApi";
import { planFormSchema, type PlanFormValues } from "@/schema/planSchema";

export default function CreatePlanPage() {
  const navigate = useNavigate();
  const [createPlan, { isLoading: isCreating }] = useCreatePlanMutation();

  const { control, handleSubmit } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: {
      name: "",
      type: "basic",
      description: "",
      monthly_price: 0,
      display_order: 1,
      no_org_admins: 2,
      no_users: 5,
      no_branches: 1,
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

  const onSubmit = async (data: PlanFormValues) => {
    const parsed = planFormSchema.parse(data);
    try {
      await createPlan(formToCreatePlanBody(parsed)).unwrap();
      navigate("/admin/plans");
    } catch (error) {
      console.error("Could not create plan", error);
    }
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
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isCreating}
            className="bg-maroon hover:bg-maroon-dark text-white"
          >
            {isCreating && <Loader2 className="animate-spin" />}
            Create plan
          </Button>
        </div>
      </form>
    </section>
  );
}
