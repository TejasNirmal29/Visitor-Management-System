import { useState } from "react";
import { format } from "date-fns";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Calendar as CalendarIcon, Download, FileSpreadsheet, FileText, FileType2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDownloadAuditsMutation } from "@/lib/features/audit/auditApi";

const auditExportSchema = z.object({
  fromDate: z.date({ message: "Choose a start date." }),
  toDate: z.date({ message: "Choose an end date." }),
  format: z.enum(["csv", "pdf", "xlsx"]),
}).refine((values) => values.fromDate <= values.toDate, {
  message: "Start date must be on or before end date.",
  path: ["fromDate"],
});

type AuditExportValues = z.infer<typeof auditExportSchema>;

export default function AuditReportDownload() {
  const [error, setError] = useState("");
  const [downloadAudits, { isLoading }] = useDownloadAuditsMutation();
  const {
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<AuditExportValues>({
    resolver: zodResolver(auditExportSchema),
    defaultValues: { format: "xlsx" },
  });

  const fromDate = watch("fromDate");
  const toDate = watch("toDate");
  const formatType = watch("format");

  const onSubmit = async (values: AuditExportValues) => {
    setError("");
    try {
      const blob = await downloadAudits({
        from_date: format(values.fromDate, "yyyy-MM-dd"),
        to_date: format(values.toDate, "yyyy-MM-dd"),
        format: values.format,
      }).unwrap();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `audit-trail-${format(values.fromDate, "yyyy-MM-dd")}-to-${format(values.toDate, "yyyy-MM-dd")}.${values.format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      reset({ fromDate: undefined, toDate: undefined, format: "xlsx" });
    } catch {
      setError("The audit export could not be created. Check the dates and try again.");
    }
  };

  return (
    <Popover modal>
      <PopoverTrigger asChild>
        <Button type="button" className="bg-maroon hover:bg-maroon-dark shrink-0">
          <Download className="mr-2 h-4 w-4" /> Export
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="w-[calc(100vw-32px)] sm:w-[360px] max-w-[360px] p-4">
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-semibold">Export audit trail</h3>
            <p className="text-sm text-muted-foreground">Select a date range and format.</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <p className="text-xs font-medium text-gray-700">From</p>
                <Popover modal>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" className="w-full justify-start text-left text-xs font-normal">
                      <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                      <span className="truncate">{fromDate ? format(fromDate, "PP") : "From date"}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="z-[100] w-auto p-0" align="start" side="bottom" sideOffset={8}>
                    <Calendar
                      mode="single"
                      selected={fromDate}
                      onSelect={(date) => setValue("fromDate", date as Date, { shouldValidate: true })}
                      captionLayout="dropdown"
                    />
                  </PopoverContent>
                </Popover>
                {errors.fromDate && <p className="text-xs text-red-600">{errors.fromDate.message}</p>}
              </div>

              <div className="space-y-1">
                <p className="text-xs font-medium text-gray-700">To</p>
                <Popover modal>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" className="w-full justify-start text-left text-xs font-normal">
                      <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                      <span className="truncate">{toDate ? format(toDate, "PP") : "To date"}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="z-[100] w-auto p-0" align="start" side="bottom" sideOffset={8}>
                    <Calendar
                      mode="single"
                      selected={toDate}
                      onSelect={(date) => setValue("toDate", date as Date, { shouldValidate: true })}
                      captionLayout="dropdown"
                    />
                  </PopoverContent>
                </Popover>
                {errors.toDate && <p className="text-xs text-red-600">{errors.toDate.message}</p>}
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-gray-700">Format</p>
              <Select value={formatType} onValueChange={(value) => setValue("format", value as AuditExportValues["format"])}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="xlsx"><span className="flex items-center gap-2 text-xs"><FileSpreadsheet className="h-4 w-4" />XLSX</span></SelectItem>
                  <SelectItem value="csv"><span className="flex items-center gap-2 text-xs"><FileType2 className="h-4 w-4" />CSV</span></SelectItem>
                  <SelectItem value="pdf"><span className="flex items-center gap-2 text-xs"><FileText className="h-4 w-4" />PDF</span></SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-full pt-1">
              {error && <p role="alert" className="mb-2 text-xs text-red-600">{error}</p>}
              <Button type="submit" disabled={!fromDate || !toDate || isLoading} className="w-full bg-maroon text-xs hover:bg-maroon-dark">
                {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Exporting...</> : <><Download className="mr-2 h-4 w-4" />Download</>}
              </Button>
            </div>
          </form>
        </div>
      </PopoverContent>
    </Popover>
  );
}
