// Rebuilt from the Stitch "feelens_ai_analysis_history" screen, wired to GET /api/analyses.
// Wide screens: shadcn Data Table (sort, columns, pages) with a Context Menu and a row action menu.
// Phones: React Bits Animated List of the same rows. Delete goes through an Alert Dialog.
import {
  Download,
  Ellipsis,
  ExternalLink,
  FileSearch,
  Flag,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "@/lib/toast";
import { openAssistant } from "@/components/AssistantWidget";
import { columnHelper, DataTable, type Columns } from "@/components/DataTable";
import { EmptyState, PageBody, PageHeader } from "@/components/PageParts";
import AnimatedList from "@/components/reactbits/AnimatedList";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { deleteAnalysis, downloadReport } from "@/lib/analysis";
import { ApiError } from "@/lib/api";
import { useReducedMotion } from "@/lib/effects";
import {
  listAnalyses,
  shortDate,
  type HistoryItem,
  type Page,
} from "@/lib/history";

const PAGE_SIZE = 10;
const STATUS: Record<
  HistoryItem["status"],
  { label: string; variant: "verified" | "warning" | "risk" }
> = {
  done: { label: "Done", variant: "verified" },
  processing: { label: "Processing", variant: "warning" },
  failed: { label: "Failed", variant: "risk" },
};
const message = (caught: unknown) =>
  caught instanceof ApiError
    ? caught.message
    : "Something went wrong. Please try again.";

type Act = (item: HistoryItem) => void;
interface RowActions {
  open: Act;
  ask: Act;
  report: Act;
  rerun: Act;
  remove: Act;
}

function makeColumns(actions: RowActions): Columns<HistoryItem> {
  const col = columnHelper<HistoryItem>();
  return col.columns([
    col.accessor("file_name", {
      header: "Document",
      enableHiding: false,
      cell: (info) => (
        <Link
          to={`/analyses/${info.row.original.id}`}
          className="block max-w-72 truncate font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {info.getValue()}
        </Link>
      ),
    }),
    col.accessor(
      (row) => [row.bank, row.target_variant].filter(Boolean).join(" · "),
      {
        id: "bank",
        header: "Bank & variant",
        cell: (info) => (
          <span className="text-muted-foreground">
            {info.getValue() || "—"}
          </span>
        ),
      },
    ),
    col.accessor("fees_found", {
      header: "Fees found",
      cell: (info) => <span className="font-mono">{info.getValue()} / 12</span>,
    }),
    col.accessor("red_flag_count", {
      header: "Red flags",
      cell: (info) =>
        info.getValue() > 0 ? (
          <Badge variant="risk">
            <Flag aria-hidden="true" /> {info.getValue()}
          </Badge>
        ) : (
          <span className="text-faint">None</span>
        ),
    }),
    col.accessor("status", {
      header: "Status",
      cell: (info) => {
        const s = STATUS[info.row.original.status];
        return <Badge variant={s.variant}>{s.label}</Badge>;
      },
    }),
    col.accessor("created_at", {
      header: "Date",
      sortFn: "datetime",
      cell: (info) => (
        <span className="font-mono text-mono-sm whitespace-nowrap text-muted-foreground">
          {shortDate(info.getValue())}
        </span>
      ),
    }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      enableHiding: false,
      cell: (info) => <RowMenu item={info.row.original} actions={actions} />,
    }),
  ]);
}

export default function History() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [data, setData] = useState<Page<HistoryItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [toDelete, setToDelete] = useState<HistoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery((old) => {
        const next = search.trim();
        if (next !== old) setPagination((p) => ({ ...p, pageIndex: 0 }));
        return next;
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    listAnalyses(pagination.pageIndex, pagination.pageSize, query)
      .then((page) => live && setData(page))
      .catch(
        (caught) =>
          live &&
          toast.error("History could not load", {
            description: message(caught),
          }),
      )
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [pagination, query, reload]);

  // Stable for the table's columns (TanStack needs stable column definitions).
  const [actions] = useState<RowActions>(() => ({
    open: (item) => navigate(`/analyses/${item.id}`),
    ask: (item) => openAssistant(item.id),
    rerun: (item) =>
      navigate(`/analyses/${item.id}`, { state: { rerun: true } }),
    report: (item) =>
      void downloadReport(item.id, item.file_name).catch((caught) =>
        toast.error("The report could not be made", {
          description: message(caught),
        }),
      ),
    remove: (item) => setToDelete(item),
  }));
  const [columns] = useState(() => makeColumns(actions));

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteAnalysis(toDelete.id);
      toast.success("Analysis deleted", { description: toDelete.file_name });
      setToDelete(null);
      setReload((n) => n + 1);
    } catch (caught) {
      toast.error("The analysis was not deleted", {
        description: message(caught),
      });
    } finally {
      setDeleting(false);
    }
  };

  const items = data?.items ?? [];
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
  const empty = (
    <EmptyState
      icon={FileSearch}
      title={query ? "No analyses match your search" : "No analyses yet"}
      action={
        !query && (
          <Button asChild variant="outline" className="mt-2">
            <Link to="/upload">Upload a PDF</Link>
          </Button>
        )
      }
    >
      {query
        ? "Try a bank name or part of the file name."
        : "Your scans appear here with their fees found, status and date."}
    </EmptyState>
  );
  const searchBox = (
    <div className="relative min-w-56 flex-1">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint"
        aria-hidden="true"
      />
      <Input
        type="search"
        aria-label="Search by bank or file name"
        placeholder="Search by bank or file name"
        className="h-10 bg-card pl-9"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        maxLength={100}
      />
    </div>
  );

  return (
    <PageBody wide>
      <PageHeader
        title="Analysis History"
        description="Every credit card MITC and loan KFS you have scanned."
        actions={
          <Button asChild>
            <Link to="/upload">
              <Plus aria-hidden="true" /> New Upload
            </Link>
          </Button>
        }
      />

      <div className="hidden md:block">
        <DataTable
          caption="Your analyses"
          columns={columns}
          data={items}
          total={data?.total ?? 0}
          pagination={pagination}
          onPaginationChange={setPagination}
          loading={loading && !data}
          empty={empty}
          toolbar={searchBox}
          getRowId={(row) => row.id}
          wrapRow={(item, row) => (
            <ContextMenu>
              <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
              <RowContextMenu item={item} actions={actions} />
            </ContextMenu>
          )}
        />
      </div>

      <div className="flex flex-col gap-3 md:hidden">
        {searchBox}
        <PhoneList
          items={items}
          loading={loading && !data}
          empty={empty}
          onOpen={actions.open}
        />
        {pages > 1 && (
          <div className="flex items-center justify-between">
            <span className="font-mono text-mono-sm text-faint">
              Page {pagination.pageIndex + 1} of {pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.pageIndex === 0}
                onClick={() =>
                  setPagination((p) => ({ ...p, pageIndex: p.pageIndex - 1 }))
                }
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.pageIndex + 1 >= pages}
                onClick={() =>
                  setPagination((p) => ({ ...p, pageIndex: p.pageIndex + 1 }))
                }
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && !deleting && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this analysis?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.file_name}, its fees and its chat are removed for good.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting && <Spinner />} Delete analysis
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageBody>
  );
}

function RowMenu({
  item,
  actions,
}: {
  item: HistoryItem;
  actions: RowActions;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${item.file_name}`}
        >
          <Ellipsis aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => actions.open(item)}>
          <ExternalLink aria-hidden="true" /> Open
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => actions.ask(item)}
          disabled={item.status !== "done"}
        >
          <MessageSquare aria-hidden="true" /> Ask FeeLens Assistant
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => actions.report(item)}
          disabled={item.status !== "done"}
        >
          <Download aria-hidden="true" /> Download report
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => actions.remove(item)}
        >
          <Trash2 aria-hidden="true" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RowContextMenu({
  item,
  actions,
}: {
  item: HistoryItem;
  actions: RowActions;
}) {
  return (
    <ContextMenuContent className="w-52">
      <ContextMenuItem onSelect={() => actions.open(item)}>
        <ExternalLink aria-hidden="true" /> Open
      </ContextMenuItem>
      <ContextMenuItem
        onSelect={() => actions.report(item)}
        disabled={item.status !== "done"}
      >
        <Download aria-hidden="true" /> Download report
      </ContextMenuItem>
      <ContextMenuItem
        onSelect={() => actions.rerun(item)}
        disabled={item.status !== "done"}
      >
        <RefreshCw aria-hidden="true" /> Re-run
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        variant="destructive"
        onSelect={() => actions.remove(item)}
      >
        <Trash2 aria-hidden="true" /> Delete
      </ContextMenuItem>
    </ContextMenuContent>
  );
}

function PhoneList({
  items,
  loading,
  empty,
  onOpen,
}: {
  items: HistoryItem[];
  loading: boolean;
  empty: ReactNode;
  onOpen: (item: HistoryItem) => void;
}) {
  const reduced = useReducedMotion();
  if (loading)
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  if (items.length === 0)
    return <div className="glow-card rounded-xl border bg-card">{empty}</div>;
  return (
    <AnimatedList
      ariaLabel="Your analyses"
      items={items.map((item) => ({ id: item.id, title: item.file_name }))}
      initialSelectedIndex={-1}
      onItemSelect={(_, index) => onOpen(items[index]!)}
      selectOnHover={false}
      showGradients={false}
      displayScrollbar={false}
      frame={false}
      animation={reduced ? "none" : "slide"}
      animateOnce
      width="100%"
      maxHeight="none"
      radius={8}
      gap={6}
      itemClassName="glow-card"
      accentColor="var(--primary-icon)"
      style={
        {
          "--al-tile": "var(--card)",
          "--al-tile-edge": "var(--border)",
          "--al-tile-highlight": "transparent",
          "--al-tile-shadow": "none",
          "--al-ink": "var(--foreground)",
          "--al-muted": "var(--muted-foreground)",
          "--al-ring-fill": "transparent",
        } as CSSProperties
      }
      renderItem={(_, index) => {
        const item = items[index]!;
        return (
          <span className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5">
            <span className="truncate text-label-md font-medium">
              {item.file_name}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <Badge variant={STATUS[item.status].variant}>
                {STATUS[item.status].label}
              </Badge>
              <span className="font-mono text-mono-sm text-muted-foreground">
                {item.fees_found} / 12 fees
              </span>
              {item.red_flag_count > 0 && (
                <Badge variant="risk">
                  <Flag aria-hidden="true" /> {item.red_flag_count}
                </Badge>
              )}
              <span className="font-mono text-mono-sm text-faint">
                {shortDate(item.created_at)}
              </span>
            </span>
          </span>
        );
      }}
    />
  );
}
