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

  return (
    <div>
      <SearchableSelect
        value={selectedOther ? "other" : selectedEmployee ? String(selectedEmployee.employee_id) : ""}
        options={options}
        onValueChange={(value) => {
          if (value === "other") {
            setSelectedEmployee(null);
            onSelectOther?.(true);
            setValue("employee_id" as Path<T>, "other" as PathValue<T, Path<T>>, {
              shouldValidate: true,
            });
            setValue("other_person_name" as Path<T>, "" as PathValue<T, Path<T>>);
            setValue("other_person_phone" as Path<T>, "" as PathValue<T, Path<T>>);
            setValue("other_person_email" as Path<T>, "" as PathValue<T, Path<T>>);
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
        emptyMessage={debounced?.trim() ? "No matching people found." : "Type at least 2 characters to search people."}
        ariaLabel="Search and select a host"
        invalid={Boolean(errorMsg)}
        isLoading={searchPending}
        loadingMessage="Searching people…"
      />
      {errorMsg && <p role="alert" className="ml-1 mt-1 text-xs text-destructive">{errorMsg}</p>}
    </div>
  );
}
