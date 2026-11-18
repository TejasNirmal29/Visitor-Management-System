import React, { useState, useEffect } from "react";
import { format, subDays } from "date-fns";
import {
  Calendar as CalendarIcon,
  Download,
  FileSpreadsheet,
  FileType2,
  Laptop,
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
  useExportEmployeeAssetsMutation,
  useExportVisitorAssetsMutation,
} from "@/lib/features/asset/assetApi";
import { notify as toast } from "@/lib/utils/toasts";

interface AssetReportDownloadProps {
  currentTab?: string;
  currentSearch?: string;
  totalEmployeeAssets?: number;
  totalVisitorAssets?: number;
}

export default function AssetReportDownload({
  currentTab = "employees",
  currentSearch = "",
  totalEmployeeAssets = 0,
  totalVisitorAssets = 0,
}: AssetReportDownloadProps) {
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

  const [exportEmployeeAssets, { isLoading: isExportingEmployees }] =
    useExportEmployeeAssetsMutation();
  const [exportVisitorAssets, { isLoading: isExportingVisitors }] =
    useExportVisitorAssetsMutation();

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
        const fromDateStr = !allTime && fromDate ? format(fromDate, "yyyy-MM-dd") : undefined;
        const toDateStr = !allTime && toDate ? format(toDate, "yyyy-MM-dd") : undefined;

        const blob = await exportEmployeeAssets({
          format: formatType,
          search: activeSearch,
          from_date: fromDateStr,
          to_date: toDateStr,
        }).unwrap();

        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        const todayStr = format(new Date(), "yyyy-MM-dd");
        link.download = `employee-assets-${todayStr}.${formatType}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);

        toast.success("Employee assets exported successfully");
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

        const blob = await exportVisitorAssets({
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
        link.download = `visitor-assets-${rangeSuffix}.${formatType}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);

        toast.success("Visitor assets exported successfully");
        setOpen(false);
      }
    } catch {
      setError("The asset export could not be created. Please try again.");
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
        <form onSubmit={handleExport} className="space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h4 className="font-semibold text-slate-900 text-sm">Export Assets Report</h4>
              <p className="text-xs text-slate-500">Download registered devices data</p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600">
              <Laptop className="h-4 w-4" />
            </div>
          </div>

          {/* Category selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Dataset
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCategory("employees")}
                className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs transition ${
                  category === "employees"
                    ? "border-maroon bg-maroon/5 text-maroon font-semibold"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <UserRound className="h-3.5 w-3.5" />
                <span>Employees ({totalEmployeeAssets})</span>
              </button>
              <button
                type="button"
                onClick={() => setCategory("visitors")}
                className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs transition ${
                  category === "visitors"
                    ? "border-maroon bg-maroon/5 text-maroon font-semibold"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Laptop className="h-3.5 w-3.5" />
                <span>Visitors ({totalVisitorAssets})</span>
              </button>
            </div>
          </div>

          {/* Format selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              File Format
            </label>
            <Select
              value={formatType}
              onValueChange={(val: "xlsx" | "csv") => setFormatType(val)}
            >
              <SelectTrigger className="w-full h-9 text-xs">
                <SelectValue placeholder="Select format" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="xlsx" className="text-xs">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Excel (.xlsx)</span>
                  </div>
                </SelectItem>
                <SelectItem value="csv" className="text-xs">
                  <div className="flex items-center gap-2">
                    <FileType2 className="h-3.5 w-3.5 text-blue-600" />
                    <span>CSV (.csv)</span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Date range (for visitors or employees) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Date Range
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allTime}
                  onChange={(e) => setAllTime(e.target.checked)}
                  className="rounded border-slate-300 text-maroon focus:ring-maroon size-3.5"
                />
                <span>All time</span>
              </label>
            </div>

            {!allTime && (
              <div className="grid grid-cols-2 gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 justify-start text-left text-xs font-normal border-slate-200"
                    >
                      <CalendarIcon className="mr-1.5 h-3.5 w-3.5 text-slate-400" />
                      {fromDate ? format(fromDate, "dd MMM yyyy") : "Start date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={fromDate}
                      onSelect={(d) => {
                        setFromDate(d as Date);
                        setError("");
                      }}
                      captionLayout="dropdown"
                    />
                  </PopoverContent>
                </Popover>

                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 justify-start text-left text-xs font-normal border-slate-200"
                    >
                      <CalendarIcon className="mr-1.5 h-3.5 w-3.5 text-slate-400" />
                      {toDate ? format(toDate, "dd MMM yyyy") : "End date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={toDate}
                      onSelect={(d) => {
                        setToDate(d as Date);
                        setError("");
                      }}
                      captionLayout="dropdown"
                    />
                  </PopoverContent>
                </Popover>
              </div>
            )}
          </div>

          {/* Search filter option */}
          {currentSearch.trim() && (
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={applySearch}
                onChange={(e) => setApplySearch(e.target.checked)}
                className="rounded border-slate-300 text-maroon focus:ring-maroon size-3.5"
              />
              <span>Filter by current search &quot;{currentSearch}&quot;</span>
            </label>
          )}

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <Button
            type="submit"
            disabled={isLoading}
            className="w-full bg-maroon hover:bg-maroon/90 text-white text-xs h-9"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                Preparing download…
              </>
            ) : (
              <>
                <Download className="mr-2 h-3.5 w-3.5" />
                Download Report
              </>
            )}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
