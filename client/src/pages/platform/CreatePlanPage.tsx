import { useNavigate } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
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
import { notify } from "@/lib/utils/toasts";

export default function CreatePlanPage() {
  const navigate = useNavigate();
  const [createPlan, { isLoading: isCreating }] = useCreatePlanMutation();

  const { control, handleSubmit, setValue } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: {
      name: "Basic",
      type: "basic",
      description: "Experience Visit MI firsthand with essential visitor management features before choosing the right plan for your organization.",
      price: 999,
      currency_prices: { EUR: "", USD: "", JPY: "", GBP: "" },
      list_price: 1499,
      billing_interval: "month",
      trial_days: 30,
      display_order: 1,
      no_org_admins: 1,
      no_users: 5,
      no_branches: "",
      no_visitors: 1000,
      storage_gb: "",
      support: "48/hrs Support",
      features: ["walk_in_check_in", "pre_schedule_check_in", "email_notifications", "basic_visitor_reports", "role_based_access", "mfa_security"],
      is_public: true,
      connect_to_razorpay: true,
      razorpay_plan_id: "",
    },
  });

  const connectToRazorpay = useWatch({ control, name: "connect_to_razorpay" });
  const rawPrice = useWatch({ control, name: "price" });
  const willConnectRazorpay = connectToRazorpay && Number(rawPrice) > 0;

  const onSubmit = async (data: PlanFormValues) => {
    const parsed = planFormSchema.parse(data);
    try {
      await createPlan(formToCreatePlanBody(parsed)).unwrap();
      navigate("/admin/plans");
    } catch (error) {
      console.error("Could not create plan", error);
      const message = (error as { data?: { message?: unknown } })?.data?.message;
      notify.error(
        "Could not create plan",
        typeof message === "string" ? message : "Razorpay could not link this plan. Check the details and try again.",
      );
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
      <div className="mx-auto mt-4 max-w-3xl px-4 lg:px-10">
        <p className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          Saving creates the Visit MI plan and its Razorpay plans for INR plus each currency price you enter. The subscription price is charged once per organization; Visit MI applies the account and usage limits configured below.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="px-4 lg:px-10 py-6 max-w-3xl mx-auto space-y-4"
      >
        <PlanFormFields control={control} setValue={setValue} showRazorpayLinkField />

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
            {isCreating ? (willConnectRazorpay ? "Creating Razorpay plan…" : "Creating plan…") : "Create plan"}
          </Button>
        </div>
      </form>
    </section>
  );
}
