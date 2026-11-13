import React, { useState, useEffect } from "react";
import { format, subDays } from "date-fns";
import {
  Calendar as CalendarIcon,
  CarFront,
  Download,
  FileSpreadsheet,
  FileType2,
  Loader2,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useExportEmployeeVehiclesMutation,
  useExportVisitorVehiclesMutation,
} from "@/lib/features/employee/employeeApi";
import { notify as toast } from "@/lib/utils/toasts";

interface VehicleReportDownloadProps {
  currentTab?: string;
  currentSearch?: string;
  totalEmployeeVehicles?: number;
  totalVisitorVehicles?: number;
}

export default function VehicleReportDownload({
  currentTab = "employees",
  currentSearch = "",
  totalEmployeeVehicles = 0,
  totalVisitorVehicles = 0,
}: VehicleReportDownloadProps) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<"employees" | "visitors">(
    currentTab === "visitors" ? "visitors" : "employees"
  );
  const [formatType, setFormatType] = useState<"xlsx" | "csv">("xlsx");
  const [fromDate, setFromDate] = useState<Date | undefined>(() => subDays(new Date(), 30));
  const [toDate, setToDate] = useState<Date | undefined>(() => new Date());
  const [allTime, setAllTime] = useState(false);
  const [applySearch, setApplySearch] = useState(false);
  const [error, setError] = useState("");

  const [exportEmployeeVehicles, { isLoading: isExportingEmployees }] =
    useExportEmployeeVehiclesMutation();
  const [exportVisitorVehicles, { isLoading: isExportingVisitors }] =
    useExportVisitorVehiclesMutation();

  const isLoading = isExportingEmployees || isExportingVisitors;

  useEffect(() => {
    if (open) {
      setCategory(currentTab === "visitors" ? "visitors" : "employees");
      setApplySearch(Boolean(currentSearch.trim()));
      setError("");
      if (!fromDate || !toDate) {
        setFromDate(subDays(new Date(), 30));
        setToDate(new Date());
      }
    }
  }, [open, currentTab, currentSearch]);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const activeSearch = applySearch ? currentSearch.trim() : "";

    try {
      if (category === "employees") {
        const blob = await exportEmployeeVehicles({
          format: formatType,
          search: activeSearch,
        }).unwrap();

        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        const todayStr = format(new Date(), "yyyy-MM-dd");
        link.download = `employee-vehicles-${todayStr}.${formatType}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);

        toast.success("Employee vehicles exported successfully");
        setOpen(false);
      } else {
        if (!allTime) {
          if (!fromDate || !toDate) {
            setError("Choose both start date and end date, or check All time.");
            return;
          }
          if (fromDate > toDate) {
            setError("Start date must be on or before end date.");
            return;
          }
        }

        const fromDateStr = !allTime && fromDate ? format(fromDate, "yyyy-MM-dd") : undefined;
        const toDateStr = !allTime && toDate ? format(toDate, "yyyy-MM-dd") : undefined;

        const blob = await exportVisitorVehicles({
          format: formatType,
          search: activeSearch,
          from_date: fromDateStr,
          to_date: toDateStr,
        }).unwrap();

        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        const todayStr = format(new Date(), "yyyy-MM-dd");
        const rangeSuffix =
          fromDateStr && toDateStr ? `${fromDateStr}-to-${toDateStr}` : `all-${todayStr}`;
        link.download = `visitor-vehicles-${rangeSuffix}.${formatType}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);

        toast.success("Visitor vehicles exported successfully");
        setOpen(false);
      }
    } catch {
      setError("The vehicle export could not be created. Please try again.");
    }
  };

  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="border-slate-200 hover:bg-slate-50 text-slate-700"
        >
          <Download className="mr-2 h-4 w-4 text-slate-600" />
          Export
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="w-[360px] p-4">
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Export vehicle details</h3>
            <p className="text-sm text-muted-foreground">Select category, date range and format.</p>
          </div>

          <form onSubmit={handleExport} className="flex flex-wrap items-start gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-700">Category</p>
              <Select
                value={category}
                onValueChange={(value) => {
                  setCategory(value as "employees" | "visitors");
                  setError("");
                }}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employees">
                    <span className="flex items-center gap-2 text-xs">
                      <CarFront className="h-4 w-4 text-maroon" />
                      Employees
                    </span>
                  </SelectItem>
                  <SelectItem value="visitors">
                    <span className="flex items-center gap-2 text-xs">
                      <UserRound className="h-4 w-4 text-maroon" />
                      Visitors
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-700">Format</p>
              <Select
                value={formatType}
                onValueChange={(value) => setFormatType(value as "xlsx" | "csv")}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="xlsx">
                    <span className="flex items-center gap-2 text-xs">
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                      XLSX
                    </span>
                  </SelectItem>
                  <SelectItem value="csv">
                    <span className="flex items-center gap-2 text-xs">
                      <FileType2 className="h-4 w-4 text-blue-600" />
                      CSV
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {category === "employees" ? (
              <div className="w-full rounded-md border border-slate-200 bg-slate-50/70 p-2.5 text-xs text-slate-600">
                Exports all registered employee fleet vehicles
                {totalEmployeeVehicles > 0 ? ` (${totalEmployeeVehicles} active)` : ""}.
              </div>
            ) : (
              <>
                <div className="flex w-full items-center justify-between pt-0.5">
                  <span className="text-xs font-medium text-slate-700">
                    Date range {totalVisitorVehicles > 0 ? <span className="text-muted-foreground font-normal">({totalVisitorVehicles} visits)</span> : null}
                  </span>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs text-slate-600 hover:text-slate-900 select-none">
                    <input
                      type="checkbox"
                      checked={allTime}
                      onChange={(e) => {
                        setAllTime(e.target.checked);
                        setError("");
                      }}
                      className="size-3.5 rounded accent-maroon"
                    />
                    <span>All time</span>
                  </label>
                </div>

                {!allTime && (
                  <>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">From</p>
                      <Popover modal>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-[150px] justify-start text-left text-xs font-normal"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {fromDate ? format(fromDate, "PP") : <span>From date</span>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent
                          className="z-[100] w-auto p-0"
                          align="start"
                          side="bottom"
                          sideOffset={8}
                        >
                          <Calendar
                            mode="single"
                            selected={fromDate}
                            onSelect={(date) => {
                              setFromDate(date as Date);
                              setError("");
                            }}
                            captionLayout="dropdown"
                          />
                        </PopoverContent>
                      </Popover>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">To</p>
                      <Popover modal>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-[150px] justify-start text-left text-xs font-normal"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {toDate ? format(toDate, "PP") : <span>To date</span>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent
                          className="z-[100] w-auto p-0"
                          align="start"
                          side="bottom"
                          sideOffset={8}
                        >
                          <Calendar
                            mode="single"
                            selected={toDate}
                            onSelect={(date) => {
                              setToDate(date as Date);
                              setError("");
                            }}
                            captionLayout="dropdown"
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                  </>
                )}
              </>
            )}

            {currentSearch?.trim() && (
              <div className="w-full flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-900">
                <input
                  type="checkbox"
                  id="apply-search"
                  checked={applySearch}
                  onChange={(e) => setApplySearch(e.target.checked)}
                  className="size-3.5 rounded accent-maroon"
                />
                <label htmlFor="apply-search" className="cursor-pointer truncate">
                  Filter by search: &ldquo;{currentSearch}&rdquo;
                </label>
              </div>
            )}

            <div className="w-full pt-1">
              {error && (
                <p role="alert" className="mb-2 text-xs text-red-600">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                disabled={isLoading || (category === "visitors" && !allTime && (!fromDate || !toDate))}
                className="w-full bg-maroon text-xs hover:bg-maroon-dark text-white"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Exporting…
                  </>
                ) : (
                  <>
                    <Download className="mr-2 h-4 w-4" />
                    Download
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      </PopoverContent>
    </Popover>
  );
}
