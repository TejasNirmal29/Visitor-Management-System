import { useEffect, useMemo, useState } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";
import OrganizationFilters from "@/components/saas/OrganizationFilters";
import OrganizationsTable from "@/components/saas/OrganizationsTable";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import { useUpdateOrganizationMutation } from "@/lib/features/platform/platformApi";

type ColumnFilter = {
  id: string;
  value: string;
};

const LIMIT = 10;

export default function OrganizationsPage() {
  const { organizations, setOrgActive, plans } = useDemoSaaS();
  const [updateOrganization] = useUpdateOrganizationMutation();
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

  const planFilter = useMemo(
    () => columnFilters.find((f) => f.id === "plan")?.value || "",
    [columnFilters],
  );

  const statusFilter = useMemo(
    () => columnFilters.find((f) => f.id === "is_active")?.value || "",
    [columnFilters],
  );

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return organizations.filter((org) => {
      if (q) {
        const hay = [
          org.name,
          org.slug,
          org.contact,
          org.city,
          org.state,
          org.phone,
          org.gstin,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (planFilter) {
        if (org.plan_id !== planFilter) return false;
      }

      if (statusFilter === "active" && !org.is_active) return false;
      if (statusFilter === "suspended" && org.is_active) return false;

      return true;
    });
  }, [organizations, debouncedSearch, planFilter, statusFilter]);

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

  const handleSetOrgActive = async (id: string, is_active: boolean) => {
    await updateOrganization({ id, body: { is_active } }).unwrap();
    setOrgActive(id, is_active);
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
        organizations={pageRows}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        totalPages={totalPages}
        page={page}
        onPrevious={handlePrevious}
        onNext={handleNext}
        setOrgActive={handleSetOrgActive}
        plans={plans}
      />
    </section>
  );
}
