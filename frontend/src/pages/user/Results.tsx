// Rebuilt from the Stitch "feelens_ai_analysis_results" screen (64px rail, header bar, 12 fee cards, evidence panel).
// Structure only: values load from GET /api/analyses/{id} once sign-in is connected, so the cards show skeletons.
import { Calculator, Download, FileText, MessageSquare, Quote, Scale } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { EmptyState, Panel } from '@/components/PageParts'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { FEE_FIELDS } from '@/lib/fields'
import { cn } from '@/lib/utils'

export default function Results() {
  const { id = '' } = useParams()
  const [selected, setSelected] = useState<string | null>(null)
  const field = FEE_FIELDS.find((f) => f.key === selected)

  return (
    <div className="flex min-h-full flex-col">
      <title>Analysis results | FeeLens AI</title>
      <header className="border-b bg-background px-5 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
            <h1 className="sr-only">Analysis results</h1>
            <Skeleton className="h-5 w-40" aria-label="Document name loading" />
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-8 w-52" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" className="h-8 px-3">
              <Link to={`/analyses/${id}/ask`}>
                <MessageSquare aria-hidden="true" /> Ask the Document
              </Link>
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-3" disabled>
              <Download aria-hidden="true" /> Download Report
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 px-3">
              <Link to="/compare">
                <Scale aria-hidden="true" /> Compare
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 px-3">
              <Link to={`/calculator?analysis=${id}`}>
                <Calculator aria-hidden="true" /> Calculator
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-6 sm:px-6">
        <Panel aria-label="Total cost summary" className="flex flex-col gap-3 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-label-md font-medium">Total cost summary</span>
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-6 w-36 rounded-full" />
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
          <Skeleton className="h-4 w-full max-w-2xl" />
          <Skeleton className="h-4 w-2/3 max-w-xl" />
        </Panel>

        <div className="grid items-start gap-6 lg:grid-cols-12">
          <section aria-label="The 12 fees" className="grid gap-3 sm:grid-cols-2 lg:col-span-8 xl:grid-cols-3">
            {FEE_FIELDS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={selected === f.key}
                onClick={() => setSelected(f.key)}
                className={cn(
                  'flex min-h-32 flex-col justify-between gap-4 rounded-xl border bg-card p-4 text-left transition-colors duration-[120ms] outline-none hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring',
                  selected === f.key && 'border-primary',
                )}
              >
                <span className="text-label-md text-muted-foreground">{f.label}</span>
                <Skeleton className="h-6 w-3/4" />
                <span className="flex items-center justify-between">
                  <Skeleton className="h-5 w-14 rounded-full" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </span>
              </button>
            ))}
          </section>

          <aside aria-label="Source proof" className="lg:sticky lg:top-6 lg:col-span-4">
            <Panel as="article" className="flex flex-col gap-4 p-6">
              <h2 className="text-headline-md font-semibold">{field ? `Source proof · ${field.label}` : 'Source proof'}</h2>
              {field ? (
                <>
                  <Skeleton className="h-5 w-40 rounded-full" />
                  <div className="flex flex-col gap-2 rounded-lg border bg-background p-4">
                    <span className="text-label-sm text-faint">Exact quote from the PDF</span>
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <span className="text-label-sm text-faint">What this fee means</span>
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-4/5" />
                  </div>
                </>
              ) : (
                <EmptyState icon={Quote} title="Pick a fee" className="py-8">
                  Its exact quote and page number appear here. Verified means the quote was found word for word in the PDF.
                </EmptyState>
              )}
            </Panel>
          </aside>
        </div>
      </div>
    </div>
  )
}
