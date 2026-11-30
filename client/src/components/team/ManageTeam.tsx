import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import TeamTable from "./TeamTable";
import { useGetAllEmployeesQuery, type Employee } from "@/lib/features/employee/employeeApi";
import { useGetOrganizationDepartmentsQuery } from "@/lib/features/visitor-check-in/visitorApi";
import TeamFilters from "./TeamFilter";
import EmployeeForm from "./EmployeeForm";
import AdminEditSheet from "@/components/settings/AdminEditSheet";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import { homePathForRole } from "@/contants";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";
import { selectSelectedBranchId } from "@/lib/features/branch/activeBranchSlice";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";

type ColumnFilter = {
  id: string;
  value: string;
};
const LIMIT = 10;

export default function ManageTeam() {
  const user = useSelector(selectUser);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [employeeSheetOpen, setEmployeeSheetOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(
    null,
  );
  const [sheetMode, setSheetMode] = useState<"add" | "edit">("add");

  const [editAdminModalOpen, setEditAdminModalOpen] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState<Employee | null>(null);

  const [columnFilters, setColumnFilters] = useState<ColumnFilter[]>([]);

  const departmentFilter = useMemo(() => {
    const filter = columnFilters.find((f) => f.id === "department_name");
    return filter?.value || "";
  }, [columnFilters]);

  const branchFilter = useMemo(() => {
    const filter = columnFilters.find((f) => f.id === "branch_names");
    return filter?.value || "";
  }, [columnFilters]);

  const roleFilter = useMemo(() => {
    const filter = columnFilters.find((f) => f.id === "role");
    return filter?.value || "";
  }, [columnFilters]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const handleColumnFiltersChange = (updater: ColumnFilter[] | ((current: ColumnFilter[]) => ColumnFilter[])) => {
    setColumnFilters((current) => typeof updater === "function" ? updater(current) : updater);
    setPage(1);
  };

  const selectedBranchId = useSelector(selectSelectedBranchId);

  useEffect(() => {
    setPage(1);
  }, [selectedBranchId]);

  const { data, isLoading, isFetching } = useGetAllEmployeesQuery({
    page,
    limit: LIMIT,
    search: debouncedSearch,
    department: departmentFilter,
    role: roleFilter,
    branch: selectedBranchId || branchFilter,
  });

  const { data: departments } = useGetOrganizationDepartmentsQuery();
  const { data: branchResponse } = useGetOrganizationBranchesQuery();
  const { data: orgData } = useGetMyOrganizationQuery();
  const branches = branchResponse?.data?.branches ?? [];

  const employees = useMemo(() => data?.data?.data || [], [data]);
  const totalPages = useMemo(
    () => data?.data?.pagination?.totalPages || 1,
    [data],
  );
  const currentPage = useMemo(
    () => data?.data?.pagination?.page || 1,
    [data],
  );

  const handleClear = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  };

  const handlePrevious = () => setPage((prev) => Math.max(prev - 1, 1));
  const handleNext = () =>
    setPage((prev) => (prev < totalPages ? prev + 1 : prev));

  const handleAddEmployee = () => {
    setSheetMode("add");
    setSelectedEmployee(null);
    setEmployeeSheetOpen(true);
  };

  return (
    <section className="mb-10">
      <AdminSubHeader
        showBack={true}
        to={user?.billing_only ? "/org/settings?section=billing" : homePathForRole(user?.role)}
        heading="Manage Team"
        subh="View all employees — their department, position, and last active"
      />

      {user?.billing_only && (
        <div className="mx-4 mt-4 lg:mx-10 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-sm text-amber-900">Subscription Inactive — Prune Seats to Match Plan</p>
            <p className="mt-0.5 text-amber-800">
              Your subscription is currently paused. You can delete or deactivate excess team members below to fit within lower plan limits (e.g. Basic allows up to 5 staff and 1 admin) before completing checkout.
            </p>
            <div className="mt-2">
              <Link
                to="/org/settings?section=billing"
                className="inline-flex items-center gap-1 font-semibold text-maroon hover:underline"
              >
                Return to Billing &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}

      <TeamFilters
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        handleClear={handleClear}
        onCreate={handleAddEmployee}
        isBillingOnly={Boolean(user?.billing_only)}
      />

      <TeamTable
        members={employees}
        departments={departments || []}
        branches={branches}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={handleColumnFiltersChange}
        totalPages={totalPages}
        page={currentPage}
        onPrevious={handlePrevious}
        onNext={handleNext}
        isFetching={isFetching || isLoading}
        setEditMember={setSelectedEmployee}
        setEditOpen={setEmployeeSheetOpen}
        setSheetMode={setSheetMode}
        setEditAdmin={setSelectedAdmin}
        setEditAdminOpen={setEditAdminModalOpen}
      />

      {employeeSheetOpen && <EmployeeForm
        open={employeeSheetOpen}
        onClose={setEmployeeSheetOpen}
        employee={selectedEmployee}
        departments={departments || []}
        mode={sheetMode}
      />}
      {editAdminModalOpen && (
        <AdminEditSheet
          open={editAdminModalOpen}
          onOpenChange={setEditAdminModalOpen}
          admin={selectedAdmin}
          isMainAdmin={
            selectedAdmin?.id === orgData?.org_admin_id ||
            selectedAdmin?.user_id === orgData?.org_admin_id
          }
        />
      )}
    </section>
  );
}
