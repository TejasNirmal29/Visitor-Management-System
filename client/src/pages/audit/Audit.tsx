import AdminSubHeader from "@/components/AdminSubHeader";
import AuditFilters from "@/components/audit/AuditFilters";
import AuditTable from "@/components/audit/AuditTable";
import { useGetAllAuditsQuery } from "@/lib/features/audit/auditApi";
import { homePathForRole } from "@/contants";
import { selectUser } from "@/lib/features/auth/authSlice";
import { useSelector } from "react-redux";
import { Lock, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

type ColumnFilter = {
  id: string;
  value: string;
};

const LIMIT = 10;

export default function Audit() {
  const user = useSelector(selectUser);
  const [page, setPage] = useState(1);
//   const [searchInput, setSearchInput] = useState("");
//   const [debouncedSearch, setDebouncedSearch] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFilter[]>([]);
  const [action, setAction] = useState("");
  const [date, setDate] = useState("");

  const { data, isLoading, isFetching, error } = useGetAllAuditsQuery({
    page,
    limit: LIMIT,
    action,
    date,
  });

  const isForbidden = (error as any)?.status === 403;

  const audits = useMemo(() => data?.data?.data || [], [data]);
  const totalPages = useMemo(
    () => data?.data?.pagination?.total_pages || 1,
    [data],
  );
  const currentPage = useMemo(() => data?.data?.pagination?.page || 1, [data]);

  const handlePrevious = () => setPage((prev) => Math.max(prev - 1, 1));
  const handleNext = () =>
    setPage((prev) => (prev < totalPages ? prev + 1 : prev));

  if (isForbidden) {
    const upgradeBase = user?.role === "admin" ? "/org" : "/user";
    return (
      <section className="mb-12 w-full max-w-full overflow-x-hidden">
        <AdminSubHeader
          showBack={true}
          to={homePathForRole(user?.role)}
          heading="Audit Trail"
          subh="Immutable, append-only event log"
        />
        <div className="h-[60vh] flex flex-col items-center justify-center gap-5 px-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-maroon/10 flex items-center justify-center">
            <Lock size={26} className="text-maroon" />
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-xl font-bold text-foreground">Audit Trail & Compliance Logs</h2>
            <p className="text-sm text-muted-foreground">
              Your organization's current subscription does not include audit logs.
              Upgrade your subscription to unlock tamper-evident activity logs, actor attribution, and compliance export reports.
            </p>
          </div>
          {user?.role === "admin" && (
            <Link
              to={`${upgradeBase}/upgrade`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-maroon text-white text-sm font-medium hover:bg-maroon/90 transition-colors"
            >
              <TrendingUp size={15} />
              Upgrade Plan
            </Link>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mb-12 w-full max-w-full overflow-x-hidden">
      <AdminSubHeader
        showBack={true}
        to={homePathForRole(user?.role)}
        heading="Audit Trail"
        subh="Immutable, append-only event log"
      />

      <AuditFilters
        // searchInput={searchInput}
        // setSearchInput={setSearchInput}
        // handleClear={handleClear}
        date={date}
        setDate={setDate}
      />

      <AuditTable
        data={audits}
        page={currentPage}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        totalPages={totalPages}
        onPrevious={handlePrevious}
        onNext={handleNext}
        isFetching={isFetching || isLoading}
        action={action}
        setAction={setAction}
      />
    </section>
  );
}
