// Admin: Analyses. One page, two tabs (author's decision 2026-12-22): "All analyses" (everyone's, newest first,
// shadcn Data Table with status and "unverified" filters) and "Needs review" (Review & Correct). ?view=review
// opens the second tab, so the Overview button and old /admin/review links land on it.
import { FileSearch } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { columnHelper, DataTable } from "@/components/DataTable";
import { EmptyState, PageBody, PageHeader } from "@/components/PageParts";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ReviewCorrect from "@/pages/admin/ReviewCorrect";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePaged, type AdminAnalysis } from "@/lib/admin";
import { shortDate } from "@/lib/history";

const STATUS = {
  done: ["Done", "verified"],
  processing: ["Processing", "warning"],
  failed: ["Failed", "risk"],
} as const;

export default function AllAnalyses() {
  const [search, setSearch] = useSearchParams();
  const view = search.get("view") === "review" ? "review" : "all";
  const [status, setStatus] = useState("all");
  const [unverified, setUnverified] = useState("all");
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const params: Record<string, string> = {};
  if (status !== "all") params.status = status;
  if (unverified !== "all") params.has_unverified = unverified;
  const { data, loading, error, reload } = usePaged<AdminAnalysis>(
    "/api/admin/analyses",
    params,
    pagination.pageIndex,
    pagination.pageSize,
  );

  const [columns] = useState(() => {
    const col = columnHelper<AdminAnalysis>();
    return col.columns([
      col.accessor("file_name", {
        header: "Document",
        enableHiding: false,
        cell: (info) => (
          <Link
            to={`/analyses/${info.row.original.id}`}
            className="block max-w-64 truncate font-medium hover:underline"
          >
            {info.getValue()}
          </Link>
        ),
      }),
      col.accessor(
        (row) => row.email ?? (row.source === "demo" ? "Demo" : "—"),
        { id: "owner", header: "Owner" },
      ),
      col.accessor("target_variant", {
        header: "Variant",
        cell: (info) =>
          info.getValue() || <span className="text-faint">—</span>,
      }),
      col.accessor("status", {
        header: "Status",
        cell: (info) => {
          const [label, variant] = STATUS[info.row.original.status];
          return <Badge variant={variant}>{label}</Badge>;
        },
      }),
      col.accessor("unverified_fields", {
        header: "Unverified",
        cell: (info) =>
          info.getValue() > 0 ? (
            <Badge variant="warning">{info.getValue()}</Badge>
          ) : (
            <span className="text-faint">0</span>
          ),
      }),
      col.accessor("model", {
        header: "Model",
        cell: (info) => (
          <span className="font-mono text-mono-sm">{info.getValue()}</span>
        ),
      }),
      col.accessor("created_at", {
        header: "Date",
        sortFn: "datetime",
        cell: (info) => (
          <span className="font-mono text-mono-sm text-muted-foreground">
            {shortDate(info.getValue())}
          </span>
        ),
      }),
    ]);
  });

  const reset = () => setPagination((p) => ({ ...p, pageIndex: 0 }));
  return (
    <PageBody wide>
      <PageHeader
        title="Analyses"
        description="Every analysis on the site, and the values that need a human check."
      />
      <Tabs
        value={view}
        onValueChange={(v) =>
          setSearch(v === "review" ? { view: "review" } : {}, { replace: true })
        }
        className="gap-6"
      >
        <TabsList>
          <TabsTrigger value="all">All analyses</TabsTrigger>
          <TabsTrigger value="review">Needs review</TabsTrigger>
        </TabsList>
        <TabsContent value="review">
          <ReviewCorrect />
        </TabsContent>
        <TabsContent value="all">
          <DataTable
            caption="All analyses"
            columns={columns}
            data={data?.items ?? []}
            total={data?.total ?? 0}
            pagination={pagination}
            onPaginationChange={setPagination}
            loading={loading && !data}
            error={error}
            onRetry={reload}
            getRowId={(row) => row.id}
            empty={
              <EmptyState icon={FileSearch} title="No analyses match">
                Change the filters to see more.
              </EmptyState>
            }
            toolbar={
              <>
                <Select
                  value={status}
                  onValueChange={(v) => (setStatus(v), reset())}
                >
                  <SelectTrigger
                    aria-label="Filter by status"
                    className="h-10 w-44 bg-card"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="done">Done</SelectItem>
                    <SelectItem value="processing">Processing</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={unverified}
                  onValueChange={(v) => (setUnverified(v), reset())}
                >
                  <SelectTrigger
                    aria-label="Filter by unverified values"
                    className="h-10 w-56 bg-card"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any verification</SelectItem>
                    <SelectItem value="true">Has unverified values</SelectItem>
                    <SelectItem value="false">All values verified</SelectItem>
                  </SelectContent>
                </Select>
              </>
            }
          />
        </TabsContent>
      </Tabs>
    </PageBody>
  );
}
