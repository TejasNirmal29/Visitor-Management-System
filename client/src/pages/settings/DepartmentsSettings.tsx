import { useState, useMemo } from "react";
import {
  Building2,
  Plus,
  Trash2,
  Search,
  Loader2,
  AlertCircle,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useGetOrganizationDepartmentsQuery,
  type Department,
} from "@/lib/features/visitor-check-in/visitorApi";
import {
  useAddDepartmentMutation,
  useDeleteDepartmentMutation,
} from "@/lib/features/employee/employeeApi";
import { notify as toast } from "@/lib/utils/toasts";

export default function DepartmentsSettings() {
  const { data: departments = [], isLoading } =
    useGetOrganizationDepartmentsQuery();
  const [addDepartment, { isLoading: isAdding }] = useAddDepartmentMutation();
  const [deleteDepartment, { isLoading: isDeleting }] =
    useDeleteDepartmentMutation();

  const [search, setSearch] = useState("");
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState("");
  const [addError, setAddError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);

  const filteredDepartments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter((d) => d.name.toLowerCase().includes(q));
  }, [departments, search]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newDeptName.trim();
    if (!trimmed) {
      setAddError("Department name is required");
      return;
    }
    try {
      await addDepartment({ name: trimmed }).unwrap();
      toast.success(`Department "${trimmed}" added successfully.`);
      setNewDeptName("");
      setAddError("");
      setAddDialogOpen(false);
    } catch (error) {
      const message =
        (error as { data?: { message?: string } })?.data?.message ||
        "Could not add department. Please try again.";
      setAddError(message);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDepartment(deleteTarget.id).unwrap();
      toast.success(
        `Department "${deleteTarget.name}" deleted successfully.`
      );
      setDeleteTarget(null);
    } catch (error) {
      const message =
        (error as { data?: { message?: string } })?.data?.message ||
        "Could not delete department. Please try again.";
      toast.error(message);
    }
  };

  return (
    <div className="bg-muted/30 rounded-xl max-w-5xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          Departments
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage organizational departments for employee accounts, visitor check-ins, and appointments across all branches.
        </p>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-blue-900 flex items-start gap-3">
        <Users className="h-5 w-5 text-blue-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-medium text-blue-950">
            Shared Across All Branches
          </p>
          <p className="text-xs text-blue-800 leading-relaxed">
            Departments created here are available when adding staff, importing team members, and checking in visitors at any branch in your organization.
          </p>
        </div>
      </div>

      <Card className="border-0 shadow-sm max-w-4xl">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Building2 size={18} className="text-maroon" />
                Organization Departments
              </CardTitle>
              <CardDescription>
                {departments.length} {departments.length === 1 ? "department" : "departments"} registered
              </CardDescription>
            </div>
            <Button
              onClick={() => {
                setNewDeptName("");
                setAddError("");
                setAddDialogOpen(true);
              }}
              className="bg-maroon hover:bg-maroon-dark text-white gap-2 self-start sm:self-auto cursor-pointer"
            >
              <Plus size={16} />
              Add Department
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="relative max-w-sm">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter departments..."
              className="pl-9 h-9 text-sm"
            />
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              Loading departments…
            </div>
          ) : filteredDepartments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center">
              <Building2 className="mx-auto h-8 w-8 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-800">
                {search ? "No matching departments" : "No departments yet"}
              </p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                {search
                  ? `No department matches "${search}". Check spelling or clear search.`
                  : "Create departments to assign employees and organize your visitor intake flow."}
              </p>
              {!search && (
                <Button
                  onClick={() => setAddDialogOpen(true)}
                  variant="outline"
                  size="sm"
                  className="mt-4 gap-1.5 text-maroon border-maroon hover:bg-maroon hover:text-white"
                >
                  <Plus size={14} />
                  Add Department
                </Button>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-slate-100 overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-semibold text-slate-700">Department Name</TableHead>
                    <TableHead className="w-24 text-right font-semibold text-slate-700">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDepartments.map((dept) => (
                    <TableRow key={dept.id} className="hover:bg-slate-50/60">
                      <TableCell className="font-medium text-slate-900">
                        {dept.name}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(dept)}
                          className="h-8 w-8 text-muted-foreground hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title={`Delete ${dept.name}`}
                          aria-label={`Delete ${dept.name}`}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Department Dialog */}
      <Dialog
        open={addDialogOpen}
        onOpenChange={(next) => {
          if (!isAdding) {
            setAddDialogOpen(next);
            if (!next) {
              setNewDeptName("");
              setAddError("");
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Add Department</DialogTitle>
            <DialogDescription>
              Create a new department for your organization. It will be available across all branches immediately.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="dept-name-input" className="text-sm font-medium text-slate-800">
                Department Name <span className="text-red-600">*</span>
              </label>
              <Input
                id="dept-name-input"
                value={newDeptName}
                onChange={(e) => {
                  setNewDeptName(e.target.value);
                  if (addError) setAddError("");
                }}
                placeholder="e.g. Engineering, Sales, Human Resources"
                className={addError ? "border-red-500" : ""}
                autoFocus
              />
              {addError && <p className="text-xs text-red-500">{addError}</p>}
            </div>

            <DialogFooter className="flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={isAdding}
                onClick={() => setAddDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isAdding || !newDeptName.trim()}
                className="bg-maroon hover:bg-maroon-dark text-white gap-2"
              >
                {isAdding ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Adding…
                  </>
                ) : (
                  "Add Department"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Department Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!isDeleting && !next) {
            setDeleteTarget(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 sm:mx-0 mb-2">
              <AlertCircle size={20} />
            </div>
            <DialogTitle>Delete Department</DialogTitle>
            <DialogDescription className="space-y-2 pt-1 text-slate-600">
              <p>
                Are you sure you want to delete{" "}
                <strong className="text-slate-900 font-semibold">
                  {deleteTarget?.name}
                </strong>
                ?
              </p>
              <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded border border-amber-200">
                Deleting this department removes it across your organization and clears the department assignment from all employees currently assigned to it. Employee accounts and history remain safe.
              </p>
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex gap-2 sm:justify-end mt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={handleDeleteConfirm}
              className="gap-2"
            >
              {isDeleting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Deleting…
                </>
              ) : (
                <>
                  <Trash2 size={15} />
                  Delete Department
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
