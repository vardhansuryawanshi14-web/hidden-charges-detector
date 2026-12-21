// Admin: audit log of every admin change (GET /api/admin/audit-log), as a shadcn Data Table.
import { ScrollText } from "lucide-react";
import { useState } from "react";
import { columnHelper, DataTable } from "@/components/DataTable";
import { EmptyState, PageBody, PageHeader } from "@/components/PageParts";
import { Badge } from "@/components/ui/badge";
import { usePaged, type AuditEntry } from "@/lib/admin";

export default function AuditLog() {
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 25 });
  const { data, loading, error, reload } = usePaged<AuditEntry>(
    "/api/admin/audit-log",
    {},
    pagination.pageIndex,
    pagination.pageSize,
  );
  const [columns] = useState(() => {
    const col = columnHelper<AuditEntry>();
    return col.columns([
      col.accessor("created_at", {
        header: "When",
        sortFn: "datetime",
        cell: (info) => (
          <span className="font-mono text-mono-sm whitespace-nowrap text-muted-foreground">
            {new Date(info.getValue()).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </span>
        ),
      }),
      col.accessor("admin_email", {
        header: "Admin",
        cell: (info) =>
          info.getValue() ?? <span className="text-faint">Deleted user</span>,
      }),
      col.accessor("action", {
        header: "Action",
        cell: (info) => (
          <Badge variant="outline" className="font-mono">
            {info.getValue()}
          </Badge>
        ),
      }),
      col.accessor("target_type", { header: "Target" }),
      col.accessor("details", {
        header: "Details",
        enableSorting: false,
        cell: (info) => (
          <code className="block max-w-md truncate font-mono text-mono-sm text-muted-foreground">
            {info.getValue() ? JSON.stringify(info.getValue()) : "—"}
          </code>
        ),
      }),
    ]);
  });
  return (
    <PageBody wide>
      <PageHeader
        title="Audit Log"
        description="Every change an admin made, newest first."
      />
      <DataTable
        caption="Audit log"
        columns={columns}
        data={data?.items ?? []}
        total={data?.total ?? 0}
        pagination={pagination}
        onPaginationChange={setPagination}
        loading={loading && !data}
        error={error}
        onRetry={reload}
        getRowId={(row) => String(row.id)}
        empty={
          <EmptyState icon={ScrollText} title="No admin changes yet">
            Role changes, blocks, corrections and settings changes appear here.
          </EmptyState>
        }
      />
    </PageBody>
  );
}
