import { useEffect, useMemo, useState } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";
import PlanFilters from "@/components/saas/PlanFilters";
import PlansTable from "@/components/saas/PlansTable";
import {
  useGetPlansPaginatedQuery,
  useUpdatePlanMutation,
} from "@/lib/features/platform/platformApi";

type ColumnFilter = {
  id: string;
  value: string;
};
type ColumnFilterUpdater = ColumnFilter[] | ((current: ColumnFilter[]) => ColumnFilter[]);

const LIMIT = 10;

export default function PlansPage() {
  const [updatePlan] = useUpdatePlanMutation();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFilter[]>([]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const handleColumnFiltersChange = (updater: ColumnFilterUpdater) => {
    setColumnFilters((current) => typeof updater === "function" ? updater(current) : updater);
    setPage(1);
  };

  const statusFilter = useMemo(
    () => columnFilters.find((f) => f.id === "is_active")?.value || "",
    [columnFilters],
  );

  const isActiveParam = useMemo(() => {
    if (statusFilter === "active") return true;
    if (statusFilter === "inactive") return false;
    return null;
  }, [statusFilter]);

  const { data, isLoading, isFetching } = useGetPlansPaginatedQuery({
    page,
    limit: LIMIT,
    search: debouncedSearch.trim(),
    is_active: isActiveParam,
  });

  const plans = data?.plans ?? [];

  const totalPages = Math.max(1, data?.pagination.total_pages ?? 1);

  const currentPage = Math.min(page, totalPages);

  const handleClear = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  };

  const handlePrevious = () => setPage((prev) => Math.max(prev - 1, 1));
  const handleNext = () =>
    setPage((prev) => (prev < totalPages ? prev + 1 : prev));

  const handleSetPlanActive = async (id: string, is_active: boolean) => {
    await updatePlan({ id, body: { is_active } }).unwrap();
  };

  return (
    <section className="mb-10">
      <AdminSubHeader
        showBack
        to="/admin"
        heading="Subscription Plans"
        subh="Manage monthly and annual organization pricing, account limits, features and plan availability"
      />

      <PlanFilters
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        handleClear={handleClear}
      />

      <PlansTable
        plans={plans}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={handleColumnFiltersChange}
        totalPages={totalPages}
        page={currentPage}
        onPrevious={handlePrevious}
        onNext={handleNext}
        isFetching={isLoading || isFetching}
        setPlanActive={handleSetPlanActive}
      />
    </section>
  );
}
