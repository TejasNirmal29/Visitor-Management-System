import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Check, ChevronsUpDown, MapPin, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";
import {
  selectSelectedBranchId,
  selectSelectedBranchName,
  setActiveBranch,
  resetActiveBranch,
} from "@/lib/features/branch/activeBranchSlice";
import { selectUser } from "@/lib/features/auth/authSlice";

export default function BranchSelectorDropdown() {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const selectedBranchId = useSelector(selectSelectedBranchId);
  const selectedBranchName = useSelector(selectSelectedBranchName);

  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const isOrgAdmin = user?.role === "admin";

  const { data: branchesRes } = useGetOrganizationBranchesQuery(undefined, {
    skip: !isOrgAdmin || !user?.organization_id,
  });

  const activeBranches = useMemo(
    () => (branchesRes?.data?.branches ?? []).filter((b) => b.is_active),
    [branchesRes]
  );

  // Sync or reset if stored branch ID is no longer active/available
  useEffect(() => {
    if (!isOrgAdmin || !branchesRes?.data?.branches || !selectedBranchId) return;
    const match = activeBranches.find((b) => b.id === selectedBranchId);
    if (!match) {
      dispatch(resetActiveBranch());
    } else if (match.name !== selectedBranchName) {
      dispatch(setActiveBranch({ id: match.id, name: match.name }));
    }
  }, [isOrgAdmin, branchesRes, activeBranches, selectedBranchId, selectedBranchName, dispatch]);

  const filteredBranches = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return activeBranches;
    return activeBranches.filter(
      (b) =>
        b.name.toLowerCase().includes(query) ||
        (b.city && b.city.toLowerCase().includes(query))
    );
  }, [activeBranches, searchTerm]);

  if (!isOrgAdmin) {
    if (user?.branch_name) {
      return (
        <div
          className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white/90"
          title={`Assigned branch: ${user.branch_name}`}
        >
          <MapPin className="size-3.5 text-amber-300 shrink-0" />
          <span className="max-w-36 truncate">{user.branch_name}</span>
        </div>
      );
    }
    return null;
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setSearchTerm("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          role="combobox"
          aria-expanded={open}
          aria-label="Filter by branch location"
          className="h-8.5 min-w-0 gap-1 sm:gap-2 rounded-md border border-white/20 bg-white/10 px-2 sm:px-3 text-xs font-medium text-white shadow-none hover:bg-white/20 hover:text-white"
        >
          <span className="max-w-24 sm:max-w-44 truncate">
            {selectedBranchId ? selectedBranchName : "All Locations"}
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-75" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-64 p-0 overflow-hidden">
        <div className="flex items-center border-b px-3 py-2">
          <Search className="mr-2 size-4 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search location..."
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            autoFocus
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="ml-1 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="max-h-64 overflow-y-auto p-1">
          {(!searchTerm.trim() || "all locations".includes(searchTerm.trim().toLowerCase())) && (
            <button
              type="button"
              onClick={() => {
                dispatch(setActiveBranch({ id: null, name: "All Locations" }));
                setOpen(false);
              }}
              className={`flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted ${
                !selectedBranchId ? "bg-muted/70 font-medium text-foreground" : "text-foreground"
              }`}
            >
              <Check
                className={`size-4 shrink-0 ${
                  !selectedBranchId ? "opacity-100 text-maroon" : "opacity-0"
                }`}
              />
              <span className="truncate">All Locations</span>
            </button>
          )}

          {filteredBranches.map((branch) => {
            const isSelected = selectedBranchId === branch.id;
            return (
              <button
                type="button"
                key={branch.id}
                onClick={() => {
                  dispatch(setActiveBranch({ id: branch.id, name: branch.name }));
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted ${
                  isSelected ? "bg-muted/70 font-medium text-foreground" : "text-foreground"
                }`}
              >
                <Check
                  className={`size-4 shrink-0 ${
                    isSelected ? "opacity-100 text-maroon" : "opacity-0"
                  }`}
                />
                <span className="truncate">{branch.name}</span>
              </button>
            );
          })}

          {filteredBranches.length === 0 &&
            searchTerm.trim() &&
            !"all locations".includes(searchTerm.trim().toLowerCase()) && (
              <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                No branches found
              </div>
            )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
