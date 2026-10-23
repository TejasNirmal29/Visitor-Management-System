// import { useMemo } from "react";
import { teamColumns } from "./table/column";
import { TeamDataTable } from "./table/data-table";
import type { Employee } from "@/lib/features/employee/employeeApi";
import type { Department } from "@/lib/features/visitor-check-in/visitorApi";
import type { OrganizationBranch } from "@/lib/features/branch/branchApi";
import { useMemo } from "react";
interface TeamTableProps {
  members: Employee[];
  departments: Department[];
  branches: Pick<OrganizationBranch, "id" | "name" | "is_active" | "gates">[];
  setPage: (p: number) => void;
  columnFilters: any[];
  setColumnFilters: (f: any) => void;
  totalPages: number;
  page: number;
  onPrevious: () => void;
  onNext: () => void;
  isFetching?: boolean;
  setEditMember: (employee: Employee | null) => void;
  setEditOpen: (open: boolean) => void;
  setSheetMode: (mode: "add" | "edit") => void;
  setEditAdmin: (admin: Employee | null) => void;
  setEditAdminOpen: (open: boolean) => void;
}

export default function TeamTable({
  members,
  departments,
  branches,
  setEditMember,
  setEditOpen,
  setSheetMode,
  setEditAdmin,
  setEditAdminOpen,
  setPage,
  columnFilters,
  setColumnFilters,
  totalPages,
  page,
  onPrevious,
  onNext,
  isFetching,
}: TeamTableProps) {
  const meta = useMemo(
    () => ({
      departments,
      branches,
      setEditMember,
      setEditOpen,
      setSheetMode,
      setEditAdmin,
      setEditAdminOpen,
    }),
    [
      departments,
      branches,
      setEditMember,
      setEditOpen,
      setSheetMode,
      setEditAdmin,
      setEditAdminOpen,
    ],
  );

  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="border rounded-lg">
        <TeamDataTable
          columns={teamColumns}
          data={members}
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
