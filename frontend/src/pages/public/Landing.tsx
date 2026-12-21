// Landing page in the author's CivicPulse layout: fixed calm Liquid Ether behind everything, centred hero
// (pill, two-line Blur Text headline, CTAs), "What you get" bento of GlowCards with small previews,
// an interactive late-payment cost section, "Who it's for", the real E1 accuracy (from /api/experiments,
// hidden when the backend is offline) and a final CTA. Every GlowCard has small drifting particles.
// Every number on this page is real: values from data/ground_truth/real_ground_truth.csv and the HDFC Swiggy
// KFS (data/raw_real_text/cc_hdfc_swiggy_kfs.json); previews are marked "Example".
import {
  FileText,
  GraduationCap,
  Landmark,
  MessageSquareText,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { EtherBackground } from "@/components/EtherBackground";
import { GlowCard } from "@/components/GlowCard";
import BlurText from "@/components/reactbits/BlurText";
import CountUp from "@/components/reactbits/CountUp";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { e1, useExperiments } from "@/lib/experiments";
import { cn } from "@/lib/utils";

export default function Landing() {
  const root = useReveal();
  return (
    // isolate: a layer of its own, so the fixed effect paints above the body background.
    <div ref={root} className="relative isolate">
      <title>FeeLens AI | Every hidden charge, found before you sign</title>
      <EtherBackground className="fixed" />
      <Hero />
      <WhatYouGet />
      <LateCost />
      <WhoFor />
      <AccuracyStrip />
      <FinalCta />
    </div>
  );
}

/** Scroll reveal: every `.reveal` element inside the returned ref gets `.is-in` while it is in view
 *  (CSS in index.css does the blur-in + slide up; reduced motion shows it at once). Elements added later,
 *  such as the accuracy strip after its data loads, are picked up too. */
function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const seen = new IntersectionObserver(
      (entries) => {
        // In view: show; out of view: hide again, so it replays on the way back (like the hero).
        for (const entry of entries)
          entry.target.classList.toggle("is-in", entry.isIntersecting);
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
    );
    const watch = () =>
      node
        .querySelectorAll(".reveal")
        .forEach((el) => seen.observe(el));
    watch();
    const added = new MutationObserver(watch);
    added.observe(node, { childList: true, subtree: true });
    return () => {
      seen.disconnect();
      added.disconnect();
    };
  }, []);
  return root;
}

/** Stagger for the nth revealed item. */
const delay = (i: number) => ({ "--reveal-delay": `${i * 150}ms` }) as CSSProperties;

/** Section heading: small uppercase eyebrow + title (+ optional line of text). */
function SectionHead({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <p className="eyebrow reveal">{eyebrow}</p>
      <h2
        id={id}
        className="reveal text-headline-lg font-semibold sm:text-display-sm"
        style={delay(1)}
      >
        {title}
      </h2>
      {children && (
        <p
          className="reveal text-body-md text-muted-foreground"
          style={delay(2)}
        >
          {children}
        </p>
      )}
    </div>
  );
}

function Hero() {
  return (
    // Exactly the first screen: pt clears the floating navbar, pb leaves room for the scroll hint.
    <section className="relative flex min-h-[100svh] flex-col justify-center px-5 pt-24 pb-28 sm:px-8">
      {/* Soft fade behind the text so it stays readable over the effect. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto h-96 max-w-3xl -translate-y-1/2 rounded-full bg-background/70 blur-3xl"
      />
      <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-7 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border bg-background/60 px-3 py-1 text-label-sm text-muted-foreground backdrop-blur-md">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-primary-icon shadow-[0_0_8px_var(--glow-edge)]"
          />
          AI-read bank fine print
        </span>
        <h1 className="flex flex-col items-center text-[clamp(1.5rem,4.6vw,3rem)] leading-[1.12] font-semibold tracking-[-0.03em]">
          <BlurText
            text="Every hidden charge in your loan,"
            delay={120}
            stepDuration={0.5}
            replayOnView
            className="justify-center"
          />
          <BlurText
            text="found before you sign."
            delay={120}
            stepDuration={0.5}
            replayOnView
            className="justify-center text-primary-text"
          />
        </h1>
        <p className="max-w-xl text-body-lg text-muted-foreground">
          Upload an Indian credit card or loan document. FeeLens AI finds all 12
          fees, shows the page and the exact sentence for each, and tells you
          what being late really costs.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg" className="h-11 px-5">
            <Link to="/register">Sign up free</Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-11 bg-background/60 px-5 backdrop-blur-md"
          >
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
        <p className="text-label-sm text-faint">
          Credit card MITCs · Loan KFS · 10 Indian banks
        </p>
      </div>
      <ScrollHint />
    </section>
  );
}

/** "SCROLL" + a small mouse at the bottom of the hero; bobs gently, fades out once the page is scrolled,
 *  and scrolls to "What you get" when clicked. */
function ScrollHint() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const check = () => setScrolled(window.scrollY > 40);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);
  function next() {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById("what-you-get")
      ?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }
  return (
    <button
      type="button"
      onClick={next}
      tabIndex={scrolled ? -1 : 0}
      aria-hidden={scrolled}
      aria-label="Scroll to what you get"
      className={cn(
        "absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 rounded-lg px-3 py-2 transition-opacity duration-300 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        scrolled && "pointer-events-none opacity-0",
      )}
    >
      <span className="eyebrow">Scroll</span>
      <span
        aria-hidden="true"
        className="hint-bob flex h-8 w-5 justify-center rounded-full border border-primary-icon/70 pt-1.5"
      >
        <span className="h-2 w-px rounded-full bg-primary-icon" />
      </span>
    </button>
  );
}

/* ---------- What you get (Magic Bento layout, every tile a GlowCard) ---------- */

// HDFC Swiggy ORNGE (ground truth R06), checked against the PDF.
const FEES = [
  { label: "Late payment fee", value: "₹1,300", page: 3 },
  { label: "Interest rate", value: "3.75% / month", page: 2 },
  { label: "Annual fee", value: "₹500", page: 1 },
  { label: "Forex markup", value: "Not stated", page: null },
];

// Monthly interest from the real ground truth (R09, R14, R06, R21).
const RATES = [
  { card: "ICICI 1838 Reserve", rate: 1.67 },
  { card: "Kotak Private", rate: 3.5 },
  { card: "HDFC Swiggy ORNGE", rate: 3.75 },
  { card: "IndusInd Nexxt", rate: 3.83 },
];

function Tile({
  index,
  title,
  text,
  className,
  children,
}: {
  index: number;
  title: string;
  text: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <GlowCard
      as="li"
      className={cn("reveal flex flex-col gap-5 p-5", className)}
      style={delay(index)}
    >
      {/* The preview is a picture of the feature: hidden from screen readers, the text below says it. */}
      <div
        aria-hidden="true"
        className="flex flex-1 flex-col justify-center gap-2 rounded-lg border bg-background/70 p-4"
      >
        {children}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-title-md font-semibold">{title}</h3>
        <p className="text-body-md text-muted-foreground">{text}</p>
      </div>
    </GlowCard>
  );
}

function PreviewHead({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-label-sm text-muted-foreground">{children}</span>
      <span className="eyebrow text-faint">Example</span>
    </div>
  );
}

function WhatYouGet() {
  const top = Math.max(...RATES.map((r) => r.rate));
  return (
    <section
      id="what-you-get"
      aria-labelledby="get-title"
      className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-20 sm:px-8"
    >
      <SectionHead
        id="get-title"
        eyebrow="What you get"
        title="Every fee, with proof you can check"
      >
        One upload gives you the full list, the source of each value and the
        tools to compare and plan.
      </SectionHead>
      <ul className="grid gap-4 md:grid-cols-2 lg:auto-rows-[minmax(220px,auto)] lg:grid-cols-4">
        <Tile
          index={1}
          title="12 fees, each with page and quote"
          text="A value is marked verified only when its quote is found word for word in your PDF."
          className="md:col-span-2 lg:row-span-2"
        >
          <PreviewHead>HDFC Swiggy ORNGE · KFS</PreviewHead>
          <ul className="flex flex-col gap-1.5">
            {FEES.map((fee) => (
              <li
                key={fee.label}
                className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2"
              >
                <span className="text-label-md">{fee.label}</span>
                <span className="flex items-center gap-2">
                  <span className="font-mono text-mono-md font-medium">
                    {fee.value}
                  </span>
                  {fee.page ? (
                    <span className="rounded-full bg-primary-container px-2 py-0.5 text-mono-sm text-on-primary-container">
                      p.{fee.page} ✓
                    </span>
                  ) : (
                    <span className="rounded-full border px-2 py-0.5 text-mono-sm text-faint">
                      none
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="rounded-md border border-dashed px-3 py-2 text-mono-sm text-muted-foreground">
            “More than Rs. 50,000 Rs. 1,300” · page 3
          </p>
        </Tile>
        <Tile
          index={2}
          title="Red flags against other banks"
          text="A fee higher than 75% of the cards in our study gets a red flag."
          className="md:col-span-2"
        >
          <PreviewHead>Interest per month</PreviewHead>
          {RATES.map((r) => (
            <div
              key={r.card}
              className="grid grid-cols-[8.5rem_1fr_3.5rem] items-center gap-2"
            >
              <span className="truncate text-label-sm text-muted-foreground">
                {r.card}
              </span>
              <span className="h-1.5 rounded-full bg-border">
                <span
                  className={cn(
                    "block h-full rounded-full",
                    r.rate === top ? "bg-destructive" : "bg-primary-icon",
                  )}
                  style={{ width: `${(r.rate / top) * 100}%` }}
                />
              </span>
              <span
                className={cn(
                  "text-right font-mono text-mono-sm",
                  r.rate === top && "text-destructive",
                )}
              >
                {r.rate.toFixed(2)}%
              </span>
            </div>
          ))}
        </Tile>
        <Tile
          index={3}
          title="Ask the document"
          text="Chat with your PDF. Every answer cites its page."
        >
          <p className="self-end rounded-lg rounded-br-sm bg-surface-high px-3 py-2 text-label-sm">
            Late fee if I owe ₹30,000?
          </p>
          <p className="self-start rounded-lg rounded-bl-sm border bg-card px-3 py-2 text-label-sm">
            ₹1,100 (for ₹25,001 to ₹50,000).{" "}
            <span className="text-primary-text">Page 3</span>
          </p>
        </Tile>
        <Tile
          index={4}
          title="Compare two cards"
          text="Side by side, the cheaper value highlighted."
        >
          <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-1.5 text-label-sm">
            <span />
            <span className="text-faint">Swiggy</span>
            <span className="text-faint">Kotak C+</span>
            <span className="text-muted-foreground">Annual fee</span>
            <span className="font-mono text-primary-text">₹500</span>
            <span className="font-mono">₹750</span>
            <span className="text-muted-foreground">Interest</span>
            <span className="font-mono">3.75%</span>
            <span className="font-mono">3.75%</span>
          </div>
        </Tile>
        <Tile
          index={5}
          title="Cost calculator"
          text="Late by N months, early closure or a cash withdrawal."
        >
          <PreviewHead>60 days late on ₹40,000</PreviewHead>
          <p className="font-mono text-headline-lg font-semibold">
            <CountUp to={4059} prefix="₹" separator="," duration={1.2} replayOnView />
          </p>
          <span className="h-1 rounded-full bg-border">
            <span className="block h-full w-2/3 rounded-full bg-primary-icon" />
          </span>
        </Tile>
        <Tile
          index={6}
          title="One-page PDF report"
          text="Download a summary to keep or share before you sign."
          className="md:col-span-2 lg:col-span-3"
        >
          <div className="flex items-center gap-4">
            <span className="flex h-20 w-16 shrink-0 flex-col gap-1.5 rounded-md border bg-card p-2">
              <span className="h-1.5 w-3/4 rounded-full bg-primary-icon" />
              <span className="h-1 w-full rounded-full bg-border" />
              <span className="h-1 w-5/6 rounded-full bg-border" />
              <span className="h-1 w-full rounded-full bg-border" />
              <span className="h-1 w-2/3 rounded-full bg-border" />
            </span>
            <span className="flex flex-col gap-1">
              <span className="flex items-center gap-2 text-label-md">
                <FileText className="size-4 text-primary-icon" />
                feelens-report.pdf
              </span>
              <span className="text-label-sm text-faint">
                12 fees · red flags · sources
              </span>
            </span>
          </div>
        </Tile>
      </ul>
    </section>
  );
}

/* ---------- What a late payment really costs (interactive) ---------- */

// HDFC Bank Swiggy KFS, pages 2-3: "Late Payment Charges (excl. GST) w.e.f. 1st Oct, 2025", by bill amount.
const SLABS: [upTo: number, fee: number][] = [
  [100, 0],
  [500, 100],
  [1000, 500],
  [5000, 600],
  [10000, 750],
  [25000, 900],
  [50000, 1100],
  [Infinity, 1300],
];
// Same KFS, page 2: "3.75% per month (45% annually)".
const YEARLY_RATE = 0.45;
const AMOUNTS = [3000, 15000, 40000, 75000];
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** Late fee (slab) + simple interest for the days late. */
function lateCost(outstanding: number, days: number) {
  const fee = SLABS.find(([upTo]) => outstanding <= upTo)![1];
  const interest = (outstanding * YEARLY_RATE * days) / 365;
  return { fee, interest, total: fee + interest };
}

function LateCost() {
  const [amount, setAmount] = useState(40000);
  const [days, setDays] = useState(60);
  const cost = lateCost(amount, days);
  return (
    <section
      aria-labelledby="late-title"
      className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-20 sm:px-8"
    >
      <SectionHead
        id="late-title"
        eyebrow="What a late payment really costs"
        title="Pick a bill, slide the days"
      >
        Real charges from the HDFC Bank Swiggy card Key Fact Statement: a late
        fee by bill size plus 3.75% interest a month.
      </SectionHead>
      <GlowCard
        className="reveal grid gap-8 p-6 md:grid-cols-[1fr_auto] md:p-8"
        style={delay(1)}
      >
        <div className="flex flex-col gap-8">
          <fieldset className="flex flex-col gap-3">
            <legend className="eyebrow mb-3">Amount you owe</legend>
            <div className="flex flex-wrap gap-2">
              {AMOUNTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={amount === value}
                  onClick={() => setAmount(value)}
                  className={cn(
                    "min-h-10 rounded-lg border px-4 font-mono text-mono-md outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
                    amount === value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {inr(value)}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <span id="days-label" className="eyebrow">
                Days late
              </span>
              <span className="font-mono text-mono-md">{days} days</span>
            </div>
            <Slider
              thumbLabel="Days late"
              min={1}
              max={90}
              step={1}
              value={[days]}
              onValueChange={([value]) => setDays(value ?? 1)}
            />
          </div>
        </div>
        <dl
          aria-live="polite"
          className="grid content-start gap-4 rounded-lg border bg-background/70 p-5 md:min-w-72"
        >
          <Line label="Late payment fee" value={inr(cost.fee)} />
          <Line label={`Interest, ${days} days`} value={inr(cost.interest)} />
          <div className="flex flex-col gap-1 border-t pt-4">
            <dt className="eyebrow">Extra you pay</dt>
            <dd className="font-mono text-display-sm font-semibold text-primary-text">
              <CountUp
                to={Math.round(cost.total)}
                prefix="₹"
                separator=","
                duration={0.6}
                replayOnView
              />
            </dd>
          </div>
        </dl>
        <p className="text-label-sm text-faint md:col-span-2">
          Example, before GST. Simplified: interest is counted only for the days
          late. Banks usually charge it from the purchase date, so the real cost
          can be higher.
        </p>
      </GlowCard>
    </section>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-6">
      <dt className="text-label-md text-muted-foreground">{label}</dt>
      <dd className="font-mono text-mono-md font-medium">{value}</dd>
    </div>
  );
}

/* ---------- Who it's for ---------- */

const AUDIENCE: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Landmark,
    title: "Borrowers",
    text: "Taking a personal loan or a new card? See the processing fee, foreclosure charge and penal interest before you sign.",
  },
  {
    icon: GraduationCap,
    title: "Students with a first card",
    text: "Find out what a late payment, a cash withdrawal or spending abroad will cost, in plain words.",
  },
  {
    icon: ShieldCheck,
    title: "Admins and reviewers",
    text: "Check AI values against the document text, correct them, and keep the demo library up to date.",
  },
];

function WhoFor() {
  return (
    <section
      aria-labelledby="who-title"
      className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-20 sm:px-8"
    >
      <SectionHead
        id="who-title"
        eyebrow="Who it's for"
        title="Made for the people who sign"
      />
      <ul className="grid gap-4 md:grid-cols-3">
        {AUDIENCE.map((item, i) => (
          <GlowCard
            as="li"
            key={item.title}
            className="reveal flex flex-col gap-4 p-6"
            style={delay(i + 1)}
          >
            <span className="inline-flex size-10 items-center justify-center rounded-lg border bg-background/70">
              <item.icon
                className="size-5 text-primary-icon"
                aria-hidden="true"
              />
            </span>
            <h3 className="text-title-md font-semibold">{item.title}</h3>
            <p className="text-body-md text-muted-foreground">{item.text}</p>
          </GlowCard>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Accuracy (real E1 numbers; nothing shown while loading or when the backend is offline) ---------- */

function AccuracyStrip() {
  const state = useExperiments();
  const real = state.status === "ready" ? e1(state.rows, "real") : null;
  if (!real) return null;
  const best = real.prompting;
  return (
    <section
      aria-label="Accuracy on real documents"
      className="border-y border-black/5 bg-white/50 backdrop-blur-xl dark:border-white/10 dark:bg-black/40"
    >
      <p className="reveal mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-5 py-6 text-center font-mono text-mono-md sm:px-8">
        <span className="text-headline-md font-semibold text-primary-text">
          <CountUp
            to={Number((best.accuracy * 100).toFixed(1))}
            decimals={1}
            suffix="%"
            duration={1.2}
            replayOnView
          />
        </span>
        <span aria-hidden="true" className="text-faint">
          ·
        </span>
        <span>Prompting</span>
        <span aria-hidden="true" className="text-faint">
          ·
        </span>
        <span className="text-muted-foreground">
          <CountUp to={best.config.docs ?? 0} duration={1} replayOnView /> real
          documents
        </span>
      </p>
    </section>
  );
}

/* ---------- Final CTA ---------- */

function FinalCta() {
  return (
    <section
      aria-labelledby="cta-title"
      className="mx-auto max-w-6xl px-5 pt-10 pb-24 sm:px-8"
    >
      <GlowCard className="reveal relative overflow-hidden px-6 py-16 text-center">
        {/* Soft lime glow line along the top edge. */}
        <span
          aria-hidden="true"
          className="absolute inset-x-[15%] top-0 h-px bg-primary-icon shadow-[0_0_24px_4px_color-mix(in_oklab,var(--glow-edge)_45%,transparent)]"
        />
        <div className="relative flex flex-col items-center gap-6">
          <MessageSquareText
            className="size-6 text-primary-icon"
            aria-hidden="true"
          />
          <h2 id="cta-title" className="text-display-sm font-semibold">
            Got a loan or card document?
          </h2>
          <p className="max-w-md text-body-md text-muted-foreground">
            Make a free account and upload your first PDF.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="h-11 px-5">
              <Link to="/register">Create account</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-11 px-5">
              <Link to="/login">I already have one</Link>
            </Button>
          </div>
        </div>
      </GlowCard>
    </section>
  );
}
