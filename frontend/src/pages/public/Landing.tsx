// Landing page, rebuilt from the Stitch "feelens_ai_landing_page" screen.
// React Bits: Liquid Ether (hero background, lazy), Blur Text (headline), Specular Button (main CTA),
// Animated List (example card), Count Up (stats), Spotlight Card (steps), Magic Bento (features, lazy).
import {
  ArrowRight,
  Calculator,
  FileSearch,
  FileUp,
  Flag,
  GitCompareArrows,
  MessageSquareText,
  ShieldCheck,
  Target,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Link, useLocation } from "react-router";
import { EtherBackground } from "@/components/EtherBackground";
import { CtaButton } from "@/components/CtaButton";
import { GlowCard } from "@/components/GlowCard";
import { Spotlight } from "@/components/Spotlight";
import AnimatedList from "@/components/reactbits/AnimatedList";
import CountUp from "@/components/reactbits/CountUp";
import BlurText from "@/components/reactbits/BlurText";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useReducedMotion, useRichEffects } from "@/lib/effects";
import { e1, pct, useExperiments } from "@/lib/experiments";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

// Heavy WebGL effects: separate downloads, only on capable screens (see lib/effects.ts).
const MagicBento = lazy(() => import("@/components/reactbits/MagicBento"));

// Real values from data/ground_truth/real_ground_truth.csv (R06, HDFC Swiggy ORNGE), checked against the PDF.
// The app found all three with a verified quote. None is a red flag for this card.
const EXAMPLE = [
  {
    label: "Late payment fee",
    value: "₹1,300",
    page: 3,
    quote: "More than Rs. 50,000 Rs. 1,300",
    note: "Highest slab: total due above ₹50,000.",
  },
  {
    label: "Interest rate",
    value: "3.75% per month",
    page: 2,
    quote: "3.75% per month (45% annually)",
    note: "Charged when the full bill is not paid.",
  },
  {
    label: "Annual fee",
    value: "₹500",
    page: 1,
    quote: "Swiggy ORNGE HDFC Bank Credit Rs. 500/- Card",
    note: "Charged every year for this card variant.",
  },
];

export default function Landing() {
  const { hash } = useLocation();
  // "/#how-it-works" from other pages: scroll once the section exists.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  return (
    // isolate: a layer of its own, so the fixed effect paints above the body background.
    <div className="relative isolate">
      <title>FeeLens AI | Spot every hidden bank charge before you sign</title>
      {/* One fixed Liquid Ether behind the whole page; sections are transparent or glass on top of it. */}
      <EtherBackground className="fixed" />
      <Hero />
      <StatsStrip />
      <HowItWorks />
      <Features />
    </div>
  );
}

function Hero() {
  const still = useReducedMotion();
  return (
    <section className="relative isolate overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-14 sm:px-8 md:pt-32 md:pb-16 lg:grid-cols-12 [&>*]:min-w-0">
        <div className="relative flex flex-col items-start gap-6 lg:col-span-6">
          {/* Soft fade behind the text only, so the headline stays readable over the effect. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-16 -inset-y-12 -z-10 bg-[radial-gradient(closest-side,var(--background)_35%,transparent)] opacity-90"
          />
          <div className="flex flex-col gap-4">
            <h1
              className="text-display-sm font-semibold md:text-display-lg"
            >
              {/* React Bits Blur Text: words go from blurred to sharp one by one (instant with reduced motion). */}
              <BlurText
                text="Spot Every Hidden Bank Charge Before You Sign."
                animateBy="words"
                direction="top"
                delay={90}
                trigger="load"
              />
            </h1>
            <motion.p
              initial={still ? false : { opacity: 0, filter: "blur(8px)" }}
              animate={{ opacity: 1, filter: "blur(0px)" }}
              transition={{ delay: 0.75, duration: 0.5, ease: "easeOut" }}
              className="max-w-prose text-body-lg text-muted-foreground"
            >
              Upload an Indian credit card MITC or personal loan KFS PDF.
              FeeLens AI lists every fee and penalty with the page it is on and
              the exact words from the document.
            </motion.p>
          </div>
          <motion.div
            initial={still ? false : { opacity: 0, filter: "blur(8px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            transition={{ delay: 0.95, duration: 0.5, ease: "easeOut" }}
            className="flex flex-wrap items-center gap-3 pt-1"
          >
            <CtaButton to="/upload">Analyze a document</CtaButton>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="bg-background/80"
            >
              <Link to="/demo">Try a demo</Link>
            </Button>
          </motion.div>
        </div>
        <div className="lg:col-span-6">
          <ExampleCard />
        </div>
      </div>
    </section>
  );
}

/** The Stitch floating fee card, filled with a real example. Pick a fee to see its quote (React Bits AnimatedList). */
function ExampleCard() {
  const [selected, setSelected] = useState(0);
  const fee = EXAMPLE[selected]!;
  return (
    <GlowCard
      as="article"
      className="overflow-hidden"
      aria-labelledby="example-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-surface-high px-6 py-3">
        <h2
          id="example-title"
          className="text-label-sm font-medium text-muted-foreground"
        >
          Example · HDFC Bank Swiggy ORNGE credit card MITC
        </h2>
        <span className="font-mono text-mono-sm text-faint">
          3 of 12 fees shown
        </span>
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
              "--al-tile": "var(--background)",
              "--al-tile-edge": "var(--border)",
              "--al-tile-highlight": "transparent",
              "--al-tile-shadow": "none",
              "--al-ink": "var(--foreground)",
              "--al-muted": "var(--muted-foreground)",
              "--al-ring-fill": "transparent",
            } as React.CSSProperties
          }
          renderItem={(_, index, isSelected) => {
            const row = EXAMPLE[index]!;
            return (
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-0.5">
                <span
                  className={cn(
                    "text-label-md whitespace-nowrap",
                    isSelected ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {row.label}
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-mono-md font-medium whitespace-nowrap">
                    {row.value}
                  </span>
                  <VerifiedPill page={row.page} />
                </span>
              </span>
            );
          }}
        />
        <div
          className="flex flex-col gap-2 rounded-lg border bg-background p-4"
          aria-live="polite"
        >
          <span className="text-label-sm text-faint">
            Exact quote · page {fee.page}
          </span>
          <p className="font-mono text-mono-sm leading-relaxed text-muted-foreground">
            “{fee.quote}”
          </p>
          <p className="text-label-sm text-muted-foreground">{fee.note}</p>
        </div>
      </div>
    </GlowCard>
  );
}

function VerifiedPill({ page }: { page: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1">
      <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
      <span className="font-mono text-mono-sm whitespace-nowrap">
        Page {page} · Verified
      </span>
    </span>
  );
}

function StatsStrip() {
  const state = useExperiments();
  const real = state.status === "ready" ? e1(state.rows, "real") : null;
  return (
    <section
      aria-label="Study in numbers"
      className="border-y border-black/5 bg-white/50 backdrop-blur-xl dark:border-white/10 dark:bg-black/40"
    >
      <div className="mx-auto grid max-w-6xl gap-5 px-5 py-6 sm:px-8 md:grid-cols-3 md:gap-4 md:divide-x">
        <Stat value={30} label="real bank documents collected" />
        <Stat value={10} label="Indian banks" />
        <div className="flex flex-col items-center justify-center gap-1 text-center">
          {state.status === "loading" && <Skeleton className="h-5 w-56" />}
          {real ? (
            <>
              <p className="font-mono text-mono-md font-medium text-primary-text">
                <CountUp
                  to={real.prompting.accuracy * 100}
                  decimals={1}
                  suffix="%"
                  duration={1.2}
                />{" "}
                accuracy
              </p>
              <p className="text-label-sm text-faint">
                Prompting · {real.prompting.config.docs} real documents
              </p>
            </>
          ) : (
            state.status !== "loading" && (
              <p className="text-label-sm text-faint">
                Accuracy results are offline right now
              </p>
            )
          )}
        </div>
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 text-center">
      <p className="font-mono text-mono-md font-medium">
        <CountUp to={value} duration={1} />
      </p>
      <p className="font-mono text-mono-md text-muted-foreground">{label}</p>
    </div>
  );
}

const STEPS = [
  {
    icon: FileUp,
    title: "01. Upload PDF",
    text: "Drop an Indian credit card MITC, personal loan KFS or bank schedule of charges.",
  },
  {
    icon: FileSearch,
    title: "02. AI Reads & Extracts",
    text: "Gemini reads the whole document in one pass and returns all 12 fees, each with its page and an exact quote.",
  },
  {
    icon: ShieldCheck,
    title: "03. See Every Charge & Proof",
    text: "A value is marked Verified only when its quote is found word for word in your PDF. Unusually high fees get a red flag.",
  },
];

function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-8"
    >
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <h2 id="how-title" className="text-headline-lg font-semibold">
            How It Works
          </h2>
          <p className="max-w-prose text-body-md text-muted-foreground">
            Three steps from bank fine print to a list of fees you can check
            yourself. Questions about the document are answered in a chat that
            quotes the matching pages.
          </p>
        </div>
        <ol className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Spotlight className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "inline-flex size-10 items-center justify-center rounded-lg border bg-background",
                      index === 2
                        ? "text-primary-text"
                        : "text-muted-foreground",
                    )}
                  >
                    <step.icon className="size-5" aria-hidden="true" />
                  </span>
                  {index < 2 && (
                    <ArrowRight
                      className="hidden size-4 text-faint md:block"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <h3 className="text-headline-md font-semibold">
                    {step.title}
                  </h3>
                  <p className="text-body-md text-muted-foreground">
                    {step.text}
                  </p>
                </div>
              </Spotlight>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ---------- Features (Magic Bento) ----------

interface Feature {
  id: string;
  icon: ReactNode;
  label: string;
  title: string;
  description: string;
  visual?: ReactNode;
  colSpan?: number;
  rowSpan?: number;
}

function useFeatures(): Feature[] {
  const state = useExperiments();
  const real = state.status === "ready" ? e1(state.rows, "real") : null;
  const icon = (Icon: typeof Flag) => (
    <Icon className="size-4" aria-hidden="true" />
  );
  return [
    {
      id: "fees",
      icon: icon(FileSearch),
      label: "Results",
      title: "All 12 fees, each with its page and quote",
      description:
        "Annual fee, interest, late fee, penal charges, forex markup and more. Tap a fee to read the exact sentence.",
      visual: <FeeRowsVisual />,
      colSpan: 2,
      rowSpan: 2,
    },
    {
      id: "research",
      icon: icon(Target),
      label: "Research",
      title: real
        ? `${pct(real.prompting.accuracy)} field accuracy`
        : "Field accuracy",
      description: real
        ? `Prompting · ${real.prompting.config.docs} real documents. Same answer key: RAG ${pct(real.rag.accuracy)}, regex ${pct(real.regex.accuracy)}.`
        : state.status === "loading"
          ? "Loading the study results…"
          : "Study results are offline right now.",
      visual: real ? (
        <AccuracyBars
          rows={[
            ["Prompting", real.prompting.accuracy, "bg-method-prompting"],
            [
              "RAG",
              real.rag.accuracy,
              "bg-[color-mix(in_oklab,var(--primary)_35%,var(--muted-foreground))]",
            ],
            ["Regex", real.regex.accuracy, "bg-method-regex"],
          ]}
        />
      ) : undefined,
      colSpan: 2,
    },
    {
      id: "flags",
      icon: icon(Flag),
      label: "Red flags",
      title: "Red flags against other banks",
      description:
        "A fee is flagged when it is higher than most of the same fee in the real documents we studied.",
      visual: <FlagVisual />,
    },
    {
      id: "chat",
      icon: icon(MessageSquareText),
      label: "Ask the document",
      title: "Ask the document",
      description:
        "Questions are answered only from the PDF, with the page of every quote.",
      visual: <ChatVisual />,
    },
    {
      id: "compare",
      icon: icon(GitCompareArrows),
      label: "Compare",
      title: "Compare two cards",
      description:
        "Put two analyses side by side and see which one is cheaper, fee by fee.",
      colSpan: 2,
    },
    {
      id: "calculator",
      icon: icon(Calculator),
      label: "Calculator",
      title: "Cost calculator",
      description:
        "Paying late, closing early or withdrawing cash: see the extra cost from this document’s own fees.",
      colSpan: 2,
    },
  ];
}

function Features() {
  const rich = useRichEffects();
  const theme = useTheme();
  const features = useFeatures();
  return (
    <section
      aria-labelledby="features-title"
      className="mx-auto max-w-6xl px-5 pb-20 sm:px-8"
    >
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h2 id="features-title" className="text-headline-lg font-semibold">
            Everything In One Report
          </h2>
          <p className="max-w-prose text-body-md text-muted-foreground">
            What you get after one upload. Figures in the research tile come
            live from our study.
          </p>
        </div>
      </div>
      {rich ? (
        <Suspense fallback={<StaticFeatures features={features} />}>
          <MagicBento
            items={features}
            columns={4}
            rowHeight={180}
            gap={16}
            radius={12}
            theme={theme}
            glowColor="#10B981"
            textAutoHide={false}
            enableStars={false}
            enableTilt={false}
            enableMagnetism={false}
            clickEffect={false}
            spotlightRadius={340}
          />
        </Suspense>
      ) : (
        <StaticFeatures features={features} />
      )}
    </section>
  );
}

/** Same content without the effect: phones, reduced motion, low-power devices, and while Magic Bento loads. */
function StaticFeatures({ features }: { features: Feature[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {features.map((item) => (
        <li
          key={item.id}
          className={cn(
            "glow-card flex flex-col gap-3 rounded-xl border bg-card p-5",
            item.colSpan === 2 && "lg:col-span-2",
            item.rowSpan === 2 && "lg:row-span-2",
          )}
        >
          <span className="flex items-center gap-2 text-label-sm text-muted-foreground">
            {item.icon}
            {item.label}
          </span>
          {item.visual && <div aria-hidden="true">{item.visual}</div>}
          <div className="mt-auto flex flex-col gap-1">
            <h3 className="text-title-md font-semibold">{item.title}</h3>
            <p className="text-body-md text-muted-foreground">
              {item.description}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function FeeRowsVisual() {
  return (
    <div className="flex flex-col gap-2">
      {EXAMPLE.map((row) => (
        <div
          key={row.label}
          className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2"
        >
          <span className="truncate text-label-md text-muted-foreground">
            {row.label}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-mono-sm">{row.value}</span>
            <span className="rounded-full bg-primary-container px-2 py-0.5 font-mono text-mono-sm text-on-primary-container">
              p{row.page}
            </span>
          </span>
        </div>
      ))}
      <span className="text-label-sm text-faint">
        Example · HDFC Swiggy ORNGE
      </span>
    </div>
  );
}

function AccuracyBars({ rows }: { rows: [string, number, string][] }) {
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map(([name, value, color]) => (
        <div
          key={name}
          className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-3 text-label-sm"
        >
          <span className="text-muted-foreground">{name}</span>
          <span className="h-2 overflow-hidden rounded-full bg-surface-high">
            <span
              className={cn("block h-full rounded-full", color)}
              style={{ width: `${value * 100}%` }}
            />
          </span>
          <span className="text-right font-mono">{pct(value)}</span>
        </div>
      ))}
    </div>
  );
}

function FlagVisual() {
  return (
    <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-error-container px-2.5 py-1 text-label-sm text-on-error-container">
      <Flag className="size-3.5" aria-hidden="true" /> Higher than most cards
    </span>
  );
}

function ChatVisual() {
  return (
    <div className="flex flex-col gap-1.5 text-label-sm">
      <span className="self-end rounded-lg bg-surface-high px-2.5 py-1.5">
        What is the late fee?
      </span>
      <span className="self-start rounded-lg border bg-background px-2.5 py-1.5">
        Up to ₹1,300 <span className="font-mono text-faint">(page 3)</span>
      </span>
    </div>
  );
}
