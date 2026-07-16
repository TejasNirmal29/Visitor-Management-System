import AdminSubHeader from "@/components/AdminSubHeader";
import UsageMeter from "@/components/saas/UsageMeter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DEMO_CURRENT_ORG_ID,
  formatLimit,
  getEffectiveLimits,
  PLAN_FEATURE_OPTIONS,
} from "@/data/demoSaaS";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import { CircleCheck } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";

export default function SubscriptionPage() {
  const { getOrg, getPlan, createUpgradeRequest, upgradeRequests } =
    useDemoSaaS();
  const org = getOrg(DEMO_CURRENT_ORG_ID);
  const plan = org ? getPlan(org.plan_id) : undefined;
  const limits = useMemo(
    () => (org ? getEffectiveLimits(org, plan) : null),
    [org, plan],
  );

  const includedFeatures = useMemo(() => {
    const keys = new Set(plan?.features ?? []);
    return PLAN_FEATURE_OPTIONS.filter((f) => keys.has(f.key));
  }, [plan?.features]);

  const pendingRequest = useMemo(
    () =>
      org
        ? upgradeRequests.find(
            (r) => r.org_id === org.id && r.status === "pending",
          )
        : undefined,
    [org, upgradeRequests],
  );

  const handleRequestUpgrade = () => {
    if (!org) return;
    const result = createUpgradeRequest({
      org_id: org.id,
      message: `Upgrade request from ${org.name} (current plan: ${plan?.name ?? "—"})`,
    });
    if (!result.ok) {
      toast.error(result.reason || "Could not send request");
      return;
    }
    toast.success("Upgrade request sent", {
      description: "Platform admins can review this on Overview.",
    });
  };

  if (!org || !limits) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/org"
          heading="Subscription"
          subh="Your plan limits and current usage"
        />
        <p className="p-6 text-center text-muted-foreground">
          Organization not found.
        </p>
      </section>
    );
  }

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/org"
        heading="Subscription"
        subh="Your plan limits and current usage"
      />

      <div className="px-4 lg:px-10 py-6 max-w-3xl mx-auto space-y-5">
        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-800">{org.name}</h2>
              <p className="text-xs text-muted-foreground">
                Contact platform support to upgrade seats, visitors, or storage.
              </p>
            </div>
            <Badge
              variant="outline"
              className="bg-rose-50 text-rose-700 border-rose-200"
            >
              {plan?.name ?? "—"} plan
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm border-t pt-3">
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Users included
              </p>
              <p className="font-semibold">{formatLimit(limits.users)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Admins included
              </p>
              <p className="font-semibold">{formatLimit(limits.org_admins)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Visitors included
              </p>
              <p className="font-semibold">{formatLimit(limits.visitors)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Storage
              </p>
              <p className="font-semibold">
                {limits.storage_gb == null
                  ? "Custom"
                  : `${limits.storage_gb} GB`}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <h3 className="font-semibold text-gray-800">Current usage</h3>
          <UsageMeter label="Users" used={org.users_used} limit={limits.users} />
          <UsageMeter
            label="Admins"
            used={org.org_admins_used}
            limit={limits.org_admins}
          />
          <UsageMeter
            label="Visitors"
            used={org.visitors_used}
            limit={limits.visitors}
          />
          <UsageMeter
            label="Storage"
            used={org.storage_gb_used}
            limit={limits.storage_gb}
            unit=" GB"
          />
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Included features</h3>
          {includedFeatures.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No features listed for this plan.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {includedFeatures.map((feature) => (
                <li
                  key={feature.key}
                  className="flex items-center gap-2.5 text-sm text-gray-700"
                >
                  <CircleCheck
                    size={18}
                    className="shrink-0 text-gray-800"
                    strokeWidth={1.75}
                  />
                  {feature.label}
                </li>
              ))}
            </ul>
          )}
          {plan?.support && (
            <p className="mt-4 pt-3 border-t text-xs text-muted-foreground">
              Support: {plan.support}
            </p>
          )}
        </div>

        {(org.extra_users > 0 ||
          org.extra_org_admins > 0 ||
          org.extra_visitors > 0 ||
          org.extra_storage_gb > 0) && (
          <div className="bg-white border rounded-2xl p-4 lg:p-5 text-sm">
            <h3 className="font-semibold text-gray-800 mb-2">Active add-ons</h3>
            <ul className="space-y-1 text-muted-foreground">
              {org.extra_users > 0 && <li>+{org.extra_users} users</li>}
              {org.extra_org_admins > 0 && (
                <li>+{org.extra_org_admins} admins</li>
              )}
              {org.extra_visitors > 0 && (
                <li>+{org.extra_visitors} visitors</li>
              )}
              {org.extra_storage_gb > 0 && (
                <li>+{org.extra_storage_gb} GB storage</li>
              )}
            </ul>
          </div>
        )}

        

        <div className="space-y-2">
          {pendingRequest && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
              You already have a pending upgrade request. Platform admins will
              review it shortly.
            </p>
          )}
          <Button
            className="bg-maroon hover:bg-maroon-dark text-white w-full sm:w-auto"
            onClick={handleRequestUpgrade}
            disabled={Boolean(pendingRequest)}
          >
            {pendingRequest ? "Request pending" : "Request upgrade"}
          </Button>
        </div>
      </div>
    </section>
  );
}
