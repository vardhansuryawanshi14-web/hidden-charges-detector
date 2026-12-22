// Rebuilt from the Stitch "feelens_ai_compare" screen. Two shadcn Combobox pickers over your analyses
// (GET /api/analyses), then POST /api/compare: both values per fee and which one is cheaper.
import { ArrowLeftRight, Scale } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "@/lib/toast";
import { Combobox } from "@/components/Combobox";
import {
  EmptyState,
  PageBody,
  PageHeader,
  Panel,
} from "@/components/PageParts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { errorText } from "@/lib/admin";
import { NOT_PRESENT } from "@/lib/analysis";
import { api } from "@/lib/api";
import { listAnalyses, shortDate, type HistoryItem } from "@/lib/history";
import { rupees } from "@/lib/money";
import { cn } from "@/lib/utils";

interface CompareResult {
  analyses: { id: string; file_name: string; target_variant: string | null }[];
  fields: {
    field: string;
    label: string;
    values: [string, string];
    cheaper: "first" | "second" | "same" | "not comparable";
  }[];
  first_cheaper: number;
  second_cheaper: number;
}

export default function Compare() {
  const [params] = useSearchParams();
  const [options, setOptions] = useState<HistoryItem[] | null>(null);
  const [first, setFirst] = useState(params.get("first") ?? "");
  const [second, setSecond] = useState("");
  const [result, setResult] = useState<CompareResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listAnalyses(0, 50, "").then(
      (page) => setOptions(page.items.filter((item) => item.status === "done")),
      (caught) => {
        setOptions([]);
        toast.error("Your analyses could not load", {
          description: errorText(caught),
        });
      },
    );
  }, []);

  const choices = (options ?? []).map((item) => ({
    value: item.id,
    label: item.file_name,
    hint: [item.target_variant, shortDate(item.created_at)]
      .filter(Boolean)
      .join(" · "),
  }));

  const run = async () => {
    setBusy(true);
    try {
      setResult(
        await api<CompareResult>("/api/compare", {
          method: "POST",
          body: JSON.stringify({ analysis_ids: [first, second] }),
        }),
      );
    } catch (caught) {
      toast.error("The comparison did not work", {
        description: errorText(caught),
      });
    } finally {
      setBusy(false);
    }
  };

  const name = (i: 0 | 1) => (result ? result.analyses[i]!.file_name : "");
  return (
    <PageBody wide>
      <PageHeader
        title="Compare Two Cards"
        description="Pick two of your analyses to see, fee by fee, which one costs less."
      />
      <Panel className="flex flex-col gap-4 p-6 md:flex-row md:items-end">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="first">First analysis</Label>
          <Combobox
            id="first"
            options={choices.filter((c) => c.value !== second)}
            value={first}
            onChange={setFirst}
            placeholder={options ? "Choose an analysis" : "Loading…"}
            disabled={!options}
          />
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Swap the two analyses"
          onClick={() => {
            setFirst(second);
            setSecond(first);
          }}
          className="self-center md:mb-0.5"
        >
          <ArrowLeftRight aria-hidden="true" />
        </Button>
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="second">Second analysis</Label>
          <Combobox
            id="second"
            options={choices.filter((c) => c.value !== first)}
            value={second}
            onChange={setSecond}
            placeholder={options ? "Choose an analysis" : "Loading…"}
            disabled={!options}
          />
        </div>
        <Button
          onClick={run}
          disabled={!first || !second || first === second || busy}
          className="h-10"
        >
          {busy ? <Spinner /> : <Scale aria-hidden="true" />} Compare
        </Button>
      </Panel>

      {result ? (
        <Panel glow={false} className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b px-6 py-4">
            <span className="text-label-md font-medium">
              Cheaper fee by fee:
            </span>
            <Badge
              variant={
                result.first_cheaper >= result.second_cheaper
                  ? "verified"
                  : "outline"
              }
            >
              {name(0)} · {result.first_cheaper}
            </Badge>
            <Badge
              variant={
                result.second_cheaper >= result.first_cheaper
                  ? "verified"
                  : "outline"
              }
            >
              {name(1)} · {result.second_cheaper}
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <caption className="sr-only">
                Fees of both analyses; the cheaper value is marked
              </caption>
              <TableHeader>
                <TableRow className="bg-background hover:bg-background">
                  <TableHead className="px-6 text-label-sm text-faint">
                    Fee
                  </TableHead>
                  <TableHead className="text-label-sm text-faint">
                    {name(0)}
                  </TableHead>
                  <TableHead className="pr-6 text-label-sm text-faint">
                    {name(1)}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.fields.map((row) => (
                  <TableRow key={row.field}>
                    <TableCell className="px-6">{row.label}</TableCell>
                    {([0, 1] as const).map((i) => {
                      const cheaper =
                        row.cheaper === (i === 0 ? "first" : "second");
                      const value = row.values[i];
                      return (
                        <TableCell
                          key={i}
                          className={cn(
                            "font-mono text-mono-sm",
                            i === 1 && "pr-6",
                            cheaper && "text-primary-text",
                          )}
                        >
                          {value === NOT_PRESENT ? (
                            <span className="text-faint">Not stated</span>
                          ) : (
                            rupees(value)
                          )}
                          {cheaper && (
                            <span className="ml-2 font-sans text-label-sm">
                              Cheaper
                            </span>
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>
      ) : (
        <Panel>
          <EmptyState
            icon={Scale}
            title={
              options?.length === 0
                ? "Analyze two documents first"
                : "Pick two analyses"
            }
          >
            {options?.length === 0
              ? "Finished analyses appear in the pickers."
              : "Fees that cannot be compared as numbers are shown side by side without a winner."}
          </EmptyState>
        </Panel>
      )}
    </PageBody>
  );
}
