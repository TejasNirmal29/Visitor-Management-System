import { useMemo } from "react";
import { planColumns } from "./plan-table/column";
import { PlanDataTable } from "./plan-table/data-table";
import type { Organization, Plan } from "@/data/demoSaaS";

interface PlansTableProps {
  plans: Plan[];
  organizations: Organization[];
  setPage: (p: number) => void;
  columnFilters: any[];
  setColumnFilters: (f: any) => void;
  totalPages: number;
  page: number;
  onPrevious: () => void;
  onNext: () => void;
  setPlanActive: (id: string, is_active: boolean) => void;
}

export default function PlansTable({
  plans,
  organizations,
  setPage,
  columnFilters,
  setColumnFilters,
  totalPages,
  page,
  onPrevious,
  onNext,
  setPlanActive,
}: PlansTableProps) {
  const orgCountByPlanId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const org of organizations) {
      counts[org.plan_id] = (counts[org.plan_id] || 0) + 1;
    }
    return counts;
  }, [organizations]);

  const meta = useMemo(
    () => ({ setPlanActive, orgCountByPlanId }),
    [setPlanActive, orgCountByPlanId],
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
        />
      </div>
    </section>
  );
}
