import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  getFilteredRowModel,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  Table, TableBody, TableCell,
  TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";

interface AuditDataTableProps {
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

export function AuditDataTable({
  columns, data, setPage,
  columnFilters, setColumnFilters,
  totalPages = 1, page = 1,
  onPrevious, onNext,
  isFetching = false, meta,
}: AuditDataTableProps) {
  const table = useReactTable({
    data,
    columns,
    state: { columnFilters },
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    manualFiltering: false,       // client-side for dummy; flip to true with API
    meta: {
      ...meta,
      updatePage: (p: number) => setPage(p),
    },
  });

  return (
    <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
      <Table className="min-w-[680px]">
        <TableHeader className="bg-slate-50/80">
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id}>
              {hg.headers.map((h) => (
                <TableHead key={h.id} className="font-semibold text-xs uppercase tracking-wider text-slate-700">
                  {flexRender(h.column.columnDef.header, h.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>

        <TableBody>
          {isFetching ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-center py-10 text-gray-400">
                Loading audit logs...
              </TableCell>
            </TableRow>
          ) : table.getRowModel().rows.length ? (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} className="hover:bg-muted/50 cursor-pointer">
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className="py-3">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-center py-10 text-gray-400">
                No audit logs found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-slate-50/50 px-4 py-3">
        <p className="text-xs sm:text-sm font-medium text-slate-600">
          Page {page} of {totalPages}
        </p>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={onPrevious}
            disabled={page <= 1 || isFetching}
            className="bg-maroon text-xs hover:bg-maroon-dark cursor-pointer disabled:bg-gray-200 disabled:text-gray-400"
          >
            Previous
          </Button>
          <Button
            size="sm"
            onClick={onNext}
            disabled={page >= totalPages || isFetching}
            className="bg-maroon text-xs hover:bg-maroon-dark cursor-pointer disabled:bg-gray-200 disabled:text-gray-400"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}