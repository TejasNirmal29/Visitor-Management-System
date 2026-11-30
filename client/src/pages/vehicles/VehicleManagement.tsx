import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CarFront, Search, Plus, Archive, UserRound, CalendarClock, X, Info } from "lucide-react";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSelector } from "react-redux";
import { notify as toast } from "@/lib/utils/toasts";
import { selectUser } from "@/lib/features/auth/authSlice";
import { selectSelectedBranchId } from "@/lib/features/branch/activeBranchSlice";
import { homePathForRole } from "@/contants";
import VehicleReportDownload from "./VehicleReportDownload";
import {
  useAddEmployeeVehicleMutation,
  useArchiveEmployeeVehicleMutation,
  useGetAllEmployeesQuery,
  useGetEmployeeVehiclesQuery,
  useLazyGetEmployeeVehiclesQuery,
  useGetVisitorVehiclesQuery,
  type VehiclePayload,
  type EmployeeVehicle,
  type VisitorVehicle,
} from "@/lib/features/employee/employeeApi";
import { employeeVehicleNumberSchema } from "@/schema/staffFields";

const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleString() : "—";

export default function VehicleManagement() {
  const user = useSelector(selectUser);
  const isAdmin = user?.role === "admin";
  const isBranchManager = user?.role === "user" && user?.branch_access_role === "branch_admin";
  const canManageFleet = isAdmin || isBranchManager;
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab = tabParam === "visitors" ? "visitors" : "employees";
  const [tab, setTab] = useState(initialTab);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [employeeVehiclePage, setEmployeeVehiclePage] = useState(1);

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
  const [visitorVehiclePage, setVisitorVehiclePage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewVehicle, setViewVehicle] = useState<EmployeeVehicle | VisitorVehicle | null>(null);
  const [employeePickerOpen, setEmployeePickerOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<{ id: string; name: string; email: string } | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [debouncedEmployeeSearch, setDebouncedEmployeeSearch] = useState("");
  const [employeeSearchPage, setEmployeeSearchPage] = useState(1);
  const [vehicleError, setVehicleError] = useState("");
  const [isCheckingVehicle, setIsCheckingVehicle] = useState(false);
  const [vehicle, setVehicle] = useState<VehiclePayload>({ vehicle_type: "car", vehicle_number: "" });
  const selectedBranchId = useSelector(selectSelectedBranchId);
  const globalSearch = Boolean(search.trim());
  const { data: employeeVehicleResponse, isLoading: employeeLoading, isFetching: employeeFetching } = useGetEmployeeVehiclesQuery({ search, page: globalSearch ? employeeVehiclePage : page, branch_id: selectedBranchId || undefined }, { skip: !globalSearch && tab !== "employees" });
  const { data: visitorVehicleResponse, isLoading: visitorLoading, isFetching: visitorFetching } = useGetVisitorVehiclesQuery({ search, page: globalSearch ? visitorVehiclePage : page, branch_id: selectedBranchId || undefined }, { skip: !globalSearch && tab !== "visitors" });
  const { data: employeesResponse, isFetching: employeesFetching } = useGetAllEmployeesQuery(
    { page: employeeSearchPage, limit: 50, search: debouncedEmployeeSearch },
    { skip: !dialogOpen },
  );
  const [addVehicle, { isLoading: isAdding }] = useAddEmployeeVehicleMutation();
  const [archiveVehicle] = useArchiveEmployeeVehicleMutation();
  const [checkEmployeeVehicles] = useLazyGetEmployeeVehiclesQuery();
  const employeeVehicles = employeeVehicleResponse?.data?.data || [];
  const visitorVehicles = visitorVehicleResponse?.data?.data || [];
  const employees = employeesResponse?.data?.data || [];
  const employeeVehiclesLoading = employeeLoading || employeeFetching;
  const visitorVehiclesLoading = visitorLoading || visitorFetching;
  const currentPath = homePathForRole(user?.role);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedEmployeeSearch(employeeSearch);
      setEmployeeSearchPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [employeeSearch]);

  const resetVehicleDialog = () => {
    setSelectedEmployee(null);
    setEmployeePickerOpen(false);
    setEmployeeSearch("");
    setDebouncedEmployeeSearch("");
    setEmployeeSearchPage(1);
    setVehicleError("");
    setVehicle({ vehicle_type: "car", vehicle_number: "" });
  };
  const handleVehicleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isCheckingVehicle || isAdding)) return;
    setDialogOpen(nextOpen);
    if (!nextOpen) resetVehicleDialog();
  };
  const openAddDialog = () => {
    resetVehicleDialog();
    setDialogOpen(true);
  };
  const submitVehicle = async () => {
    if (!selectedEmployee || !vehicle.vehicle_number.trim()) return;
    const parsed = employeeVehicleNumberSchema.safeParse(vehicle.vehicle_number);
    if (!parsed.success) {
      setVehicleError(parsed.error.issues[0]?.message || "Enter a valid Indian registration, for example KA01AB1234");
      return;
    }
    const vehicleNumber = parsed.data.toUpperCase().replace(/\s/g, "");
    try {
      setIsCheckingVehicle(true);
      const matches = await checkEmployeeVehicles({ search: vehicleNumber, page: 1, limit: 20 }).unwrap();
      if (matches.data?.data?.some((item) => item.vehicle_number.trim().toUpperCase().replace(/\s/g, "") === vehicleNumber)) {
        setVehicleError("This registration number is already active in your organization");
        return;
      }
      await addVehicle({ userId: selectedEmployee.id, vehicle: { ...vehicle, vehicle_number: vehicleNumber } }).unwrap();
      setVehicleError("");
      toast.success(`${vehicleNumber} added for ${selectedEmployee.name}`);
      setDialogOpen(false);
      resetVehicleDialog();
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message || "Could not save this vehicle. Please try again.";
      setVehicleError(message);
      toast.error(message);
    } finally {
      setIsCheckingVehicle(false);
    }
  };

  return <>
    <AdminSubHeader showBack to={currentPath} heading="Vehicle Management" subh="Track employee fleet records and visitor vehicle history separately." />
    <main className="w-full mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
    <section className="w-full rounded-2xl border bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Vehicles</h2>
          <p className="mt-1 text-sm text-slate-500">
            {tab === "visitors"
              ? "Visitor vehicles are automatically cataloged when visitors check in or pre-schedule visits."
              : "Search by vehicle number or person name."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <VehicleReportDownload
            currentTab={tab}
            currentSearch={search}
            totalEmployeeVehicles={employeeVehicleResponse?.data?.pagination.total || 0}
            totalVisitorVehicles={visitorVehicleResponse?.data?.pagination.total || 0}
          />
          {canManageFleet && (tab === "employees" || globalSearch) && (
            <Button onClick={openAddDialog} className="bg-maroon hover:bg-maroon-dark">
              <Plus className="mr-2 h-4 w-4" />
              Add employee / admin vehicle
            </Button>
          )}
        </div>
      </div>
      <div className="relative mb-5 w-full sm:max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" size={16} />
        <Input className="border border-input bg-transparent pl-9 pr-9" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); setEmployeeVehiclePage(1); setVisitorVehiclePage(1); }} placeholder="Search employee or visitor name / vehicle number" />
        {search && (
          <button type="button" onClick={() => { setSearch(""); setPage(1); setEmployeeVehiclePage(1); setVisitorVehiclePage(1); }} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {globalSearch ? <div className="space-y-8">
        <section><h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900"><CarFront className="h-4 w-4 text-maroon" />Employee vehicles</h3><EmployeeVehicleResults vehicles={employeeVehicles} loading={employeeVehiclesLoading} canManageFleet={canManageFleet} page={employeeVehiclePage} totalPages={employeeVehicleResponse?.data?.pagination.totalPages || 1} total={employeeVehicleResponse?.data?.pagination.total || 0} onPageChange={setEmployeeVehiclePage} onView={setViewVehicle} onArchive={(id) => archiveVehicle(id)} /></section>
        <section><h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900"><UserRound className="h-4 w-4 text-maroon" />Visitor vehicles</h3><VisitorVehicleResults vehicles={visitorVehicles} loading={visitorVehiclesLoading} page={visitorVehiclePage} totalPages={visitorVehicleResponse?.data?.pagination.totalPages || 1} total={visitorVehicleResponse?.data?.pagination.total || 0} onPageChange={setVisitorVehiclePage} onView={setViewVehicle} /></section>
      </div> : <Tabs value={tab} onValueChange={handleTabChange} className="w-full gap-0">
        <div className="flex justify-center w-full mb-3">
          <TabsList className="inline-flex w-auto justify-center bg-slate-100 p-1 rounded-full border border-slate-200">
            <TabsTrigger
              value="employees"
              className="rounded-full px-5 py-2 text-sm font-medium text-slate-700 data-[state=active]:bg-maroon data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
            >
              <CarFront className="mr-2 h-4 w-4" />
              Employee vehicles
            </TabsTrigger>
            <TabsTrigger
              value="visitors"
              className="rounded-full px-5 py-2 text-sm font-medium text-slate-700 data-[state=active]:bg-maroon data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
            >
              <UserRound className="mr-2 h-4 w-4" />
              Visitor vehicles
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="employees" className="mt-0">
          <EmployeeVehicleResults vehicles={employeeVehicles} loading={employeeVehiclesLoading} canManageFleet={canManageFleet} page={page} totalPages={employeeVehicleResponse?.data?.pagination.totalPages || 1} total={employeeVehicleResponse?.data?.pagination.total || 0} onPageChange={setPage} onView={setViewVehicle} onArchive={(id) => archiveVehicle(id)} />
        </TabsContent>
        <TabsContent value="visitors" className="mt-0 space-y-4">
          <div className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-800">
            <Info className="h-4 w-4 shrink-0 text-blue-600" />
            <span>Visitor vehicles are automatically cataloged when visitors check in or pre-schedule visits.</span>
          </div>
          <VisitorVehicleResults vehicles={visitorVehicles} loading={visitorVehiclesLoading} page={page} totalPages={visitorVehicleResponse?.data?.pagination.totalPages || 1} total={visitorVehicleResponse?.data?.pagination.total || 0} onPageChange={setPage} onView={setViewVehicle} />
        </TabsContent>
      </Tabs>}
    </section>

    <Dialog open={dialogOpen} onOpenChange={handleVehicleDialogOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Add employee / admin vehicle</DialogTitle><DialogDescription>Fleet information for employees and administrators remains separate from visitor records.</DialogDescription></DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); void submitVehicle(); }} className="space-y-4">
          <div className="space-y-1 text-sm font-medium">Employee or Admin *
            <Popover open={employeePickerOpen} onOpenChange={setEmployeePickerOpen}>
              <PopoverTrigger asChild><Button type="button" variant="outline" role="combobox" aria-expanded={employeePickerOpen} className="h-10 w-full justify-between font-normal">
                {selectedEmployee ? <span className="truncate">{selectedEmployee.name} · {selectedEmployee.email}</span> : "Search and select an employee or admin"}
                <Search className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
              </Button></PopoverTrigger>
              <PopoverContent align="start" className="z-[80] w-[var(--radix-popover-trigger-width)] p-2">
                <Input autoFocus value={employeeSearch} onChange={(event) => setEmployeeSearch(event.target.value)} placeholder="Search employee or admin name or email" />
                <div className="mt-2 max-h-56 overflow-y-auto">
                  {employeesFetching ? <p className="px-3 py-5 text-center text-sm text-slate-500">Searching employees and admins…</p> : employees.length === 0 ? <p className="px-3 py-5 text-center text-sm text-slate-500">No employees or admins match this search.</p> : employees.map((employee) => (
                    <button
                      key={employee.id}
                      type="button"
                      className={`block w-full rounded-md px-3 py-2 text-left hover:bg-slate-100 ${selectedEmployee?.id === employee.id ? "bg-slate-100" : ""}`}
                      onClick={() => {
                        setSelectedEmployee({ id: employee.id, name: employee.full_name, email: employee.email });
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
                  ))}
                </div>
                {(employeesResponse?.data?.pagination?.totalPages || 1) > 1 && <div className="mt-2 flex items-center justify-between border-t pt-2 text-xs text-slate-500"><span>{employeesResponse?.data?.pagination.total} staff & admins · page {employeesResponse?.data?.pagination.page}/{employeesResponse?.data?.pagination.totalPages}</span><div className="flex gap-1"><Button type="button" size="sm" variant="outline" disabled={employeeSearchPage <= 1} onClick={() => setEmployeeSearchPage((current) => current - 1)}>Prev</Button><Button type="button" size="sm" variant="outline" disabled={employeeSearchPage >= (employeesResponse?.data?.pagination.totalPages || 1)} onClick={() => setEmployeeSearchPage((current) => current + 1)}>Next</Button></div></div>}
              </PopoverContent>
            </Popover>
          </div>
          {selectedEmployee && <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"><span className="text-slate-600">Adding for <strong className="text-slate-900">{selectedEmployee.name}</strong></span><button type="button" className="font-medium text-maroon hover:underline" onClick={() => setEmployeePickerOpen(true)}>Change person</button></div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1 text-sm font-medium">Type<select className="h-10 w-full rounded-md border bg-white px-3 font-normal" value={vehicle.vehicle_type} onChange={(event) => setVehicle((item) => ({ ...item, vehicle_type: event.target.value }))}>{["car", "motorcycle", "scooter", "van", "truck", "other"].map((type) => <option key={type} value={type}>{type[0].toUpperCase() + type.slice(1)}</option>)}</select></label>
            <label className="block space-y-1 text-sm font-medium">Vehicle registration number *<Input required maxLength={64} aria-invalid={Boolean(vehicleError)} className={`h-10 rounded-md border border-input bg-white px-3 font-normal uppercase ${vehicleError ? "border-red-500" : ""}`} value={vehicle.vehicle_number} onChange={(event) => { setVehicleError(""); setVehicle((item) => ({ ...item, vehicle_number: event.target.value.toUpperCase() })); }} />{vehicleError && <span role="alert" className="block text-xs font-normal text-red-600">{vehicleError}</span>}</label>
            <label className="block space-y-1 text-sm font-medium">Make<Input maxLength={100} className="h-10 rounded-md border border-input bg-white px-3 font-normal" value={vehicle.make || ""} onChange={(event) => setVehicle((item) => ({ ...item, make: event.target.value }))} /></label>
            <label className="block space-y-1 text-sm font-medium">Model<Input maxLength={100} className="h-10 rounded-md border border-input bg-white px-3 font-normal" value={vehicle.model || ""} onChange={(event) => setVehicle((item) => ({ ...item, model: event.target.value }))} /></label>
            <label className="block space-y-1 text-sm font-medium">Color<Input maxLength={50} className="h-10 rounded-md border border-input bg-white px-3 font-normal" value={vehicle.color || ""} onChange={(event) => setVehicle((item) => ({ ...item, color: event.target.value }))} /></label>
            <label className="block space-y-1 text-sm font-medium sm:col-span-2">Notes<textarea maxLength={500} rows={2} className="w-full rounded-md border px-3 py-2 font-normal" value={vehicle.notes || ""} onChange={(event) => setVehicle((item) => ({ ...item, notes: event.target.value }))} /></label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isAdding || isCheckingVehicle} onClick={() => handleVehicleDialogOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!selectedEmployee || !vehicle.vehicle_number.trim() || isAdding || isCheckingVehicle} className="bg-maroon hover:bg-maroon-dark">{isAdding || isCheckingVehicle ? "Checking…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <Dialog open={Boolean(viewVehicle)} onOpenChange={(open) => { if (!open) setViewVehicle(null); }}>
      <DialogContent className="sm:max-w-xl">
        {viewVehicle && <>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><CarFront className="h-5 w-5 text-maroon" />Vehicle details</DialogTitle>
            <DialogDescription>{"appointment_id" in viewVehicle ? "Visitor vehicle and visit record" : "Employee vehicle record"}</DialogDescription>
          </DialogHeader>
          {"appointment_id" in viewVehicle ? <div className="grid gap-4 sm:grid-cols-2">
            <Detail label="Vehicle number" value={viewVehicle.vehicle_number} />
            <Detail label="Visitor" value={`${viewVehicle.first_name} ${viewVehicle.last_name}`} />
            <Detail label="Email" value={viewVehicle.email} />
            <Detail label="Phone" value={viewVehicle.phone} />
            <Detail label="Company" value={viewVehicle.company} />
            <Detail label="Visit status" value={visitStatus(viewVehicle)} />
            <Detail label="Scheduled visit" value={dateLabel(viewVehicle.date_time)} />
            <Detail label="Check-in" value={dateLabel(viewVehicle.check_in)} />
            <Detail label="Check-out" value={dateLabel(viewVehicle.check_out)} />
          </div> : <div className="grid gap-4 sm:grid-cols-2">
            <Detail label="Vehicle number" value={viewVehicle.vehicle_number} />
            <Detail label="Vehicle type" value={viewVehicle.vehicle_type} />
            <Detail label="Employee" value={viewVehicle.employee_name} />
            <Detail label="Email" value={viewVehicle.employee_email} />
            <Detail label="Phone" value={viewVehicle.phone} />
            <Detail label="Department" value={viewVehicle.department_name} />
            <Detail label="Make / model" value={[viewVehicle.make, viewVehicle.model].filter(Boolean).join(" ")} />
            <Detail label="Color" value={viewVehicle.color} />
            <Detail label="Notes" value={viewVehicle.notes} />
            <Detail label="Added" value={dateLabel(viewVehicle.created_at)} />
          </div>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setViewVehicle(null)}>Close</Button></DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
    </main>
  </>;
}

function EmployeeVehicleResults({ vehicles, loading, canManageFleet, page, totalPages, total, onPageChange, onView, onArchive }: { vehicles: EmployeeVehicle[]; loading: boolean; canManageFleet: boolean; page: number; totalPages: number; total: number; onPageChange: (page: number) => void; onView: (vehicle: EmployeeVehicle) => void; onArchive: (id: string) => void }) {
  if (loading) return <Loading />;
  return <>
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            <th className="px-4 py-3">Vehicle</th>
            <th className="px-4 py-3">Employee</th>
            <th className="px-4 py-3">Department</th>
            <th className="px-4 py-3">Added</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {!vehicles.length ? (
            <tr>
              <td colSpan={5} className="p-8 text-center text-slate-500">
                <div className="flex flex-col items-center justify-center gap-2">
                  <CarFront className="h-8 w-8 text-slate-300" />
                  <p className="font-medium text-slate-700">No matching employee vehicles</p>
                  <p className="text-xs text-slate-500">Try another name or vehicle number.</p>
                </div>
              </td>
            </tr>
          ) : (
            vehicles.map((item) => <tr key={item.id} className="hover:bg-slate-50/70"><td className="px-4 py-3"><div className="font-semibold text-slate-900">{item.vehicle_number}</div><div className="text-xs capitalize text-slate-500">{[item.color, item.make, item.model, item.vehicle_type].filter(Boolean).join(" · ")}</div></td><td className="px-4 py-3"><div className="font-medium">{item.employee_name}</div><div className="text-xs text-slate-500">{item.employee_email}</div></td><td className="px-4 py-3">{item.department_name || "—"}</td><td className="px-4 py-3">{dateLabel(item.created_at)}</td><td className="px-4 py-3"><div className="flex items-center gap-1"><Button variant="outline" size="sm" onClick={() => onView(item)}>View</Button>{canManageFleet && <Button aria-label={`Archive ${item.vehicle_number}`} variant="ghost" size="sm" onClick={() => onArchive(item.id)}><Archive className="mr-1 h-4 w-4" />Archive</Button>}</div></td></tr>)
          )}
        </tbody>
      </table>
    </div>
    {Boolean(vehicles.length) && (
      <VehiclePagination page={page} totalPages={totalPages} total={total} onPageChange={onPageChange} />
    )}
  </>;
}
function VisitorVehicleResults({ vehicles, loading, page, totalPages, total, onPageChange, onView }: { vehicles: VisitorVehicle[]; loading: boolean; page: number; totalPages: number; total: number; onPageChange: (page: number) => void; onView: (vehicle: VisitorVehicle) => void }) {
  if (loading) return <Loading />;
  return <>
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            <th className="px-4 py-3">Vehicle number</th>
            <th className="px-4 py-3">Visitor</th>
            <th className="px-4 py-3">Company</th>
            <th className="px-4 py-3">Visit status</th>
            <th className="px-4 py-3">Visit date</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {!vehicles.length ? (
            <tr>
              <td colSpan={6} className="p-8 text-center text-slate-500">
                <div className="flex flex-col items-center justify-center gap-2">
                  <CarFront className="h-8 w-8 text-slate-300" />
                  <p className="font-medium text-slate-700">No matching visitor vehicles</p>
                  <p className="text-xs text-slate-500">Visitor vehicles are automatically cataloged when visitors check in or pre-schedule visits.</p>
                </div>
              </td>
            </tr>
          ) : (
            vehicles.map((item) => <tr key={item.appointment_id} className="hover:bg-slate-50/70"><td className="px-4 py-3 font-semibold">{item.vehicle_number}</td><td className="px-4 py-3"><div className="font-medium">{item.first_name} {item.last_name}</div><div className="text-xs text-slate-500">{item.email}</div></td><td className="px-4 py-3">{item.company || "—"}</td><td className="px-4 py-3">{visitStatus(item)}</td><td className="px-4 py-3"><span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5 text-slate-400" />{dateLabel(item.check_in || item.date_time)}</span></td><td className="px-4 py-3"><Button variant="outline" size="sm" onClick={() => onView(item)}>View</Button></td></tr>)
          )}
        </tbody>
      </table>
    </div>
    {Boolean(vehicles.length) && (
      <VehiclePagination page={page} totalPages={totalPages} total={total} onPageChange={onPageChange} />
    )}
  </>;
}
function Loading() { return <div className="grid min-h-32 place-items-center text-sm text-slate-500">Loading vehicles…</div>; }
function VehiclePagination({ page, totalPages, total, onPageChange }: { page: number; totalPages: number; total: number; onPageChange: (page: number) => void }) {
  if (totalPages <= 1) return <p className="mt-3 text-xs text-slate-500">{total} record{total === 1 ? "" : "s"}</p>;
  return <div className="mt-4 flex items-center justify-between text-sm"><span className="text-slate-500">Page {page} of {totalPages} · {total} records</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>Next</Button></div></div>;
}
function Detail({ label, value }: { label: string; value?: string | null }) {
  return <div className="min-w-0 rounded-lg border bg-slate-50/70 px-3 py-2"><div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div><div className="mt-1 break-words text-sm text-slate-900">{value || "—"}</div></div>;
}
function visitStatus(item: VisitorVehicle) {
  return item.check_out ? "Checked out" : item.check_in ? "Checked in" : item.is_rejected ? "Rejected" : item.is_approve ? "Approved" : "Scheduled";
}
