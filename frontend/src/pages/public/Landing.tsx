// Landing page, rebuilt from the Stitch "feelens_ai_landing_page" screen.
// Facts changed from the design: see MEMORY.md "Stitch design changes".
import { ArrowRight, FileSearch, FileUp, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Spotlight } from '@/components/Spotlight'
import AnimatedList from '@/components/reactbits/AnimatedList'
import BlurText from '@/components/reactbits/BlurText'
import CountUp from '@/components/reactbits/CountUp'
import Noise from '@/components/reactbits/Noise'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { e1, METHOD_NAMES, pct, useExperiments, type Method } from '@/lib/experiments'
import { cn } from '@/lib/utils'

// Real values from data/ground_truth/real_ground_truth.csv (R06, HDFC Swiggy ORNGE), checked against the PDF.
// The app found all three with a verified quote. None is a red flag for this card.
const EXAMPLE = [
  { label: 'Late payment fee', value: 'Rs. 1,300', page: 3, quote: 'More than Rs. 50,000 Rs. 1,300', note: 'Highest slab: total due above Rs. 50,000.' },
  { label: 'Interest rate', value: '3.75% per month', page: 2, quote: '3.75% per month (45% annually)', note: 'Charged when the full bill is not paid.' },
  { label: 'Annual fee', value: 'Rs. 500', page: 1, quote: 'Swiggy ORNGE HDFC Bank Credit Rs. 500/- Card', note: 'Charged every year for this card variant.' },
]

export default function Landing() {
  const { hash } = useLocation()
  // "/#how-it-works" from other pages: scroll once the section exists.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])
  return (
    <>
      <title>FeeLens AI | Spot every hidden bank charge before you sign</title>
      <Hero />
      <StatsStrip />
      <HowItWorks />
      <BuiltOnResearch />
    </>
  )
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 -z-10 mask-b-from-40% opacity-60 dark:opacity-100">
        <Noise opacity={0.05} fps={12} contrast={0.6} />
      </div>
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-14 sm:px-8 md:py-16 lg:grid-cols-12">
        <div className="flex flex-col items-start gap-6 lg:col-span-6">
          <div className="flex flex-col gap-4">
            <h1 className="text-display-sm font-semibold md:text-display-lg">
              <BlurText
                text="Spot Every Hidden Bank Charge Before You Sign."
                trigger="load"
                delay={60}
                stepDuration={0.3}
                blur={8}
                distance={8}
              />
            </h1>
            <p className="max-w-prose text-body-lg text-muted-foreground">
              Upload an Indian credit card MITC or personal loan KFS PDF. FeeLens AI lists every fee and penalty with the page
              it is on and the exact words from the document.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild size="lg">
              <Link to="/upload">Analyze a document</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/demo">Try a demo</Link>
            </Button>
          </div>
        </div>
        <div className="lg:col-span-6">
          <ExampleCard />
        </div>
      </div>
    </section>
  )
}

/** The Stitch floating fee card, filled with a real example. Pick a fee to see its quote (React Bits AnimatedList). */
function ExampleCard() {
  const [selected, setSelected] = useState(0)
  const fee = EXAMPLE[selected]!
  return (
    <article className="overflow-hidden rounded-xl border bg-card" aria-labelledby="example-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-surface-high px-6 py-3">
        <h2 id="example-title" className="text-label-sm font-medium text-muted-foreground">
          Example · HDFC Bank Swiggy ORNGE credit card MITC
        </h2>
        <span className="font-mono text-mono-sm text-faint">3 of 12 fees shown</span>
      </div>
      <div className="flex flex-col gap-5 p-6">
        <AnimatedList
          ariaLabel="Fees found in the example document"
          items={EXAMPLE.map((row) => ({ id: row.label, title: row.label }))}
          initialSelectedIndex={0}
          onItemSelect={(_, index) => setSelected(index)}
          selectOnHover={false}
          showGradients={false}
          displayScrollbar={false}
          frame={false}
          animation="slide"
          animateOnce
          width="100%"
          maxHeight="none"
          radius={8}
          gap={6}
          accentColor="var(--primary)"
          style={
            {
              '--al-tile': 'var(--background)',
              '--al-tile-edge': 'var(--border)',
              '--al-tile-highlight': 'transparent',
              '--al-tile-shadow': 'none',
              '--al-ink': 'var(--foreground)',
              '--al-muted': 'var(--muted-foreground)',
              '--al-ring-fill': 'transparent',
            } as React.CSSProperties
          }
          renderItem={(_, index, isSelected) => {
            const row = EXAMPLE[index]!
            return (
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-0.5">
                <span className={cn('text-label-md whitespace-nowrap', isSelected ? 'text-foreground' : 'text-muted-foreground')}>{row.label}</span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-mono-md font-medium whitespace-nowrap">{row.value}</span>
                  <VerifiedPill page={row.page} />
                </span>
              </span>
            )
          }}
        />
        <div className="flex flex-col gap-2 rounded-lg border bg-background p-4" aria-live="polite">
          <span className="text-label-sm text-faint">Exact quote · page {fee.page}</span>
          <p className="font-mono text-mono-sm leading-relaxed text-muted-foreground">“{fee.quote}”</p>
          <p className="text-label-sm text-muted-foreground">{fee.note}</p>
        </div>
      </div>
    </article>
  )
}

function VerifiedPill({ page }: { page: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1">
      <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
      <span className="font-mono text-mono-sm whitespace-nowrap">Page {page} · Verified</span>
    </span>
  )
}

function StatsStrip() {
  const state = useExperiments()
  const real = state.status === 'ready' ? e1(state.rows, 'real') : null
  return (
    <section aria-label="Study in numbers" className="border-y bg-card">
      <div className="mx-auto grid max-w-6xl gap-5 px-5 py-6 sm:px-8 md:grid-cols-3 md:gap-4 md:divide-x">
        <Stat value={30} label="real bank documents collected" />
        <Stat value={10} label="Indian banks" />
        <div className="flex flex-col items-center justify-center gap-1 text-center">
          {state.status === 'loading' && <Skeleton className="h-5 w-56" />}
          {real ? (
            <>
              <p className="font-mono text-mono-md font-medium text-primary-text">
                <CountUp to={real.prompting.accuracy * 100} decimals={1} suffix="%" duration={1.2} /> accuracy
              </p>
              <p className="text-label-sm text-faint">Prompting · {real.prompting.config.docs} real documents</p>
            </>
          ) : (
            state.status !== 'loading' && (
              <p className="text-label-sm text-faint">Accuracy results are offline right now</p>
            )
          )}
        </div>
      </div>
    </section>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 text-center">
      <p className="font-mono text-mono-md font-medium">
        <CountUp to={value} duration={1} />
      </p>
      <p className="font-mono text-mono-md text-muted-foreground">{label}</p>
    </div>
  )
}

const STEPS = [
  {
    icon: FileUp,
    title: '01. Upload PDF',
    text: 'Drop an Indian credit card MITC, personal loan KFS or bank schedule of charges.',
  },
  {
    icon: FileSearch,
    title: '02. AI Reads & Extracts',
    text: 'Gemini reads the whole document in one pass and returns all 12 fees, each with its page and an exact quote.',
  },
  {
    icon: ShieldCheck,
    title: '03. See Every Charge & Proof',
    text: 'A value is marked Verified only when its quote is found word for word in your PDF. Unusually high fees get a red flag.',
  },
]

function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-8">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <h2 id="how-title" className="text-headline-lg font-semibold">
            How It Works
          </h2>
          <p className="max-w-prose text-body-md text-muted-foreground">
            Three steps from bank fine print to a list of fees you can check yourself. Questions about the document are
            answered in a chat that quotes the matching pages.
          </p>
        </div>
        <ol className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Spotlight className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'inline-flex size-10 items-center justify-center rounded-lg border bg-background',
                      index === 2 ? 'text-primary-text' : 'text-muted-foreground',
                    )}
                  >
                    <step.icon className="size-5" aria-hidden="true" />
                  </span>
                  {index < 2 && <ArrowRight className="hidden size-4 text-faint md:block" aria-hidden="true" />}
                </div>
                <div className="flex flex-col gap-2">
                  <h3 className="text-headline-md font-semibold">{step.title}</h3>
                  <p className="text-body-md text-muted-foreground">{step.text}</p>
                </div>
              </Spotlight>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

const BAR_ORDER: Method[] = ['regex', 'rag', 'prompting']

function BuiltOnResearch() {
  const state = useExperiments()
  const real = state.status === 'ready' ? e1(state.rows, 'real') : null
  return (
    <section aria-labelledby="research-title" className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
      <div className="grid items-center gap-10 rounded-xl border bg-card p-6 sm:p-8 lg:grid-cols-12">
        <div className="flex flex-col items-start gap-4 lg:col-span-6">
          <h2 id="research-title" className="text-headline-lg font-semibold">
            Built on Research
          </h2>
          <p className="max-w-prose text-body-md text-muted-foreground">
            We compared three ways to pull the 12 fees out of real Indian bank documents: keyword rules (regex), plain
            prompting (the whole document to the AI) and RAG (only the passages that match each fee). Prompting was the most
            accurate, so the results page uses it. RAG quoted the document word for word every time, so the document chat
            uses it.
          </p>
          <Link
            to="/research"
            className="inline-flex min-h-10 items-center gap-1 rounded-sm text-label-md font-medium text-primary-text outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Read the research <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <figure className="flex flex-col gap-4 rounded-xl border bg-background p-6 lg:col-span-6">
          <figcaption className="flex items-center justify-between gap-3">
            <span className="text-label-sm text-muted-foreground">Field accuracy, main comparison (E1)</span>
            <span className="font-mono text-mono-sm text-faint">
              {real ? `n = ${real.prompting.config.docs} real documents` : 'real documents'}
            </span>
          </figcaption>
          <div className="flex flex-col gap-3">
            {BAR_ORDER.map((method) => {
              const value = real?.[method].accuracy
              const best = method === 'prompting'
              return (
                <div key={method} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className={cn('text-label-sm', best ? 'text-foreground' : 'text-muted-foreground')}>
                      {METHOD_NAMES[method]}
                    </span>
                    {value == null ? (
                      <Skeleton className="h-4 w-10" />
                    ) : (
                      <span className={cn('font-mono text-mono-sm', best ? 'text-primary-text' : 'text-faint')}>{pct(value)}</span>
                    )}
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-high">
                    {value != null && (
                      <div
                        className={cn('h-full rounded-full', best ? 'bg-primary' : 'bg-border-strong')}
                        style={{ width: `${value * 100}%` }}
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          {state.status === 'error' && (
            <p className="text-label-sm text-faint">The results server is offline. Open the research page later.</p>
          )}
        </figure>
      </div>
    </section>
  )
}
