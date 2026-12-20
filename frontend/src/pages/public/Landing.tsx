import { ArrowRight, FileText, Upload } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FeePreviewCard } from '@/components/FeePreviewCard'
import BlurText from '@/components/reactbits/BlurText'
import CountUp from '@/components/reactbits/CountUp'
import SoftAurora from '@/components/reactbits/SoftAurora'
import SpotlightCard from '@/components/reactbits/SpotlightCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { publicApi, type Experiment } from '@/lib/api'
import { useTheme, type Theme } from '@/lib/theme'
import { cn } from '@/lib/utils'

const METHODS = [
  { key: 'prompting', name: 'Plain prompting', detail: 'The AI reads the whole document in one go. Your results page uses this.' },
  { key: 'rag', name: 'RAG', detail: 'The AI reads only the passages that match a question. The document chat uses this.' },
  { key: 'regex', name: 'Keyword rules', detail: 'No AI. It looks for words like “late fee” and takes the number next to them.' },
] as const

// Real values from data/ground_truth/real_ground_truth.csv (R06), checked by hand against the PDF.
const REAL_EXAMPLE = [
  { label: 'Late payment fee', value: 'Rs. 1,300', page: 3, quote: 'More than Rs. 50,000 Rs. 1,300' },
  { label: 'Interest rate', value: '3.75% per month', page: 2, quote: '3.75% per month (45% annually)' },
  { label: 'Annual fee', value: 'Rs. 500', page: 1, quote: 'Swiggy ORNGE HDFC Bank Credit Rs. 500/- Card' },
]

export default function Landing() {
  const theme = useTheme()
  return (
    <>
      <title>Hidden Charges Detector | Know what your loan really costs</title>
      <Hero theme={theme} />
      <Stats />
      <HowItWorks theme={theme} />
      <ResearchSection />
    </>
  )
}

function Hero({ theme }: { theme: Theme }) {
  const dark = theme === 'dark'
  const reduced = useReducedMotion()
  return (
    <section className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="absolute inset-x-0 top-1/2 bottom-0 -z-10 mask-t-from-80% mask-b-from-60% mask-b-to-100% lg:top-0 lg:mask-t-from-100% lg:mask-l-from-30% lg:mask-l-to-85%">
        <SoftAurora
          color1={dark ? '#2563EB' : '#60A5FA'}
          color2={dark ? '#22D3EE' : '#67E8F9'}
          spectrum={0}
          bandHeight={0.62}
          tilt={-14}
          speed={reduced ? 0 : 0.4}
          brightness={dark ? 0.75 : 0.8}
          opacity={dark ? 0.8 : 0.5}
          clickPulse={false}
          lightMode={!dark}
        />
      </div>

      <div className="mx-auto grid max-w-7xl items-center gap-x-12 gap-y-24 px-5 pt-16 pb-28 sm:px-8 sm:pt-24 lg:min-h-[min(47rem,calc(100svh-4rem))] lg:grid-cols-[1.15fr_1fr] lg:py-20">
        <div>
          <h1 className="text-[3.25rem] leading-[1.02] font-extrabold tracking-[-0.035em] sm:text-7xl xl:text-[5.25rem]">
            <BlurText text="Know what your loan" trigger="load" delay={70} className="max-w-[7em]" />{' '}
            <span className="-mb-[0.12em] inline-block pb-[0.12em] text-brand">really costs</span>
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-muted-foreground">
            Banks put late fees, penalties and the true interest rate deep in the fine print. Upload the PDF and see every
            charge, the page it is on and the exact words.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link to="/upload">
                <Upload aria-hidden="true" /> Analyze a document
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/demo">Try a demo</Link>
            </Button>
          </div>
        </div>
        <FeePreviewCard className="mx-auto lg:mr-0" />
      </div>
    </section>
  )
}

/** Accuracy of each method on real documents (experiment E1). null = backend not reachable, so nothing is shown. */
function useRealAccuracy() {
  const [rows, setRows] = useState<Experiment[] | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    publicApi<Experiment[]>('/api/experiments', { signal: controller.signal })
      .then((all) => {
        const real = all.filter((row) => row.experiment === 'E1' && row.dataset === 'real')
        if (real.length) setRows(real)
      })
      .catch(() => {}) // offline: the stat stays hidden, as intended
    return () => controller.abort()
  }, [])
  return rows
}

function Stats() {
  const accuracy = useRealAccuracy()
  return (
    <section aria-label="The study in numbers" className="border-y bg-card/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 py-12 sm:px-8 lg:flex-row lg:items-start lg:justify-between">
        <dl className="flex gap-12 sm:gap-16">
          <Stat label="bank documents" value={30} />
          <Stat label="Indian banks" value={10} />
        </dl>
        {accuracy && (
          <div>
            <dl className="grid grid-cols-3 gap-6 sm:gap-14">
              {METHODS.map(({ key, name }) => {
                const row = accuracy.find((item) => item.method === key)
                return row && <Stat key={key} label={name} value={row.accuracy * 100} percent highlight={key === 'prompting'} />
              })}
            </dl>
            <p className="mt-4 max-w-md text-sm text-muted-foreground">
              Share of correct answers for each method, on {accuracy[0].config.docs} real documents checked by hand.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

function Stat({ label, value, percent, highlight }: { label: string; value: number; percent?: boolean; highlight?: boolean }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="mt-1 text-sm text-muted-foreground">{label}</dt>
      <dd className={cn('text-3xl font-bold tracking-tight tabular-nums sm:text-5xl', highlight && 'text-primary')}>
        <CountUp to={value} decimals={percent ? 1 : 0} suffix={percent ? '%' : ''} duration={1.4} />
      </dd>
    </div>
  )
}

function HowItWorks({ theme }: { theme: Theme }) {
  return (
    <section aria-labelledby="how-title" className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
      <h2 id="how-title" className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
        From fine print to a clear list in three steps
      </h2>
      <ol className="mt-14 grid gap-5 lg:grid-cols-12">
        <Step
          number={1}
          title="Upload"
          text="Choose a loan or credit card PDF, up to 10 MB. Use public or sample documents, not your personal ones."
          theme={theme}
          className="lg:col-span-5"
        >
          <div className="grid h-40 place-items-center rounded-xl border border-dashed border-input">
            <span className="flex items-center gap-3 text-sm font-medium">
              <FileText className="size-6 text-primary" aria-hidden="true" />
              key_fact_statement.pdf
            </span>
          </div>
        </Step>
        <Step
          number={2}
          title="AI reads"
          text="It goes through every page and looks for 12 kinds of charges, from the annual fee to the cheque bounce penalty."
          theme={theme}
          className="lg:col-span-7"
        >
          <div className="flex h-40 flex-col justify-center gap-3.5" aria-hidden="true">
            <FinePrint widths={[96, 90, 93]} />
            <p className="w-fit rounded bg-primary/15 px-2 py-1 text-sm font-medium">More than Rs. 50,000 Rs. 1,300</p>
            <FinePrint widths={[94, 88, 61]} />
          </div>
        </Step>
        <Step
          number={3}
          title="See hidden fees"
          text="Each charge comes with its page and the exact words from the document, so you can check it yourself. This example is the Key Fact Statement of the HDFC Swiggy ORNGE credit card."
          theme={theme}
          className="lg:col-span-12"
          wide
        >
          <ul className="divide-y border-y">
            {REAL_EXAMPLE.map((row) => (
              <li key={row.label} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="font-medium">{row.label}</p>
                  <q className="text-sm text-muted-foreground">{row.quote}</q>
                </div>
                <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
                  <span className="font-semibold tabular-nums">{row.value}</span>
                  <Badge variant="outline">Page {row.page}</Badge>
                </div>
              </li>
            ))}
          </ul>
        </Step>
      </ol>
    </section>
  )
}

const FinePrint = ({ widths }: { widths: number[] }) =>
  widths.map((width) => <div key={width} className="h-1.5 rounded-full bg-ink-line" style={{ width: `${width}%` }} />)

interface StepProps {
  number: number
  title: string
  text: string
  theme: Theme
  className: string
  /** Text on the left, picture on the right (desktop only). */
  wide?: boolean
  children: React.ReactNode
}

function Step({ number, title, text, theme, className, wide, children }: StepProps) {
  return (
    <li className={className}>
      <SpotlightCard
        theme={theme}
        spotlightColor={theme === 'dark' ? '#22D3EE' : '#2563EB'}
        intensity={0.1}
        className={cn('h-full rounded-2xl! p-6! sm:p-8!', wide && 'lg:grid lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-10')}
        style={
          {
            '--spotlight-card-surface': 'var(--card)',
            '--spotlight-card-border': 'var(--border)',
            '--spotlight-card-shadow': 'none',
          } as React.CSSProperties
        }
      >
        <div className={cn('mb-8', wide && 'lg:mb-0')}>
          <h3 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-full bg-primary-solid text-base text-primary-foreground tabular-nums">
              {number}
            </span>
            {title}
          </h3>
          <p className="mt-3 max-w-prose text-muted-foreground">{text}</p>
        </div>
        {children}
      </SpotlightCard>
    </li>
  )
}

function ResearchSection() {
  return (
    <section aria-labelledby="research-title" className="border-t bg-card/70">
      <div className="mx-auto grid max-w-7xl gap-14 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 id="research-title" className="text-4xl font-bold tracking-tight sm:text-5xl">
            Built on research
          </h2>
          <p className="mt-5 max-w-prose text-lg leading-relaxed text-muted-foreground">
            We tested three ways to read bank documents and scored each one against answers checked by hand. We expected RAG to
            win. On real documents plain prompting did better, so that is what this website uses.
          </p>
          <Button asChild size="lg" variant="outline" className="mt-9">
            <Link to="/research">
              See the research <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <dl className="divide-y border-y">
          {METHODS.map((method) => (
            <div key={method.key} className="grid gap-1 py-6 sm:grid-cols-[11rem_1fr] sm:gap-6">
              <dt className="text-lg font-semibold">{method.name}</dt>
              <dd className="text-muted-foreground">{method.detail}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
