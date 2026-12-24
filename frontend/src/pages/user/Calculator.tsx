// Cost calculator: pick a finished analysis, enter amounts, POST /api/analyses/{id}/calculate (src/costs.py).
// All arithmetic happens in the backend, with the fees found in that document. A fee that is missing or unclear
// is shown as "Not available" with the reason, never as a number. The chosen analysis lives in the address
// (?analysis=<id>), so Results can link here and a reload keeps it.
import {
  Calculator as CalcIcon,
  Info,
  Minus,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Combobox } from "@/components/Combobox";
import {
  EmptyState,
  LoadError,
  PageBody,
  PageHeader,
  Panel,
} from "@/components/PageParts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { errorText } from "@/lib/admin";
import { getAnalysis, NOT_PRESENT, type Analysis } from "@/lib/analysis";
import { api } from "@/lib/api";
import { useFinishedAnalyses } from "@/lib/history";
import { rupees } from "@/lib/money";
import { toast } from "@/lib/toast";

interface CostLine {
  item: string;
  status: "ok" | "cannot calculate";
  cost: number | null;
  formula: string | null;
  reason: string | null;
}
interface Estimate {
  lines: CostLine[];
  total_known: number;
  note: string;
}

/** The fees the backend uses for these scenarios (src/costs.py, calculate). */
const USED = [
  "late_payment_fee",
  "interest_rate",
  "penal_charges",
  "cash_advance_fee",
  "foreclosure_charge",
];
const EMPTY = { amount: "", months: 0, cash: "", closure: false };
const MAX_AMOUNT = 100_000_000; // Rs. 10 crore: catches typing mistakes
const MAX_MONTHS = 24;

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Backend formula for display: ₹ with commas, "2 months". The backend shortens big amounts (1.5e+06), so the
 *  amount the user typed is put back in full. */
function readable(line: CostLine, amount: number, cash: number) {
  const base = line.item.startsWith("Cash") ? cash : amount;
  return (line.formula ?? "")
    .replace(/^(higher of )?[\d.]+(?:e\+\d+)?(?= ×)/, (_, start = "") => start + inr(base))
    .replace(/Rs\. ([\d.]+)/g, (_, n: string) => inr(Number(n)))
    .replace(/(\d+) month\(s\)/, (_, n: string) => `${n} ${n === "1" ? "month" : "months"}`);
}

const sentence = (text: string) =>
  rupees(text.charAt(0).toUpperCase() + text.slice(1));

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; analysis: Analysis };

export default function Calculator() {
  const [params, setParams] = useSearchParams();
  const id = params.get("analysis") ?? "";
  const { choices, failed } = useFinishedAnalyses();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [result, setResult] = useState<Estimate | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    let live = true;
    setLoad({ status: "loading" });
    setResult(null);
    getAnalysis(id).then(
      (analysis) =>
        live &&
        setLoad(
          analysis.status === "done"
            ? { status: "ready", analysis }
            : { status: "error", message: "This analysis is not finished." },
        ),
      (caught) =>
        live && setLoad({ status: "error", message: errorText(caught) }),
    );
    return () => {
      live = false;
    };
  }, [id, attempt]);

  // A changed input makes the old estimate wrong, so it disappears until the next Calculate.
  const set = (patch: Partial<typeof EMPTY>) => {
    setForm({ ...form, ...patch });
    setResult(null);
  };

  const analysis = id && load.status === "ready" ? load.analysis : null;
  const amount = Number(form.amount);
  const cash = Number(form.cash);
  const hasScenario = form.months > 0 || cash > 0 || form.closure;

  const options = [...(choices ?? [])];
  // Opened from Results with an analysis older than the newest 50: still show its name.
  if (analysis && !options.some((option) => option.value === analysis.id))
    options.push({ value: analysis.id, label: analysis.file_name, hint: "" });

  const calculate = async (event: FormEvent) => {
    event.preventDefault();
    if (!analysis || !hasScenario) return;
    setBusy(true);
    try {
      setResult(
        await api<Estimate>(`/api/analyses/${analysis.id}/calculate`, {
          method: "POST",
          body: JSON.stringify({
            amount: amount || null,
            months_late: form.months,
            cash_withdrawal: cash || null,
            early_closure: form.closure,
          }),
        }),
      );
    } catch (caught) {
      toast.error("The costs could not be calculated", {
        description: errorText(caught),
      });
    } finally {
      setBusy(false);
    }
  };

  if (choices?.length === 0 && !failed && !id)
    return (
      <PageBody>
        <Header />
        <Panel>
          <EmptyState
            icon={CalcIcon}
            title="Analyze a document first"
            action={
              <Button asChild>
                <Link to="/upload">Upload a PDF</Link>
              </Button>
            }
          >
            The calculator uses the fees found in one of your documents.
          </EmptyState>
        </Panel>
      </PageBody>
    );

  return (
    <PageBody wide>
      <Header />
      <div className="grid items-start gap-6 lg:grid-cols-[9fr_11fr] [&>*]:min-w-0">
        <Panel className="p-6">
          <form onSubmit={calculate}>
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-6">
              <div className="flex flex-col gap-2">
                <Label htmlFor="analysis">Analysis</Label>
                <Combobox
                  id="analysis"
                  options={options}
                  value={id}
                  onChange={(value) =>
                    setParams({ analysis: value }, { replace: true })
                  }
                  placeholder={choices ? "Choose an analysis" : "Loading…"}
                  disabled={!choices || busy}
                />
                {analysis?.target_variant && (
                  <p className="text-label-sm text-muted-foreground">
                    Fees for: {analysis.target_variant}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="amount">Amount you owe or loan amount (₹)</Label>
                <Input
                  id="amount"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={MAX_AMOUNT}
                  step="any"
                  required={form.months > 0 || form.closure}
                  value={form.amount}
                  onChange={(e) => set({ amount: e.target.value })}
                  className="h-10 bg-background font-mono"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <span id="months-label" className="text-label-md font-medium">
                  Months late
                </span>
                <div
                  className="flex items-center gap-2"
                  role="group"
                  aria-labelledby="months-label"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-10"
                    aria-label="One month fewer"
                    disabled={form.months === 0}
                    onClick={() => set({ months: form.months - 1 })}
                  >
                    <Minus aria-hidden="true" />
                  </Button>
                  <span
                    className="w-20 text-center font-mono text-mono-md"
                    aria-live="polite"
                  >
                    {form.months} {form.months === 1 ? "month" : "months"}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-10"
                    aria-label="One month more"
                    disabled={form.months === MAX_MONTHS}
                    onClick={() => set({ months: form.months + 1 })}
                  >
                    <Plus aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="cash">Cash withdrawn with the card (₹)</Label>
                <Input
                  id="cash"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={MAX_AMOUNT}
                  step="any"
                  value={form.cash}
                  onChange={(e) => set({ cash: e.target.value })}
                  className="h-10 bg-background font-mono"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="closure">Close the loan early</Label>
                  <span
                    id="closure-hint"
                    className="text-label-sm text-muted-foreground"
                  >
                    Adds the foreclosure charge on the amount above
                  </span>
                </div>
                <Switch
                  id="closure"
                  aria-describedby="closure-hint"
                  checked={form.closure}
                  onCheckedChange={(closure) => set({ closure })}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex gap-3">
                  <Button
                    type="submit"
                    className="h-10 flex-1"
                    disabled={!analysis || !hasScenario}
                    aria-describedby="calculate-hint"
                  >
                    {busy ? <Spinner /> : <CalcIcon aria-hidden="true" />}{" "}
                    Calculate
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10"
                    onClick={() => set(EMPTY)}
                  >
                    Clear
                  </Button>
                </div>
                <p
                  id="calculate-hint"
                  className="text-label-sm text-muted-foreground"
                >
                  {!id
                    ? "Choose an analysis to start."
                    : !hasScenario
                      ? "Add months late, a cash withdrawal or early closure."
                      : ""}
                </p>
              </div>
            </fieldset>
          </form>
        </Panel>

        <div className="flex flex-col gap-6" aria-live="polite">
          {!id ? (
            <Panel>
              <EmptyState icon={CalcIcon} title="Choose an analysis">
                You will see which of its fees can be used, then the estimated
                costs.
              </EmptyState>
            </Panel>
          ) : load.status === "loading" ? (
            <Skeleton className="h-80 rounded-xl" />
          ) : load.status === "error" ? (
            <LoadError
              title="This analysis could not load"
              message={load.message}
              onRetry={() => setAttempt((n) => n + 1)}
            />
          ) : (
            <>
              {result && (
                <EstimatePanel result={result} amount={amount} cash={cash} />
              )}
              <FeesUsed analysis={load.analysis} />
            </>
          )}
        </div>
      </div>
    </PageBody>
  );
}

const Header = () => (
  <PageHeader
    title="Cost Calculator"
    description="Estimate what paying late, withdrawing cash or closing a loan early would cost, using the fees found in one of your documents."
  />
);

function EstimatePanel({
  result,
  amount,
  cash,
}: {
  result: Estimate;
  amount: number;
  cash: number;
}) {
  const missing = result.lines.filter((line) => line.cost === null).length;
  const none = missing === result.lines.length;
  return (
    <Panel aria-labelledby="estimate-title">
      <div className="flex flex-col gap-1 border-b p-6">
        <h2 id="estimate-title" className="text-label-md text-muted-foreground">
          Estimated extra cost
        </h2>
        <p className="font-mono text-display-sm font-semibold break-words">
          {none ? "Not available" : inr(result.total_known)}
        </p>
        {missing > 0 && (
          <p className="flex items-start gap-2 text-body-md text-warning">
            <TriangleAlert
              className="mt-1 size-4 shrink-0"
              aria-hidden="true"
            />
            {none
              ? "None of these costs can be worked out from this document."
              : `${missing} of ${result.lines.length} costs could not be worked out and ${missing === 1 ? "is" : "are"} not in this total. The real cost may be higher.`}
          </p>
        )}
      </div>
      <ul className="divide-y">
        {result.lines.map((line) => (
          <li key={line.item} className="flex flex-col gap-1 px-6 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="text-body-md font-medium">{line.item}</span>
              {line.cost === null ? (
                <span className="text-label-md text-warning">
                  Not available
                </span>
              ) : (
                <span className="font-mono text-mono-md font-medium">
                  {inr(line.cost)}
                </span>
              )}
            </div>
            <p className="text-label-sm text-muted-foreground">
              {line.cost === null
                ? sentence(line.reason ?? "")
                : readable(line, amount, cash)}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex items-start gap-2 border-t px-6 py-4 text-label-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          {result.note} Late fees often depend on the size of the bill. The
          highest amount found is used, so a small bill may cost less.
        </p>
      </div>
    </Panel>
  );
}

function FeesUsed({ analysis }: { analysis: Analysis }) {
  const fields = analysis.fields.filter((f) => USED.includes(f.field_key));
  return (
    <Panel aria-labelledby="fees-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-6 py-4">
        <h2 id="fees-title" className="text-title-md font-semibold">
          Fees used from this document
        </h2>
        <Link
          to={`/analyses/${analysis.id}`}
          className="rounded-sm text-label-md underline underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring"
        >
          Open results
        </Link>
      </div>
      <ul className="divide-y">
        {fields.map((f) => {
          const missing = f.value === NOT_PRESENT;
          return (
            <li key={f.id} className="flex flex-col gap-1 px-6 py-4">
              <span className="text-label-md text-muted-foreground">
                {f.label}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {missing ? (
                  <span className="text-body-md">
                    Not available: not in the document
                  </span>
                ) : (
                  <>
                    <span className="min-w-0 font-mono text-mono-md break-words">
                      {f.not_applicable ? f.value : rupees(f.value)}
                    </span>
                    {f.page && (
                      <Badge variant="outline" className="font-mono">
                        p{f.page}
                      </Badge>
                    )}
                    {f.corrected_by_admin ? (
                      <Badge variant="secondary">Corrected by a reviewer</Badge>
                    ) : (
                      !f.verified && (
                        <Badge variant="warning">Unverified: check the PDF</Badge>
                      )
                    )}
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
