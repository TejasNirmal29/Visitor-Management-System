import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Building2, Loader2, Plus, Shield, DoorOpen, UserPlus, Archive, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { selectUser } from "@/lib/features/auth/authSlice";
import { notify as toast } from "@/lib/utils/toasts";
import {
  useAddBranchGateMutation,
  useAssignExistingBranchManagerMutation,
  useCreateBranchManagerMutation,
  useAssignBranchMemberMutation,
  useCreateOrganizationBranchMutation,
  useGetOrganizationBranchesQuery,
  useRemoveBranchMemberMutation,
  useUpdateBranchGateMutation,
  useUpdateOrganizationBranchMutation,
  type BranchMember,
  type OrganizationBranch,
} from "@/lib/features/branch/branchApi";

const errorText = (error: unknown, fallback: string) =>
  (error as { data?: { message?: string } })?.data?.message || fallback;

export default function BranchManagement() {
  const user = useSelector(selectUser);
  const { data, isLoading, isError } = useGetOrganizationBranchesQuery();
  const branches = data?.data?.branches ?? [];
  const [createBranch, createState] = useCreateOrganizationBranchMutation();
  const [updateBranch] = useUpdateOrganizationBranchMutation();
  const [addGate] = useAddBranchGateMutation();
  const [updateGate] = useUpdateBranchGateMutation();
  const [assignMember] = useAssignBranchMemberMutation();
  const [assignExistingManager] = useAssignExistingBranchManagerMutation();
  const [removeMember] = useRemoveBranchMemberMutation();
  const [createManager, createManagerState] = useCreateBranchManagerMutation();
  const [showCreate, setShowCreate] = useState(false);
  const [expandedBranchId, setExpandedBranchId] = useState<string | null>(null);
  const [managerOpenFor, setManagerOpenFor] = useState<string | null>(null);
  const [managerSelections, setManagerSelections] = useState<Record<string, string>>({});
  const [managerDraft, setManagerDraft] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [createdManager, setCreatedManager] = useState<{ name: string; email: string; password: string; branch: string } | null>(null);
  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchLocation, setBranchLocation] = useState({ city: "", state: "", country: "", pincode: "" });
  const [initialGates, setInitialGates] = useState("");
  const [gateNames, setGateNames] = useState<Record<string, string>>({});
  const isOrganizationAdmin = user?.role === "admin";

  const activeBranches = useMemo(() => branches.filter((branch) => branch.is_active), [branches]);

  const onCreateBranch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const created = await createBranch({
        name: branchName.trim(),
        address: branchAddress.trim() || undefined,
        ...branchLocation,
        gates: initialGates.split(/\r?\n/).map((name) => name.trim()).filter(Boolean),
      }).unwrap();
      setBranchName("");
      setBranchAddress("");
      setBranchLocation({ city: "", state: "", country: "", pincode: "" });
      setInitialGates("");
      setShowCreate(false);
      setExpandedBranchId(created.data.id);
      toast.success("Branch created.");
    } catch (error) {
      toast.error(errorText(error, "Could not create the branch."));
    }
  };

  const addBranchGate = async (branch: OrganizationBranch) => {
    const name = gateNames[branch.id]?.trim();
    if (!name) return;
    try {
      await addGate({ branchId: branch.id, name }).unwrap();
      setGateNames((current) => ({ ...current, [branch.id]: "" }));
      toast.success("Gate added.");
    } catch (error) {
      toast.error(errorText(error, "Could not add the gate."));
    }
  };

  const assignSelectedBranchManager = async (branch: OrganizationBranch) => {
    const userId = managerSelections[branch.id];
    if (!userId) {
      toast.error("Choose a user account already assigned to this branch.");
      return;
    }
    try {
      await assignExistingManager({ branchId: branch.id, user_id: userId }).unwrap();
      setManagerSelections((current) => ({ ...current, [branch.id]: "" }));
      toast.success("Branch manager assigned.");
    } catch (error) {
      toast.error(errorText(error, "Could not assign this branch manager."));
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

  const saveManager = async (branch: OrganizationBranch) => {
    try {
      const response = await createManager({ branchId: branch.id, ...managerDraft }).unwrap();
      setCreatedManager({
        name: `${response.data.user_.first_name} ${response.data.user_.last_name}`,
        email: response.data.user_.email,
        password: response.data.temporary_password,
        branch: branch.name,
      });
      setManagerDraft({ first_name: "", last_name: "", email: "", phone: "" });
      setManagerOpenFor(null);
      toast.success("Branch manager account created. Copy the temporary password now.");
    } catch (error) {
      toast.error(errorText(error, "Could not create the branch manager account."));
    }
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
        {isOrganizationAdmin && <Button type="button" className="bg-maroon text-white hover:bg-maroon-dark" onClick={() => setShowCreate((visible) => !visible)}><Plus className="mr-2 size-4" />Add branch</Button>}
      </header>

      {showCreate && (
        <form onSubmit={(event) => void onCreateBranch(event)} className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">Branch name<Input required minLength={2} maxLength={160} value={branchName} onChange={(event) => setBranchName(event.target.value)} placeholder="North Office" /></label>
          <label className="space-y-1 text-sm font-medium">Street address (optional)<Input value={branchAddress} onChange={(event) => setBranchAddress(event.target.value)} placeholder="Street and building" /></label>
          {(["city", "state", "country", "pincode"] as const).map((field) => <label key={field} className="space-y-1 text-sm font-medium">{field === "pincode" ? "Postal code" : field[0].toUpperCase() + field.slice(1)} (optional)<Input value={branchLocation[field]} onChange={(event) => setBranchLocation((current) => ({ ...current, [field]: event.target.value }))} /></label>)}
          <label className="space-y-1 text-sm font-medium sm:col-span-2">Initial gates (optional, one per line)<textarea rows={2} value={initialGates} onChange={(event) => setInitialGates(event.target.value)} placeholder={"Main Entrance\nLoading Bay"} className="w-full rounded-md border bg-transparent px-3 py-2 font-normal" /></label>
          <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button><Button type="submit" disabled={createState.isLoading} className="bg-maroon text-white hover:bg-maroon-dark">{createState.isLoading ? "Creating…" : "Create branch"}</Button></div>
        </form>
      )}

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
                  <TableCell>{branch.members.length}</TableCell>
                  <TableCell><span className={`rounded-full px-2 py-1 text-xs ${branch.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{branch.is_active ? "Active" : "Archived"}</span></TableCell>
                  <TableCell><div className="flex flex-wrap justify-end gap-1">
                    <Button type="button" size="sm" variant={isExpanded ? "secondary" : "outline"} onClick={() => setExpandedBranchId(isExpanded ? null : branch.id)}>{isExpanded ? "Hide details" : "Manage"}</Button>
                    {canManageBranch && branch.is_active && <Button type="button" size="sm" variant="ghost" onClick={() => {
                      const name = window.prompt("Branch name", branch.name);
                      if (name?.trim() && name.trim() !== branch.name) void updateBranch({ branchId: branch.id, body: { name: name.trim() } }).unwrap().then(() => toast.success("Branch renamed.")).catch((error) => toast.error(errorText(error, "Could not rename branch.")));
                    }}>Rename</Button>}
                    {isOrganizationAdmin && <Button type="button" size="sm" variant="ghost" onClick={() => void updateBranch({ branchId: branch.id, body: { is_active: !branch.is_active } }).unwrap().then(() => toast.success(branch.is_active ? "Branch archived." : "Branch restored.")).catch((error) => toast.error(errorText(error, "Could not update the branch.")))}>{branch.is_active ? <><Archive className="mr-1 size-4" />Archive</> : <><RotateCcw className="mr-1 size-4" />Restore</>}</Button>}
                  </div></TableCell>
                </TableRow>;
              })}</TableBody>
            </Table>
          </div>
          {branches.filter((branch) => branch.id === expandedBranchId).map((branch) => {
            const canManage = isOrganizationAdmin || branch.members.some((member) => member.user_id === user?.id && member.access_role === "branch_admin");
            const peopleAtBranch = branch.members.filter((member) =>
              member.access_role === "branch_admin" || member.gate_ids.length > 0,
            );
            const branchUserAccounts = branch.members.filter((member) => member.account_role === "user");
            const branchManagers = branch.members.filter((member) => member.access_role === "branch_admin");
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
                        <TableCell className="font-medium">{gate.name}</TableCell>
                        <TableCell className="text-sm">{gateMembers.length ? <div className="flex flex-wrap gap-1">{gateMembers.map((member) => <span key={member.user_id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1">{member.first_name} {member.last_name}<button type="button" className="ml-1 text-slate-500 hover:text-red-700" aria-label={`Remove ${member.first_name} ${member.last_name} from ${gate.name}`} onClick={() => void removeUsualGate(branch, member, gate.id)}>×</button></span>)}</div> : <span className="text-muted-foreground">No one assigned</span>}</TableCell>
                        <TableCell><span className={`rounded-full px-2 py-1 text-xs ${gate.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{gate.is_active ? "Active" : "Archived"}</span></TableCell>
                        <TableCell><div className="flex items-center justify-end gap-2">{canManage && gate.is_active && branch.is_active && <select aria-label={`Assign a usual gate user to ${gate.name}`} className="h-9 max-w-56 rounded-md border bg-white px-2 text-sm" value="" onChange={(event) => void assignUsualGate(branch, gate.id, event.target.value)}><option value="">Choose branch user</option>{branchUserAccounts.map((member) => <option key={member.user_id} value={member.user_id}>{member.first_name} {member.last_name} · {member.email}</option>)}</select>}{canManage && <Button type="button" size="sm" variant="ghost" disabled={!branch.is_active} onClick={() => void updateGate({ branchId: branch.id, gateId: gate.id, body: { is_active: !gate.is_active } }).unwrap().then(() => toast.success(gate.is_active ? "Gate archived." : "Gate restored.")).catch((error) => toast.error(errorText(error, "Could not update gate.")))}>{gate.is_active ? "Archive" : "Restore"}</Button>}</div></TableCell>
                      </TableRow>;
                      }) : <TableRow><TableCell colSpan={4} className="py-5 text-center text-sm text-muted-foreground">No gates added.</TableCell></TableRow>}</TableBody>
                    </Table>
                  </div>
                  {canManage && branch.is_active && <div className="flex gap-2"><Input value={gateNames[branch.id] ?? ""} onChange={(event) => setGateNames((current) => ({ ...current, [branch.id]: event.target.value }))} placeholder="New gate name" maxLength={120} /><Button type="button" variant="outline" onClick={() => void addBranchGate(branch)} disabled={!gateNames[branch.id]?.trim()}><Plus className="mr-1 size-4" />Add gate</Button></div>}
                </div>

                <div className="space-y-2 border-t pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="flex items-center gap-2 text-sm font-semibold"><Shield className="size-4 text-maroon" />Branch managers and gate users</h4>
                      <p className="mt-0.5 text-xs text-muted-foreground">Add people to a branch from Teams. This list shows branch managers and users assigned a usual gate.</p>
                    </div>
                    {isOrganizationAdmin && branch.is_active && <Button type="button" size="sm" className="bg-maroon text-white hover:bg-maroon-dark" onClick={() => setManagerOpenFor((current) => current === branch.id ? null : branch.id)}><UserPlus className="mr-1 size-4" />Create manager account</Button>}
                  </div>
                  {createdManager?.branch === branch.name && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
                    <p className="font-semibold">{createdManager.name} can now sign in as this branch’s manager.</p>
                    <p className="mt-1">Email: <span className="font-medium">{createdManager.email}</span></p>
                    <p className="mt-1">Temporary password: <code className="break-all rounded bg-white px-1.5 py-1">{createdManager.password}</code></p>
                    <div className="mt-2 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(createdManager.password).then(() => toast.success("Password copied."))}>Copy password</Button><Button type="button" size="sm" variant="ghost" onClick={() => setCreatedManager(null)}>Dismiss</Button></div>
                    <p className="mt-2 text-xs">The temporary password was also emailed to the new manager. They should change it after signing in.</p>
                  </div>}
                  {isOrganizationAdmin && branch.is_active && managerOpenFor === branch.id && <form className="grid gap-2 rounded-lg border bg-slate-50 p-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void saveManager(branch); }}>
                    <label className="space-y-1 text-sm">First name<Input required maxLength={80} value={managerDraft.first_name} onChange={(event) => setManagerDraft((current) => ({ ...current, first_name: event.target.value }))} /></label>
                    <label className="space-y-1 text-sm">Last name<Input required maxLength={80} value={managerDraft.last_name} onChange={(event) => setManagerDraft((current) => ({ ...current, last_name: event.target.value }))} /></label>
                    <label className="space-y-1 text-sm">Email<Input required type="email" value={managerDraft.email} onChange={(event) => setManagerDraft((current) => ({ ...current, email: event.target.value }))} /></label>
                    <label className="space-y-1 text-sm">Phone<Input required value={managerDraft.phone} onChange={(event) => setManagerDraft((current) => ({ ...current, phone: event.target.value }))} /></label>
                    <p className="text-xs text-muted-foreground sm:col-span-2">This creates a separate login limited to this branch. It uses one plan admin account, and the temporary password is shown once and emailed.</p>
                    <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="ghost" size="sm" onClick={() => setManagerOpenFor(null)}>Cancel</Button><Button type="submit" size="sm" disabled={createManagerState.isLoading} className="bg-maroon text-white hover:bg-maroon-dark">{createManagerState.isLoading ? "Creating…" : "Create account"}</Button></div>
                  </form>}
                  {isOrganizationAdmin && branch.is_active && <div className="grid gap-2 rounded-lg border bg-slate-50/70 p-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">Branch manager</p>
                      <p className="text-xs text-muted-foreground">{branchManagers.length ? `Current: ${branchManagers.map((member) => `${member.first_name} ${member.last_name}`).join(", ")}` : "No manager assigned. Choose a user already added to this branch."}</p>
                      <select aria-label="Choose existing branch manager" className="h-10 w-full rounded-md border bg-white px-3 text-sm" value={managerSelections[branch.id] ?? ""} onChange={(event) => setManagerSelections((current) => ({ ...current, [branch.id]: event.target.value }))}>
                        <option value="">Choose an existing branch user</option>
                        {branchUserAccounts.map((member) => <option key={member.user_id} value={member.user_id}>{member.first_name} {member.last_name} · {member.email}</option>)}
                      </select>
                    </div>
                    <Button type="button" size="sm" disabled={!managerSelections[branch.id]} onClick={() => void assignSelectedBranchManager(branch)}>Assign manager</Button>
                  </div>}
                  <div className="overflow-hidden rounded-lg border">
                    <Table>
                      <TableHeader><TableRow className="bg-muted/40"><TableHead>Person</TableHead><TableHead>Account</TableHead><TableHead>Branch access</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                      <TableBody>{peopleAtBranch.length ? peopleAtBranch.map((member) => {
                    const gateNamesForMember = branch.gates.filter((gate) => member.gate_ids.includes(gate.id)).map((gate) => gate.name);
                    const accessSummary = member.access_role === "branch_admin"
                      ? "Branch manager"
                      : gateNamesForMember.length
                        ? `Team member · Usual gate: ${gateNamesForMember.join(", ")}`
                        : "Team member";
                    return <TableRow key={member.user_id}>
                      <TableCell className="font-medium">{member.first_name} {member.last_name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{member.email}</TableCell>
                      <TableCell className="text-sm">{accessSummary}</TableCell>
                      <TableCell><div className="flex justify-end gap-1">{canManage && <Button type="button" size="sm" variant="ghost" onClick={() => void removeMember({ branchId: branch.id, userId: member.user_id }).unwrap().then(() => toast.success("Person removed from this branch.")).catch((error) => toast.error(errorText(error, "Could not remove this person.")))}>Remove from branch</Button>}</div></TableCell>
                    </TableRow>;
                  }) : <TableRow><TableCell colSpan={4} className="py-5 text-center text-sm text-muted-foreground">No branch manager or usual gate assignments yet.</TableCell></TableRow>}</TableBody>
                    </Table>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
      {!activeBranches.length && branches.some((branch) => !branch.is_active) && <p className="text-xs text-amber-800">All branches are archived. Restore one before taking check-ins.</p>}
    </section>
  );
}
