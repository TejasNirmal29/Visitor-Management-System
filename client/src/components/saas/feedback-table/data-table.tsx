import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  getFilteredRowModel,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";

interface FeedbackDataTableProps {
  columns: ColumnDef<any>[];
  data: any[];
  setPage: (p: number) => void;
  columnFilters: any[];
  setColumnFilters: (f: any) => void;
  totalPages?: number;
  page?: number;
  onPrevious: () => void;
  onNext: () => void;
  isFetching?: boolean;
  meta?: Record<string, any>;
}

export function FeedbackDataTable({
  columns,
  data,
  setPage,
  columnFilters,
  setColumnFilters,
  totalPages = 1,
  page = 1,
  onPrevious,
  onNext,
  isFetching = false,
  meta,
}: FeedbackDataTableProps) {
  const table = useReactTable({
    data,
    columns,
    state: { columnFilters },
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    manualFiltering: true,
    meta: {
      ...meta,
      updatePage: (p: number) => setPage(p),
    },
  });

  return (
    <div className="border rounded-lg bg-white overflow-hidden shadow-sm">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id} className="bg-slate-50/80 hover:bg-slate-50/80 border-b border-slate-200">
              {hg.headers.map((h) => (
                <TableHead key={h.id} className="font-semibold text-slate-700 text-xs py-3.5">
                  {flexRender(h.column.columnDef.header, h.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {isFetching ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="text-center py-12 text-slate-400 text-sm"
              >
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="size-5 rounded-full border-2 border-maroon border-t-transparent animate-spin" />
                  <span>Loading feedback submissions…</span>
                </div>
              </TableCell>
            </TableRow>
          ) : table.getRowModel().rows.length ? (
            table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                className="hover:bg-slate-50/70 border-b border-slate-100 transition-colors"
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className="py-3 text-sm">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="text-center py-12 text-slate-400 text-sm"
              >
                No feedback submissions found matching your filters.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/40">
        <p className="text-xs sm:text-sm font-medium text-slate-600">
          Page {page} of {totalPages}
        </p>
        <div className="flex gap-2">
          <Button
            onClick={onPrevious}
            disabled={page <= 1}
            size="sm"
            className="bg-maroon text-xs hover:bg-maroon-dark cursor-pointer disabled:bg-slate-200 disabled:text-slate-400"
          >
            Previous
          </Button>
          <Button
            onClick={onNext}
            disabled={page >= totalPages}
            size="sm"
            className="bg-maroon text-xs hover:bg-maroon-dark cursor-pointer disabled:bg-slate-200 disabled:text-slate-400"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
