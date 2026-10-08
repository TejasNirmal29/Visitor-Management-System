import { useMemo } from "react";
import { planColumns } from "./plan-table/column";
import { PlanDataTable } from "./plan-table/data-table";
import type { Plan } from "@/data/saasModels";

interface PlansTableProps {
  plans: Plan[];
  setPage: (p: number) => void;
  columnFilters: any[];
  setColumnFilters: (f: any) => void;
  totalPages: number;
  page: number;
  onPrevious: () => void;
  onNext: () => void;
  isFetching?: boolean;
  setPlanActive: (id: string, is_active: boolean) => void | Promise<void>;
}

export default function PlansTable({
  plans,
  setPage,
  columnFilters,
  setColumnFilters,
  totalPages,
  page,
  onPrevious,
  onNext,
  isFetching,
  setPlanActive,
}: PlansTableProps) {
  const meta = useMemo(
    () => ({ setPlanActive }),
    [setPlanActive],
  );

  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="border rounded-lg overflow-x-auto">
        <PlanDataTable
          columns={planColumns}
          data={plans}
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
