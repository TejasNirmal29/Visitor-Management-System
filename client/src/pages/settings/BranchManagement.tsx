import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { Building2, Loader2, Plus, Shield, DoorOpen, UserPlus, Archive, RotateCcw, Pencil, Trash2, Users, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { selectUser } from "@/lib/features/auth/authSlice";
import { notify as toast } from "@/lib/utils/toasts";
import {
  useAddBranchGateMutation,
  useAssignExistingBranchManagerMutation,
  useCreateBranchManagerMutation,
  useAssignBranchMemberMutation,
  useCreateOrganizationBranchMutation,
  useDeleteBranchGateMutation,
  useGetOrganizationBranchesQuery,
  useGetBranchManagerCandidatesQuery,
  useRemoveBranchMemberMutation,
  useUpdateBranchGateMutation,
  useUpdateOrganizationBranchMutation,
  type BranchMember,
  type OrganizationBranch,
} from "@/lib/features/branch/branchApi";

const errorText = (error: unknown, fallback: string) =>
  (error as { data?: { message?: string } })?.data?.message || fallback;

const validPersonName = (value: string) =>
  /^[\p{L}][\p{L}\p{M}]*(?:[ '\u2019.-][\p{L}\p{M}]+)*$/u.test(value.trim().replace(/\s+/g, " "));

const validPhone = (value: string) => {
  let digits = value.trim().replace(/[\s().-]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("+")) digits = digits.slice(1);
  return /^\d{7,15}$/.test(digits);
};

const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const formControlClass = "h-9 w-full rounded-md border border-[#e8e8f0] bg-[#fafafa] px-3 text-sm font-normal text-[#1a1a2e] placeholder:text-xs transition-all focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-red-500";
const formTextareaClass = "w-full resize-y rounded-md border border-[#e8e8f0] bg-[#fafafa] px-3 py-2 text-sm font-normal text-[#1a1a2e] transition-all focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-red-500";

export default function BranchManagement() {
  const user = useSelector(selectUser);
  const { data, isLoading, isError } = useGetOrganizationBranchesQuery();
  const branches = useMemo(() => data?.data?.branches ?? [], [data?.data?.branches]);
  const [createBranch, createState] = useCreateOrganizationBranchMutation();
  const [updateBranch, updateBranchState] = useUpdateOrganizationBranchMutation();
  const [addGate] = useAddBranchGateMutation();
  const [updateGate] = useUpdateBranchGateMutation();
  const [deleteGate, deleteGateState] = useDeleteBranchGateMutation();
  const [assignMember] = useAssignBranchMemberMutation();
  const [removeMember] = useRemoveBranchMemberMutation();
  const [createManager, createManagerState] = useCreateBranchManagerMutation();
  const [assignExistingManager, assignExistingManagerState] = useAssignExistingBranchManagerMutation();
  const [showCreate, setShowCreate] = useState(false);
  const [showCreateManager, setShowCreateManager] = useState(false);
  const [expandedBranchId, setExpandedBranchId] = useState<string | null>(null);
  const [managerBranchId, setManagerBranchId] = useState("");
  const [managerMode, setManagerMode] = useState<"new" | "existing">("new");
  const [managerCandidateId, setManagerCandidateId] = useState("");
  const [managerDraft, setManagerDraft] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [createdManager, setCreatedManager] = useState<{ name: string; email: string; password: string; branch: string } | null>(null);
  const [branchToRename, setBranchToRename] = useState<OrganizationBranch | null>(null);
  const [branchDraft, setBranchDraft] = useState({ name: "", address: "", city: "", state: "", country: "", pincode: "" });
  const [renameError, setRenameError] = useState("");
  const [gateToEdit, setGateToEdit] = useState<{ branch: OrganizationBranch; gateId: string; name: string } | null>(null);
  const [gateToDelete, setGateToDelete] = useState<{ branch: OrganizationBranch; gate: { id: string; name: string } } | null>(null);
  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchLocation, setBranchLocation] = useState({ city: "", state: "", country: "", pincode: "" });
  const [initialGates, setInitialGates] = useState("");
  const [gateNames, setGateNames] = useState<Record<string, string>>({});
  const [branchErrors, setBranchErrors] = useState<Record<string, string>>({});
  const [managerErrors, setManagerErrors] = useState<Record<string, string>>({});
  const [gateErrors, setGateErrors] = useState<Record<string, string>>({});
  const isOrganizationAdmin = user?.role === "admin";

  const activeBranches = useMemo(() => branches.filter((branch) => branch.is_active), [branches]);
  const { data: candidatesResponse, isLoading: candidatesLoading } = useGetBranchManagerCandidatesQuery(managerBranchId, { skip: !managerBranchId || managerMode !== "existing" });
  const managerCandidates = candidatesResponse?.data?.candidates ?? [];

  const onCreateBranch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const gates = initialGates.split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
    const nextErrors: Record<string, string> = {};
    if (branchName.trim().length < 2 || branchName.trim().length > 160) nextErrors.name = "Branch name must be 2–160 characters.";
    if (branchAddress.trim().length > 2000) nextErrors.address = "Address must be 2,000 characters or fewer.";
    for (const field of ["city", "state", "country"] as const) {
      if (branchLocation[field].trim().length > 100) nextErrors[field] = `${field[0].toUpperCase()}${field.slice(1)} must be 100 characters or fewer.`;
    }
    if (branchLocation.pincode.trim().length > 20) nextErrors.pincode = "Postal code must be 20 characters or fewer.";
    if (gates.length > 50) nextErrors.gates = "Add no more than 50 initial gates.";
    if (gates.some((name) => name.length > 120)) nextErrors.gates = "Each gate name must be 120 characters or fewer.";
    if (new Set(gates.map((name) => name.toLocaleLowerCase())).size !== gates.length) nextErrors.gates = "Initial gate names must be unique.";
    setBranchErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    try {
      const created = await createBranch({
        name: branchName.trim(),
        address: branchAddress.trim() || undefined,
        city: branchLocation.city.trim(),
        state: branchLocation.state.trim(),
        country: branchLocation.country.trim(),
        pincode: branchLocation.pincode.trim(),
        gates,
      }).unwrap();
      setBranchName("");
      setBranchAddress("");
      setBranchLocation({ city: "", state: "", country: "", pincode: "" });
      setInitialGates("");
      setBranchErrors({});
      setShowCreate(false);
      setExpandedBranchId(created.data.id);
      toast.success("Branch created.");
    } catch (error) {
      toast.error(errorText(error, "Could not create the branch."));
    }
  };

  const saveBranchName = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = branchDraft.name.trim();
    if (!branchToRename || name.length < 2 || name.length > 160) {
      setRenameError("Branch name must be 2–160 characters.");
      return;
    }
    if (branchDraft.address.trim().length > 2000 || [branchDraft.city, branchDraft.state, branchDraft.country].some((value) => value.trim().length > 100) || branchDraft.pincode.trim().length > 20) {
      setRenameError("Address must be at most 2,000 characters, city/state/country 100, and postal code 20.");
      return;
    }
    try {
      await updateBranch({ branchId: branchToRename.id, body: { name, address: branchDraft.address.trim() || null, city: branchDraft.city.trim() || null, state: branchDraft.state.trim() || null, country: branchDraft.country.trim() || null, pincode: branchDraft.pincode.trim() || null } }).unwrap();
      setBranchToRename(null);
      setRenameError("");
      toast.success("Branch details updated.");
    } catch (error) {
      const message = errorText(error, "Could not update branch details.");
      setRenameError(message);
      toast.error(message);
    }
  };

  const addBranchGate = async (event: React.FormEvent<HTMLFormElement>, branch: OrganizationBranch) => {
    event.preventDefault();
    const name = gateNames[branch.id]?.trim();
    if (!name) {
      setGateErrors((current) => ({ ...current, [branch.id]: "Gate name is required." }));
      return;
    }
    if (name.length > 120) {
      setGateErrors((current) => ({ ...current, [branch.id]: "Gate name must be 120 characters or fewer." }));
      return;
    }
    if (branch.gates.some((gate) => gate.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setGateErrors((current) => ({ ...current, [branch.id]: "A gate with this name already exists in this branch." }));
      return;
    }
    setGateErrors((current) => ({ ...current, [branch.id]: "" }));
    try {
      await addGate({ branchId: branch.id, name }).unwrap();
      setGateNames((current) => ({ ...current, [branch.id]: "" }));
      toast.success("Gate added.");
    } catch (error) {
      const message = errorText(error, "Could not add the gate.");
      setGateErrors((current) => ({ ...current, [branch.id]: message }));
      toast.error(message);
    }
  };

  const assignUsualGate = async (branch: OrganizationBranch, gateId: string, userId: string) => {
    if (!userId) return;
    try {
      const existingGateIds = branch.members.find((member) => member.user_id === userId)?.gate_ids ?? [];
      const gateIds = [...new Set([...existingGateIds, gateId])];
      await assignMember({ branchId: branch.id, user_id: userId, access_role: "staff", gate_ids: gateIds }).unwrap();
      toast.success("Usual gate assigned.");
    } catch (error) {
      toast.error(errorText(error, "Could not assign this usual gate."));
    }
  };

  const removeUsualGate = async (branch: OrganizationBranch, member: BranchMember, gateId: string) => {
    try {
      await assignMember({ branchId: branch.id, user_id: member.user_id, access_role: "staff", gate_ids: member.gate_ids.filter((id) => id !== gateId) }).unwrap();
      toast.success("Usual gate removed.");
    } catch (error) {
      toast.error(errorText(error, "Could not remove this usual gate."));
    }
  };

  const confirmDeleteGate = async () => {
    if (!gateToDelete) return;
    try {
      await deleteGate({ branchId: gateToDelete.branch.id, gateId: gateToDelete.gate.id }).unwrap();
      toast.success("Gate deleted.");
      setGateToDelete(null);
    } catch (error) {
      toast.error(errorText(error, "Could not delete this gate."));
    }
  };

  const saveManager = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const branch = activeBranches.find((item) => item.id === managerBranchId);
    const nextErrors: Record<string, string> = {};
    if (!branch) nextErrors.branch = "Choose an active branch.";
    if (managerMode === "existing" && !managerCandidateId) nextErrors.candidate = "Choose an existing user account.";
    if (managerMode === "new" && (managerDraft.first_name.trim().length < 2 || managerDraft.first_name.trim().length > 100 || !validPersonName(managerDraft.first_name))) nextErrors.first_name = "Enter a valid first name (2–100 characters).";
    if (managerMode === "new" && (managerDraft.last_name.trim().length < 2 || managerDraft.last_name.trim().length > 100 || !validPersonName(managerDraft.last_name))) nextErrors.last_name = "Enter a valid last name (2–100 characters).";
    if (managerMode === "new" && (!validEmail(managerDraft.email) || managerDraft.email.trim().length > 254)) nextErrors.email = "Enter a valid email address (254 characters or fewer).";
    if (managerMode === "new" && !validPhone(managerDraft.phone)) nextErrors.phone = "Enter a valid phone number (7–15 digits with optional country code).";
    setManagerErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    try {
      if (managerMode === "existing") {
        await assignExistingManager({ branchId: branch!.id, user_id: managerCandidateId }).unwrap();
        const selected = managerCandidates.find((candidate) => candidate.id === managerCandidateId);
        toast.success(`${selected ? `${selected.first_name} ${selected.last_name}` : "User"} is now the manager of ${branch!.name}.`);
        setManagerCandidateId("");
        setManagerErrors({});
        setShowCreateManager(false);
        return;
      }
      const response = await createManager({ branchId: branch!.id, ...managerDraft }).unwrap();
      setCreatedManager({
        name: `${response.data.user_.first_name} ${response.data.user_.last_name}`,
        email: response.data.user_.email,
        password: response.data.temporary_password,
        branch: branch!.name,
      });
      setManagerDraft({ first_name: "", last_name: "", email: "", phone: "" });
      setManagerBranchId("");
      setManagerCandidateId("");
      setManagerErrors({});
      setShowCreateManager(false);
      toast.success("Branch manager account created. Copy the temporary password now.");
    } catch (error) {
      toast.error(errorText(error, "Could not create the branch manager account."));
    }
  };

  const closeCreateManager = () => {
    setShowCreateManager(false);
    setManagerBranchId("");
    setManagerMode("new");
    setManagerCandidateId("");
    setManagerDraft({ first_name: "", last_name: "", email: "", phone: "" });
    setManagerErrors({});
  };

  const closeCreateBranch = () => {
    setShowCreate(false);
    setBranchName("");
    setBranchAddress("");
    setBranchLocation({ city: "", state: "", country: "", pincode: "" });
    setInitialGates("");
    setBranchErrors({});
  };

  if (isLoading) return <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading branches…</div>;
  if (isError) return <p role="alert" className="py-6 text-sm text-red-700">Could not load branch settings.</p>;

  return (
    <section className="max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Building2 className="size-5 text-maroon" />Branches and gates</h2>
          <p className="mt-1 text-sm text-muted-foreground">Set up each location, add its gates, and assign the people who work there.</p>
        </div>
        {isOrganizationAdmin && <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setShowCreateManager(true)}><UserPlus className="mr-2 size-4" />Create branch manager</Button>
          <Button type="button" className="bg-maroon text-white hover:bg-maroon-dark" onClick={() => setShowCreate(true)}><Plus className="mr-2 size-4" />Add branch</Button>
        </div>}
      </header>

      {createdManager && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
        <p className="font-semibold">{createdManager.name} can now sign in as the manager of {createdManager.branch}.</p>
        <p className="mt-1">Email: <span className="font-medium">{createdManager.email}</span></p>
        <p className="mt-1">Temporary password: <code className="break-all rounded bg-white px-1.5 py-1">{createdManager.password}</code></p>
        <div className="mt-2 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(createdManager.password).then(() => toast.success("Password copied."))}>Copy password</Button><Button type="button" size="sm" variant="ghost" onClick={() => setCreatedManager(null)}>Dismiss</Button></div>
        <p className="mt-2 text-xs">The temporary password was also emailed to the new manager. They should change it after signing in.</p>
      </div>}

      <Dialog
        open={showCreateManager && isOrganizationAdmin}
        onOpenChange={(open) => {
          if (!open && !createManagerState.isLoading && !assignExistingManagerState.isLoading) {
            closeCreateManager();
          } else if (open) {
            setShowCreateManager(true);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="size-5 text-maroon" />
              Create branch manager
            </DialogTitle>
            <DialogDescription>
              Add a new branch manager account or assign an existing team member to manage a branch.
            </DialogDescription>
          </DialogHeader>
          <form noValidate className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void saveManager(event)}>
            <label className="space-y-1 text-sm font-medium sm:col-span-2">
              Branch <span className="text-red-600">*</span>
              <SearchableSelect
                value={managerBranchId}
                options={activeBranches.map((branch) => ({ value: branch.id, label: branch.name }))}
                onValueChange={(value) => {
                  setManagerBranchId(value);
                  setManagerCandidateId("");
                  setManagerErrors((current) => ({ ...current, branch: "", candidate: "" }));
                }}
                placeholder="Choose an active branch"
                searchPlaceholder="Search branches"
                emptyMessage="No matching branches."
                ariaLabel="Branch"
                invalid={Boolean(managerErrors.branch)}
              />
              {managerErrors.branch && <span role="alert" className="block text-xs font-normal text-red-600">{managerErrors.branch}</span>}
            </label>
            {!activeBranches.length && <p className="text-sm text-muted-foreground sm:col-span-2">Create an active branch before adding its manager.</p>}
            <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
              <input
                type="checkbox"
                className="accent-maroon"
                checked={managerMode === "existing"}
                onChange={(event) => {
                  setManagerMode(event.target.checked ? "existing" : "new");
                  setManagerCandidateId("");
                  setManagerErrors({});
                }}
              />
              Assign an existing team member as branch manager
            </label>
            {managerMode === "existing" ? (
              <div className="space-y-2 sm:col-span-2">
                <label className="block space-y-1 text-sm font-medium">
                  Team member <span className="text-red-600">*</span>
                  <SearchableSelect
                    value={managerCandidateId}
                    options={managerCandidates.map((candidate) => ({
                      value: candidate.id,
                      label: `${candidate.first_name} ${candidate.last_name} · ${candidate.email} (${candidate.role === "employee" ? "employee" : candidate.role})${candidate.current_branch_name ? ` · Current branch: ${candidate.current_branch_name}` : " · No branch assigned"}`,
                    }))}
                    onValueChange={(value) => {
                      setManagerCandidateId(value);
                      setManagerErrors((current) => ({ ...current, candidate: "" }));
                    }}
                    placeholder={candidatesLoading ? "Loading team members…" : "Choose a team member"}
                    searchPlaceholder="Search team members"
                    emptyMessage="No matching team members."
                    ariaLabel="Team member"
                    disabled={!managerBranchId || candidatesLoading}
                  />
                  {managerErrors.candidate && <span role="alert" className="block text-xs font-normal text-red-600">{managerErrors.candidate}</span>}
                  <span className="block text-xs font-normal text-muted-foreground">
                    The selected account gets branch manager access and the User dashboard. If you select an employee, their Employee profile stays active so they remain available as a host for visitor check-ins and prescheduled visits. If they do not have sign-in access, they can set a password with Forgot password. Assigning someone from another branch moves them here and clears their old gate assignments.
                  </span>
                  {managerBranchId && !candidatesLoading && managerCandidates.length === 0 && (
                    <span className="block text-xs font-normal text-amber-800">No eligible team members found for this branch.</span>
                  )}
                </label>
              </div>
            ) : (
              <>
                <label htmlFor="manager-first-name" className="space-y-1 text-sm font-medium">
                  First name <span className="text-red-600">*</span>
                  <Input
                    className={formControlClass}
                    id="manager-first-name"
                    autoComplete="given-name"
                    maxLength={100}
                    aria-invalid={Boolean(managerErrors.first_name)}
                    aria-describedby={managerErrors.first_name ? "manager-first-name-error" : undefined}
                    value={managerDraft.first_name}
                    onChange={(event) => {
                      setManagerDraft((current) => ({ ...current, first_name: event.target.value }));
                      setManagerErrors((current) => ({ ...current, first_name: "" }));
                    }}
                  />
                  {managerErrors.first_name && <span id="manager-first-name-error" role="alert" className="block text-xs font-normal text-red-600">{managerErrors.first_name}</span>}
                </label>
                <label htmlFor="manager-last-name" className="space-y-1 text-sm font-medium">
                  Last name <span className="text-red-600">*</span>
                  <Input
                    className={formControlClass}
                    id="manager-last-name"
                    autoComplete="family-name"
                    maxLength={100}
                    aria-invalid={Boolean(managerErrors.last_name)}
                    aria-describedby={managerErrors.last_name ? "manager-last-name-error" : undefined}
                    value={managerDraft.last_name}
                    onChange={(event) => {
                      setManagerDraft((current) => ({ ...current, last_name: event.target.value }));
                      setManagerErrors((current) => ({ ...current, last_name: "" }));
                    }}
                  />
                  {managerErrors.last_name && <span id="manager-last-name-error" role="alert" className="block text-xs font-normal text-red-600">{managerErrors.last_name}</span>}
                </label>
                <label htmlFor="manager-email" className="space-y-1 text-sm font-medium">
                  Email <span className="text-red-600">*</span>
                  <Input
                    className={formControlClass}
                    id="manager-email"
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    aria-invalid={Boolean(managerErrors.email)}
                    aria-describedby={managerErrors.email ? "manager-email-error" : undefined}
                    value={managerDraft.email}
                    onChange={(event) => {
                      setManagerDraft((current) => ({ ...current, email: event.target.value }));
                      setManagerErrors((current) => ({ ...current, email: "" }));
                    }}
                    placeholder="name@example.com"
                  />
                  {managerErrors.email && <span id="manager-email-error" role="alert" className="block text-xs font-normal text-red-600">{managerErrors.email}</span>}
                </label>
                <label htmlFor="manager-phone" className="space-y-1 text-sm font-medium">
                  Phone <span className="text-red-600">*</span>
                  <Input
                    className={formControlClass}
                    id="manager-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={18}
                    aria-invalid={Boolean(managerErrors.phone)}
                    aria-describedby={managerErrors.phone ? "manager-phone-error" : undefined}
                    value={managerDraft.phone}
                    onChange={(event) => {
                      setManagerDraft((current) => ({ ...current, phone: event.target.value }));
                      setManagerErrors((current) => ({ ...current, phone: "" }));
                    }}
                    placeholder="Phone number"
                  />
                  {managerErrors.phone && <span id="manager-phone-error" role="alert" className="block text-xs font-normal text-red-600">{managerErrors.phone}</span>}
                </label>
                <p className="text-xs text-muted-foreground sm:col-span-2">This creates a new login limited to the selected branch. It uses one plan admin account. The temporary password is shown once and emailed.</p>
              </>
            )}
            <DialogFooter className="sm:col-span-2 pt-2">
              <Button type="button" variant="outline" onClick={closeCreateManager} disabled={createManagerState.isLoading || assignExistingManagerState.isLoading}>Cancel</Button>
              <Button
                type="submit"
                disabled={!activeBranches.length || createManagerState.isLoading || assignExistingManagerState.isLoading || (managerMode === "existing" && candidatesLoading)}
                className="bg-maroon text-white hover:bg-maroon-dark"
              >
                {(createManagerState.isLoading || assignExistingManagerState.isLoading) && <Loader2 className="mr-2 size-4 animate-spin" />}
                {createManagerState.isLoading || assignExistingManagerState.isLoading ? "Saving…" : managerMode === "existing" ? "Assign manager" : "Create manager"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showCreate}
        onOpenChange={(open) => {
          if (!open && !createState.isLoading) {
            closeCreateBranch();
          } else if (open) {
            setShowCreate(true);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="size-5 text-maroon" />
              Add branch
            </DialogTitle>
            <DialogDescription>
              Set up a new office, warehouse, or facility location and its initial check-in gates.
            </DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={(event) => void onCreateBranch(event)} className="grid gap-3 sm:grid-cols-2">
            <label htmlFor="branch-name" className="space-y-1 text-sm font-medium">Branch name <span className="text-red-600">*</span><Input className={formControlClass} id="branch-name" maxLength={160} aria-invalid={Boolean(branchErrors.name)} aria-describedby={branchErrors.name ? "branch-name-error" : undefined} value={branchName} onChange={(event) => { setBranchName(event.target.value); setBranchErrors((current) => ({ ...current, name: "" })); }} placeholder="North Office" />{branchErrors.name && <span id="branch-name-error" role="alert" className="block text-xs font-normal text-red-600">{branchErrors.name}</span>}</label>
            <label htmlFor="branch-address" className="space-y-1 text-sm font-medium">Street address (optional)<Input className={formControlClass} id="branch-address" autoComplete="street-address" maxLength={2000} aria-invalid={Boolean(branchErrors.address)} aria-describedby={branchErrors.address ? "branch-address-error" : undefined} value={branchAddress} onChange={(event) => { setBranchAddress(event.target.value); setBranchErrors((current) => ({ ...current, address: "" })); }} placeholder="Street and building" />{branchErrors.address && <span id="branch-address-error" role="alert" className="block text-xs font-normal text-red-600">{branchErrors.address}</span>}</label>
            {(["city", "state", "country", "pincode"] as const).map((field) => {
              const label = field === "pincode" ? "Postal code" : field[0].toUpperCase() + field.slice(1);
              const errorId = `branch-${field}-error`;
              return <label key={field} htmlFor={`branch-${field}`} className="space-y-1 text-sm font-medium">{label} (optional)<Input className={formControlClass} id={`branch-${field}`} autoComplete={field === "pincode" ? "postal-code" : field} inputMode={field === "pincode" ? "text" : undefined} maxLength={field === "pincode" ? 20 : 100} aria-invalid={Boolean(branchErrors[field])} aria-describedby={branchErrors[field] ? errorId : undefined} value={branchLocation[field]} onChange={(event) => { setBranchLocation((current) => ({ ...current, [field]: event.target.value })); setBranchErrors((current) => ({ ...current, [field]: "" })); }} />{branchErrors[field] && <span id={errorId} role="alert" className="block text-xs font-normal text-red-600">{branchErrors[field]}</span>}</label>;
            })}
            <label htmlFor="branch-initial-gates" className="space-y-1 text-sm font-medium sm:col-span-2">Initial gates (optional, one per line)<Textarea className={formTextareaClass} id="branch-initial-gates" rows={3} maxLength={6500} aria-invalid={Boolean(branchErrors.gates)} aria-describedby={branchErrors.gates ? "branch-gates-error" : "branch-gates-hint"} value={initialGates} onChange={(event) => { setInitialGates(event.target.value); setBranchErrors((current) => ({ ...current, gates: "" })); }} placeholder={"Main Entrance\nLoading Bay"} /><span id="branch-gates-hint" className="block text-xs font-normal text-muted-foreground">Up to 50 unique gate names, 120 characters each.</span>{branchErrors.gates && <span id="branch-gates-error" role="alert" className="block text-xs font-normal text-red-600">{branchErrors.gates}</span>}</label>
            <DialogFooter className="sm:col-span-2 pt-2">
              <Button type="button" variant="outline" onClick={closeCreateBranch} disabled={createState.isLoading}>Cancel</Button>
              <Button type="submit" disabled={createState.isLoading} className="bg-maroon text-white hover:bg-maroon-dark">
                {createState.isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
                {createState.isLoading ? "Creating…" : "Create branch"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {branches.length === 0 ? <p className="rounded-xl border bg-white p-5 text-sm text-muted-foreground">No branches are configured yet.</p> : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border bg-white">
            <Table>
                  <TableHeader><TableRow className="bg-muted/40"><TableHead>Branch</TableHead><TableHead>Address</TableHead><TableHead>Gates</TableHead><TableHead>Branch members</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
              <TableBody>{branches.map((branch) => {
                const canManageBranch = isOrganizationAdmin || branch.members.some((member) => member.user_id === user?.id && member.access_role === "branch_admin");
                const isExpanded = expandedBranchId === branch.id;
                const address = [branch.address, [branch.city, branch.state, branch.pincode, branch.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
                return <TableRow key={branch.id} className={!branch.is_active ? "opacity-70" : ""}>
                  <TableCell className="font-semibold">{branch.name}</TableCell>
                  <TableCell className="max-w-xs whitespace-normal text-sm text-muted-foreground">{address || "—"}</TableCell>
                  <TableCell>{branch.gates.filter((gate) => gate.is_active).length}</TableCell>
                  <TableCell>
                    <div className="flex flex-col text-xs" title={`${branch.members.filter((m) => m.access_role === "branch_admin" || m.account_role === "user").length} operational staff, ${branch.members.filter((m) => m.account_role === "employee" && m.access_role !== "branch_admin").length} employee hosts`}>
                      <span className="font-semibold text-slate-900">{branch.members.length}</span>
                      <span className="text-muted-foreground">
                        {branch.members.filter((m) => m.access_role === "branch_admin" || m.account_role === "user").length} staff
                      </span>
                    </div>
                  </TableCell>
                  <TableCell><span className={`rounded-full px-2 py-1 text-xs ${branch.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{branch.is_active ? "Active" : "Archived"}</span></TableCell>
                  <TableCell><div className="flex flex-wrap justify-end gap-1">
                    <Button type="button" size="sm" variant={isExpanded ? "secondary" : "outline"} onClick={() => setExpandedBranchId(isExpanded ? null : branch.id)}>{isExpanded ? "Hide details" : "Manage"}</Button>
                    {canManageBranch && branch.is_active && <Button type="button" size="sm" variant="ghost" onClick={() => { setBranchToRename(branch); setBranchDraft({ name: branch.name, address: branch.address ?? "", city: branch.city ?? "", state: branch.state ?? "", country: branch.country ?? "", pincode: branch.pincode ?? "" }); setRenameError(""); }}><Pencil className="mr-1 size-3.5" />Edit details</Button>}
                    {isOrganizationAdmin && <Button type="button" size="sm" variant="ghost" onClick={() => void updateBranch({ branchId: branch.id, body: { is_active: !branch.is_active } }).unwrap().then(() => toast.success(branch.is_active ? "Branch archived." : "Branch restored.")).catch((error) => toast.error(errorText(error, "Could not update the branch.")))}>{branch.is_active ? <><Archive className="mr-1 size-4" />Archive</> : <><RotateCcw className="mr-1 size-4" />Restore</>}</Button>}
                  </div></TableCell>
                </TableRow>;
              })}</TableBody>
            </Table>
          </div>
          {branches.filter((branch) => branch.id === expandedBranchId).map((branch) => {
            const canManage = isOrganizationAdmin || branch.members.some((member) => member.user_id === user?.id && member.access_role === "branch_admin");
            const branchUserAccounts = branch.members.filter((member) => member.account_role === "user");
            const branchManagers = branch.members.filter((member) => member.access_role === "branch_admin");
            const operationalStaff = branch.members.filter(
              (member) => member.access_role === "branch_admin" || member.account_role === "user" || member.gate_ids.length > 0
            );
            const employeeCount = branch.members.filter(
              (member) => member.account_role === "employee" && member.access_role !== "branch_admin"
            ).length;
            return (
              <section key={branch.id} className={`space-y-4 rounded-xl border bg-white p-4 sm:p-5 ${!branch.is_active ? "opacity-70" : ""}`}>

                <div className="space-y-2">
                  <h4 className="flex items-center gap-2 text-sm font-semibold"><DoorOpen className="size-4 text-maroon" />Check-in gates</h4>
                  <div className="overflow-hidden rounded-lg border">
                    <Table>
                      <TableHeader><TableRow className="bg-muted/40"><TableHead>Gate</TableHead><TableHead>Usual gate users</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Assign user</TableHead></TableRow></TableHeader>
                      <TableBody>{branch.gates.length ? branch.gates.map((gate) => {
                        const gateMembers = branch.members.filter((member) => member.gate_ids.includes(gate.id));
                        return <TableRow key={gate.id}>
                        <TableCell className="font-medium"><div className="flex items-center gap-2">{gate.name}{canManage && <Button type="button" size="sm" variant="ghost" aria-label={`Edit ${gate.name}`} onClick={() => setGateToEdit({ branch, gateId: gate.id, name: gate.name })}><Pencil className="size-3.5" /><span className="sr-only">Edit gate</span></Button>}</div></TableCell>
                        <TableCell className="text-sm">{gateMembers.length ? <div className="flex flex-wrap gap-1">{gateMembers.map((member) => <span key={member.user_id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1">{member.first_name} {member.last_name}{canManage && <button type="button" className="ml-1 text-slate-500 hover:text-red-700" aria-label={`Remove ${member.first_name} ${member.last_name} from ${gate.name}`} onClick={() => void removeUsualGate(branch, member, gate.id)}>×</button>}</span>)}</div> : <span className="text-muted-foreground">No one assigned</span>}</TableCell>
                        <TableCell><span className={`rounded-full px-2 py-1 text-xs ${gate.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{gate.is_active ? "Active" : "Archived"}</span></TableCell>
                        <TableCell><div className="flex items-center justify-end gap-2">{canManage && gate.is_active && branch.is_active && <SearchableSelect value="" options={branchUserAccounts.map((member) => ({ value: member.user_id, label: `${member.first_name} ${member.last_name}`, description: member.email }))} onValueChange={(userId) => void assignUsualGate(branch, gate.id, userId)} placeholder="Choose branch user" searchPlaceholder="Search branch users" emptyMessage="No matching users." ariaLabel={`Assign a usual gate user to ${gate.name}`} minContentWidth={320} triggerClassName="h-9 max-w-56 min-w-40 px-2" />}{canManage && <Button type="button" size="sm" variant="ghost" disabled={!branch.is_active} onClick={() => void updateGate({ branchId: branch.id, gateId: gate.id, body: { is_active: !gate.is_active } }).unwrap().then(() => toast.success(gate.is_active ? "Gate archived." : "Gate restored.")).catch((error) => toast.error(errorText(error, "Could not update gate.")))}>{gate.is_active ? "Archive" : "Restore"}</Button>}{canManage && <Button type="button" size="sm" variant="ghost" className="text-red-700 hover:bg-red-50 hover:text-red-800" aria-label={`Delete ${gate.name}`} onClick={() => setGateToDelete({ branch, gate })}><Trash2 className="size-4" /><span className="sr-only">Delete gate</span></Button>}</div></TableCell>
                      </TableRow>;
                      }) : <TableRow><TableCell colSpan={4} className="py-5 text-center text-sm text-muted-foreground">No gates added.</TableCell></TableRow>}</TableBody>
                    </Table>
                  </div>
                  {canManage && branch.is_active && <form noValidate className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start" onSubmit={(event) => void addBranchGate(event, branch)}>
                    <label htmlFor={`new-gate-${branch.id}`} className="space-y-1 text-sm font-medium">Gate name <span className="text-red-600">*</span><Input className={formControlClass} id={`new-gate-${branch.id}`} maxLength={120} aria-invalid={Boolean(gateErrors[branch.id])} aria-describedby={gateErrors[branch.id] ? `new-gate-${branch.id}-error` : `new-gate-${branch.id}-hint`} value={gateNames[branch.id] ?? ""} onChange={(event) => { setGateNames((current) => ({ ...current, [branch.id]: event.target.value })); setGateErrors((current) => ({ ...current, [branch.id]: "" })); }} placeholder="Main Entrance" />{gateErrors[branch.id] ? <span id={`new-gate-${branch.id}-error`} role="alert" className="block text-xs font-normal text-red-600">{gateErrors[branch.id]}</span> : <span id={`new-gate-${branch.id}-hint`} className="block text-xs font-normal text-muted-foreground">Required, maximum 120 characters.</span>}</label>
                    <Button type="submit" className="h-9 bg-maroon text-white hover:bg-maroon-dark sm:mt-[22px]"><Plus className="mr-1 size-4" />Add gate</Button>
                  </form>}
                </div>

                <div className="space-y-3 border-t pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="flex items-center gap-2 text-sm font-semibold"><Shield className="size-4 text-maroon" />Branch operational staff & gate operators</h4>
                      <p className="mt-0.5 text-xs text-muted-foreground">Managers and login-enabled staff assigned to operate check-in gates and desk apps at this branch.</p>
                    </div>
                  </div>

                  {/* Operational Summary Banner with Link to Team Directory */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-slate-50/80 px-3.5 py-2.5 text-xs text-muted-foreground sm:text-sm">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                        <Shield className="size-3.5 text-maroon" />
                        {branchManagers.length} {branchManagers.length === 1 ? "Manager" : "Managers"}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                        <DoorOpen className="size-3.5 text-slate-600" />
                        {branchUserAccounts.length} {branchUserAccounts.length === 1 ? "Gate operator" : "Gate operators"}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                        <Users className="size-3.5 text-slate-600" />
                        {employeeCount} {employeeCount === 1 ? "Employee host" : "Employee hosts"}
                      </span>
                    </div>
                    {employeeCount > 0 && (
                      <Link
                        to={user?.role === "admin" ? "/org/team" : "/user/team"}
                        className="inline-flex items-center gap-1 font-medium text-maroon hover:underline"
                      >
                        View all {employeeCount} employees in Team directory
                        <ArrowUpRight className="size-3.5" />
                      </Link>
                    )}
                  </div>

                  <div className="overflow-hidden rounded-lg border">
                    <Table>
                      <TableHeader><TableRow className="bg-muted/40"><TableHead>Person</TableHead><TableHead>Account</TableHead><TableHead>Branch access</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                      <TableBody>{operationalStaff.length ? operationalStaff.map((member) => {
                        const gateNamesForMember = branch.gates.filter((gate) => member.gate_ids.includes(gate.id)).map((gate) => gate.name);
                        const isManager = member.access_role === "branch_admin";
                        return <TableRow key={member.user_id}>
                          <TableCell className="font-medium">{member.first_name} {member.last_name}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{member.email}</TableCell>
                          <TableCell className="text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                              {isManager ? (
                                <span className="inline-flex items-center rounded-md bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700 ring-1 ring-inset ring-purple-600/20">
                                  Branch manager
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20">
                                  Gate operator
                                </span>
                              )}
                              <span className="text-xs text-muted-foreground">
                                {gateNamesForMember.length ? (
                                  <>Usual gate: <span className="font-medium text-slate-700">{gateNamesForMember.join(", ")}</span></>
                                ) : (
                                  "No specific gate (Desk / Mobile)"
                                )}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell><div className="flex justify-end gap-1">{canManage && <Button type="button" size="sm" variant="ghost" className="text-muted-foreground hover:text-red-700" onClick={() => void removeMember({ branchId: branch.id, userId: member.user_id }).unwrap().then(() => toast.success("Person removed from this branch.")).catch((error) => toast.error(errorText(error, "Could not remove this person.")))}>Remove from branch</Button>}</div></TableCell>
                        </TableRow>;
                      }) : <TableRow><TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">No gate operators or branch managers are assigned yet.<span className="block mt-1 text-xs text-muted-foreground/80">Assign users to gates above or use "Create branch manager" to add a branch administrator.</span></TableCell></TableRow>}</TableBody>
                    </Table>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
      {!activeBranches.length && branches.some((branch) => !branch.is_active) && <p className="text-xs text-amber-800">All branches are archived. Restore one before taking check-ins.</p>}

      <Dialog open={Boolean(branchToRename)} onOpenChange={(open) => { if (!open && !updateBranchState.isLoading) setBranchToRename(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit branch details</DialogTitle>
            <DialogDescription>Update the branch name and location details.</DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={(event) => void saveBranchName(event)} className="grid gap-3 sm:grid-cols-2">
            <label htmlFor="rename-branch-name" className="space-y-1 text-sm font-medium sm:col-span-2">Branch name <span className="text-red-600">*</span><Input className={formControlClass} id="rename-branch-name" autoFocus maxLength={160} aria-invalid={Boolean(renameError)} value={branchDraft.name} onChange={(event) => { setBranchDraft((draft) => ({ ...draft, name: event.target.value })); setRenameError(""); }} />{renameError && <span role="alert" className="block text-xs font-normal text-red-600">{renameError}</span>}</label>
            <label className="space-y-1 text-sm font-medium sm:col-span-2">Street address<Input className={formControlClass} maxLength={2000} value={branchDraft.address} onChange={(event) => setBranchDraft((draft) => ({ ...draft, address: event.target.value }))} /></label>
            {([['city','City'],['state','State'],['country','Country'],['pincode','Postal code']] as const).map(([key, label]) => <label key={key} className="space-y-1 text-sm font-medium">{label}<Input className={formControlClass} maxLength={key === 'pincode' ? 20 : 100} value={branchDraft[key]} onChange={(event) => setBranchDraft((draft) => ({ ...draft, [key]: event.target.value }))} /></label>)}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBranchToRename(null)} disabled={updateBranchState.isLoading}>Cancel</Button>
              <Button type="submit" className="bg-maroon text-white hover:bg-maroon-dark" disabled={updateBranchState.isLoading}>{updateBranchState.isLoading ? "Saving…" : "Save branch"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(gateToEdit)} onOpenChange={(open) => { if (!open) setGateToEdit(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit gate</DialogTitle><DialogDescription>Change the gate name shown for {gateToEdit?.branch.name}.</DialogDescription></DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (!gateToEdit) return; const name = gateToEdit.name.trim(); if (!name || name.length > 120) { toast.error("Gate name must be 1–120 characters."); return; } void updateGate({ branchId: gateToEdit.branch.id, gateId: gateToEdit.gateId, body: { name } }).unwrap().then(() => { setGateToEdit(null); toast.success("Gate updated."); }).catch((error) => toast.error(errorText(error, "Could not update gate."))); }}>
            <label className="block space-y-1 text-sm font-medium">Gate name<Input className={formControlClass} maxLength={120} value={gateToEdit?.name ?? ""} onChange={(event) => setGateToEdit((current) => current ? { ...current, name: event.target.value } : current)} /></label>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setGateToEdit(null)}>Cancel</Button><Button type="submit" className="bg-maroon text-white hover:bg-maroon-dark">Save gate</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(gateToDelete)} onOpenChange={(open) => { if (!open && !deleteGateState.isLoading) setGateToDelete(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete gate?</DialogTitle>
            <DialogDescription>
              Delete {gateToDelete?.gate.name} from {gateToDelete?.branch.name}? Its usual gate assignments will be removed. If appointments use this gate, deletion will be blocked so appointment history stays intact; archive it instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setGateToDelete(null)} disabled={deleteGateState.isLoading}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={() => void confirmDeleteGate()} disabled={deleteGateState.isLoading}>
              {deleteGateState.isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
              Delete gate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
