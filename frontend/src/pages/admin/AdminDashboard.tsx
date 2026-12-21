// Admin Overview (Stitch "feelens_ai_admin_control_center"): real numbers from GET /api/admin/stats.
// Loading shows skeletons for at most 15 s; an error or timeout shows the message and a Retry button.
// Review & Correct and Settings are not in the admin sidebar (author's decision 2026-12-22), so they open from here.
import {
  Activity,
  AlertTriangle,
  ClipboardCheck,
  FileText,
  Flag,
  Settings,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import {
  EmptyState,
  LoadError,
  PageBody,
  PageHeader,
  Panel,
  StatCard,
} from "@/components/PageParts";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminData } from "@/lib/admin";
import { publicApi } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Stats {
  total_users: number;
  total_analyses: number;
  failed_analyses: number;
  analyses_per_day: { day: string; count: number }[];
  top_red_flags: { field: string; label: string; count: number }[];
  usage_today: {
    active_llm: string;
    llm_calls: number;
    llm_daily_limit: number | null;
    embeddings: number;
    embedding_daily_limit: number | null;
    note: string;
  };
}

const chartConfig = {
  count: { label: "Analyses", color: "var(--primary-icon)" },
} satisfies ChartConfig;

type Health = { status: string; database: boolean } | null | "error";

const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });

export default function AdminDashboard() {
  const [health, setHealth] = useState<Health>(null);
  useEffect(() => {
    publicApi<{ status: string; database: boolean }>("/health").then(
      setHealth,
      () => setHealth("error"),
    );
  }, []);
  const ok = health && health !== "error" && health.database;
  // Skeletons only on the first load; after an error the last numbers (if any) stay under the error card.
  const { data: stats, error, loading, reload } =
    useAdminData<Stats>("/api/admin/stats");
  const usage = stats?.usage_today;

  return (
    <PageBody wide>
      <PageHeader
        title="Admin Control Center"
        description="Users, analyses per day, free-tier usage and the red flags found most often."
        actions={
          <div className="flex flex-wrap items-center gap-2">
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
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/analyses?view=review">
                <ClipboardCheck aria-hidden="true" /> Review & Correct
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/settings">
                <Settings aria-hidden="true" /> Settings
              </Link>
            </Button>
          </div>
        }
      />

      {error && (
        <LoadError
          title="The admin numbers could not load"
          message={error}
          onRetry={reload}
          retrying={loading}
        />
      )}

      {!(error && !stats) && (
        <>
          <section
            aria-label="Totals"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <StatCard icon={Users} label="Total users" value={stats?.total_users} />
            <StatCard
              icon={FileText}
              label="Total analyses"
              value={stats?.total_analyses}
            />
            <StatCard
              icon={AlertTriangle}
              label="Failed analyses"
              tone="warning"
              value={stats?.failed_analyses}
              progress={
                stats && stats.total_analyses > 0
                  ? stats.failed_analyses / stats.total_analyses
                  : undefined
              }
            />
            <StatCard
              icon={Activity}
              label={`${usage?.active_llm === "groq" ? "Groq" : "Gemini"} calls today`}
              value={usage?.llm_calls}
              progress={
                usage?.llm_daily_limit
                  ? usage.llm_calls / usage.llm_daily_limit
                  : undefined
              }
              note={
                usage
                  ? usage.llm_daily_limit
                    ? `of ${usage.llm_daily_limit.toLocaleString("en-IN")} a day`
                    : "Daily limit not known"
                  : undefined
              }
            />
          </section>

          <section className="grid gap-4 lg:grid-cols-[13fr_7fr]">
            {/* A data panel: no glow or floating dots behind the bars (they read as data points). */}
            <Panel as="article" glow={false} className="flex flex-col gap-4 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="text-headline-md font-semibold">
                    Analyses per day (last 30 days)
                  </h2>
                  <p className="text-label-sm text-faint">
                    Days in India time (Asia/Kolkata)
                  </p>
                </div>
                {stats && (
                  <p className="font-mono text-mono-md text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {stats.analyses_per_day.reduce((n, d) => n + d.count, 0)}
                    </span>{" "}
                    in 30 days
                  </p>
                )}
              </div>
              {stats && stats.analyses_per_day.every((d) => d.count === 0) ? (
                <EmptyState icon={FileText} title="No analyses in the last 30 days" className="h-56 justify-center">
                  The chart fills in as users upload documents.
                </EmptyState>
              ) : stats ? (
                <ChartContainer config={chartConfig} className="h-56 w-full">
                  <BarChart
                    data={stats.analyses_per_day}
                    margin={{ left: -20, right: 4, top: 8 }}
                    accessibilityLayer
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="day"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={dayLabel}
                      minTickGap={24}
                    />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                    <ChartTooltip
                      cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                      content={<DayTooltip />}
                    />
                    <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={28}>
                      <LabelList
                        dataKey="count"
                        position="top"
                        className="fill-foreground font-mono text-xs"
                        formatter={(value: unknown) => (Number(value) > 0 ? String(value) : "")}
                      />
                    </Bar>
                  </BarChart>
                </ChartContainer>
              ) : (
                <Skeleton className="h-56 w-full" />
              )}
            </Panel>
            <Panel as="article" className="flex flex-col gap-4 p-6">
              <div className="flex flex-col gap-1">
                <h2 className="text-headline-md font-semibold">
                  Daily free-tier usage
                </h2>
                <p className="text-label-sm text-faint">
                  Estimated since midnight Pacific time (the Gemini reset)
                </p>
              </div>
              <div className="flex flex-col gap-4">
                <Usage name="LLM calls" used={usage?.llm_calls} limit={usage?.llm_daily_limit} />
                <Usage
                  name="Embeddings"
                  used={usage?.embeddings}
                  limit={usage?.embedding_daily_limit}
                />
              </div>
              {usage && <p className="text-label-sm text-faint">{usage.note}</p>}
            </Panel>
          </section>

          <Panel as="article" className="flex flex-col">
            <div className="flex flex-col gap-1 border-b p-6">
              <h2 className="text-headline-md font-semibold">Top red flags</h2>
              <p className="text-label-sm text-faint">
                Fees flagged most often across all analyses
              </p>
            </div>
            {!stats ? (
              <div className="flex flex-col gap-3 p-6">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-6 w-full" />
                ))}
              </div>
            ) : stats.top_red_flags.length === 0 ? (
              <EmptyState icon={Flag} title="No red flags counted yet">
                A fee is flagged when it is higher than most documents of the
                same kind in our study.
              </EmptyState>
            ) : (
              <ul className="flex flex-col gap-3 p-6">
                {stats.top_red_flags.map((flag) => (
                  <li
                    key={flag.field}
                    className="grid grid-cols-[minmax(0,12rem)_1fr_auto] items-center gap-3"
                  >
                    <span className="truncate text-label-md">{flag.label}</span>
                    <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-border">
                      <span
                        className="block h-full rounded-full bg-destructive"
                        style={{
                          width: `${(flag.count / stats.top_red_flags[0].count) * 100}%`,
                        }}
                      />
                    </span>
                    <span className="font-mono text-mono-md">{flag.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
    </PageBody>
  );
}

/** Hover card for one day: the date and a plain sentence. */
function DayTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: { day: string; count: number } }[];
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-label-sm shadow-md">
      <p className="font-medium">{dayLabel(point.day)}</p>
      <p className="font-mono text-muted-foreground">
        {point.count === 0
          ? "No analyses"
          : `${point.count} ${point.count === 1 ? "analysis" : "analyses"}`}
      </p>
    </div>
  );
}

function Usage({
  name,
  used,
  limit,
}: {
  name: string;
  used: number | undefined;
  limit: number | null | undefined;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-label-sm text-muted-foreground">{name}</span>
      {used === undefined ? (
        <>
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-4 w-24" />
        </>
      ) : (
        <>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-border">
            <span
              className="block h-full rounded-full bg-primary-icon"
              style={{ width: limit ? `${Math.min(100, (used / limit) * 100)}%` : "0%" }}
            />
          </span>
          <span className="font-mono text-mono-sm text-muted-foreground">
            {used.toLocaleString("en-IN")}
            {limit ? ` / ${limit.toLocaleString("en-IN")}` : " (limit not known)"}
          </span>
        </>
      )}
    </div>
  );
}
