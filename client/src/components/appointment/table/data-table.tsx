import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnFiltersState,
  type ColumnDef,
  type OnChangeFn,
  type TableMeta,
} from "@tanstack/react-table";
import type { AppointmentRow } from "@/types";
import {
  Table, TableBody, TableCell,
  TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw } from "lucide-react";

interface Props {
  columns: ColumnDef<AppointmentRow>[];
  data: AppointmentRow[];
  setPage: (p: number) => void;
  columnFilters: ColumnFiltersState;
  setColumnFilters: OnChangeFn<ColumnFiltersState>;
  totalPages?: number;
  page?: number;
  onPrevious: () => void;
  onNext: () => void;
  isFetching?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  meta?: TableMeta<AppointmentRow>;
}

export function AppointmentDataTable({
  data, 
  columns, 
  setPage,
  columnFilters, 
  setColumnFilters,
  totalPages = 1, 
  page = 1,
  onPrevious, 
  onNext, 
  isFetching = false, 
  isLoading = false,
  isError = false,
  onRetry,
  meta,
}: Props) {
  const table = useReactTable({
    data,
    columns,
    state: { columnFilters },
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
   manualFiltering: true,
        meta: {
            ...meta,
            updatePage: (newPage: number) => setPage(newPage)
        }
  });

  const rows = table.getRowModel().rows;
  const initialLoading = isLoading && rows.length === 0;
  const initialError = isError && rows.length === 0;

  return (
    <div className="space-y-3 mt-4">
      {isError && rows.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>We couldn’t refresh appointments. The results below may be out of date.</span>
          {onRetry && <Button type="button" variant="outline" size="sm" onClick={onRetry}><RefreshCw className="size-4" />Try again</Button>}
        </div>
      )}
      {isFetching && !initialLoading && <p role="status" className="text-xs text-muted-foreground">Refreshing appointments…</p>}
      {/* ── Table ── */}
      <div className="rounded-xl border bg-card shadow-sm">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((h) => (
                  <TableHead
                    key={h.id}
                    className="font-bold"
                  >
                    {flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody>
            {initialLoading ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center py-10 text-gray-400">
                  <div role="status" className="flex flex-col items-center gap-2">
                    <div className="size-5 border-2 border-maroon border-t-transparent rounded-full animate-spin" />
                    <span className="text-sm">Loading appointments...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : initialError ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="py-10 text-center">
                  <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3">
                    <AlertCircle className="size-5 text-destructive" aria-hidden="true" />
                    <div>
                      <p className="font-medium text-foreground">Appointments couldn’t be loaded</p>
                      <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
                    </div>
                    {onRetry && <Button type="button" variant="outline" onClick={onRetry}><RefreshCw className="size-4" />Try again</Button>}
                  </div>
                </TableCell>
              </TableRow>
            ) : rows.length ? (
              rows.map((row) => (
                <TableRow key={row.id} className="hover:bg-muted/60">
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center py-10 text-gray-400">
                  No appointments to show for this view.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {/* Pagination */}
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              onClick={onPrevious}
              disabled={page <= 1 || isFetching}
              variant="outline"
              aria-label="Previous appointments page"
            >
              Previous
            </Button>
            <Button
              onClick={onNext}
              disabled={page >= totalPages || isFetching}
              variant="outline"
              aria-label="Next appointments page"
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
