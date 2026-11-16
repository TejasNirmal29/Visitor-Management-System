import { Button } from "@/components/ui/button";
import { Calendar as CalendarUI } from "@/components/ui/calendar";

import {
  X,
  Calendar as CalendarIcon,
//   Plus,
//   Loader2,
//   Upload,
//   Download,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
// import { useState } from "react";
// import Papa from "papaparse";
import { format } from "date-fns";
import React from "react";
import AuditReportDownload from "@/components/audit/AuditReportDownload";

interface AuditFilterProps {
  // searchInput: string;
  // setSearchInput: React.Dispatch<
  //   React.SetStateAction<string>
  // >;
  // handleClear: () => void;
   date: string;
    setDate: React.Dispatch<
      React.SetStateAction<string>
    >;
//   onCreate?: () => void;
//   onAddDept?: () => void;
}

export default function AuditFilters({
  // searchInput,
  // setSearchInput,
  // handleClear,
   date,
  setDate,
//   onCreate,
//   onAddDept,
}: AuditFilterProps) {
  

//   const [
//     importErrors,
//     setImportErrors
//   ] = useState<any[]>([]);
//   const [importEmployees, { isLoading: isImporting }] = useImportEmployeesMutation();

//   const handleImport = async (
//     file: File
//   ) => {
//     const formData = new FormData();

//     formData.append("file", file);

//     try {
//       const res =
//         await importEmployees(
//           formData
//         ).unwrap();

//       // setImportSummary(res.data);

//       setImportErrors(
//         res.data.failed || []
//       );


//       console.log(res);
//     } catch (err) {
//       console.error(err);
//     }
//   };


//   const downloadFailedCSV = () => {

//     const rows = importErrors.map(
//       (item) => ({
//         ...item.row,
//         reason: item.reason
//       })
//     );

//     const csv =
//       Papa.unparse(rows);

//     const blob = new Blob(
//       [csv],
//       {
//         type:
//           "text/csv;charset=utf-8;"
//       }
//     );

//     const url =
//       URL.createObjectURL(blob);

//     const link =
//       document.createElement("a");

//     link.href = url;

//     link.setAttribute(
//       "download",
//       "failed_imports.csv"
//     );

//     document.body.appendChild(link);

//     link.click();

//     document.body.removeChild(link);
//   };

  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="flex gap-3 items-center border border-red-300 bg-red-50 py-2.5 px-4 sm:px-6 rounded-xl">
          <p className="text-xs sm:text-sm text-gray-700 leading-relaxed">
            This log is append-only and cannot be edited or deleted by any user
            — single source of truth for compliance &amp; forensics.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={`flex-1 min-w-0 md:w-52 md:flex-initial justify-start text-xs text-left font-normal ${
                  !date
                    ? "text-muted-foreground"
                    : ""
                }`}
              >
                <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />

                {date ? (
                  <span className="truncate">
                    {format(
                      new Date(date),
                      "dd MMM yyyy"
                    )}
                  </span>
                ) : (
                  <span className="truncate">Filter by date</span>
                )}
              </Button>
            </PopoverTrigger>

            <PopoverContent
              className="w-auto p-0"
              align="end"
            >
              <CalendarUI
                mode="single"
                selected={
                  date
                    ? new Date(date)
                    : undefined
                }
                onSelect={(date) =>
                  setDate(
                    date
                      ? format(
                          date,
                          "yyyy-MM-dd"
                        )
                      : ""
                  )
                }
                captionLayout="dropdown"
              />
            </PopoverContent>
          </Popover>

          {date && (
            <Button
              size="icon"
              variant="ghost"
              className="shrink-0 h-9 w-9"
              aria-label="Clear date filter"
              onClick={() =>
                setDate("")
              }
            >
              <X className="w-4 h-4" />
            </Button>
          )}
          <AuditReportDownload />
        </div>
      </div>
    </section>
  );
}
