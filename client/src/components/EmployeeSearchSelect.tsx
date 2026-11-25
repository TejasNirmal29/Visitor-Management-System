import {
  type UseFormSetValue,
  type FieldValues,
  type Path,
  type PathValue,
} from "react-hook-form";
import { type SearchEmployee } from "@/lib/features/employee/employeeApi";
import { SearchableSelect } from "@/components/ui/searchable-select";

type Props<T extends FieldValues> = {
  employees: SearchEmployee[];
  isLoading?: boolean;
  setValue: UseFormSetValue<T>;
  employeeSearch: string;
  setEmployeeSearch: React.Dispatch<React.SetStateAction<string>>;
  selectedEmployee: SearchEmployee | null;
  setSelectedEmployee: React.Dispatch<React.SetStateAction<SearchEmployee | null>>;
  selectedOther?: boolean;
  debounced?: string;
  setDebounced: React.Dispatch<React.SetStateAction<string>>;
  placeholder?: string;
  errorMsg?: string | null;
  onSelectOther?: (active: boolean) => void;
  branchName?: string;
  otherBranches?: string[];
};

export default function EmployeeSearchSelect<T extends FieldValues>({
  employees,
  isLoading,
  setValue,
  employeeSearch,
  setEmployeeSearch,
  selectedEmployee,
  setSelectedEmployee,
  selectedOther = false,
  debounced,
  setDebounced,
  placeholder = "Search employee by name or email",
  errorMsg = null,
  onSelectOther,
  branchName,
  otherBranches,
}: Props<T>) {
  const listedEmployees = selectedEmployee && !employees.some(
    (employee) => employee.employee_id === selectedEmployee.employee_id,
  )
    ? [selectedEmployee, ...employees]
    : employees;
  const options = [
    ...listedEmployees.map((employee) => ({
      value: String(employee.employee_id),
      label: `${employee.first_name} ${employee.last_name}`.trim(),
      description: [
        employee.department_name,
        employee.position,
        employee.branch_names && employee.branch_names.length ? employee.branch_names.join(", ") : null,
        employee.email,
        employee.phone,
      ]
        .filter(Boolean)
        .join(" · "),
    })),
    {
      value: "other",
      label: "Other",
      description: "Meet someone who is not listed as a team member",
    },
  ];
  const normalizedSearch = employeeSearch.trim();
  const searchPending = normalizedSearch.length >= 2 &&
    (normalizedSearch !== debounced?.trim() || Boolean(isLoading));

  const handleSelectOther = () => {
    setSelectedEmployee(null);
    onSelectOther?.(true);
    setValue("employee_id" as Path<T>, "other" as PathValue<T, Path<T>>, {
      shouldValidate: true,
    });
    setValue("other_person_name" as Path<T>, "" as PathValue<T, Path<T>>);
    setValue("other_person_phone" as Path<T>, "" as PathValue<T, Path<T>>);
    setValue("other_person_email" as Path<T>, "" as PathValue<T, Path<T>>);
    setEmployeeSearch("");
    setDebounced("");
  };

  const renderEmptyMessage = () => {
    if (!debounced?.trim()) {
      return "Type at least 2 characters to search people.";
    }

    const trimmedBranch = branchName?.trim();
    const hasOtherBranches = Boolean(otherBranches && otherBranches.length > 0);

    return (
      <div className="space-y-2 py-2 text-center">
        <p className="font-semibold text-gray-800 text-xs">
          {trimmedBranch
            ? `No matching people found in ${trimmedBranch}.`
            : "No matching people found."}
        </p>
        <p className="text-[11px] text-muted-foreground leading-relaxed px-1">
          {hasOtherBranches ? (
            <>
              Is this person located at another branch (e.g.{" "}
              <span className="font-medium text-gray-700">
                {otherBranches!.slice(0, 2).join(", ")}
                {otherBranches!.length > 2 ? ", etc." : ""}
              </span>
              )? Try switching the Branch dropdown above, or choose &quot;Other&quot; below.
            </>
          ) : (
            <>Please check the spelling or choose &quot;Other&quot; below to enter host details manually.</>
          )}
        </p>
        <button
          type="button"
          onClick={handleSelectOther}
          className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
        >
          <span>Meet someone else (&quot;Other&quot;)</span>
        </button>
      </div>
    );
  };

  return (
    <div>
      <SearchableSelect
        value={selectedOther ? "other" : selectedEmployee ? String(selectedEmployee.employee_id) : ""}
        options={options}
        onValueChange={(value) => {
          if (value === "other") {
            handleSelectOther();
          } else {
            const employee = listedEmployees.find(
              (item) => String(item.employee_id) === value,
            );
            if (!employee) return;

            setSelectedEmployee(employee);
            onSelectOther?.(false);
            setValue("employee_id" as Path<T>, value as PathValue<T, Path<T>>, {
              shouldValidate: true,
            });
            setValue(
              "department_id" as Path<T>,
              String(employee.department_id ?? "") as PathValue<T, Path<T>>,
              { shouldValidate: true },
            );
          }
          setEmployeeSearch("");
          setDebounced("");
        }}
        onSearchChange={(query) => {
          setEmployeeSearch(query);
          if (query.trim()) {
            setSelectedEmployee(null);
            onSelectOther?.(false);
            setValue("employee_id" as Path<T>, "" as PathValue<T, Path<T>>, {
              shouldValidate: true,
            });
          }
        }}
        placeholder={placeholder}
        searchPlaceholder="Search by name, email, or phone…"
        emptyMessage={renderEmptyMessage()}
        ariaLabel="Search and select a host"
        invalid={Boolean(errorMsg)}
        isLoading={searchPending}
        loadingMessage="Searching people…"
      />
      {errorMsg && <p role="alert" className="ml-1 mt-1 text-xs text-destructive">{errorMsg}</p>}
    </div>
  );
}
