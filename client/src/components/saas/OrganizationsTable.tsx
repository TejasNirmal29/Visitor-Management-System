import { useMemo } from "react";
import { organizationColumns } from "./table/column";
import { OrganizationDataTable } from "./table/data-table";
import type { Organization } from "@/data/saasModels";

interface OrganizationsTableProps {
  organizations: Organization[];
  setPage: (p: number) => void;
  columnFilters: any[];
  setColumnFilters: (f: any) => void;
  totalPages: number;
  page: number;
  onPrevious: () => void;
  onNext: () => void;
  isFetching?: boolean;
  setOrgActive: (id: string, is_active: boolean) => void | Promise<void>;
  plans: import("@/data/saasModels").Plan[];
}

export default function OrganizationsTable({
  organizations,
  setPage,
  columnFilters,
  setColumnFilters,
  totalPages,
  page,
  onPrevious,
  onNext,
  isFetching,
  setOrgActive,
  plans,
}: OrganizationsTableProps) {
  const meta = useMemo(
    () => ({
      setOrgActive,
      plans,
    }),
    [setOrgActive, plans],
  );

  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="border rounded-lg">
        <OrganizationDataTable
          columns={organizationColumns}
          data={organizations}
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
