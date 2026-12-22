// Rebuilt from the Stitch "feelens_ai_dashboard" screen, wired to GET /api/analyses.
// shadcn Card stat tiles (real counts from the user's own analyses), quick upload, recent analyses.
import { FileSearch, Flag, ListChecks, ScanSearch } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "@/lib/toast";
import {
  EmptyState,
  PageBody,
  PageHeader,
  Panel,
  StatCard,
} from "@/components/PageParts";
import { checkPdf, PdfDropzone } from "@/components/PdfDropzone";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/context/AuthContext";
import { errorText } from "@/lib/admin";
import {
  listAnalyses,
  shortDate,
  type HistoryItem,
  type Page,
} from "@/lib/history";

const RECENT = 5;
// The API returns at most 50 rows per page; the stat tiles count those.
const COUNTED = 50;

export default function Dashboard() {
  const navigate = useNavigate();
  const auth = useAuth();
  const firstName =
    auth.status === "signed-in" ? auth.profile.name.split(" ")[0] : null;
  const [data, setData] = useState<Page<HistoryItem> | null>(null);

  useEffect(() => {
    listAnalyses(0, COUNTED, "").then(setData, (caught) =>
      toast.error("Your analyses could not load", {
        description: errorText(caught),
      }),
    );
  }, []);

  const items = data?.items ?? [];
  const counted =
    items.length < (data?.total ?? 0) ? ` in your last ${items.length}` : "";
  const done = items.filter((i) => i.status === "done").length;
  const fees = items.reduce((sum, i) => sum + i.fees_found, 0);
  const flags = items.reduce((sum, i) => sum + i.red_flag_count, 0);
  // Thin progress lines: finished share, share of the 12 fees found, share of fees flagged.
  const share = (part: number, whole: number) => (whole ? part / whole : 0);
  const stats = [
    {
      icon: ScanSearch,
      title: "Analyses",
      value: data?.total,
      note: `${done} finished${counted}`,
      progress: share(done, items.length),
    },
    {
      icon: ListChecks,
      title: "Fees found",
      value: data && fees,
      note: `Of 12 fees per finished document${counted}`,
      progress: share(fees, done * 12),
    },
    {
      icon: Flag,
      title: "Red flags",
      value: data && flags,
      note: `Fees higher than most cards${counted}`,
      progress: share(flags, fees),
      tone: "warning" as const,
    },
  ];

  return (
    <PageBody>
      {auth.status === "loading" ? (
        <Skeleton className="h-14 w-72" />
      ) : (
        <PageHeader
          title={firstName ? `Welcome back, ${firstName}` : "Dashboard"}
          description="Review your recent bank document scans or upload a new agreement."
        />
      )}

      <section aria-label="Your numbers" className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <StatCard
            key={stat.title}
            icon={stat.icon}
            label={stat.title}
            value={data ? stat.value : undefined}
            note={stat.note}
            progress={data ? stat.progress : undefined}
            tone={stat.tone}
          />
        ))}
      </section>

      <section aria-label="Quick upload">
        <PdfDropzone
          compact
          onFile={(file) => {
            const error = checkPdf(file);
            if (error) toast.error(error);
            else navigate("/upload", { state: { file } });
          }}
        />
      </section>

      <section aria-labelledby="recent-title" className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 id="recent-title" className="text-headline-md font-semibold">
            Recent Analyses
          </h2>
          <Link
            to="/history"
            className="text-label-md text-muted-foreground hover:text-foreground"
          >
            View all
          </Link>
        </div>
        <Panel glow={false} className="overflow-hidden">
          {data === null ? (
            <div className="flex flex-col gap-2 p-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState icon={FileSearch} title="No analyses yet">
              Upload a credit card MITC or loan KFS PDF. Each analysis you run
              is listed here.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <caption className="sr-only">Your latest analyses</caption>
                <TableHeader>
                  <TableRow className="bg-background hover:bg-background">
                    {[
                      "Document",
                      "Variant",
                      "Fees found",
                      "Red flags",
                      "Date",
                    ].map((name) => (
                      <TableHead
                        key={name}
                        className="px-6 text-label-sm text-faint"
                      >
                        {name}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.slice(0, RECENT).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="px-6">
                        <Link
                          to={`/analyses/${item.id}`}
                          className="block max-w-64 truncate font-medium hover:underline"
                        >
                          {item.file_name}
                        </Link>
                      </TableCell>
                      <TableCell className="px-6 text-muted-foreground">
                        {item.target_variant ?? "—"}
                      </TableCell>
                      <TableCell className="px-6 font-mono">
                        {item.fees_found} / 12
                      </TableCell>
                      <TableCell className="px-6">
                        {item.red_flag_count > 0 ? (
                          <Badge variant="risk">{item.red_flag_count}</Badge>
                        ) : (
                          <span className="text-faint">None</span>
                        )}
                      </TableCell>
                      <TableCell className="px-6 font-mono text-mono-sm text-muted-foreground">
                        {shortDate(item.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Panel>
      </section>
    </PageBody>
  );
}
