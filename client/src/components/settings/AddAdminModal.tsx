import { useState } from "react";
import { Loader2, UserPlus, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { notify as toast } from "@/lib/utils/toasts";
import { useAddOrganizationAdminMutation } from "@/lib/features/employee/employeeApi";
import { useGetOrganizationDepartmentsQuery } from "@/lib/features/visitor-check-in/visitorApi";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";

type AddAdminModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export default function AddAdminModal({ open, onOpenChange }: AddAdminModalProps) {
  const [addAdmin, { isLoading }] = useAddOrganizationAdminMutation();
  const { data: departments = [] } = useGetOrganizationDepartmentsQuery();
  const { data: branchResponse } = useGetOrganizationBranchesQuery();
  const branches = (branchResponse?.data?.branches ?? []).filter((b) => b.is_active);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [position, setPosition] = useState("Administrator");
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [error, setError] = useState("");

  const resetForm = () => {
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setBirthDate("");
    setDepartmentId("");
    setPosition("Administrator");
    setSelectedBranchIds([]);
    setError("");
  };

  const toggleBranch = (bId: string) => {
    setSelectedBranchIds((prev) =>
      prev.includes(bId) ? prev.filter((id) => id !== bId) : [...prev, bId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      setError("First and last name are required");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("Valid email address is required");
      return;
    }
    if (!phone.trim()) {
      setError("Phone number is required");
      return;
    }

    try {
      const branchAssignments = selectedBranchIds.map((bId) => ({
        branch_id: bId,
        access_role: "staff" as const,
        gate_ids: [],
      }));

      await addAdmin({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        birth_date: birthDate.trim() || null,
        department: departmentId || null,
        position: position.trim() || "Administrator",
        branch_ids: selectedBranchIds,
        branch_assignments: branchAssignments,
      }).unwrap();

      toast.success("Administrator account created successfully. Welcome email sent.");
      resetForm();
      onOpenChange(false);
    } catch (err) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to create administrator account.";
      setError(msg);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isLoading) {
          if (!next) resetForm();
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="size-5 text-maroon" />
            Add Organization Administrator
          </DialogTitle>
          <DialogDescription>
            Create a new administrator with organization-wide management access.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700 border border-red-200">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">
              First name <span className="text-red-600">*</span>
              <Input
                required
                placeholder="First name"
                value={firstName}
                onChange={(e) => {
                  setError("");
                  setFirstName(e.target.value);
                }}
              />
            </label>

            <label className="space-y-1 text-sm font-medium">
              Last name <span className="text-red-600">*</span>
              <Input
                required
                placeholder="Last name"
                value={lastName}
                onChange={(e) => {
                  setError("");
                  setLastName(e.target.value);
                }}
              />
            </label>

            <label className="space-y-1 text-sm font-medium sm:col-span-2">
              Email address <span className="text-red-600">*</span>
              <Input
                type="email"
                required
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => {
                  setError("");
                  setEmail(e.target.value);
                }}
              />
            </label>

            <label className="space-y-1 text-sm font-medium">
              Phone number <span className="text-red-600">*</span>
              <Input
                type="tel"
                required
                placeholder="10-digit phone"
                value={phone}
                onChange={(e) => {
                  setError("");
                  setPhone(e.target.value);
                }}
              />
            </label>

            <label className="space-y-1 text-sm font-medium">
              Date of birth (optional)
              <Input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
            </label>

            <label className="space-y-1 text-sm font-medium">
              Department (optional)
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-maroon/20"
              >
                <option value="">No department assigned</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-sm font-medium">
              Position / Designation
              <Input
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Administrator"
              />
            </label>
          </div>

          {branches.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Building2 className="size-3.5 text-maroon" />
                Assign office branches (optional):
              </label>
              <div className="flex flex-wrap gap-2">
                {branches.map((b) => {
                  const checked = selectedBranchIds.includes(b.id);
                  return (
                    <label
                      key={b.id}
                      className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer transition-all ${
                        checked
                          ? "border-maroon bg-maroon/5 text-maroon shadow-2xs font-semibold ring-1 ring-maroon/20"
                          : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBranch(b.id)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-maroon focus:ring-maroon cursor-pointer"
                      />
                      <span>{b.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            A welcome email with instructions to set their password via &quot;Forgot password&quot; will be sent to the administrator.
          </p>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isLoading}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
              className="bg-maroon text-white hover:bg-maroon-dark"
            >
              {isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
              Create Administrator
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}