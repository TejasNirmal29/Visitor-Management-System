import { useEffect, useMemo, useState } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";
import OrganizationFilters from "@/components/saas/OrganizationFilters";
import OrganizationsTable from "@/components/saas/OrganizationsTable";
import {
  useGetAllPlansQuery,
  useGetOrganizationsPaginatedQuery,
  useUpdateOrganizationMutation,
} from "@/lib/features/platform/platformApi";
import { notify } from "@/lib/utils/toasts";

type ColumnFilter = {
  id: string;
  value: string;
};
type ColumnFilterUpdater = ColumnFilter[] | ((current: ColumnFilter[]) => ColumnFilter[]);

const LIMIT = 10;

export default function OrganizationsPage() {
  const [updateOrganization] = useUpdateOrganizationMutation();
  const { data: plans = [] } = useGetAllPlansQuery();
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

  const planFilter = useMemo(
    () => columnFilters.find((f) => f.id === "plan")?.value || "",
    [columnFilters],
  );

  const statusFilter = useMemo(
    () => columnFilters.find((f) => f.id === "is_active")?.value || "",
    [columnFilters],
  );

  const isActiveParam = useMemo(() => {
    if (statusFilter === "active") return true;
    if (statusFilter === "suspended") return false;
    return null;
  }, [statusFilter]);

  const { data, isLoading, isFetching } = useGetOrganizationsPaginatedQuery({
    page,
    limit: LIMIT,
    search: debouncedSearch.trim(),
    is_active: isActiveParam,
    plan_type: planFilter || null,
  });

  const organizations = data?.organizations ?? [];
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

  const handleSetOrgActive = async (id: string, is_active: boolean) => {
    await updateOrganization({ id, body: { is_active } }).unwrap();
    notify.success(is_active ? "Organization activated successfully." : "Organization deactivated successfully.");
  };

  return (
    <section className="mb-10">
      <AdminSubHeader
        showBack
        to="/admin"
        heading="Organizations"
        subh="Create organizations and manage their plans"
      />

      <OrganizationFilters
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        handleClear={handleClear}
      />

      <OrganizationsTable
        organizations={organizations}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={handleColumnFiltersChange}
        totalPages={totalPages}
        page={currentPage}
        onPrevious={handlePrevious}
        onNext={handleNext}
        isFetching={isLoading || isFetching}
        setOrgActive={handleSetOrgActive}
        plans={plans}
      />
    </section>
  );
}
