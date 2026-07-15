import { useEffect, useMemo, useState } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";
import PlanFilters from "@/components/saas/PlanFilters";
import PlansTable from "@/components/saas/PlansTable";
import { useDemoSaaS } from "@/lib/demoSaaSContext";

type ColumnFilter = {
  id: string;
  value: string;
};

const LIMIT = 10;

export default function PlansPage() {
  const { plans, setPlanActive, organizations } = useDemoSaaS();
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

  useEffect(() => {
    setPage(1);
  }, [columnFilters]);

  const statusFilter = useMemo(
    () => columnFilters.find((f) => f.id === "is_active")?.value || "",
    [columnFilters],
  );

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return [...plans]
      .sort((a, b) => a.display_order - b.display_order)
      .filter((plan) => {
        if (q) {
          const hay = `${plan.name} ${plan.description} ${plan.support}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (statusFilter === "active" && !plan.is_active) return false;
        if (statusFilter === "inactive" && plan.is_active) return false;
        return true;
      });
  }, [plans, debouncedSearch, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / LIMIT));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageRows = useMemo(() => {
    const start = (page - 1) * LIMIT;
    return filtered.slice(start, start + LIMIT);
  }, [filtered, page]);

  const handleClear = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  };

  const handlePrevious = () => setPage((prev) => Math.max(prev - 1, 1));
  const handleNext = () =>
    setPage((prev) => (prev < totalPages ? prev + 1 : prev));

  return (
    <section className="mb-10">
      <AdminSubHeader
        showBack
        to="/admin"
        heading="Subscription Plans"
        subh="Manage Basic, Business, Enterprise and custom tiers"
      />

      <PlanFilters
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        handleClear={handleClear}
      />

      <PlansTable
        plans={pageRows}
        organizations={organizations}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        totalPages={totalPages}
        page={page}
        onPrevious={handlePrevious}
        onNext={handleNext}
        setPlanActive={setPlanActive}
      />
    </section>
  );
}
