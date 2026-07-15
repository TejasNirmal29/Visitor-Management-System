import AdminSubHeader from "@/components/AdminSubHeader";
import MetricCard from "@/components/analytics/MetricCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import { formatDistanceToNow, parseISO } from "date-fns";
import {
  Building2,
  Layers,
  PauseCircle,
  CheckCircle2,
  Bell,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

export default function OverviewPage() {
  const {
    platformStats,
    organizations,
    plans,
    getPlan,
    upgradeRequests,
    resolveUpgradeRequest,
  } = useDemoSaaS();

  const nearLimit = organizations.filter((org) => {
    const plan = getPlan(org.plan_id);
    if (plan?.no_users == null) return false;
    const planUsers = plan.no_users + org.extra_users;
    return org.users_used / planUsers >= 0.8;
  });

  const pendingRequests = upgradeRequests.filter((r) => r.status === "pending");
  const recentResolved = upgradeRequests
    .filter((r) => r.status !== "pending")
    .slice(0, 5);

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin"
        heading="Overview"
        subh="Platform snapshot across all organizations"
      />

      <div className="px-4 lg:px-10 py-6 max-w-5xl mx-auto space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <MetricCard
            label="Organizations"
            value={platformStats.totalOrgs}
            icon={<Building2 size={16} />}
          />
          <MetricCard
            label="Active"
            value={platformStats.activeOrgs}
            icon={<CheckCircle2 size={16} />}
          />
          <MetricCard
            label="Suspended"
            value={platformStats.suspendedOrgs}
            icon={<PauseCircle size={16} />}
          />
          <MetricCard
            label="Plans in use"
            value={
              Object.values(platformStats.byPlan).filter((n) => n > 0).length
            }
            sub={plans
              .map((p) => `${p.name[0]}${(platformStats.byPlan[p.code] || 0)}`)
              .join(" · ")}
            icon={<Layers size={16} />}
          />
          <MetricCard
            label="Upgrade requests"
            value={platformStats.pendingUpgradeRequests}
            icon={<Bell size={16} />}
          />
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-semibold text-gray-800">
              Pending upgrade requests
            </h3>
            {pendingRequests.length > 0 && (
              <Badge className="bg-amber-100 text-amber-800 border-0">
                {pendingRequests.length} open
              </Badge>
            )}
          </div>

          {pendingRequests.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No pending upgrade requests from organizations.
            </p>
          ) : (
            <ul className="space-y-3">
              {pendingRequests.map((req) => (
                <li
                  key={req.id}
                  className="border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/admin/organizations/${req.org_id}`}
                        className="font-medium text-sm text-maroon hover:underline"
                      >
                        {req.org_name}
                      </Link>
                      <Badge variant="outline" className="text-[10px]">
                        {req.plan_name}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{req.message}</p>
                    <p className="text-[11px] text-gray-400">
                      {formatDistanceToNow(parseISO(req.created_at), {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="outline" size="sm" asChild>
                      <Link to={`/admin/organizations/${req.org_id}`}>
                        Open org
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      className="bg-maroon hover:bg-maroon-dark text-white"
                      onClick={() => {
                        resolveUpgradeRequest(req.id, "resolved");
                        toast.success("Request marked resolved");
                      }}
                    >
                      Resolve
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground"
                      onClick={() => {
                        resolveUpgradeRequest(req.id, "dismissed");
                        toast.message("Request dismissed");
                      }}
                    >
                      Dismiss
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {recentResolved.length > 0 && (
            <div className="mt-5 pt-4 border-t">
              <h4 className="text-xs font-medium uppercase text-muted-foreground mb-2">
                Recently closed
              </h4>
              <ul className="space-y-1.5">
                {recentResolved.map((req) => (
                  <li
                    key={req.id}
                    className="text-xs text-muted-foreground flex flex-wrap gap-x-2"
                  >
                    <span className="font-medium text-gray-600">
                      {req.org_name}
                    </span>
                    <span>·</span>
                    <span className="capitalize">{req.status}</span>
                    {req.resolved_at && (
                      <>
                        <span>·</span>
                        <span>
                          {formatDistanceToNow(parseISO(req.resolved_at), {
                            addSuffix: true,
                          })}
                        </span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5">
          <h3 className="font-semibold text-gray-800 mb-3">
            Orgs near capacity (≥80% users)
          </h3>
          {nearLimit.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No organizations are near their user limit.
            </p>
          ) : (
            <ul className="space-y-2">
              {nearLimit.map((org) => (
                <li key={org.id}>
                  <Link
                    to={`/admin/organizations/${org.id}`}
                    className="text-sm text-maroon hover:underline font-medium"
                  >
                    {org.name}
                  </Link>
                  <span className="text-xs text-muted-foreground ml-2">
                    {org.users_used} users used
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
