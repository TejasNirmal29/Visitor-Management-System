import { useMemo } from "react";
import { useSelector } from "react-redux";
import AdminSubHeader from "@/components/AdminSubHeader";
import UsageMeter from "@/components/saas/UsageMeter";
import { Badge } from "@/components/ui/badge";
import { formatLimit, PLAN_FEATURE_OPTIONS } from "@/data/saasModels";
import { selectUser } from "@/lib/features/auth/authSlice";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";
import { CircleCheck } from "lucide-react";

function enabledFeatureKeys(
  features: Record<string, boolean> | string[] | null | undefined,
): Set<string> {
  if (Array.isArray(features)) {
    return new Set(features);
  }
  if (features && typeof features === "object") {
    return new Set(
      Object.entries(features)
        .filter(([, enabled]) => Boolean(enabled))
        .map(([key]) => key),
    );
  }
  return new Set();
}

type SubscriptionPageProps = {
  embedded?: boolean;
};

export default function SubscriptionPage({
  embedded = false,
}: SubscriptionPageProps) {
  const user = useSelector(selectUser);
  const organizationId = user?.organization_id ?? "";

  const {
    data: org,
    isLoading,
    isError,
  } = useGetMyOrganizationQuery(undefined, {
    skip: !organizationId,
  });

  const usersUsed = org?.usage?.users.used ?? org?.total_users ?? 0;
  const usersLimit = org?.usage?.users.limit ?? org?.no_of_users ?? null;
  const adminsUsed = org?.usage?.admins.used ?? org?.total_admins ?? 0;
  const adminsLimit = org?.usage?.admins.limit ?? org?.no_of_admins ?? null;
  const visitorsUsed = org?.usage?.visitors.used ?? org?.total_visitors ?? 0;
  const visitorsLimit =
    org?.usage?.visitors.limit ?? org?.no_of_visitors ?? null;

  const storageUsedMb = Number(
    org?.usage?.storage.used ?? org?.storage_used ?? 0,
  );
  const storageLimitGb = org?.usage?.storage.limit ?? org?.storage_gb ?? null;
  const storageUsedGb =
    storageUsedMb > 0 ? Math.round((storageUsedMb / 1024) * 100) / 100 : 0;

  const includedFeatures = useMemo(() => {
    const keys = enabledFeatureKeys(org?.features);
    return PLAN_FEATURE_OPTIONS.filter((f) => keys.has(f.key));
  }, [org?.features]);

  if (!organizationId) {
    return (
      <section>
        {!embedded && <AdminSubHeader
          showBack
          to="/org"
          heading="Subscription"
          subh="Your plan limits and current usage"
        />}
        <p className="p-6 text-center text-muted-foreground">
          No organization is linked to this account.
        </p>
      </section>
    );
  }

  if (isLoading) {
    return (
      <section>
        {!embedded && <AdminSubHeader
          showBack
          to="/org"
          heading="Subscription"
          subh="Your plan limits and current usage"
        />}
        <p className="p-6 text-center text-muted-foreground">Loading…</p>
      </section>
    );
  }

  if (isError || !org) {
    return (
      <section>
        {!embedded && (
          <AdminSubHeader
            showBack
            to="/org"
            heading="Subscription"
            subh="Your plan limits and current usage"
          />
        )}
        <p className="p-6 text-center text-muted-foreground">
          Organization not found.
        </p>
      </section>
    );
  }

  return (
    <section>
      {!embedded && (
        <AdminSubHeader
          showBack
          to="/org"
          heading="Subscription"
          subh="Your plan limits and current usage"
        />
      )}

      {embedded && (
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-gray-800">Subscription</h2>
          <p className="text-sm text-muted-foreground">
            Your plan limits and current usage
          </p>
        </div>
      )}

      <div
        className={
          embedded
            ? "max-w-3xl space-y-5"
            : "px-4 lg:px-10 py-6 max-w-3xl mx-auto space-y-5"
        }
      >
        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-800">{org.name}</h2>
              <p className="text-xs text-muted-foreground">
                Contact platform support to upgrade seats, visitors, or storage.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {org.subscription_ends_on
                  ? `Plan ends on ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${org.subscription_ends_on.slice(0, 10)}T00:00:00Z`))}`
                  : "No subscription end date is set."}
              </p>
            </div>
            <Badge
              variant="outline"
              className="bg-rose-50 text-rose-700 border-rose-200"
            >
              {org.plan_name ?? "—"} plan
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm border-t pt-3">
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Users included
              </p>
              <p className="font-semibold">{formatLimit(usersLimit)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Admins included
              </p>
              <p className="font-semibold">{formatLimit(adminsLimit)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Visitors per calendar month
              </p>
              <p className="font-semibold">{formatLimit(visitorsLimit)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Storage
              </p>
              <p className="font-semibold">
                {storageLimitGb == null ? "Custom" : `${storageLimitGb} GB`}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <h3 className="font-semibold text-gray-800">Current usage</h3>
          <UsageMeter label="Users" used={usersUsed} limit={usersLimit} />
          <UsageMeter label="Admins" used={adminsUsed} limit={adminsLimit} />
          <UsageMeter
            label="Visitors this calendar month"
            used={visitorsUsed}
            limit={visitorsLimit}
          />
          <UsageMeter
            label="Storage"
            used={storageUsedGb}
            limit={storageLimitGb}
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
          {org.support && (
            <p className="mt-4 pt-3 border-t text-xs text-muted-foreground">
              Support: {org.support}
            </p>
          )}
        </div>

        {/* <Button
            className="bg-maroon hover:bg-maroon-dark text-white w-full sm:w-auto"
            // onClick={handleRequestUpgrade}
            // disabled={Boolean(pendingRequest)}
          >
             Request upgrade
          </Button> */}
      </div>
    </section>
  );
}
