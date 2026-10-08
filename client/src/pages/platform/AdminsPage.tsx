import { useEffect, useMemo, useState } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";
import AdminFilters from "@/components/saas/AdminFilters";
import AdminsTable from "@/components/saas/AdminsTable";
import {
  useGetSuperAdminsPaginatedQuery,
  useUpdateAdminMutation,
} from "@/lib/features/platform/platformApi";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";

type ColumnFilter = {
  id: string;
  value: string;
};
type ColumnFilterUpdater = ColumnFilter[] | ((current: ColumnFilter[]) => ColumnFilter[]);

const LIMIT = 10;

export default function AdminsPage() {
  const user = useSelector(selectUser);
  const [updateAdmin] = useUpdateAdminMutation();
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

  const { data, isLoading, isFetching } = useGetSuperAdminsPaginatedQuery({
    page,
    limit: LIMIT,
    search: debouncedSearch.trim(),
    is_active: isActiveParam,
  });

  const admins = data?.admins ?? [];
  const totalPages = Math.max(1, data?.pagination.total_pages ?? 1);

  const currentPage = Math.min(page, totalPages);

  const handleSetPlatformAdminActive = async (
    id: string,
    is_active: boolean,
  ) => {
    if (user?.id === id && !is_active) {
      return { ok: false, reason: "You cannot deactivate your own account" };
    }
    try {
      await updateAdmin({ id, body: { is_active } }).unwrap();
      return { ok: true as const };
    } catch {
      return { ok: false, reason: "Could not update admin status" };
    }
  };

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
        admins={admins}
        currentUserId={user?.id}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={handleColumnFiltersChange}
        totalPages={totalPages}
        page={currentPage}
        onPrevious={() => setPage((p) => Math.max(p - 1, 1))}
        onNext={() => setPage((p) => (p < totalPages ? p + 1 : p))}
        isFetching={isLoading || isFetching}
        setPlatformAdminActive={handleSetPlatformAdminActive}
      />
    </section>
  );
}
