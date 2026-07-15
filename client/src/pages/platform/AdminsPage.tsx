import { useEffect, useMemo, useState } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";
import AdminFilters from "@/components/saas/AdminFilters";
import AdminsTable from "@/components/saas/AdminsTable";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";

type ColumnFilter = {
  id: string;
  value: string;
};

const LIMIT = 10;

export default function AdminsPage() {
  const user = useSelector(selectUser);
  const { platformAdmins, setPlatformAdminActive } = useDemoSaaS();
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
    return platformAdmins.filter((admin) => {
      if (q) {
        const hay =
          `${admin.first_name} ${admin.last_name} ${admin.email} ${admin.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter === "active" && !admin.is_active) return false;
      if (statusFilter === "inactive" && admin.is_active) return false;
      return true;
    });
  }, [platformAdmins, debouncedSearch, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / LIMIT));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageRows = useMemo(() => {
    const start = (page - 1) * LIMIT;
    return filtered.slice(start, start + LIMIT);
  }, [filtered, page]);

  return (
    <section className="mb-10">
      <AdminSubHeader
        showBack
        to="/admin"
        heading="Platform Admins"
        subh="Manage super admin accounts for this application"
      />

      <AdminFilters
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        handleClear={() => {
          setSearchInput("");
          setDebouncedSearch("");
          setPage(1);
        }}
      />

      <AdminsTable
        admins={pageRows}
        currentUserId={user?.id}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        totalPages={totalPages}
        page={page}
        onPrevious={() => setPage((p) => Math.max(p - 1, 1))}
        onNext={() =>
          setPage((p) => (p < totalPages ? p + 1 : p))
        }
        setPlatformAdminActive={setPlatformAdminActive}
      />
    </section>
  );
}
