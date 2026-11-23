import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { AlertTriangle, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { selectUser } from "@/lib/features/auth/authSlice";
import { useGetMyOrganizationQuery, type ApiOrganization } from "@/lib/features/platform/platformApi";

export type QuotaViolationItem = {
  resource: string;
  singularLabel: string;
  pluralLabel: string;
  current: number;
  limit: number;
  excess: number;
};

export function getQuotaViolations(org?: ApiOrganization | null): QuotaViolationItem[] {
  if (!org) return [];
  const violations: QuotaViolationItem[] = [];

  // 1. Branches limit check
  const branchesUsed = org.usage?.branches?.used ?? org.total_branches ?? 0;
  const branchesLimit = org.usage?.branches?.limit ?? org.no_of_branches ?? null;
  if (branchesLimit != null && branchesLimit > 0 && branchesUsed > branchesLimit) {
    violations.push({
      resource: "branches",
      singularLabel: "branch",
      pluralLabel: "branches",
      current: branchesUsed,
      limit: branchesLimit,
      excess: branchesUsed - branchesLimit,
    });
  }

  // 2. Users / Staff limit check
  const usersUsed = org.usage?.users?.used ?? org.total_users ?? 0;
  const usersLimit = org.usage?.users?.limit ?? org.no_of_users ?? null;
  if (usersLimit != null && usersLimit > 0 && usersUsed > usersLimit) {
    violations.push({
      resource: "staff",
      singularLabel: "staff account",
      pluralLabel: "staff",
      current: usersUsed,
      limit: usersLimit,
      excess: usersUsed - usersLimit,
    });
  }

  // 3. Admins limit check
  const adminsUsed = org.usage?.admins?.used ?? org.total_admins ?? 0;
  const adminsLimit = org.usage?.admins?.limit ?? org.no_of_admins ?? null;
  if (adminsLimit != null && adminsLimit > 0 && adminsUsed > adminsLimit) {
    violations.push({
      resource: "admins",
      singularLabel: "admin",
      pluralLabel: "admins",
      current: adminsUsed,
      limit: adminsLimit,
      excess: adminsUsed - adminsLimit,
    });
  }

  // 4. Monthly Visitors limit check
  const visitorsUsed = org.usage?.visitors?.used ?? org.total_visitors ?? 0;
  const visitorsLimit = org.usage?.visitors?.limit ?? org.no_of_visitors ?? null;
  if (visitorsLimit != null && visitorsLimit > 0 && visitorsUsed > visitorsLimit) {
    violations.push({
      resource: "visitors",
      singularLabel: "visitor/month",
      pluralLabel: "visitors/month",
      current: visitorsUsed,
      limit: visitorsLimit,
      excess: visitorsUsed - visitorsLimit,
    });
  }

  return violations;
}

export type QuotaViolationBannerProps = {
  org?: ApiOrganization | null;
  variant?: "default" | "dashboard";
  className?: string;
  onUpgradeClick?: () => void;
  showDismiss?: boolean;
};

export default function QuotaViolationBanner({
  org: propOrg,
  variant = "default",
  className = "",
  onUpgradeClick,
  showDismiss = false,
}: QuotaViolationBannerProps) {
  const user = useSelector(selectUser);
  const [isDismissed, setIsDismissed] = useState(false);

  // If org wasn't passed in props, fetch organization details if user is an admin
  const shouldFetch = !propOrg && (user?.role === "admin" || user?.role === "user");
  const { data: fetchedOrg } = useGetMyOrganizationQuery(undefined, {
    skip: !shouldFetch,
  });

  const org = propOrg ?? fetchedOrg;
  const violations = useMemo(() => getQuotaViolations(org), [org]);

  if (isDismissed || violations.length === 0) {
    return null;
  }

  const currentParts = violations.map(
    (v) => `${v.current.toLocaleString()} ${v.current === 1 ? v.singularLabel : v.pluralLabel}`
  );
  const limitParts = violations.map(
    (v) => `${v.limit.toLocaleString()} ${v.limit === 1 ? v.singularLabel : v.pluralLabel}`
  );
  const currentStr = currentParts.join(", ");
  const limitStr = limitParts.join(", ");
  const planName = org?.plan_name ? `${org.plan_name} ` : "";

  const summaryMessage = `Your current usage (${currentStr}) exceeds your ${planName}plan allowance (${limitStr}). Upgrade your plan or deactivate unused resources to restore full account flexibility.`;

  const isDashboard = variant === "dashboard";

  return (
    <div
      className={`relative w-full rounded-2xl border transition-all duration-200 ${
        isDashboard
          ? "border-rose-400/40 bg-gradient-to-r from-rose-950/80 via-red-950/70 to-maroon-dark/90 text-rose-50 shadow-xl shadow-black/20 backdrop-blur-md"
          : "border-rose-200 bg-rose-50/90 text-rose-950 shadow-sm"
      } p-4 sm:p-5 ${className}`}
      role="alert"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl ${
              isDashboard
                ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/30"
                : "bg-rose-100 text-rose-700 ring-1 ring-rose-200"
            }`}
          >
            <AlertTriangle className="size-5" />
          </div>

          <div className="space-y-1.5 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4
                className={`text-sm font-semibold tracking-tight ${
                  isDashboard ? "text-white" : "text-gray-900"
                }`}
              >
                Plan Quota Exceeded
              </h4>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  isDashboard
                    ? "bg-rose-500/30 text-rose-200 border border-rose-500/40"
                    : "bg-rose-200/70 text-rose-800 border border-rose-300"
                }`}
              >
                {violations.length} resource limit{violations.length > 1 ? "s" : ""} exceeded
              </span>
            </div>

            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isDashboard ? "text-rose-100/90" : "text-gray-700"
              }`}
            >
              {summaryMessage}
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              {violations.map((v) => (
                <span
                  key={v.resource}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    isDashboard
                      ? "bg-white/10 text-rose-200 border border-white/10"
                      : "bg-white text-rose-800 border border-rose-200 shadow-2xs"
                  }`}
                >
                  <span className="capitalize">{v.resource}:</span>
                  <span>
                    {v.current.toLocaleString()} / {v.limit.toLocaleString()} allowed
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      isDashboard ? "text-rose-300" : "text-rose-600"
                    }`}
                  >
                    (+{v.excess.toLocaleString()})
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-center shrink-0">
          {onUpgradeClick ? (
            <Button
              type="button"
              size="sm"
              onClick={onUpgradeClick}
              className={`gap-1.5 font-semibold transition-all ${
                isDashboard
                  ? "bg-white text-maroon hover:bg-rose-50 shadow-md"
                  : "bg-maroon text-white hover:bg-maroon-dark shadow-sm"
              }`}
            >
              Upgrade plan
              <ArrowRight className="size-3.5" />
            </Button>
          ) : (
            <Button
              asChild
              size="sm"
              className={`gap-1.5 font-semibold transition-all ${
                isDashboard
                  ? "bg-white text-maroon hover:bg-rose-50 shadow-md"
                  : "bg-maroon text-white hover:bg-maroon-dark shadow-sm"
              }`}
            >
              <Link to="/org/upgrade">
                Upgrade plan
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          )}

          {showDismiss && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsDismissed(true)}
              className={`size-8 rounded-lg ${
                isDashboard
                  ? "text-rose-200 hover:bg-white/10 hover:text-white"
                  : "text-gray-500 hover:bg-rose-100 hover:text-gray-800"
              }`}
              title="Dismiss for now"
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
