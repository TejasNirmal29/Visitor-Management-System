import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Download, Loader2, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useImportEmployeesMutation, type ImportEmployeeResponse } from "@/lib/features/employee/employeeApi";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";

const EMPLOYEE_IMPORT_COLUMNS = [
  "first_name",
  "last_name",
  "email",
  "phone",
  "role",
  "birth_date",
  "company",
  "department",
  "position",
] as const;

const EMPLOYEE_IMPORT_REQUIRED = [
  "first_name",
  "last_name",
  "email",
] as const;

const importEmployeesSchema = z.object({
  file: z
    .instanceof(File, { message: "Import file is required" })
    .refine(
      (file) =>
        [
          "csv",
          "xlsx",
          "xls",
        ].includes(file.name.split(".").pop()?.toLowerCase() ?? ""),
      "Only .csv, .xlsx, and .xls files are supported",
    ),
});

type ImportEmployeesFormValues = z.infer<typeof importEmployeesSchema>;

type ImportEmployeesDialogProps = {
  open: boolean;
  onClose: () => void;
};

export default function ImportEmployeesDialog({
  open,
  onClose,
}: ImportEmployeesDialogProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [result, setResult] = useState<ImportEmployeeResponse["data"] | null>(null);
  const [importEmployees, { isLoading }] = useImportEmployeesMutation();
  const { data: branchResponse } = useGetOrganizationBranchesQuery();
  const activeBranches = (branchResponse?.data?.branches ?? []).filter((branch) => branch.is_active);
  const [branchId, setBranchId] = useState("");

  const {
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<ImportEmployeesFormValues>({
    resolver: zodResolver(importEmployeesSchema),
  });

  useEffect(() => {
    if (!open) return;
    reset();
    setResult(null);
    setBranchId(activeBranches.length === 1 ? activeBranches[0].id : "");
  }, [open, reset, activeBranches.length, activeBranches[0]?.id]);

  const selectedFile = watch("file");

  const onSubmit = async (data: ImportEmployeesFormValues) => {
    const formData = new FormData();
    formData.append("file", data.file);
    if (branchId) formData.append("branch_id", branchId);

    try {
      const res = await importEmployees(formData).unwrap();
      setResult(res.data);

      if (res.data.failedCount === 0) {
        onClose();
      }
    } catch (error) {
      console.error("Failed to import employees", error);
    }
  };

  const downloadTemplate = () => {
    const rows = [
      {
        first_name: "Rahul",
        last_name: "Sharma",
        email: "rahul.sharma@example.com",
        phone: "9876543210",
        role: "employee",
        birth_date: "1998-05-15",
        company: "Acme Pvt Ltd",
        department: "",
        position: "Executive",
      },
    ];

    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "employee_import_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadFailedCSV = () => {
    if (!result?.failed?.length) return;

    const rows = result.failed.map((item) => ({
      row_number: item.rowNumber ?? "",
      ...(item.row ?? {}),
      reason: item.reason,
    }));

    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "failed_employee_imports.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk import employees</DialogTitle>
          <DialogDescription>
            Download the template, fill the rows, then upload the file. Headers
            must match the backend exactly. Required:{" "}
            {EMPLOYEE_IMPORT_REQUIRED.join(", ")}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {activeBranches.length > 1 && <label className="block space-y-1 text-sm font-medium">Add imported staff to branch <span className="text-red-600">*</span>
            <select className="h-10 w-full rounded-md border bg-white px-3 text-sm font-normal" value={branchId} onChange={(event) => setBranchId(event.target.value)} required={activeBranches.length > 1}>
              {activeBranches.length > 1 && <option value="">Choose a branch</option>}
              {activeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>}
          <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs space-y-2">
            <p>
              <span className="font-medium text-foreground">Columns: </span>
              {EMPLOYEE_IMPORT_COLUMNS.join(", ")}
            </p>
            <p>
              <span className="font-medium text-foreground">role: </span>
              optional; use `user` for a branch gate account or `employee` for a standard team account
            </p>
            <p className="text-muted-foreground">Department is optional. Use an existing department name if supplied; leave it blank otherwise.</p>
            <p className="text-muted-foreground">Imported employees are assigned to the selected branch. Configure usual gates later in Settings → Branches and gates.</p>
            <p>
              <span className="font-medium text-foreground">birth_date: </span>
              YYYY-MM-DD (e.g. 1998-05-15)
            </p>
            <p className="text-amber-800">
              Use the downloaded template. For phone values, keep the column as
              Text in Excel so digits are not converted to scientific notation.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium">Import file *</label>
            <p className="text-xs text-muted-foreground">
              Accepts .csv, .xlsx, .xls with the same columns listed above.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={(e) => {
                  const nextFile = e.target.files?.[0];
                  if (nextFile) {
                    setValue("file", nextFile, { shouldValidate: true });
                    setResult(null);
                  }
                }}
              />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="mr-1.5 h-4 w-4" />
                Choose file
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={downloadTemplate}
              >
                <Download className="mr-1.5 h-4 w-4" />
                Download template
              </Button>
            </div>

            {selectedFile instanceof File && (
              <p className="text-sm text-muted-foreground">
                Selected:{" "}
                <span className="font-medium text-foreground">
                  {selectedFile.name}
                </span>
              </p>
            )}

            {errors.file?.message && (
              <p className="text-xs text-red-500">{errors.file.message}</p>
            )}
          </div>

          {result && (
            <div className="rounded-md border text-sm">
              <p className="border-b bg-muted/40 px-3 py-2 font-medium">
                {result.importedCount} imported · {result.failedCount} failed ·{" "}
                {result.total} total
              </p>

              {result.failed?.length > 0 && (
                <div className="space-y-2 p-3">
                  <ul className="max-h-40 overflow-y-auto divide-y rounded border text-xs">
                    {result.failed.map((item, i) => (
                      <li key={i} className="px-3 py-2">
                        <span className="font-medium">
                          Row {item.rowNumber ?? i + 2}
                          {item.email ? ` - ${item.email}` : ""}
                        </span>
                        <p className="text-red-700">{item.reason}</p>
                      </li>
                    ))}
                  </ul>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={downloadFailedCSV}
                  >
                    <Download className="mr-1.5 h-4 w-4" />
                    Download error file
                  </Button>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
            >
              {result ? "Close" : "Cancel"}
            </Button>
            <Button
              type="submit"
              className="bg-maroon hover:bg-maroon-dark"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Importing...
                </>
              ) : (
                "Import employees"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
