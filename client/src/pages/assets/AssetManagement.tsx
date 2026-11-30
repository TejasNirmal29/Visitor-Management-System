import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Laptop,
  Search,
  Plus,
  UserRound,
  CalendarClock,
  X,
  ExternalLink,
  FileText,
  Pencil,
  Trash2,
  RotateCcw,
  CheckCircle2,
  Info,
} from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ColumnFilterMenu } from "@/components/ui/column-filter-menu";
import { useSelector } from "react-redux";
import { notify as toast } from "@/lib/utils/toasts";
import { selectUser } from "@/lib/features/auth/authSlice";
import { selectSelectedBranchId } from "@/lib/features/branch/activeBranchSlice";
import { homePathForRole } from "@/contants";
import { resolveImageUrl } from "@/lib/utils/helperFunctions";
import AssetReportDownload from "./AssetReportDownload";
import {
  useAddEmployeeAssetMutation,
  useUpdateEmployeeAssetMutation,
  useReturnEmployeeAssetMutation,
  useDeleteEmployeeAssetMutation,
  useGetEmployeeAssetsQuery,
  useLazyGetEmployeeAssetsQuery,
  useGetVisitorAssetsQuery,
  type AssetPayload,
  type EmployeeAsset,
  type VisitorAsset,
} from "@/lib/features/asset/assetApi";
import { useGetAllEmployeesQuery } from "@/lib/features/employee/employeeApi";

const dateLabel = (value?: string | null) => (value ? new Date(value).toLocaleString() : "—");

function isVisitorAsset(asset: EmployeeAsset | VisitorAsset): asset is VisitorAsset {
  return "visitor_id" in asset || !("employee_user_id" in asset);
}

export default function AssetManagement() {
  const user = useSelector(selectUser);
  const isAdmin = user?.role === "admin";
  const isBranchManager = user?.role === "user" && user?.branch_access_role === "branch_admin";
  const canManageAssets = isAdmin || isBranchManager;
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab = tabParam === "visitors" ? "visitors" : "employees";
  const [tab, setTab] = useState(initialTab);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [employeeAssetPage, setEmployeeAssetPage] = useState(1);
  const [visitorAssetPage, setVisitorAssetPage] = useState(1);

  useEffect(() => {
    if (tabParam === "employees" || tabParam === "visitors") {
      setTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (value: string) => {
    setTab(value);
    setPage(1);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("tab", value);
      return next;
    }, { replace: true });
  };
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewAsset, setViewAsset] = useState<EmployeeAsset | VisitorAsset | null>(null);
  const [employeePickerOpen, setEmployeePickerOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<{ id: string; name: string; email: string } | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [debouncedEmployeeSearch, setDebouncedEmployeeSearch] = useState("");
  const [employeeSearchPage, setEmployeeSearchPage] = useState(1);
  const [assetError, setAssetError] = useState("");
  const [isCheckingAsset, setIsCheckingAsset] = useState(false);
  const [asset, setAsset] = useState<AssetPayload>({ asset_type: "laptop", serial_no: "" });

  // Edit asset dialog state
  const [editAsset, setEditAsset] = useState<EmployeeAsset | null>(null);
  const [editForm, setEditForm] = useState<AssetPayload>({ asset_type: "laptop", serial_no: "" });
  const [editEmployee, setEditEmployee] = useState<{ id: string; name: string; email: string } | null>(null);
  const [editError, setEditError] = useState("");
  const [editPickerOpen, setEditPickerOpen] = useState(false);

  // Return asset dialog state
  const [assetToReturn, setAssetToReturn] = useState<EmployeeAsset | null>(null);
  const [returnNotes, setReturnNotes] = useState("");

  // Delete asset dialog state
  const [assetToDelete, setAssetToDelete] = useState<EmployeeAsset | null>(null);

  const selectedBranchId = useSelector(selectSelectedBranchId);
  const globalSearch = Boolean(search.trim());
  const { data: employeeAssetResponse, isLoading: employeeLoading, isFetching: employeeFetching } =
    useGetEmployeeAssetsQuery(
      {
        search,
        status: statusFilter === "all" ? undefined : statusFilter,
        page: globalSearch ? employeeAssetPage : page,
        branch_id: selectedBranchId || undefined,
      },
      { skip: !globalSearch && tab !== "employees" }
    );
  const { data: visitorAssetResponse, isLoading: visitorLoading, isFetching: visitorFetching } =
    useGetVisitorAssetsQuery(
      { search, page: globalSearch ? visitorAssetPage : page, branch_id: selectedBranchId || undefined },
      { skip: !globalSearch && tab !== "visitors" }
    );
  const { data: employeesResponse, isFetching: employeesFetching } = useGetAllEmployeesQuery(
    { page: employeeSearchPage, limit: 50, search: debouncedEmployeeSearch },
    { skip: !dialogOpen && !editPickerOpen }
  );

  const [addAsset, { isLoading: isAdding }] = useAddEmployeeAssetMutation();
  const [updateAssetMutation, { isLoading: isUpdating }] = useUpdateEmployeeAssetMutation();
  const [returnAssetMutation, { isLoading: isReturning }] = useReturnEmployeeAssetMutation();
  const [deleteAssetMutation, { isLoading: isDeleting }] = useDeleteEmployeeAssetMutation();
  const [checkEmployeeAssets] = useLazyGetEmployeeAssetsQuery();

  const employeeAssets = employeeAssetResponse?.data?.data || [];
  const visitorAssets = visitorAssetResponse?.data?.data || [];
  const employees = employeesResponse?.data?.data || [];
  const employeeAssetsLoading = employeeLoading || employeeFetching;
  const visitorAssetsLoading = visitorLoading || visitorFetching;
  const currentPath = homePathForRole(user?.role);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedEmployeeSearch(employeeSearch);
      setEmployeeSearchPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [employeeSearch]);

  const resetAssetDialog = () => {
    setSelectedEmployee(null);
    setEmployeePickerOpen(false);
    setEmployeeSearch("");
    setDebouncedEmployeeSearch("");
    setEmployeeSearchPage(1);
    setAssetError("");
    setAsset({ asset_type: "laptop", serial_no: "" });
  };

  const handleAssetDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isCheckingAsset || isAdding)) return;
    setDialogOpen(nextOpen);
    if (!nextOpen) resetAssetDialog();
  };

  const openAddDialog = () => {
    resetAssetDialog();
    setDialogOpen(true);
  };

  const submitAsset = async () => {
    if (!selectedEmployee || !asset.serial_no.trim()) return;
    const serialNo = asset.serial_no.trim();
    if (serialNo.length > 100) {
      setAssetError("Serial number must be 100 characters or fewer");
      return;
    }

    try {
      setIsCheckingAsset(true);
      const matches = await checkEmployeeAssets({ search: serialNo, page: 1, limit: 20 }).unwrap();
      if (
        matches.data?.data?.some(
          (item) => item.serial_no.trim().toLowerCase() === serialNo.toLowerCase()
        )
      ) {
        setAssetError("This serial number is already registered and active in your organization");
        return;
      }
      await addAsset({ userId: selectedEmployee.id, asset: { ...asset, serial_no: serialNo } }).unwrap();
      setAssetError("");
      toast.success(`${serialNo} added for ${selectedEmployee.name}`);
      setDialogOpen(false);
      resetAssetDialog();
    } catch (error) {
      const message =
        (error as { data?: { message?: string } })?.data?.message ||
        "Could not save this asset. Please try again.";
      setAssetError(message);
      toast.error(message);
    } finally {
      setIsCheckingAsset(false);
    }
  };

  const handleOpenEdit = (item: EmployeeAsset) => {
    setEditAsset(item);
    setEditForm({
      asset_type: item.asset_type || "laptop",
      serial_no: item.serial_no || "",
      make: item.make || "",
      model: item.model || "",
      color: item.color || "",
      notes: item.notes || "",
    });
    setEditEmployee({
      id: item.employee_user_id,
      name: item.employee_name,
      email: item.employee_email,
    });
    setEditError("");
  };

  const handleSaveEdit = async () => {
    if (!editAsset || !editForm.serial_no.trim()) return;
    const serialNo = editForm.serial_no.trim().toUpperCase();
    try {
      await updateAssetMutation({
        assetId: editAsset.id,
        asset: {
          ...editForm,
          serial_no: serialNo,
          employee_user_id: editEmployee?.id !== editAsset.employee_user_id ? editEmployee?.id : undefined,
        },
      }).unwrap();
      toast.success("Asset details updated");
      setEditAsset(null);
    } catch (err) {
      const message =
        (err as { data?: { message?: string } })?.data?.message || "Failed to update asset";
      setEditError(message);
      toast.error(message);
    }
  };

  const handleOpenReturn = (item: EmployeeAsset) => {
    setAssetToReturn(item);
    setReturnNotes(item.return_notes || "");
  };

  const handleConfirmReturn = async () => {
    if (!assetToReturn) return;
    const targetStatus = assetToReturn.status === "returned" ? "assigned" : "returned";
    try {
      await returnAssetMutation({
        assetId: assetToReturn.id,
        status: targetStatus,
        return_notes: targetStatus === "returned" ? returnNotes.trim() : undefined,
      }).unwrap();
      toast.success(
        targetStatus === "returned"
          ? "Asset marked as returned"
          : "Asset re-assigned to employee"
      );
      setAssetToReturn(null);
      setReturnNotes("");
    } catch (err) {
      const message =
        (err as { data?: { message?: string } })?.data?.message ||
        "Could not update asset return status";
      toast.error(message);
    }
  };

  const handleOpenDelete = (item: EmployeeAsset) => {
    setAssetToDelete(item);
  };

  const handleConfirmDelete = async () => {
    if (!assetToDelete) return;
    try {
      await deleteAssetMutation(assetToDelete.id).unwrap();
      toast.success(`Asset ${assetToDelete.serial_no} deleted`);
      setAssetToDelete(null);
    } catch (err) {
      const message =
        (err as { data?: { message?: string } })?.data?.message || "Could not delete asset";
      toast.error(message);
    }
  };

  return (
    <>
      <AdminSubHeader
        showBack
        to={currentPath}
        heading="Asset Management"
        subh="Track laptops, tablets, and devices of employees and visitors."
      />
      <main className="w-full mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
        <section className="w-full rounded-2xl border bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Assets</h2>
              <p className="mt-1 text-sm text-slate-500">
                {tab === "visitors"
                  ? "Visitor equipment and identity documents are automatically cataloged from check-in declarations."
                  : "Search by serial number, make, model, or person name."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <AssetReportDownload
                currentTab={tab}
                currentSearch={search}
                totalEmployeeAssets={employeeAssetResponse?.data?.pagination.total || 0}
                totalVisitorAssets={visitorAssetResponse?.data?.pagination.total || 0}
              />
              {canManageAssets && (tab === "employees" || globalSearch) && (
                <Button onClick={openAddDialog} className="bg-maroon hover:bg-maroon-dark">
                  <Plus className="mr-2 h-4 w-4" />
                  Add employee / admin asset
                </Button>
              )}
            </div>
          </div>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full sm:max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" size={16} />
              <Input
                className="border border-input bg-transparent pl-9 pr-9"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                  setEmployeeAssetPage(1);
                  setVisitorAssetPage(1);
                }}
                placeholder="Search employee / visitor name or serial number"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                    setEmployeeAssetPage(1);
                    setVisitorAssetPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {globalSearch ? (
            <div className="space-y-8">
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Laptop className="h-4 w-4 text-maroon" />
                  Employee assets
                </h3>
                <EmployeeAssetResults
                  assets={employeeAssets}
                  loading={employeeAssetsLoading}
                  isAdmin={isAdmin}
                  canManageAssets={canManageAssets}
                  page={employeeAssetPage}
                  totalPages={employeeAssetResponse?.data?.pagination.totalPages || 1}
                  total={employeeAssetResponse?.data?.pagination.total || 0}
                  statusFilter={statusFilter}
                  onStatusFilterChange={(val) => {
                    setStatusFilter(val);
                    setEmployeeAssetPage(1);
                    setPage(1);
                  }}
                  onPageChange={setEmployeeAssetPage}
                  onView={setViewAsset}
                  onEdit={handleOpenEdit}
                  onReturn={handleOpenReturn}
                  onDelete={handleOpenDelete}
                />
              </section>
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
                  <UserRound className="h-4 w-4 text-maroon" />
                  Visitor assets
                </h3>
                <VisitorAssetResults
                  assets={visitorAssets}
                  loading={visitorAssetsLoading}
                  isAdmin={isAdmin}
                  page={visitorAssetPage}
                  totalPages={visitorAssetResponse?.data?.pagination.totalPages || 1}
                  total={visitorAssetResponse?.data?.pagination.total || 0}
                  onPageChange={setVisitorAssetPage}
                  onView={setViewAsset}
                />
              </section>
            </div>
          ) : (
            <Tabs
              value={tab}
              onValueChange={handleTabChange}
              className="w-full gap-0"
            >
              <div className="flex justify-center w-full mb-3">
                <TabsList className="inline-flex w-auto justify-center bg-slate-100 p-1 rounded-full border border-slate-200">
                  <TabsTrigger
                    value="employees"
                    className="rounded-full px-5 py-2 text-sm font-medium text-slate-700 data-[state=active]:bg-maroon data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
                  >
                    <Laptop className="mr-2 h-4 w-4" />
                    Employee assets
                  </TabsTrigger>
                  <TabsTrigger
                    value="visitors"
                    className="rounded-full px-5 py-2 text-sm font-medium text-slate-700 data-[state=active]:bg-maroon data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
                  >
                    <UserRound className="mr-2 h-4 w-4" />
                    Visitor assets
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="employees" className="mt-0">
                <EmployeeAssetResults
                  assets={employeeAssets}
                  loading={employeeAssetsLoading}
                  isAdmin={isAdmin}
                  canManageAssets={canManageAssets}
                  page={page}
                  totalPages={employeeAssetResponse?.data?.pagination.totalPages || 1}
                  total={employeeAssetResponse?.data?.pagination.total || 0}
                  statusFilter={statusFilter}
                  onStatusFilterChange={(val) => {
                    setStatusFilter(val);
                    setPage(1);
                    setEmployeeAssetPage(1);
                  }}
                  onPageChange={setPage}
                  onView={setViewAsset}
                  onEdit={handleOpenEdit}
                  onReturn={handleOpenReturn}
                  onDelete={handleOpenDelete}
                />
              </TabsContent>
              <TabsContent value="visitors" className="mt-0 space-y-4">
                <div className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-800">
                  <Info className="h-4 w-4 shrink-0 text-blue-600" />
                  <span>Visitor equipment and identity documents are automatically cataloged from check-in declarations.</span>
                </div>
                <VisitorAssetResults
                  assets={visitorAssets}
                  loading={visitorAssetsLoading}
                  isAdmin={isAdmin}
                  page={page}
                  totalPages={visitorAssetResponse?.data?.pagination.totalPages || 1}
                  total={visitorAssetResponse?.data?.pagination.total || 0}
                  onPageChange={setPage}
                  onView={setViewAsset}
                />
              </TabsContent>
            </Tabs>
          )}
        </section>

        {/* Add Employee Asset Dialog */}
        <Dialog open={dialogOpen} onOpenChange={handleAssetDialogOpenChange}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Add employee / admin asset</DialogTitle>
              <DialogDescription>
                Register an employee or administrator laptop, tablet, or device to your organization inventory.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submitAsset();
              }}
              className="space-y-4"
            >
              <div className="space-y-1 text-sm font-medium">
                Employee or Admin *
                <Popover open={employeePickerOpen} onOpenChange={setEmployeePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={employeePickerOpen}
                      className="h-10 w-full justify-between font-normal"
                    >
                      {selectedEmployee ? (
                        <span className="truncate">
                          {selectedEmployee.name} · {selectedEmployee.email}
                        </span>
                      ) : (
                        "Search and select an employee or admin"
                      )}
                      <Search className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="z-[80] w-[var(--radix-popover-trigger-width)] p-2">
                    <Input
                      autoFocus
                      value={employeeSearch}
                      onChange={(event) => setEmployeeSearch(event.target.value)}
                      placeholder="Search employee or admin name or email"
                    />
                    <div className="mt-2 max-h-56 overflow-y-auto">
                      {employeesFetching ? (
                        <p className="px-3 py-5 text-center text-sm text-slate-500">Searching employees and admins…</p>
                      ) : employees.length === 0 ? (
                        <p className="px-3 py-5 text-center text-sm text-slate-500">
                          No employees or admins match this search.
                        </p>
                      ) : (
                        employees.map((employee) => (
                          <button
                            key={employee.id}
                            type="button"
                            className={`block w-full rounded-md px-3 py-2 text-left hover:bg-slate-100 ${
                              selectedEmployee?.id === employee.id ? "bg-slate-100" : ""
                            }`}
                            onClick={() => {
                              setSelectedEmployee({
                                id: employee.id,
                                name: employee.full_name,
                                email: employee.email,
                              });
                              setEmployeePickerOpen(false);
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="block truncate text-sm font-medium">{employee.full_name}</span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                  employee.role === "admin"
                                    ? "bg-purple-100 text-purple-700"
                                    : employee.role === "user"
                                    ? "bg-blue-100 text-blue-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {employee.role === "admin" ? "Admin" : employee.role === "user" ? "Manager" : "Employee"}
                              </span>
                            </div>
                            <span className="block truncate text-xs text-slate-500">{employee.email}</span>
                          </button>
                        ))
                      )}
                    </div>
                    {(employeesResponse?.data?.pagination?.totalPages || 1) > 1 && (
                      <div className="mt-2 flex items-center justify-between border-t pt-2 text-xs text-slate-500">
                        <span>
                          {employeesResponse?.data?.pagination.total} staff & admins · page{" "}
                          {employeesResponse?.data?.pagination.page}/
                          {employeesResponse?.data?.pagination.totalPages}
                        </span>
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={employeeSearchPage <= 1}
                            onClick={() => setEmployeeSearchPage((current) => current - 1)}
                          >
                            Prev
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={
                              employeeSearchPage >= (employeesResponse?.data?.pagination.totalPages || 1)
                            }
                            onClick={() => setEmployeeSearchPage((current) => current + 1)}
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              </div>

              {selectedEmployee && (
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-600">
                    Adding for <strong className="text-slate-900">{selectedEmployee.name}</strong>
                  </span>
                  <button
                    type="button"
                    className="font-medium text-maroon hover:underline"
                    onClick={() => setEmployeePickerOpen(true)}
                  >
                    Change person
                  </button>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1 text-sm font-medium">
                  Asset Type
                  <select
                    className="h-10 w-full rounded-md border bg-white px-3 font-normal"
                    value={asset.asset_type}
                    onChange={(event) => setAsset((item) => ({ ...item, asset_type: event.target.value }))}
                  >
                    <option value="laptop">Laptop</option>
                    <option value="tablet">Tablet</option>
                    <option value="other">Other Device</option>
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Serial Number *
                  <Input
                    required
                    maxLength={100}
                    aria-invalid={Boolean(assetError)}
                    className={`h-10 rounded-md border border-input bg-white px-3 font-normal uppercase ${
                      assetError ? "border-red-500" : ""
                    }`}
                    placeholder="e.g. SN123456789"
                    value={asset.serial_no}
                    onChange={(event) => {
                      setAssetError("");
                      setAsset((item) => ({ ...item, serial_no: event.target.value.toUpperCase() }));
                    }}
                  />
                  {assetError && (
                    <span role="alert" className="block text-xs font-normal text-red-600">
                      {assetError}
                    </span>
                  )}
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Make
                  <Input
                    maxLength={100}
                    placeholder="e.g. Dell, Apple, Lenovo"
                    className="h-10 rounded-md border border-input bg-white px-3 font-normal"
                    value={asset.make || ""}
                    onChange={(event) => setAsset((item) => ({ ...item, make: event.target.value }))}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Model
                  <Input
                    maxLength={100}
                    placeholder="e.g. XPS 15, MacBook Pro"
                    className="h-10 rounded-md border border-input bg-white px-3 font-normal"
                    value={asset.model || ""}
                    onChange={(event) => setAsset((item) => ({ ...item, model: event.target.value }))}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Color
                  <Input
                    maxLength={50}
                    placeholder="e.g. Silver, Space Gray"
                    className="h-10 rounded-md border border-input bg-white px-3 font-normal"
                    value={asset.color || ""}
                    onChange={(event) => setAsset((item) => ({ ...item, color: event.target.value }))}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium sm:col-span-2">
                  Notes
                  <textarea
                    maxLength={500}
                    rows={2}
                    placeholder="Optional details or accessories..."
                    className="w-full rounded-md border px-3 py-2 font-normal"
                    value={asset.notes || ""}
                    onChange={(event) => setAsset((item) => ({ ...item, notes: event.target.value }))}
                  />
                </label>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isAdding || isCheckingAsset}
                  onClick={() => handleAssetDialogOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={!selectedEmployee || !asset.serial_no.trim() || isAdding || isCheckingAsset}
                  className="bg-maroon hover:bg-maroon-dark"
                >
                  {isAdding || isCheckingAsset ? "Checking…" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* View Asset Details Dialog */}
        <Dialog
          open={Boolean(viewAsset)}
          onOpenChange={(open) => {
            if (!open) setViewAsset(null);
          }}
        >
          <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            {viewAsset && (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Laptop className="h-5 w-5 text-maroon" />
                    {isVisitorAsset(viewAsset)
                      ? "Visitor Assets & Identification"
                      : "Asset details"}
                  </DialogTitle>
                  <DialogDescription>
                    {isVisitorAsset(viewAsset)
                      ? "Registered laptops, identity documents, and details across all visits"
                      : "Employee registered asset record"}
                  </DialogDescription>
                </DialogHeader>
                {isVisitorAsset(viewAsset) ? (
                  <div className="space-y-5 py-2">
                    {/* Visitor Profile Summary */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <div>
                          <h3 className="font-semibold text-slate-900">
                            {viewAsset.first_name} {viewAsset.last_name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {viewAsset.company ? `${viewAsset.company} · ` : ""}{viewAsset.email}
                            {viewAsset.phone ? ` · ${viewAsset.phone}` : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="inline-flex items-center rounded-full bg-maroon/10 px-2.5 py-0.5 text-xs font-semibold text-maroon">
                            {viewAsset.total_visits || 1} {(viewAsset.total_visits || 1) === 1 ? "Visit" : "Visits"}
                          </span>
                          <p className="mt-1 text-xs text-slate-500">
                            Status: <span className="font-medium text-slate-700">{visitStatus(viewAsset)}</span>
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-2 border-t text-xs text-slate-600 sm:grid-cols-3">
                        <div>
                          <span className="text-slate-400 block">Latest Visit</span>
                          <span className="font-medium text-slate-800">
                            {dateLabel(viewAsset.latest_visit_date || viewAsset.date_time)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Check-in</span>
                          <span className="font-medium text-slate-800">
                            {dateLabel(viewAsset.latest_appointment?.check_in || viewAsset.check_in)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Check-out</span>
                          <span className="font-medium text-slate-800">
                            {dateLabel(viewAsset.latest_appointment?.check_out || viewAsset.check_out)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Identity Documents */}
                    <div>
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
                        <FileText className="h-4 w-4 text-maroon" />
                        <span>Identity Documents ({viewAsset.documents?.length || (viewAsset.id_document_type && viewAsset.id_document_type !== "none" ? 1 : 0)})</span>
                      </div>
                      {(viewAsset.documents && viewAsset.documents.length > 0) ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {viewAsset.documents.map((doc, idx) => (
                            <div key={idx} className="rounded-lg border bg-white p-3 shadow-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-slate-900 text-sm">
                                  {formatDocName(doc.id_document_type, doc.id_document_name)}
                                </span>
                                {doc.id_document_url && (
                                  <a
                                    href={resolveImageUrl(doc.id_document_url)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 rounded bg-maroon/10 px-2 py-0.5 text-xs font-semibold text-maroon hover:bg-maroon hover:text-white transition-colors"
                                  >
                                    <span>View File</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                              <div className="mt-1 text-xs text-slate-600">
                                <span className="text-slate-400">Doc No: </span>
                                <span className="font-mono font-medium text-slate-800">
                                  {doc.id_document_number || "Document on file"}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : viewAsset.id_document_type && viewAsset.id_document_type !== "none" ? (
                        <div className="rounded-lg border bg-white p-3 shadow-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900 text-sm">
                              {formatDocName(viewAsset.id_document_type, viewAsset.id_document_name)}
                            </span>
                            {viewAsset.id_document_url && (
                              <a
                                href={resolveImageUrl(viewAsset.id_document_url)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded bg-maroon/10 px-2 py-0.5 text-xs font-semibold text-maroon hover:bg-maroon hover:text-white transition-colors"
                              >
                                <span>View File</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-slate-600">
                            <span className="text-slate-400">Doc No: </span>
                            <span className="font-mono font-medium text-slate-800">
                              {viewAsset.id_document_number || "Document on file"}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="rounded-lg border border-dashed p-3 text-xs text-slate-400 italic">
                          No government ID documents registered for this visitor.
                        </p>
                      )}
                    </div>

                    {/* Laptops & Devices */}
                    <div>
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
                        <Laptop className="h-4 w-4 text-maroon" />
                        <span>Registered Laptops & Devices ({viewAsset.laptops?.length || (viewAsset.serial_no || viewAsset.make ? 1 : 0)})</span>
                      </div>
                      {(viewAsset.laptops && viewAsset.laptops.length > 0) ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {viewAsset.laptops.map((lap, idx) => (
                            <div key={idx} className="rounded-lg border bg-white p-3 shadow-xs">
                              <div className="font-semibold text-slate-900 text-sm">
                                {[lap.make, lap.model].filter(Boolean).join(" ") || "Laptop / Device"}
                              </div>
                              <div className="mt-1 text-xs text-slate-600">
                                <span className="text-slate-400">Serial No: </span>
                                <span className="font-mono font-medium text-slate-800">
                                  {lap.serial_no || "—"}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (viewAsset.serial_no || viewAsset.make) ? (
                        <div className="rounded-lg border bg-white p-3 shadow-xs">
                          <div className="font-semibold text-slate-900 text-sm">
                            {[viewAsset.make, viewAsset.model].filter(Boolean).join(" ") || "Laptop / Device"}
                          </div>
                          <div className="mt-1 text-xs text-slate-600">
                            <span className="text-slate-400">Serial No: </span>
                            <span className="font-mono font-medium text-slate-800">
                              {viewAsset.serial_no || "—"}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="rounded-lg border border-dashed p-3 text-xs text-slate-400 italic">
                          No laptops or electronic devices registered.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Detail label="Serial Number" value={viewAsset.serial_no} />
                    <Detail
                      label="Asset Type"
                      value={
                        viewAsset.asset_type
                          ? viewAsset.asset_type.charAt(0).toUpperCase() + viewAsset.asset_type.slice(1)
                          : "Laptop"
                      }
                    />
                    <Detail
                      label="Status"
                      value={
                        viewAsset.status === "returned" ? "Returned" : "Assigned"
                      }
                    />
                    {viewAsset.status === "returned" && (
                      <>
                        <Detail label="Returned On" value={dateLabel(viewAsset.returned_at)} />
                        <Detail label="Return Notes" value={viewAsset.return_notes || "—"} />
                      </>
                    )}
                    <Detail label="Employee" value={viewAsset.employee_name} />
                    <Detail label="Email" value={viewAsset.employee_email} />
                    <Detail label="Phone" value={viewAsset.phone} />
                    <Detail label="Department" value={viewAsset.department_name} />
                    <Detail label="Make / Model" value={[viewAsset.make, viewAsset.model].filter(Boolean).join(" ")} />
                    <Detail label="Color" value={viewAsset.color} />
                    <Detail label="Notes" value={viewAsset.notes} />
                    <Detail label="Added On" value={dateLabel(viewAsset.created_at)} />
                  </div>
                )}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setViewAsset(null)}>
                    Close
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Edit Employee Asset Dialog */}
        <Dialog open={Boolean(editAsset)} onOpenChange={(open) => { if (!open && !isUpdating) setEditAsset(null); }}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Pencil className="h-5 w-5 text-maroon" />
                Edit employee / admin asset
              </DialogTitle>
              <DialogDescription>
                Update specifications or reassign this device to another employee or administrator.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={(e) => { e.preventDefault(); handleSaveEdit(); }} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-sm font-medium">Assigned Employee or Admin *</label>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 border px-3 py-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 block">{editEmployee?.name}</span>
                    <span className="text-slate-500">{editEmployee?.email}</span>
                  </div>
                  <Popover open={editPickerOpen} onOpenChange={setEditPickerOpen}>
                    <PopoverTrigger asChild>
                      <Button type="button" variant="outline" size="sm">
                        Change
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="end" className="z-[80] w-80 p-2">
                      <Input
                        autoFocus
                        value={employeeSearch}
                        onChange={(event) => setEmployeeSearch(event.target.value)}
                        placeholder="Search employee or admin name or email"
                      />
                      <div className="mt-2 max-h-56 overflow-y-auto">
                        {employeesFetching ? (
                          <p className="px-3 py-5 text-center text-sm text-slate-500">Searching employees and admins…</p>
                        ) : employees.length === 0 ? (
                          <p className="px-3 py-5 text-center text-sm text-slate-500">No employees or admins match this search.</p>
                        ) : (
                          employees.map((employee) => (
                            <button
                              key={employee.id}
                              type="button"
                              className={`block w-full rounded-md px-3 py-2 text-left hover:bg-slate-100 ${
                                editEmployee?.id === employee.id ? "bg-slate-100" : ""
                              }`}
                              onClick={() => {
                                setEditEmployee({
                                  id: employee.id,
                                  name: employee.full_name,
                                  email: employee.email,
                                });
                                setEditPickerOpen(false);
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="block truncate text-sm font-medium">{employee.full_name}</span>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                    employee.role === "admin"
                                      ? "bg-purple-100 text-purple-700"
                                      : employee.role === "user"
                                      ? "bg-blue-100 text-blue-700"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {employee.role === "admin" ? "Admin" : employee.role === "user" ? "Manager" : "Employee"}
                                </span>
                              </div>
                              <span className="block truncate text-xs text-slate-500">{employee.email}</span>
                            </button>
                          ))
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1 text-sm font-medium">
                  Asset Type
                  <select
                    className="h-10 w-full rounded-md border bg-white px-3 font-normal"
                    value={editForm.asset_type}
                    onChange={(event) => setEditForm((item) => ({ ...item, asset_type: event.target.value }))}
                  >
                    <option value="laptop">Laptop</option>
                    <option value="tablet">Tablet</option>
                    <option value="other">Other Device</option>
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Serial Number *
                  <Input
                    required
                    maxLength={100}
                    className={`h-10 rounded-md border border-input bg-white px-3 font-normal uppercase ${
                      editError ? "border-red-500" : ""
                    }`}
                    placeholder="e.g. SN123456789"
                    value={editForm.serial_no}
                    onChange={(event) => {
                      setEditError("");
                      setEditForm((item) => ({ ...item, serial_no: event.target.value.toUpperCase() }));
                    }}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Make
                  <Input
                    maxLength={100}
                    placeholder="e.g. Dell, Apple, Lenovo"
                    className="h-10 rounded-md border border-input bg-white px-3 font-normal"
                    value={editForm.make || ""}
                    onChange={(event) => setEditForm((item) => ({ ...item, make: event.target.value }))}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Model
                  <Input
                    maxLength={100}
                    placeholder="e.g. XPS 15, MacBook Pro"
                    className="h-10 rounded-md border border-input bg-white px-3 font-normal"
                    value={editForm.model || ""}
                    onChange={(event) => setEditForm((item) => ({ ...item, model: event.target.value }))}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Color
                  <Input
                    maxLength={50}
                    placeholder="e.g. Silver, Space Gray"
                    className="h-10 rounded-md border border-input bg-white px-3 font-normal"
                    value={editForm.color || ""}
                    onChange={(event) => setEditForm((item) => ({ ...item, color: event.target.value }))}
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium sm:col-span-2">
                  Notes
                  <textarea
                    maxLength={500}
                    rows={2}
                    placeholder="Optional details or accessories..."
                    className="w-full rounded-md border px-3 py-2 font-normal"
                    value={editForm.notes || ""}
                    onChange={(event) => setEditForm((item) => ({ ...item, notes: event.target.value }))}
                  />
                </label>
              </div>

              {editError && (
                <span role="alert" className="block text-xs font-normal text-red-600">
                  {editError}
                </span>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isUpdating}
                  onClick={() => setEditAsset(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={!editEmployee || !editForm.serial_no.trim() || isUpdating}
                  className="bg-maroon hover:bg-maroon-dark"
                >
                  {isUpdating ? "Saving…" : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Return / Reassign Asset Dialog */}
        <Dialog open={Boolean(assetToReturn)} onOpenChange={(open) => { if (!open && !isReturning) setAssetToReturn(null); }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <RotateCcw className="h-5 w-5 text-maroon" />
                {assetToReturn?.status === "returned" ? "Reassign Asset" : "Mark Asset as Returned"}
              </DialogTitle>
              <DialogDescription>
                {assetToReturn?.status === "returned"
                  ? `Mark ${assetToReturn?.serial_no} as active / assigned to ${assetToReturn?.employee_name}?`
                  : `Record that ${assetToReturn?.employee_name} has returned this device (${assetToReturn?.serial_no}) to inventory.`}
                <span className="block mt-2 rounded-md border border-blue-100 bg-blue-50/80 p-2 text-xs text-blue-800">
                  <strong>Preserve Equipment History:</strong> Marking as Returned preserves equipment handover history and condition notes. The asset can be reassigned to another employee later.
                </span>
              </DialogDescription>
            </DialogHeader>
            {assetToReturn?.status !== "returned" && (
              <div className="space-y-3 py-2">
                <label className="block space-y-1 text-sm font-medium">
                  Return Notes (optional)
                  <textarea
                    maxLength={500}
                    rows={3}
                    placeholder="e.g. Device returned in good condition upon project completion..."
                    className="w-full rounded-md border px-3 py-2 text-sm font-normal"
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                  />
                </label>
              </div>
            )}
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={isReturning}
                onClick={() => setAssetToReturn(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isReturning}
                onClick={handleConfirmReturn}
                className="bg-maroon hover:bg-maroon-dark"
              >
                {isReturning ? "Processing…" : assetToReturn?.status === "returned" ? "Reassign Asset" : "Confirm Return"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Asset Confirmation Dialog */}
        <Dialog open={Boolean(assetToDelete)} onOpenChange={(open) => { if (!open && !isDeleting) setAssetToDelete(null); }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-red-600">
                <Trash2 className="h-5 w-5" />
                Delete Employee Asset
              </DialogTitle>
              <DialogDescription>
                Are you sure you want to permanently delete asset <strong className="text-slate-900">{assetToDelete?.serial_no}</strong> assigned to <strong className="text-slate-900">{assetToDelete?.employee_name}</strong>?
                <span className="block mt-2 rounded-md border border-amber-200 bg-amber-50/90 p-2 text-xs text-amber-900">
                  <strong>Permanent Inventory Deletion:</strong> Marking as Returned preserves equipment history for audits. Delete should only be used for accidental duplicate entries or mistakes. This action cannot be undone.
                </span>
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => setAssetToDelete(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
              >
                {isDeleting ? "Deleting…" : "Delete Asset"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </>
  );
}

function EmployeeAssetResults({
  assets,
  loading,
  isAdmin,
  canManageAssets = isAdmin,
  page,
  totalPages,
  total,
  statusFilter = "all",
  onStatusFilterChange,
  onPageChange,
  onView,
  onEdit,
  onReturn,
  onDelete,
}: {
  assets: EmployeeAsset[];
  loading: boolean;
  isAdmin: boolean;
  canManageAssets?: boolean;
  page: number;
  totalPages: number;
  total: number;
  statusFilter?: string;
  onStatusFilterChange?: (status: string) => void;
  onPageChange: (page: number) => void;
  onView: (asset: EmployeeAsset) => void;
  onEdit: (asset: EmployeeAsset) => void;
  onReturn: (asset: EmployeeAsset) => void;
  onDelete: (asset: EmployeeAsset) => void;
}) {
  if (loading) return <Loading />;
  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Asset</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">
                {onStatusFilterChange ? (
                  <ColumnFilterMenu
                    label="Status"
                    value={statusFilter}
                    options={[
                      { value: "all", label: "All statuses" },
                      { value: "assigned", label: "Assigned" },
                      { value: "returned", label: "Returned" },
                    ]}
                    onValueChange={onStatusFilterChange}
                    contentClassName="w-36"
                  />
                ) : (
                  "Status"
                )}
              </th>
              <th className="px-4 py-3">Added</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {assets.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center">
                  <Laptop className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                  <p className="font-medium text-slate-700">No matching employee assets</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {statusFilter !== "all"
                      ? "Try changing the status filter or search keyword."
                      : "Try another name or serial number."}
                  </p>
                </td>
              </tr>
            ) : (
              assets.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{item.serial_no}</div>
                    <div className="text-xs capitalize text-slate-500">
                      {[item.color, item.make, item.model, item.asset_type].filter(Boolean).join(" · ")}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{item.employee_name}</div>
                    <div className="text-xs text-slate-500">{item.employee_email}</div>
                  </td>
                  <td className="px-4 py-3">{item.department_name || "—"}</td>
                  <td className="px-4 py-3">
                    {item.status === "returned" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 border border-slate-200">
                        <RotateCcw className="h-3 w-3" />
                        Returned
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        Assigned
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{dateLabel(item.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="sm" onClick={() => onView(item)}>
                        View
                      </Button>
                      {canManageAssets && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-slate-700 hover:text-slate-900"
                            onClick={() => onEdit(item)}
                            title="Edit asset details"
                          >
                            <Pencil className="mr-1 h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className={item.status === "returned" ? "text-blue-700 hover:text-blue-800" : "text-amber-700 hover:text-amber-800"}
                            onClick={() => onReturn(item)}
                            title={item.status === "returned" ? "Reassign asset" : "Mark as returned"}
                          >
                            <RotateCcw className="mr-1 h-3.5 w-3.5" />
                            {item.status === "returned" ? "Reassign" : "Returned"}
                          </Button>
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => onDelete(item)}
                              title="Delete asset (Admin only)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span className="sr-only">Delete</span>
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {assets.length > 0 && (
        <AssetPagination page={page} totalPages={totalPages} total={total} onPageChange={onPageChange} />
      )}
    </>
  );
}

function formatDocName(type?: string | null, name?: string | null) {
  switch (String(type || "").toLowerCase()) {
    case "aadhaar":
      return "Aadhaar Card";
    case "pan":
      return "PAN Card";
    case "passport":
      return "Passport";
    case "driving_license":
      return "Driving License";
    case "other":
      return name ? String(name).trim() : "Other ID";
    default:
      return name ? String(name).trim() : (type ? String(type).toUpperCase() : "ID Document");
  }
}

function VisitorAssetResults({
  assets,
  loading,
  isAdmin = false,
  page,
  totalPages,
  total,
  onPageChange,
  onView,
}: {
  assets: VisitorAsset[];
  loading: boolean;
  isAdmin?: boolean;
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
  onView: (asset: VisitorAsset) => void;
}) {
  if (loading) return <Loading />;
  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Visitor</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Registered Assets & ID Proof</th>
              <th className="px-4 py-3">Visits & Latest</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {!assets.length ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-500">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Laptop className="h-8 w-8 text-slate-300" />
                    <p className="font-medium text-slate-700">No matching visitor assets</p>
                    <p className="text-xs text-slate-500">Visitor equipment and identity documents are automatically cataloged from check-in declarations.</p>
                  </div>
                </td>
              </tr>
            ) : (
              assets.map((item) => (
              <tr key={item.visitor_id || item.appointment_id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">
                    {item.first_name} {item.last_name}
                  </div>
                  <div className="text-xs text-slate-500">{item.email}</div>
                  {item.phone && <div className="text-xs text-slate-400">{item.phone}</div>}
                </td>
                <td className="px-4 py-3 font-medium text-slate-700">{item.company || "—"}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5 max-w-md">
                    {(item.documents || []).map((doc, idx) => (
                      <span
                        key={`doc-${idx}`}
                        className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 border border-blue-200"
                        title={doc.id_document_number || "Document on file"}
                      >
                        <FileText className="h-3 w-3" />
                        <span>{formatDocName(doc.id_document_type, doc.id_document_name)}</span>
                        {doc.id_document_number && (
                          <span className="font-mono text-[10px]">({doc.id_document_number})</span>
                        )}
                      </span>
                    ))}
                    {(item.laptops || []).map((lap, idx) => (
                      <span
                        key={`lap-${idx}`}
                        className="inline-flex items-center gap-1 rounded bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700 border border-purple-200"
                        title={lap.serial_no || "Serial not specified"}
                      >
                        <Laptop className="h-3 w-3" />
                        <span>{[lap.make, lap.model].filter(Boolean).join(" ") || "Laptop"}</span>
                        {lap.serial_no && (
                          <span className="font-mono text-[10px]">({lap.serial_no})</span>
                        )}
                      </span>
                    ))}
                    {/* Fallback to legacy single fields if arrays are empty */}
                    {!item.documents?.length && !item.laptops?.length && (
                      item.serial_no ? (
                        <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700 border border-purple-200">
                          <Laptop className="h-3 w-3" />
                          <span>{[item.make, item.model].filter(Boolean).join(" ") || "Laptop"}: {item.serial_no}</span>
                        </span>
                      ) : item.id_document_type && item.id_document_type !== "none" ? (
                        <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 border border-blue-200">
                          <FileText className="h-3 w-3" />
                          <span>{formatDocName(item.id_document_type, item.id_document_name)}: {item.id_document_number || "on file"}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {item.total_visits || 1} {(item.total_visits || 1) === 1 ? "visit" : "visits"}
                    </span>
                    <span className="text-xs text-slate-500">· {visitStatus(item)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <CalendarClock className="h-3 w-3 text-slate-400" />
                    <span>{dateLabel(item.latest_visit_date || item.date_time)}</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => onView(item)}>
                      View
                    </Button>
                    {(item.latest_appointment?.appointment_id || item.appointment_id) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        asChild
                        className="text-xs text-maroon hover:text-maroon-dark hover:bg-slate-100"
                        title="View full appointment and visit details"
                      >
                        <Link to={`/${isAdmin ? "org" : "user"}/visitors/${item.latest_appointment?.appointment_id || item.appointment_id}`}>
                          <ExternalLink className="mr-1 h-3.5 w-3.5" />
                          Visit Details
                        </Link>
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))
          )}
          </tbody>
        </table>
      </div>
      {Boolean(assets.length) && (
        <AssetPagination page={page} totalPages={totalPages} total={total} onPageChange={onPageChange} />
      )}
    </>
  );
}

function Loading() {
  return <div className="grid min-h-32 place-items-center text-sm text-slate-500">Loading assets…</div>;
}

function AssetPagination({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1)
    return (
      <p className="mt-3 text-xs text-slate-500">
        {total} record{total === 1 ? "" : "s"}
      </p>
    );
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <span className="text-slate-500">
        Page {page} of {totalPages} · {total} records
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="min-w-0 rounded-lg border bg-slate-50/70 px-3 py-2">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 break-words text-sm text-slate-900">{value || "—"}</div>
    </div>
  );
}

function visitStatus(item: VisitorAsset) {
  const appt = item.latest_appointment;
  const checkOut = appt?.check_out ?? item.check_out;
  const checkIn = appt?.check_in ?? item.check_in;
  const isRejected = appt?.is_rejected ?? item.is_rejected;
  const isApproved = appt?.is_approve ?? item.is_approve;

  return checkOut
    ? "Checked out"
    : checkIn
    ? "Checked in"
    : isRejected
    ? "Rejected"
    : isApproved
    ? "Approved"
    : "Scheduled";
}
