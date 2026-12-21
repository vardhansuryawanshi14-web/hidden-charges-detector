// shadcn "Data Table" pattern on TanStack Table v9: sorting, column visibility and pagination.
// Pages come from the backend (manual pagination); sorting works on the rows of the current page.
import {
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  FlexRender,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type ColumnVisibilityState as VisibilityState,
  type RowData,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from "lucide-react";
import { useState, type ReactElement, type ReactNode } from "react";
import { LoadError } from "@/components/PageParts";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
});

export type Features = typeof features;
export type Columns<T extends RowData> = ColumnDef<Features, T, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
export const columnHelper = <T extends RowData>() =>
  createColumnHelper<Features, T>();

interface Props<T extends RowData> {
  columns: Columns<T>;
  data: T[];
  /** Total rows on the server, for the page count. */
  total: number;
  pagination: PaginationState;
  onPaginationChange: (next: PaginationState) => void;
  loading?: boolean;
  /** Load failed: shown in place of the rows, with a Retry button. */
  error?: string | null;
  onRetry?: () => void;
  empty: ReactNode;
  toolbar?: ReactNode;
  caption: string;
  /** Wraps each row, e.g. in a shadcn Context Menu. */
  wrapRow?: (row: T, element: ReactElement) => ReactElement;
  getRowId: (row: T) => string;
}

export function DataTable<T extends RowData>({
  columns,
  data,
  total,
  pagination,
  onPaginationChange,
  loading,
  error,
  onRetry,
  empty,
  toolbar,
  caption,
  wrapRow,
  getRowId,
}: Props<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const table = useTable({
    features,
    columns,
    data,
    getRowId,
    rowCount: total,
    manualPagination: true,
    state: { sorting, columnVisibility, pagination },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: (updater) =>
      onPaginationChange(
        typeof updater === "function" ? updater(pagination) : updater,
      ),
  });
  const visible = table.getVisibleLeafColumns().length;
  const pages = Math.max(1, Math.ceil(total / pagination.pageSize));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {toolbar}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="ml-auto h-10 bg-card">
              <Columns3 aria-hidden="true" /> Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>Show columns</DropdownMenuLabel>
            {table
              .getAllLeafColumns()
              .filter((column) => column.getCanHide())
              .map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={column.getIsVisible()}
                  onCheckedChange={(value) =>
                    column.toggleVisibility(Boolean(value))
                  }
                  onSelect={(event) => event.preventDefault()}
                >
                  {typeof column.columnDef.header === "string"
                    ? column.columnDef.header
                    : column.id}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <Table>
            <caption className="sr-only">{caption}</caption>
            <TableHeader>
              {table.getHeaderGroups().map((group) => (
                <TableRow
                  key={group.id}
                  className="bg-background hover:bg-background"
                >
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <TableHead
                        key={header.id}
                        className="px-4 text-label-sm whitespace-nowrap text-faint"
                        aria-sort={
                          sorted === "asc"
                            ? "ascending"
                            : sorted === "desc"
                              ? "descending"
                              : undefined
                        }
                      >
                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="-ml-2 h-8 px-2 text-label-sm text-faint"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            <FlexRender header={header} />
                            {sorted === "asc" ? (
                              <ArrowUp aria-hidden="true" />
                            ) : sorted === "desc" ? (
                              <ArrowDown aria-hidden="true" />
                            ) : (
                              <ArrowUpDown
                                className="opacity-50"
                                aria-hidden="true"
                              />
                            )}
                          </Button>
                        ) : (
                          <FlexRender header={header} />
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {error && onRetry ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={visible} className="p-4">
                    <LoadError
                      message={error}
                      onRetry={onRetry}
                      retrying={loading}
                      className="border-0 bg-transparent"
                    />
                  </TableCell>
                </TableRow>
              ) : loading ? (
                Array.from({ length: 5 }, (_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={visible} className="px-4">
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={visible} className="p-0">
                    {empty}
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => {
                  const element = (
                    <TableRow key={row.id}>
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id} className="px-4 py-3">
                          <FlexRender cell={cell} />
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                  return wrapRow ? (
                    <WrapKey key={row.id}>
                      {wrapRow(row.original, element)}
                    </WrapKey>
                  ) : (
                    element
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <span className="font-mono text-mono-sm text-faint">
            {total} {total === 1 ? "row" : "rows"} · page{" "}
            {pagination.pageIndex + 1} of {pages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={pagination.pageIndex === 0 || loading}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={pagination.pageIndex + 1 >= pages || loading}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

const WrapKey = ({ children }: { children: ReactElement }) => children;
