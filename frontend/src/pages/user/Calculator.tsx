// Rebuilt from the Stitch "feelens_ai_hidden_cost_calculator" screen. The inputs work now; the cost breakdown comes from
// POST /api/analyses/{id}/calculate (charges extracted from that document) once sign-in is connected.
import { Calculator as CalcIcon, Info, Minus, Plus } from "lucide-react";
import { useState } from "react";
import {
  EmptyState,
  PageBody,
  PageHeader,
  Panel,
} from "@/components/PageParts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

const DEFAULTS = { amount: 50000, months: 2, cash: 10000, closure: false };
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default function Calculator() {
  const [s, setS] = useState(DEFAULTS);
  const set = (patch: Partial<typeof DEFAULTS>) => setS({ ...s, ...patch });

  return (
    <PageBody wide>
      <PageHeader
        title="Extra Cost Simulator"
        description="See what late payment, revolving interest, cash withdrawal and early closure would cost, using the charges found in one of your documents."
      />

      <section className="grid items-start gap-6 lg:grid-cols-[9fr_11fr]">
        <Panel className="flex flex-col gap-6 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-headline-md font-semibold">Scenario Inputs</h2>
            <Button variant="ghost" size="sm" onClick={() => setS(DEFAULTS)}>
              Reset defaults
            </Button>
          </div>

          <div className="flex flex-col gap-3">
            <Label
              htmlFor="amount"
              className="text-label-md text-muted-foreground"
            >
              Outstanding / loan amount (₹)
            </Label>
            <Input
              id="amount"
              type="number"
              inputMode="numeric"
              min={0}
              max={2000000}
              value={s.amount}
              onChange={(e) =>
                set({ amount: Math.max(0, Number(e.target.value) || 0) })
              }
              className="bg-background font-mono"
            />
            <Slider
              aria-label="Outstanding amount"
              min={0}
              max={200000}
              step={1000}
              value={[Math.min(s.amount, 200000)]}
              onValueChange={([v]) => set({ amount: v ?? 0 })}
            />
            <div className="flex justify-between font-mono text-mono-sm text-faint">
              <span>₹0</span>
              <span>₹1,00,000</span>
              <span>₹2,00,000</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span
              id="months-label"
              className="text-label-md text-muted-foreground"
            >
              Months late
            </span>
            <div
              className="flex items-center gap-2"
              role="group"
              aria-labelledby="months-label"
            >
              <Button
                variant="outline"
                size="icon"
                aria-label="One month fewer"
                onClick={() => set({ months: Math.max(0, s.months - 1) })}
              >
                <Minus aria-hidden="true" />
              </Button>
              <span
                className="w-20 text-center font-mono text-mono-md"
                aria-live="polite"
              >
                {s.months} {s.months === 1 ? "month" : "months"}
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label="One month more"
                onClick={() => set({ months: Math.min(24, s.months + 1) })}
              >
                <Plus aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label
              htmlFor="cash"
              className="text-label-md text-muted-foreground"
            >
              Cash withdrawal amount (₹)
            </Label>
            <Input
              id="cash"
              type="number"
              inputMode="numeric"
              min={0}
              value={s.cash}
              onChange={(e) =>
                set({ cash: Math.max(0, Number(e.target.value) || 0) })
              }
              className="bg-background font-mono"
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border bg-background p-4">
            <div className="flex flex-col">
              <Label htmlFor="closure" className="text-label-md">
                Early closure / foreclosure
              </Label>
              <span className="text-label-sm text-faint">
                Include the pre-closure charge
              </span>
            </div>
            <Switch
              id="closure"
              checked={s.closure}
              onCheckedChange={(closure) => set({ closure })}
            />
          </div>
        </Panel>

        <Panel className="flex flex-col">
          <div className="flex flex-col gap-1 border-b p-6">
            <span className="text-label-md text-muted-foreground">
              Estimated total extra cost
            </span>
            <span className="font-mono text-display-sm font-semibold text-faint">
              ₹—
            </span>
            <span className="text-label-sm text-faint">
              For {rupees(s.amount)} over {s.months}{" "}
              {s.months === 1 ? "month" : "months"}
            </span>
          </div>
          <EmptyState icon={CalcIcon} title="Pick an analysis to calculate">
            The breakdown uses the late fee, interest rate, cash advance fee and
            foreclosure charge found in that document, each with its page.
          </EmptyState>
          <p className="flex items-center gap-2 border-t px-6 py-4 text-label-sm text-faint">
            <Info className="size-4 shrink-0" aria-hidden="true" /> Estimates
            use simple interest and exclude GST (18%).
          </p>
        </Panel>
      </section>
    </PageBody>
  );
}
