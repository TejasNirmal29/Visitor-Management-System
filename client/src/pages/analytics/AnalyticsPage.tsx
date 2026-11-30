import {
  AreaChart, Area,
  ResponsiveContainer,
  XAxis, YAxis, CartesianGrid,
  Tooltip,
} from "recharts";
import {
  Laptop, Car, BadgeCheck, IdCard, FileCheck, TrendingUp, Lock,
} from "lucide-react";
import MetricCard from "@/components/analytics/MetricCard";
import SectionLabel from "@/components/analytics/SectionLabel";
import AdminSubHeader from "@/components/AdminSubHeader";
import { CategoryBadge } from "@/components/appointment/table/column";
import { useGetAnalyticsGraphQuery, useGetAnalyticsHeaderQuery } from "@/lib/features/analytics/analyticsApi";
import { useState } from "react";
import LoadingSpinner from "@/components/LoadinSpinner";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import { selectSelectedBranchId } from "@/lib/features/branch/activeBranchSlice";
import { homePathForRole } from "@/contants";
import { Link } from "react-router-dom";


// ── Brand colours ─────────────────────────────────────────────────────────────
const MAROON = "#701a40";
// const PINK   = "#c0346a";
const BLUE   = "#5b8dee";

// ── Custom tooltip ────────────────────────────────────────────────────────────
function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-border rounded-xl shadow-lg px-3 py-2.5 text-xs min-w-30">
      {label && <p className="font-semibold text-foreground mb-1.5">{label}</p>}
      {payload.map((p: any) => (
        <div key={p.name} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="font-semibold text-foreground">{p.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

// ── Card wrapper ──────────────────────────────────────────────────────────────
function ChartCard({ title, children, className = "" }: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-white border border-border rounded-2xl p-4 sm:p-5 min-w-0 w-full overflow-hidden ${className}`}>
      <p className="text-xs sm:text-sm font-semibold text-foreground mb-3 sm:mb-4">{title}</p>
      {children}
    </div>
  );
}

// ── Legend item ───────────────────────────────────────────────────────────────
function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span
        className="w-2.5 h-2.5 rounded-sm shrink-0"
        style={{
          background: color,
          outline: dashed ? `1.5px dashed ${color}` : "none",
          outlineOffset: "1px",
        }}
      />
      {label}
    </span>
  );
}

// ── Status pill ───────────────────────────────────────────────────────────────
const statusStyle: Record<string, string> = {
  "Approved":    "bg-green-100 text-green-800",
  "Pending":     "bg-amber-100 text-amber-800",
  "Denied":      "bg-red-100 text-red-700",
  "Checked out": "bg-gray-100 text-gray-600",
};

// ═════════════════════════════════════════════════════════════════════════════
// MAIN PAGE
// ═════════════════════════════════════════════════════════════════════════════
export default function AnalyticsPage() {
  const user = useSelector(selectUser);

  // ── FILTER STATES ─────────────────────────────────────
const currentYear = new Date().getFullYear();

const [selectedYear, setSelectedYear] = useState<number | undefined>();
const [selectedMonth, setSelectedMonth] = useState<number | undefined>();
const [last15Days, setLast15Days] = useState(true);

const selectedBranchId = useSelector(selectSelectedBranchId);

// ── GRAPH QUERY ───────────────────────────────────────
const {
  data: analyticsGraphResponse,
  isLoading: graphLoading,
  isFetching: graphFetching,
  isError: graphError,
  error: graphErrorData,
} = useGetAnalyticsGraphQuery({
  year: selectedYear,
  month: selectedMonth,
  last_15_days: last15Days,
  branch_id: selectedBranchId || undefined,
});

const gLoading = graphLoading || graphFetching;

const graphData = analyticsGraphResponse?.data;


const hasLineChartData =
  graphData?.line_chart?.some(
    (item) => item.walkIn > 0 || item.preScheduled > 0
  ) ?? false;

const hasDepartmentData =
  graphData?.department_traffic?.some((item) => item.count > 0) ?? false;

const hasApprovalData =
  graphData?.approval_status?.some((item) => item.count > 0) ?? false;

const hasCategoryData =
  graphData?.category_distribution?.some((item) => item.count > 0) ?? false;

const maxDept = Math.max(
  ...(graphData?.department_traffic?.map((d) => d.count) ?? [1])
);

const maxApproval = Math.max(
  ...(graphData?.approval_status?.map((s) => s.count) ?? [1])
);

const maxCategory = Math.max(
  ...(graphData?.category_distribution?.map((c) => c.count) ?? [1])
);

const totalCategoryVisits = (graphData?.category_distribution ?? []).reduce(
  (acc, curr) => acc + curr.count,
  0
);

  const {
    data: analyticsHeaderResponse,
  isLoading: headerLoading,
  isFetching: headerFetching,
  isError: headerError,
  error: headerErrorData,
} = useGetAnalyticsHeaderQuery(selectedBranchId ? { branch_id: selectedBranchId } : undefined);

const todaySummary = analyticsHeaderResponse?.data;

const totalAppts = Number(todaySummary?.total_appointments ?? 0);
const calcPct = (count: number | string | undefined | null) =>
  totalAppts > 0 ? `${Math.round((Number(count ?? 0) / totalAppts) * 100)}%` : "0%";

const isPageLoading =
  graphLoading ||
  graphFetching ||
  headerLoading ||
  headerFetching;

  const hasError = graphError || headerError;

  // ── Detect plan-gated 403 (smart_reports not on current plan) ─────────────
  const isPlanGated =
    hasError &&
    ((graphErrorData as any)?.status === 403 ||
      (headerErrorData as any)?.status === 403);

const chartTitle = last15Days
  ? "Daily visits — last 15 days"
  : selectedYear && selectedMonth
  ? `Daily visits — ${selectedMonth}/${selectedYear}`
  : selectedYear
  ? `Monthly visits — ${selectedYear}`
  : "Analytics";


  if(isPageLoading){
    return <LoadingSpinner/>
  }

  // ── Smart Reports plan gate CTA ───────────────────────────────────────────
  if (isPlanGated) {
    const upgradeBase = user?.role === "admin" ? "/org" : "/user";
    return (
      <section className="h-[70vh] flex flex-col items-center justify-center gap-5 px-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-maroon/10 flex items-center justify-center">
          <Lock size={26} className="text-maroon" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-foreground">Smart Reports & Analytics</h2>
          <p className="text-sm text-muted-foreground max-w-sm">
            Footfall trends, department traffic, approval statistics, and visitor
            category breakdowns require a plan that includes{" "}
            <strong className="text-foreground">Smart Reports</strong>.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 mt-1">
          {user?.role === "admin" && (
            <Link
              to={`${upgradeBase}/upgrade`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-maroon text-white text-sm font-medium hover:bg-maroon/90 transition-colors"
            >
              <TrendingUp size={15} />
              Upgrade Plan
            </Link>
          )}
          <Link
            to={homePathForRole(user?.role)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border bg-white text-foreground text-sm font-medium hover:bg-muted/50 transition-colors"
          >
            Go to Dashboard
          </Link>
        </div>
      </section>
    );
  }

  if (hasError) {
  return (
    <section className="h-[60vh] flex flex-col items-center justify-center gap-3">
      <h2 className="text-lg font-semibold text-red-600">
        Failed to load analytics
      </h2>

      <p className="text-sm text-muted-foreground text-center max-w-md">
        Something went wrong while fetching analytics data.
      </p>

      <button
        onClick={() => window.location.reload()}
        className="px-4 py-2 rounded-xl bg-maroon text-white text-sm"
      >
        Retry
      </button>
    </section>
  );
}

  return (
    <section className="mb-12 w-full max-w-full overflow-x-hidden">
      <AdminSubHeader
        showBack={true}
        to={homePathForRole(user?.role)}
        heading="Analytics"
        subh="Visitor activity overview — today and historical trends"
      />

      <div className="px-4 lg:px-10 mt-6 space-y-6 sm:space-y-8">

        {/* ── TODAY AT A GLANCE ─────────────────────────────────────────── */}
        <div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            <MetricCard
              label="Total visits"
              value={todaySummary?.total_appointments ?? 0}
            />
            <MetricCard
              label="Walk-ins"
              value={todaySummary?.total_walk_ins ?? 0}
              sub={`${calcPct(todaySummary?.total_walk_ins ?? 0)} of total`}
            />
            <MetricCard
              label="Pre-scheduled"
              value={todaySummary?.total_preschedule ?? 0}
              sub={`${calcPct(todaySummary?.total_preschedule ?? 0)} of total`}
            />
            <MetricCard
              label="Checked out"
              value={todaySummary?.total_checkout ?? 0}
              sub={`${calcPct(todaySummary?.total_checkout ?? 0)} cleared`}
            />
            <div className="col-span-2 sm:col-span-1">
              <MetricCard
                label="Pending"
                value={todaySummary?.total_pendings ?? 0}
                sub={`${calcPct(todaySummary?.total_pendings ?? 0)} pending`}
              />
            </div>
          </div>
        </div>

        
        {/* ── FILTER CONTROLS ───────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full">
          {/* Last 15 Days */}
          <button
            onClick={() => {
              setLast15Days(true);
              setSelectedYear(undefined);
              setSelectedMonth(undefined);
            }}
            className={`h-10 px-4 rounded-xl border text-xs sm:text-sm font-medium transition-all shrink-0 text-center ${
              last15Days
                ? "bg-maroon text-white border-maroon"
                : "bg-white text-foreground border-border hover:bg-muted/50"
            }`}
          >
            Last 15 Days
          </button>

          {/* Year & Month Selects */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
            <select
              value={selectedYear ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                if (!raw) {
                  // User cleared year → reset cleanly to Last 15 Days
                  setLast15Days(true);
                  setSelectedYear(undefined);
                  setSelectedMonth(undefined);
                } else {
                  setLast15Days(false);
                  setSelectedYear(Number(raw));
                  setSelectedMonth(undefined);
                }
              }}
              className="h-10 rounded-xl border border-border bg-white px-3 text-xs sm:text-sm outline-none w-full sm:w-36"
            >
              <option value="">Select Year</option>
              {Array.from({ length: 5 }).map((_, i) => {
                const year = currentYear - i;
                return (
                  <option key={year} value={year}>
                    {year}
                  </option>
                );
              })}
            </select>

            <select
              value={selectedMonth ?? ""}
              disabled={!selectedYear}
              onChange={(e) => {
                setLast15Days(false);
                setSelectedMonth(Number(e.target.value));
              }}
              className="h-10 rounded-xl border border-border bg-white px-3 text-xs sm:text-sm outline-none disabled:opacity-50 w-full sm:w-36"
            >
              <option value="">Select Month</option>
              {[
                "January",
                "February",
                "March",
                "April",
                "May",
                "June",
                "July",
                "August",
                "September",
                "October",
                "November",
                "December",
              ].map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ── TREND CHART ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 gap-4">
          <ChartCard title={chartTitle}>
            <div className="flex gap-4 mb-3">
              <LegendDot color={MAROON} label="Walk-in" />
              <LegendDot color={BLUE} label="Pre-scheduled" dashed />
            </div>
            {gLoading ? (
              <div className="h-50 flex items-center justify-center text-sm text-muted-foreground">
                Loading chart...
              </div>
            ) : !hasLineChartData ? (
              <div className="h-50 flex items-center justify-center text-sm text-muted-foreground">
                No chart data available
              </div>
            ) : (
              <div className="w-full h-[220px] sm:h-[260px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={graphData?.line_chart} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradWalkin" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={MAROON} stopOpacity={0.15} />
                        <stop offset="95%" stopColor={MAROON} stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradPre" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={BLUE} stopOpacity={0.1} />
                        <stop offset="95%" stopColor={BLUE} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                    <XAxis
                      dataKey={last15Days || selectedMonth ? "date" : "month"}
                      tick={{ fontSize: 10, fill: "#9ca3af" }}
                      tickLine={false}
                      axisLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "#9ca3af" }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="walkIn"
                      name="Walk-in"
                      stroke={MAROON}
                      strokeWidth={2}
                      fill="url(#gradWalkin)"
                      dot={{ r: 3, fill: MAROON, strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="preScheduled"
                      name="Pre-scheduled"
                      stroke={BLUE}
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      fill="url(#gradPre)"
                      dot={{ r: 3, fill: BLUE, strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartCard>
        </div>

        {/* ── DEPARTMENT + APPROVAL STATUS + VISITOR CATEGORIES ─────── */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

          {/* Department traffic */}
          <ChartCard title="Department traffic">
            {gLoading ? (
              <div className="h-45 flex items-center justify-center text-sm text-muted-foreground">
                Loading departments...
              </div>
            ) : !hasDepartmentData ? (
              <div className="h-45 flex items-center justify-center text-sm text-muted-foreground">
                No department data available
              </div>
            ) : (
              <div className="space-y-3">
                {graphData?.department_traffic?.map((d, i) => {
                  const pct = Math.round((d.count / maxDept) * 100);
                  const opacity = 1 - i * 0.13;

                  return (
                    <div key={d.department} className="flex items-center gap-2 sm:gap-3">
                      <span className="text-[11px] text-muted-foreground w-20 sm:w-28 shrink-0 truncate" title={d.department}>
                        {d.department}
                      </span>

                      <div className="flex-1 bg-muted rounded-full h-2 min-w-0">
                        <div
                          className="h-2 rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            background: MAROON,
                            opacity,
                          }}
                        />
                      </div>

                      <span className="text-[11px] font-medium text-foreground w-6 text-right shrink-0">
                        {d.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </ChartCard>

          {/* Approval status */}
          <ChartCard title="Approval status">
            {gLoading ? (
              <div className="h-45 flex items-center justify-center text-sm text-muted-foreground">
                Loading approvals...
              </div>
            ) : !hasApprovalData ? (
              <div className="h-45 flex items-center justify-center text-sm text-muted-foreground">
                No approval data available
              </div>
            ) : (
              <div className="space-y-3 mb-4">
                {graphData?.approval_status?.map((s) => {
                  const pct = Math.round((s.count / maxApproval) * 100);

                  return (
                    <div key={s.status} className="flex items-center gap-2 sm:gap-3">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full w-20 sm:w-24 shrink-0 text-center truncate ${statusStyle[s.status] || "bg-gray-100 text-gray-700"}`}
                      >
                        {s.status}
                      </span>

                      <div className="flex-1 bg-muted rounded-full h-1.5 min-w-0">
                        <div
                          className="h-1.5 rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            background: s.color,
                          }}
                        />
                      </div>

                      <span className="text-[11px] font-medium text-foreground w-6 text-right shrink-0">
                        {s.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </ChartCard>

          {/* Visitor categories */}
          <ChartCard title="Visitor categories">
            {gLoading ? (
              <div className="h-45 flex items-center justify-center text-sm text-muted-foreground">
                Loading categories...
              </div>
            ) : !hasCategoryData ? (
              <div className="h-45 flex items-center justify-center text-sm text-muted-foreground">
                No visitor category data available
              </div>
            ) : (
              <div className="space-y-3">
                {graphData?.category_distribution?.map((c) => {
                  const pct = Math.round((c.count / maxCategory) * 100);
                  const sharePct = totalCategoryVisits > 0 ? Math.round((c.count / totalCategoryVisits) * 100) : 0;

                  return (
                    <div key={c.category} className="flex items-center gap-2 sm:gap-3">
                      <div className="w-24 sm:w-28 shrink-0">
                        <CategoryBadge category={c.category} />
                      </div>

                      <div className="flex-1 bg-muted rounded-full h-2 min-w-0">
                        <div
                          className="h-2 rounded-full transition-all duration-500 bg-maroon"
                          style={{
                            width: `${pct}%`,
                          }}
                        />
                      </div>

                      <span className="text-[11px] font-medium text-foreground w-12 text-right shrink-0">
                        {c.count} <span className="text-[10px] text-muted-foreground font-normal">({sharePct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </ChartCard>

        </div>

        {/* ── SECURITY & ACCESS ─────────────────────────────────────────── */}
        <div>
          <SectionLabel>Security & access</SectionLabel>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            <MetricCard
              label="Laptops registered"
              value={Number(todaySummary?.total_laptop_registered ?? 0)}
              sub={`${calcPct(todaySummary?.total_laptop_registered)} of visitors`}
              icon={<Laptop size={14} />}
            />
            <MetricCard
              label="Vehicles registered"
              value={Number(todaySummary?.vehicles_registered ?? 0)}
              sub={`${calcPct(todaySummary?.vehicles_registered)} of visitors`}
              icon={<Car size={14} />}
            />
            <MetricCard
              label="Passes issued"
              value={Number(todaySummary?.total_passes_issued ?? 0)}
              sub={`${calcPct(todaySummary?.total_passes_issued)} coverage`}
              delta={5}
              icon={<BadgeCheck size={14} />}
            />
            <MetricCard
              label="Identity verified"
              value={Number(todaySummary?.total_id_verified ?? 0)}
              sub={`${calcPct(todaySummary?.total_id_verified)} verified`}
              icon={<IdCard size={14} />}
            />
            <div className="col-span-2 sm:col-span-1">
              <MetricCard
                label="Compliance docs filed"
                value={Number(todaySummary?.total_compliance_docs_filed ?? 0)}
                sub="Attached & verified"
                icon={<FileCheck size={14} />}
              />
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}