import { BadgeCheck, FileText, TriangleAlert } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

// An illustration, not an analysis result: the card says "Example" on it.
const ROWS = [
  { label: 'Late payment fee', note: 'page 7', value: '₹1,300', badge: 'Hidden', risk: true },
  { label: 'Interest', note: '45% p.a.', value: '3.75%/month', badge: 'Red flag', risk: true },
  { label: 'Annual fee', note: 'Quote found', value: '₹500', badge: 'Verified', risk: false },
]

const EASE = [0.22, 1, 0.36, 1] as const
const SCAN_SECONDS = 2.2
const START_DELAY = 0.5

// Widths (in %) of the "printed lines" on the paper behind the card.
const PAPER_LINES = [62, 94, 88, 97, 71, 92, 96, 84, 90, 58, 95, 87, 93, 66, 91, 85, 96, 74, 89, 60]

/** A sample result card. A light passes over fine print and each line turns into a readable charge. */
export function FeePreviewCard({ className }: { className?: string }) {
  const reduced = useReducedMotion()

  return (
    <div className={cn('relative isolate w-full max-w-md', className)}>
      <div
        aria-hidden="true"
        className="absolute -top-12 right-4 -bottom-8 -left-2 -z-10 -rotate-4 overflow-hidden rounded-xl border bg-paper p-7 sm:-left-10"
      >
        <div className="space-y-3.5">
          {PAPER_LINES.map((width, index) => (
            <div key={index} className="h-1.5 rounded-full bg-ink-line" style={{ width: `${width}%` }} />
          ))}
        </div>
      </div>

      <div className="animate-float">
        <figure className="glow-brand relative overflow-hidden rounded-2xl border bg-card">
          <figcaption className="flex items-center gap-2.5 border-b px-5 py-4 sm:gap-3">
            <FileText className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="text-sm font-semibold whitespace-nowrap sm:text-base">HDFC Credit Card — MITC</span>
            <span className="ml-auto text-sm text-muted-foreground">Example</span>
          </figcaption>

          <ul className="divide-y">
            {ROWS.map((row, index) => {
              const delay = START_DELAY + ((index + 0.6) / ROWS.length) * SCAN_SECONDS * 0.8
              return (
                <li key={row.label} className="relative px-5 py-4">
                  {!reduced && (
                    <motion.div
                      aria-hidden="true"
                      className="absolute inset-0 flex flex-col justify-center gap-2.5 px-5"
                      initial={{ opacity: 1 }}
                      animate={{ opacity: 0 }}
                      transition={{ delay, duration: 0.35, ease: EASE }}
                    >
                      <div className="h-1.5 w-11/12 rounded-full bg-ink-line" />
                      <div className="h-1.5 w-full rounded-full bg-ink-line" />
                      <div className="h-1.5 w-3/5 rounded-full bg-ink-line" />
                    </motion.div>
                  )}
                  <motion.div
                    className="flex items-center justify-between gap-4"
                    initial={reduced ? false : { opacity: 0, filter: 'blur(6px)' }}
                    animate={{ opacity: 1, filter: 'blur(0px)' }}
                    transition={{ delay, duration: 0.6, ease: EASE }}
                  >
                    <div>
                      <p className="font-medium">{row.label}</p>
                      <p className="text-sm text-muted-foreground">{row.note}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <p className={cn('text-lg leading-none font-semibold tabular-nums', row.risk && 'text-risk')}>
                        {row.value}
                      </p>
                      <Badge variant={row.risk ? 'risk' : 'verified'}>
                        {row.risk ? <TriangleAlert aria-hidden="true" /> : <BadgeCheck aria-hidden="true" />}
                        {row.badge}
                      </Badge>
                    </div>
                  </motion.div>
                </li>
              )
            })}
          </ul>

          {!reduced && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              initial={{ y: '-100%' }}
              animate={{ y: '105%' }}
              transition={{ delay: START_DELAY, duration: SCAN_SECONDS, ease: 'easeInOut' }}
            >
              <div className="absolute inset-x-0 bottom-0 h-20 border-b-2 border-secondary bg-linear-to-b from-transparent to-secondary/20" />
            </motion.div>
          )}
        </figure>
      </div>
    </div>
  )
}
