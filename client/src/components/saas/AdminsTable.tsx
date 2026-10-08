import { useMemo } from "react";
import { platformAdminColumns } from "./admin-table/column";
import { AdminDataTable } from "./admin-table/data-table";
import type { PlatformAdmin } from "@/data/saasModels";

interface AdminsTableProps {
  admins: PlatformAdmin[];
  currentUserId?: string;
  setPage: (p: number) => void;
  columnFilters: any[];
  setColumnFilters: (f: any) => void;
  totalPages: number;
  page: number;
  onPrevious: () => void;
  onNext: () => void;
  isFetching?: boolean;
  setPlatformAdminActive: (
    id: string,
    is_active: boolean,
  ) =>
    | { ok: boolean; reason?: string }
    | Promise<{ ok: boolean; reason?: string }>;
}

export default function AdminsTable({
  admins,
  currentUserId,
  setPage,
  columnFilters,
  setColumnFilters,
  totalPages,
  page,
  onPrevious,
  onNext,
  isFetching,
  setPlatformAdminActive,
}: AdminsTableProps) {
  const meta = useMemo(
    () => ({ currentUserId, setPlatformAdminActive }),
    [currentUserId, setPlatformAdminActive],
  );

  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="border rounded-lg overflow-x-auto">
        <AdminDataTable
          columns={platformAdminColumns}
          data={admins}
          meta={meta}
          setPage={setPage}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
          totalPages={totalPages}
          page={page}
          onPrevious={onPrevious}
          onNext={onNext}
          isFetching={isFetching}
        />
      </div>
    </section>
  );
}
