// Research & benchmarks, rebuilt from the Stitch "feelens_ai_research_benchmarks" screen.
// Every number comes from GET /api/experiments (experiment_results, imported from results/metrics/*.csv).
import { Code2, FileSearch, Layers } from 'lucide-react'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/PageParts'
import { Spotlight } from '@/components/Spotlight'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { e1, METHOD_NAMES, pct, useExperiments, type Dataset, type ExperimentRow, type Method } from '@/lib/experiments'

// Fixed colour per method (never by rank). Regex is the grey baseline; Prompting is the method the site uses.
const CHART_CONFIG = {
  regex: { label: 'Regex', color: 'var(--method-regex)' },
  prompting: { label: 'Prompting', color: 'var(--method-prompting)' },
  rag: { label: 'RAG', color: 'var(--method-rag)' },
} satisfies ChartConfig

const ORDER: Method[] = ['regex', 'prompting', 'rag']

const METHODS = [
  { key: 'regex', icon: Code2, title: 'Regex baseline', text: 'Keyword lists and number patterns. No AI, so it is instant, but it misreads tables.' },
  {
    key: 'prompting',
    icon: FileSearch,
    title: 'Plain LLM prompting',
    text: 'The whole document goes to Gemini in one pass. FeeLens AI uses this for the results page, plus a quote check.',
  },
  {
    key: 'rag',
    icon: Layers,
    title: 'RAG + quote guardrail',
    text: 'Only the best-matching passages (pgvector search) go to Gemini; a value is kept only if its quote is in them. Used for Ask the document.',
  },
] as const

export default function Research() {
  const state = useExperiments()
  const [dataset, setDataset] = useState<Dataset>('real')
  const rows = state.status === 'ready' ? state.rows : []
  const real = e1(rows, 'real')
  const synthetic = e1(rows, 'synthetic')

  return (
    <>
      <title>Research & Benchmarks | FeeLens AI</title>
      <section className="border-b">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 pt-12 pb-8 sm:px-8">
          <h1 className="max-w-3xl text-display-sm font-semibold md:text-display-lg">Empirical Benchmark: Detecting Hidden Bank Charges</h1>
          {state.status === 'loading' && <Skeleton className="h-6 w-full max-w-xl" />}
          {real && synthetic && (
            <p className="max-w-3xl text-body-lg text-muted-foreground">
              Evaluated on <Num>{real.prompting.config.docs}</Num> real Indian bank PDFs (<Num>{real.prompting.config.cells}</Num>{' '}
              verified fee cells) and <Num>{synthetic.prompting.config.docs}</Num> synthetic agreements, with the same 12 fees and
              the same Gemini model for every AI method.
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="methods-title" className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-12 sm:px-8">
        <div className="flex flex-col gap-1">
          <h2 id="methods-title" className="text-headline-lg font-semibold">
            The 3 Extraction Methods
          </h2>
          <p className="text-body-md text-muted-foreground">Each method was tested on the same documents and scored against the same answer key.</p>
        </div>
        <ul className="grid gap-6 md:grid-cols-3">
          {METHODS.map((method) => (
            <li key={method.key}>
              <Spotlight className="flex flex-col gap-3">
                <span className="inline-flex size-10 items-center justify-center rounded-lg border bg-background text-muted-foreground">
                  <method.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="flex items-center gap-2 text-headline-md font-semibold">
                  <span className="size-2.5 rounded-full" style={{ background: `var(--method-${method.key})` }} aria-hidden="true" />
                  {method.title}
                </h3>
                <p className="text-body-md text-muted-foreground">{method.text}</p>
              </Spotlight>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="compare-title" className="mx-auto max-w-6xl px-5 pb-12 sm:px-8">
        <Tabs value={dataset} onValueChange={(value) => setDataset(value as Dataset)} className="gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="compare-title" className="text-headline-lg font-semibold">
                Benchmark Comparison
              </h2>
              <p className="text-body-md text-muted-foreground">
                Main comparison (E1). Real and synthetic documents are always reported separately.
              </p>
            </div>
          <TabsList aria-label="Documents" className="h-auto! rounded-lg border bg-background p-1">
            <TabsTrigger value="real" className="h-8 px-3 data-active:bg-surface-high data-active:shadow-none!">
              Real documents
            </TabsTrigger>
            <TabsTrigger value="synthetic" className="h-8 px-3 data-active:bg-surface-high data-active:shadow-none!">
              Synthetic (generated)
            </TabsTrigger>
          </TabsList>
          </div>

          {(['real', 'synthetic'] as const).map((d) => (
            <TabsContent key={d} value={d} className="flex flex-col gap-6">
              <Benchmarks error={state.status === 'error'} main={e1(rows, d)} />
            </TabsContent>
          ))}
        </Tabs>
      </section>

      {real && <Findings real={real} />}
      <ChunkSizes rows={rows} loading={state.status === 'loading'} />
    </>
  )
}


function Benchmarks({ error, main }: { error: boolean; main: Record<Method, ExperimentRow> | null }) {
  if (error)
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState icon={FileSearch} title="Results are offline">
          The results server did not answer. It may be waking up: reload the page in a minute.
        </EmptyState>
      </div>
    )
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        <MetricChart
          title="Extraction accuracy & F1"
          note="Higher is better"
          rows={main}
          metrics={[
            { label: 'Accuracy', value: (r) => r.accuracy },
            { label: 'F1 score', value: (r) => r.f1 },
          ]}
        />
        <MetricChart
          title="Hallucination & quote faithfulness"
          note="Hallucination: lower is better"
          rows={main}
          metrics={[
            { label: 'Hallucination', value: (r) => r.hallucination_rate },
            { label: 'Quote faithfulness', value: (r) => r.config.quote_faithfulness ?? 0 },
          ]}
        />
      </div>
      <MetricsTable rows={main} />
    </>
  )
}

const Num = ({ children }: { children: React.ReactNode }) => <span className="font-mono text-foreground">{children}</span>

interface ChartProps {
  title: string
  note: string
  rows: Record<Method, ExperimentRow> | null
  metrics: { label: string; value: (row: ExperimentRow) => number }[]
}

/** Grouped bars: one group per metric, one bar per method, value printed on each bar. */
function MetricChart({ title, note, rows, metrics }: ChartProps) {
  const data = rows
    ? metrics.map((m) => ({ metric: m.label, ...Object.fromEntries(ORDER.map((method) => [method, +(m.value(rows[method]) * 100).toFixed(1)])) }))
    : []
  return (
    <figure className="flex flex-col gap-4 rounded-xl border bg-card p-6">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-headline-md font-semibold">{title}</h3>
        <span className="font-mono text-mono-sm text-faint">{note}</span>
      </figcaption>
      {rows ? (
        <ChartContainer config={CHART_CONFIG} className="aspect-auto h-72 w-full" aria-label={`${title} by method`}>
          <BarChart data={data} margin={{ top: 22, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="metric" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} unit="%" width={52} />
            <ChartTooltip cursor={{ fill: 'var(--surface-high)' }} content={<ChartTooltipContent
                  formatter={(value, name) => (
                    <span className="flex w-full items-center justify-between gap-4">
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <span className="size-2 rounded-[2px]" style={{ background: `var(--color-${name})` }} />
                        {CHART_CONFIG[name as Method]?.label ?? name}
                      </span>
                      <span className="font-mono text-foreground">{value}%</span>
                    </span>
                  )}
                />} />
            <ChartLegend content={<ChartLegendContent />} itemSorter={(item) => ORDER.indexOf(item.dataKey as Method)} />
            {ORDER.map((method) => (
              <Bar key={method} dataKey={method} fill={`var(--color-${method})`} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                <LabelList dataKey={method} position="top" className="fill-muted-foreground font-mono" fontSize={10} formatter={(v) => `${v}`} />
              </Bar>
            ))}
          </BarChart>
        </ChartContainer>
      ) : (
        <Skeleton className="h-72 w-full" />
      )}
    </figure>
  )
}

/** The same numbers as a table (screen readers, and for checking against the paper). */
function MetricsTable({ rows }: { rows: Record<Method, ExperimentRow> | null }) {
  if (!rows) return <Skeleton className="h-40 w-full" />
  const cols: [string, (r: ExperimentRow) => string][] = [
    ['Accuracy', (r) => pct(r.accuracy)],
    ['Precision', (r) => pct(r.precision)],
    ['Recall', (r) => pct(r.recall)],
    ['F1', (r) => pct(r.f1)],
    ['Hallucination', (r) => pct(r.hallucination_rate)],
    ['Quote faithfulness', (r) => pct(r.config.quote_faithfulness)],
    ['Seconds / doc', (r) => (r.avg_latency_s == null ? 'n/a' : r.avg_latency_s < 0.01 ? '<0.01' : r.avg_latency_s.toFixed(1))],
  ]
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <caption className="sr-only">All E1 metrics by method</caption>
        <TableHeader>
          <TableRow className="bg-background hover:bg-background">
            <TableHead className="px-6 text-label-sm text-faint">Method</TableHead>
            {cols.map(([name]) => (
              <TableHead key={name} className="text-right text-label-sm text-faint">
                {name}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ORDER.map((method) => (
            <TableRow key={method}>
              <TableCell className="px-6 text-label-md font-medium">{METHOD_NAMES[method]}</TableCell>
              {cols.map(([name, get]) => (
                <TableCell key={name} className="text-right font-mono text-mono-sm">
                  {get(rows[method])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="border-t px-6 py-3 text-label-sm text-faint">
        Documents: {rows.prompting.config.docs} · scored cells: {rows.prompting.config.cells} · model {rows.prompting.model ?? 'n/a'}
      </p>
    </div>
  )
}

function Findings({ real }: { real: Record<Method, ExperimentRow> }) {
  const p = real.prompting
  const r = real.rag
  const unfaithful = 1 - (p.config.quote_faithfulness ?? 1)
  const cards = [
    {
      figure: `${p.f1.toFixed(3)} F1`,
      strong: true,
      title: 'Why prompting won on real documents',
      text: `Reading the whole PDF at once lets the model connect split tables and footnotes across pages. It had the highest accuracy (${pct(p.accuracy)}) and the lowest hallucination rate (${pct(p.hallucination_rate)}). Our hypothesis, that RAG would beat it, was not supported.`,
    },
    {
      figure: `${pct(r.config.quote_faithfulness)} quotes found`,
      strong: false,
      title: 'Why RAG is used for the chat',
      text: `Every RAG quote was found word for word in its document, against ${pct(p.config.quote_faithfulness)} for prompting (${pct(unfaithful)} of its quotes were not found exactly). The guardrail also threw away some correct values, so RAG scored lower on accuracy (${pct(r.accuracy)}).`,
    },
    {
      figure: `${pct(real.regex.accuracy)} accuracy`,
      strong: false,
      title: 'Why regex breaks on real documents',
      text: 'Indian MITCs pack late-fee slabs, merged table cells and card-variant exceptions into dense tables that fixed keyword patterns misread.',
    },
  ]
  return (
    <section aria-labelledby="findings-title" className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pb-12 sm:px-8">
      <div className="flex flex-col gap-1">
        <h2 id="findings-title" className="text-headline-lg font-semibold">
          Key Findings in Plain English
        </h2>
        <p className="text-body-md text-muted-foreground">What the real-document numbers mean, and why the website uses each method where it does.</p>
      </div>
      <ul className="grid gap-6 md:grid-cols-3">
        {cards.map((card) => (
          <li key={card.title} className="flex flex-col gap-3 rounded-xl border bg-card p-6">
            <span className={card.strong ? 'font-mono text-mono-md text-primary-text' : 'font-mono text-mono-md text-muted-foreground'}>
              {card.figure}
            </span>
            <h3 className="text-title-md font-medium">{card.title}</h3>
            <p className="text-body-md text-muted-foreground">{card.text}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** E3: RAG chunk size. A separate experiment (local bge-small embeddings), never mixed with E1. */
function ChunkSizes({ rows, loading }: { rows: ExperimentRow[]; loading: boolean }) {
  const e3 = rows.filter((r) => r.experiment === 'E3').sort((a, b) => (a.chunk_size ?? 0) - (b.chunk_size ?? 0))
  if (!loading && e3.length === 0) return null
  return (
    <section aria-labelledby="e3-title" className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pb-16 sm:px-8">
      <div className="flex flex-col gap-1">
        <h2 id="e3-title" className="text-headline-lg font-semibold">
          RAG Chunk Size (E3)
        </h2>
        <p className="max-w-prose text-body-md text-muted-foreground">
          A separate experiment on real documents with local bge-small embeddings instead of Gemini embeddings, so these rows
          are not comparable one-to-one with the E1 RAG row above.
        </p>
      </div>
      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <caption className="sr-only">E3 metrics by chunk size</caption>
            <TableHeader>
              <TableRow className="bg-background hover:bg-background">
                {['Chunk size (tokens)', 'Accuracy', 'Precision', 'Recall', 'F1', 'Hallucination'].map((name, i) => (
                  <TableHead key={name} className={i === 0 ? 'px-6 text-label-sm text-faint' : 'text-right text-label-sm text-faint'}>
                    {name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {e3.map((r) => (
                <TableRow key={r.run_id}>
                  <TableCell className="px-6 font-mono text-mono-sm">{r.chunk_size}</TableCell>
                  {[r.accuracy, r.precision, r.recall, r.f1, r.hallucination_rate].map((v, i) => (
                    <TableCell key={i} className="text-right font-mono text-mono-sm">
                      {pct(v)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  )
}
