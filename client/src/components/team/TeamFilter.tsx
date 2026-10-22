import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

import {
  Search,
  X,
  Plus,
  Upload,
} from "lucide-react";
import { useState } from "react";

import React from "react";
import ImportEmployeesDialog from "./ImportEmployeesDialog";

interface TeamFilterProps {
  searchInput: string;
  setSearchInput: React.Dispatch<
    React.SetStateAction<string>
  >;
  handleClear: () => void;
  onCreate?: () => void;
  onAddDept?: () => void;
  onAddOrgAdmin?: () => void;
  canManageDepartments?: boolean;
  canManageOrganizationSettings?: boolean;
  //  onImport?: (
  //   file: File
  // ) => void;

  // isImporting?: boolean;
}

export default function TeamFilters({
  searchInput,
  setSearchInput,
  handleClear,
  onCreate,
  onAddDept,
  onAddOrgAdmin,
  canManageDepartments = false,
  canManageOrganizationSettings = false,
  // onImport,
  // isImporting
}: TeamFilterProps) {
  // const [
  //   importSummary,
  //   setImportSummary
  // ] = useState<any>(null);

  const [importDialogOpen, setImportDialogOpen] = useState(false);

  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">

        {/* Search */}
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            size={16}
          />

          <Input
            value={searchInput}
            onChange={(e) =>
              setSearchInput(
                e.target.value
              )
            }
            placeholder="Search by employee name or email..."
            className="pl-9 pr-9 bg-transparent border border-input"
          />

          {searchInput && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          {/* Create Button */}
          {canManageDepartments && <Button
            className="bg-maroon hover:bg-maroon-dark"
            onClick={onAddDept}
          >
            Add / Delete Department
          </Button>}

          <Button
            type="button"
            className="bg-maroon hover:bg-maroon-dark cursor-pointer"
            onClick={() => setImportDialogOpen(true)}
          >
            <Upload className="w-4 h-4" />
            Import Employees
          </Button>

          <Button
            className="bg-maroon hover:bg-maroon-dark"
            onClick={onCreate}
          >
            <Plus className="w-4 h-4" />
            Add Employee
          </Button>

          {canManageOrganizationSettings && <Button
            className="bg-maroon hover:bg-maroon-dark"
            onClick={onAddOrgAdmin}
          >
            <Plus className="w-4 h-4" />
            Add Admin
          </Button>}
        </div>

      </div>
      <ImportEmployeesDialog
        open={importDialogOpen}
        onClose={() => setImportDialogOpen(false)}
      />
    </section>
  );
}
