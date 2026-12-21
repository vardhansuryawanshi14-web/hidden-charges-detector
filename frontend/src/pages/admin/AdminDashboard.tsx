// Rebuilt from the Stitch "feelens_ai_admin_control_center" screen. Cards show skeletons until GET /api/admin/stats is
// connected with sign-in; no made-up numbers. The pipeline status is live now (public GET /health).
import { Activity, AlertTriangle, FileText, Flag, Users } from "lucide-react";
import { useEffect, useState, type ComponentType } from "react";
import {
  EmptyState,
  PageBody,
  PageHeader,
  Panel,
} from "@/components/PageParts";
import { Skeleton } from "@/components/ui/skeleton";
import { publicApi } from "@/lib/api";
import { cn } from "@/lib/utils";

// The four totals GET /api/admin/stats returns (Stitch's "pending reviews" and "latency" are not measured).
const KPIS: {
  label: string;
  icon: ComponentType<{ className?: string }>;
  amber?: boolean;
}[] = [
  { label: "Total users", icon: Users },
  { label: "Total analyses", icon: FileText },
  { label: "Failed analyses", icon: AlertTriangle, amber: true },
  { label: "Gemini calls today", icon: Activity },
];

type Health = { status: string; database: boolean } | null | "error";

export default function AdminDashboard() {
  const [health, setHealth] = useState<Health>(null);
  useEffect(() => {
    publicApi<{ status: string; database: boolean }>("/health").then(
      setHealth,
      () => setHealth("error"),
    );
  }, []);
  const ok = health && health !== "error" && health.database;

  return (
    <PageBody wide>
      <PageHeader
        title="Admin Control Center"
        description="Users, analyses per day, free-tier usage and the red flags found most often."
        actions={
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3 py-1 text-label-sm",
              health === null
                ? "border bg-card text-faint"
                : ok
                  ? "bg-primary-container text-on-primary-container"
                  : "bg-error-container text-on-error-container",
            )}
            aria-live="polite"
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                health === null
                  ? "bg-faint"
                  : ok
                    ? "bg-primary"
                    : "bg-destructive",
              )}
              aria-hidden="true"
            />
            {health === null
              ? "Checking backend…"
              : ok
                ? "Backend and database: online"
                : "Backend or database offline"}
          </span>
        }
      />

      <section
        aria-label="Totals"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {KPIS.map((kpi) => (
          <Panel
            key={kpi.label}
            as="article"
            className="flex flex-col gap-3 p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-label-md text-muted-foreground">
                {kpi.label}
              </h2>
              <kpi.icon
                className={cn(
                  "size-4",
                  kpi.amber ? "text-warning" : "text-faint",
                )}
                aria-hidden="true"
              />
            </div>
            <Skeleton className="h-8 w-20" />
          </Panel>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[13fr_7fr]">
        <Panel as="article" className="flex flex-col gap-4 p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-headline-md font-semibold">
              Analyses per day (last 30 days)
            </h2>
            <p className="text-label-sm text-faint">
              Days in India time (Asia/Kolkata)
            </p>
          </div>
          <Skeleton className="h-56 w-full" />
        </Panel>
        <Panel as="article" className="flex flex-col gap-4 p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-headline-md font-semibold">
              Daily free-tier usage
            </h2>
            <p className="text-label-sm text-faint">
              Gemini calls and embeddings since midnight Pacific time
            </p>
          </div>
          <div className="flex flex-col gap-4">
            {["Gemini calls", "Embeddings (limit 1,000 / day)"].map((name) => (
              <div key={name} className="flex flex-col gap-2">
                <span className="text-label-sm text-muted-foreground">
                  {name}
                </span>
                <Skeleton className="h-2 w-full rounded-full" />
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <Panel as="article" className="flex flex-col">
        <div className="flex flex-col gap-1 border-b p-6">
          <h2 className="text-headline-md font-semibold">Top red flags</h2>
          <p className="text-label-sm text-faint">
            Fees flagged most often across all analyses
          </p>
        </div>
        <EmptyState icon={Flag} title="No red flags counted yet">
          A fee is flagged when it is higher than most documents of the same
          kind in our study.
        </EmptyState>
      </Panel>
    </PageBody>
  );
}
