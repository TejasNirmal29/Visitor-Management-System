import AdminSubHeader from "@/components/AdminSubHeader";
import MetricCard from "@/components/analytics/MetricCard";
import { Button } from "@/components/ui/button";
import { useGetPlatformOverviewQuery } from "@/lib/features/platform/platformApi";
import { Building2, CheckCircle2, Layers, PauseCircle, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";

export default function OverviewPage() {
  const { data: overview, isLoading, isError, refetch } = useGetPlatformOverviewQuery();

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin"
        heading="Overview"
        subh="Platform snapshot across all organizations"
      />

      <div className="px-4 lg:px-10 py-6 max-w-5xl mx-auto space-y-6">
        {isError ? (
          <div className="rounded-xl border bg-white p-6 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Platform metrics could not be loaded.
            </p>
            <Button variant="outline" onClick={() => void refetch()}>
              <RefreshCw size={15} /> Try again
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <MetricCard
                label="Organizations"
                value={isLoading ? "—" : overview?.total_organizations ?? 0}
                icon={<Building2 size={16} />}
              />
              <MetricCard
                label="Active"
                value={isLoading ? "—" : overview?.active_organizations ?? 0}
                icon={<CheckCircle2 size={16} />}
              />
              <MetricCard
                label="Suspended"
                value={isLoading ? "—" : overview?.suspended_organizations ?? 0}
                icon={<PauseCircle size={16} />}
              />
              <MetricCard
                label="Plans in use"
                value={isLoading ? "—" : overview?.plans_in_use ?? 0}
                icon={<Layers size={16} />}
              />
            </div>

            <div className="bg-white border rounded-2xl p-4 lg:p-5">
              <h3 className="font-semibold text-gray-800 mb-3">
                Organizations near staff capacity (80% or more)
              </h3>
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Loading organizations…</p>
              ) : overview?.near_limit_organizations.length ? (
                <ul className="space-y-2">
                  {overview.near_limit_organizations.map((organization) => (
                    <li
                      key={organization.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <Link
                        to={`/admin/organizations/${organization.id}`}
                        className="text-sm text-maroon hover:underline font-medium"
                      >
                        {organization.name}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {organization.users_used} / {organization.user_limit} staff seats
                        ({organization.usage_percentage}%)
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No organizations are near their staff seat limit.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
