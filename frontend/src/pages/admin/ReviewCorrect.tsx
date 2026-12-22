// Admin: Review & Correct (Stitch "feelens_ai_admin_review_correct", human-in-the-loop correction).
// Shown as the "Needs review" tab of the Analyses page (author's decision 2026-12-22: one analyses page).
// Queue = analyses with values whose quote was not found (GET /api/admin/analyses?has_unverified=true); each such
// value is shown next to its quote; saving calls PATCH /api/admin/fields/{id} (the AI value is kept, the correction
// is shown to the user, red flags and summary are rebuilt). History = field.correct rows of the audit log.
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  History,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "@/lib/toast";
import { EmptyState, LoadError, Panel } from "@/components/PageParts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  errorText,
  useAdminData,
  usePaged,
  type AdminAnalysis,
  type AuditEntry,
} from "@/lib/admin";
import type { Analysis } from "@/lib/analysis";
import { api } from "@/lib/api";
import type { Page } from "@/lib/history";

const toReview = (analysis: Analysis | null) =>
  (analysis?.fields ?? []).filter(
    (f) =>
      !f.verified && f.value_raw !== "NOT_PRESENT" && !f.corrected_by_admin,
  );

export default function ReviewCorrect() {
  const queue = usePaged<AdminAnalysis>(
    "/api/admin/analyses",
    { has_unverified: "true" },
    0,
    50,
  );
  const items = queue.data?.items ?? [];
  const [at, setAt] = useState({ analysis: 0, field: 0 });
  const current = items[at.analysis];
  const doc = useAdminData<Analysis>(
    current ? `/api/analyses/${current.id}` : null,
  );
  const fields = toReview(doc.data?.id === current?.id ? doc.data : null);
  const field = fields[Math.min(at.field, fields.length - 1)];
  const history = useAdminData<Page<AuditEntry>>(
    "/api/admin/audit-log?page_size=100",
  );
  const corrections = (history.data?.items ?? []).filter(
    (e) => e.action === "field.correct",
  );

  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => setValue(""), [field?.id]);

  // An analysis with nothing left to review (all corrected) moves on by itself.
  useEffect(() => {
    if (
      doc.data &&
      doc.data.id === current?.id &&
      fields.length === 0 &&
      at.analysis < items.length - 1
    )
      setAt({ analysis: at.analysis + 1, field: 0 });
  }, [doc.data, current?.id, fields.length, at.analysis, items.length]);

  const next = () =>
    at.field + 1 < fields.length
      ? setAt({ ...at, field: at.field + 1 })
      : at.analysis + 1 < items.length &&
        setAt({ analysis: at.analysis + 1, field: 0 });
  const previous = () =>
    at.field > 0
      ? setAt({ ...at, field: at.field - 1 })
      : at.analysis > 0 && setAt({ analysis: at.analysis - 1, field: 0 });
  const hasNext =
    at.field + 1 < fields.length || at.analysis + 1 < items.length;
  const hasPrevious = at.field > 0 || at.analysis > 0;

  async function save(corrected: string) {
    if (!field) return;
    setSaving(true);
    try {
      await api(`/api/admin/fields/${field.id}`, {
        method: "PATCH",
        body: JSON.stringify({ corrected_value: corrected }),
      });
      toast.success("Correction saved", {
        description: `${field.label}: ${corrected}`,
      });
      setAt({ ...at, field: 0 });
      doc.reload();
      history.reload();
    } catch (caught) {
      toast.error("The correction was not saved", {
        description: errorText(caught),
      });
    } finally {
      setSaving(false);
    }
  }

  const error = queue.error ?? doc.error;
  const retry = () => (queue.error ? queue.reload() : doc.reload());
  const waiting = !queue.data || (current && doc.data?.id !== current.id);
  const empty = queue.data && items.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-body-md text-muted-foreground">
          Values whose quote was not found in the document. Compare each with
          the document text and correct it. The original value is kept; the
          correction is shown to the user.
        </p>
        <div className="flex items-center gap-2">
          <span className="font-mono text-mono-sm text-faint">
            {empty
              ? "Queue empty"
              : queue.data
                ? `Document ${at.analysis + 1} of ${items.length}${fields.length ? ` · value ${Math.min(at.field, fields.length - 1) + 1} of ${fields.length}` : ""}`
                : "Loading…"}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous item"
            disabled={!hasPrevious}
            onClick={previous}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next item"
            disabled={!hasNext}
            onClick={next}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>

      {error ? (
        <LoadError
          title="The review queue could not load"
          message={error}
          onRetry={retry}
          retrying={queue.loading || doc.loading}
        />
      ) : empty || (!waiting && !field) ? (
        <Panel as="section">
          <EmptyState icon={ClipboardCheck} title="Nothing to review">
            Every value has a matching quote or was already corrected. New
            unverified values appear here.
          </EmptyState>
        </Panel>
      ) : (
        <section className="grid items-start gap-4 lg:grid-cols-2">
          <Panel as="article" className="flex flex-col gap-5 p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-headline-md font-semibold">
                AI extraction & correction
              </h2>
              {field ? (
                <Badge variant="warning">Unverified</Badge>
              ) : (
                <Skeleton className="h-6 w-28 rounded-full" />
              )}
            </div>
            <div className="flex flex-col gap-2 rounded-lg border bg-background p-4">
              <span className="text-label-sm text-faint">
                {field ? field.label : "AI-extracted value"}
              </span>
              {field ? (
                <p className="font-mono text-title-md font-semibold break-words">
                  {field.value_raw}
                </p>
              ) : (
                <Skeleton className="h-7 w-1/2" />
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Label
                htmlFor="corrected"
                className="text-label-md text-muted-foreground"
              >
                Corrected value
              </Label>
              <Input
                id="corrected"
                disabled={!field || saving}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Type the value exactly as the document states it, or NOT_PRESENT"
                className="bg-background"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={!field || saving || !value.trim()}
                onClick={() => save(value.trim())}
              >
                {saving ? <Spinner /> : <Check aria-hidden="true" />} Save
                correction
              </Button>
              <Button
                variant="outline"
                disabled={!field || saving}
                onClick={() => field && save(field.value_raw)}
              >
                Mark as correct
              </Button>
            </div>
          </Panel>

          <Panel as="article" className="flex flex-col gap-4 p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-headline-md font-semibold">
                Source document quote
              </h2>
              {field ? (
                <Badge variant="outline">
                  {field.page ? `Page ${field.page}` : "No page"}
                </Badge>
              ) : (
                <Skeleton className="h-6 w-20 rounded-full" />
              )}
            </div>
            <div className="flex flex-col gap-3 rounded-lg border bg-background p-5">
              {field ? (
                <>
                  <span className="text-label-sm text-faint">
                    {current?.file_name}
                    {current?.target_variant
                      ? ` · ${current.target_variant}`
                      : ""}
                  </span>
                  <p className="text-body-md italic">
                    {field.quote
                      ? `“${field.quote}”`
                      : "The AI gave no quote for this value."}
                  </p>
                  <p className="text-label-sm text-faint">
                    This quote was not found word for word in the document text.
                  </p>
                </>
              ) : (
                <>
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-4/5" />
                </>
              )}
            </div>
            {current && (
              <Button asChild variant="ghost" size="sm" className="self-start">
                <Link to={`/analyses/${current.id}`}>
                  Open the full analysis
                </Link>
              </Button>
            )}
          </Panel>
        </section>
      )}

      <Panel glow={false} as="article" className="overflow-hidden">
        <div className="flex flex-col gap-1 border-b p-6">
          <h2 className="text-headline-md font-semibold">Correction history</h2>
          <p className="text-label-sm text-faint">
            From the admin audit log (latest 100 admin changes)
          </p>
        </div>
        {history.error ? (
          <LoadError
            message={history.error}
            onRetry={history.reload}
            retrying={history.loading}
            className="m-4"
          />
        ) : !history.data ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : corrections.length === 0 ? (
          <EmptyState icon={History} title="No corrections yet" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <caption className="sr-only">Correction history</caption>
              <TableHeader>
                <TableRow className="bg-background hover:bg-background">
                  {["Time", "Admin", "Field", "AI value → correction"].map(
                    (name) => (
                      <TableHead
                        key={name}
                        className="px-6 text-label-sm whitespace-nowrap text-faint"
                      >
                        {name}
                      </TableHead>
                    ),
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {corrections.map((entry) => {
                  const d = (entry.details ?? {}) as Record<
                    string,
                    string | null
                  >;
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="px-6 font-mono text-mono-sm whitespace-nowrap text-muted-foreground">
                        {new Date(entry.created_at).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </TableCell>
                      <TableCell className="px-6">
                        {entry.admin_email ?? "Deleted user"}
                      </TableCell>
                      <TableCell className="px-6 font-mono text-mono-sm">
                        {d.field_key}
                      </TableCell>
                      <TableCell className="max-w-md px-6 text-mono-sm">
                        <span className="text-muted-foreground">
                          {d.value_raw}
                        </span>{" "}
                        →{" "}
                        <span className="font-medium">{d.new_correction}</span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>
    </div>
  );
}
