// "How it works": the problem, the five steps, the three methods, the real E1 results (GET /api/experiments,
// never hard-coded), what the labels on a result mean, and the limits. Plain words, same look as Landing.
import { Flag, Quote, ShieldCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { GlowCard } from "@/components/GlowCard";
import { PageBody, SectionHead } from "@/components/PageParts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/context/AuthContext";
import { delay, useReveal } from "@/lib/effects";
import {
  e1,
  METHOD_NAMES,
  pct,
  useExperiments,
  type Method,
} from "@/lib/experiments";
import { cn } from "@/lib/utils";

export default function About() {
  const root = useReveal();
  return (
    <div ref={root}>
      <title>How it works | FeeLens AI</title>
      <PageBody className="max-w-6xl gap-20 pt-10 pb-24 lg:px-8">
        <header className="flex max-w-3xl flex-col gap-4">
          <h1 className="text-display-sm font-semibold text-balance sm:text-display-lg">
            How FeeLens AI finds the fees
          </h1>
          <p className="max-w-prose text-body-lg text-muted-foreground">
            Bank documents list their fees, but often deep in the fine print. A
            late fee can be on page 3, the penal interest on page 9 and the cash
            withdrawal fee in a table. Many people sign without knowing what
            they may have to pay. FeeLens AI reads the document, lists 12 common
            fees and shows where each one is written.
          </p>
        </header>
        <Steps />
        <Methods />
        <Results />
        <Labels />
        <Limits />
        <Cta />
      </PageBody>
    </div>
  );
}

function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-8">
      <SectionHead id={id} eyebrow={eyebrow} title={title}>
        {intro}
      </SectionHead>
      {children}
    </section>
  );
}

const STEPS = [
  {
    title: "Upload",
    text: "You upload one PDF of a credit card or loan document.",
  },
  {
    title: "Read",
    text: "The server takes the text out of the PDF, page by page.",
  },
  {
    title: "Extract 12 fees",
    text: "An AI model reads the whole text and returns each fee with its page and the sentence it came from.",
  },
  {
    title: "Check quotes",
    text: "Our own code, not the AI, searches the PDF text for every sentence the AI returned.",
  },
  {
    title: "Results",
    text: "You see all 12 fees, their pages, a short summary and red flags for fees that are unusually high.",
  },
];

function Steps() {
  return (
    <Section id="steps" eyebrow="The steps" title="From PDF to fee list">
      {/* One connected line of steps: down the left side on phones, across the top on wide screens. */}
      <ol className="grid lg:grid-cols-5">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            className="reveal relative flex gap-4 pb-8 last:pb-0 lg:flex-col lg:pr-6 lg:pb-0"
            style={delay(i)}
          >
            {i < STEPS.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute top-9 bottom-0 left-[1.125rem] w-px bg-border lg:top-[1.125rem] lg:right-0 lg:bottom-auto lg:left-9 lg:h-px lg:w-auto"
              />
            )}
            <span
              aria-hidden="true"
              className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-primary-icon bg-background font-mono text-mono-md font-medium"
            >
              {i + 1}
            </span>
            <div className="flex flex-col gap-1 pt-1 lg:pt-0">
              <h3 className="text-title-md font-semibold">{step.title}</h3>
              <p className="text-body-md text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const DOT: Record<Method, string> = {
  regex: "bg-method-regex",
  prompting: "bg-method-prompting",
  rag: "bg-method-rag",
};

const METHODS: { key: Method; how: string; good: string; weak: string }[] = [
  {
    key: "regex",
    how: "Fixed rules, no AI. It looks for words like “late payment” and takes the amount or percentage next to them.",
    good: "Very fast, and gives the same answer every time.",
    weak: "Easily confused by tables, unusual wording and many amounts on one line.",
  },
  {
    key: "prompting",
    how: "The whole document goes to an AI model with one question: find these 12 fees and quote the sentence for each.",
    good: "The model sees everything at once, so it can connect a table with its notes.",
    weak: "It can still return a wrong value or change the words of a quote.",
  },
  {
    key: "rag",
    how: "Retrieval-Augmented Generation. The document is cut into small parts. For each fee, only the parts that look most related go to the AI model.",
    good: "Every answer must come with a quote from those parts.",
    weak: "If the right part is not picked, the fee is missed.",
  },
];

function Methods() {
  return (
    <Section
      id="methods"
      eyebrow="Three methods"
      title="We tested three ways to read the fine print"
      intro="All three were asked for the same 12 fees in the same documents."
    >
      <GlowCard className="reveal divide-y">
        {METHODS.map((m) => (
          <article
            key={m.key}
            className="grid gap-4 p-6 lg:grid-cols-[10rem_1.4fr_1fr_1fr] lg:gap-8"
          >
            <h3 className="flex items-center gap-2 self-start text-title-md font-semibold">
              <MethodDot method={m.key} />
              {METHOD_NAMES[m.key]}
            </h3>
            <p className="text-body-md">{m.how}</p>
            <Point label="Good">{m.good}</Point>
            <Point label="Weak">{m.weak}</Point>
          </article>
        ))}
      </GlowCard>
      <p className="max-w-prose text-body-md text-muted-foreground">
        This website uses prompting to extract the fees. The FeeLens Assistant,
        the chat about your document, uses RAG to find the right pages for a
        question.
      </p>
    </Section>
  );
}

const MethodDot = ({ method }: { method: Method }) => (
  <span
    aria-hidden="true"
    className={cn("block size-2.5 shrink-0 rounded-full", DOT[method])}
  />
);

function Point({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="flex flex-col gap-1 text-body-md text-muted-foreground">
      <span className="text-label-md font-medium text-foreground">{label}</span>
      {children}
    </p>
  );
}

const ORDER: Method[] = ["regex", "prompting", "rag"];

function Results() {
  const state = useExperiments();
  const real = state.status === "ready" ? e1(state.rows, "real") : null;
  const docs = real?.prompting.config.docs;
  return (
    <Section
      id="results"
      eyebrow="Results"
      title={
        docs ? `Tested on ${docs} real documents` : "Tested on real documents"
      }
      intro="Public credit card and loan documents from Indian banks, compared with a list of the right answers."
    >
      {real ? (
        <>
          <GlowCard className="reveal overflow-hidden">
            {/* Phones: tighter cells and a word break, so all four columns fit at 360 px. */}
            <Table className="max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5">
              <caption className="sr-only">
                Accuracy, F1 score and hallucination rate of the three methods
                on real documents
              </caption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="max-sm:pl-4! sm:pl-6">Method</TableHead>
                  <TableHead className="sm:w-1/2">Accuracy</TableHead>
                  <TableHead className="text-right">F1</TableHead>
                  <TableHead className="text-right whitespace-normal max-sm:pr-4! sm:pr-6">
                    Halluci&shy;nation
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ORDER.map((method) => (
                  <TableRow key={method}>
                    <TableHead
                      scope="row"
                      className="h-14 font-medium max-sm:pl-4! sm:pl-6"
                    >
                      <span className="flex items-center gap-2">
                        <span className="max-sm:hidden">
                          <MethodDot method={method} />
                        </span>
                        {METHOD_NAMES[method]}
                      </span>
                    </TableHead>
                    <TableCell>
                      <span className="flex items-center gap-4">
                        <span className="w-14 shrink-0 font-mono text-mono-md font-medium">
                          {pct(real[method].accuracy)}
                        </span>
                        <span
                          aria-hidden="true"
                          className="h-2 flex-1 max-sm:hidden"
                        >
                          <span
                            className={cn(
                              "block h-full rounded-r-sm",
                              DOT[method],
                            )}
                            style={{ width: `${real[method].accuracy * 100}%` }}
                          />
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono text-mono-md">
                      {pct(real[method].f1)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-mono-md max-sm:pr-4! sm:pr-6">
                      {pct(real[method].hallucination_rate)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </GlowCard>
          <dl className="grid gap-x-10 gap-y-5 text-body-md md:grid-cols-3">
            <Term name="Accuracy (higher is better)">
              How many of all checked fees were right. “Not in the document” is
              also a right answer when it is true.
            </Term>
            <Term name="F1 (higher is better)">
              One score for two things: how many returned values were right, and
              how many of the stated fees were found.
            </Term>
            <Term name="Hallucination (lower is better)">
              How many of the returned values were for a fee the document does
              not state, or had a number that is nowhere in it.
            </Term>
          </dl>
          <p className="max-w-prose text-body-md">
            We expected RAG to win. It did not: with the settings we planned,
            plain prompting was the most accurate and had the fewest
            hallucinations. That is why this website uses it.
          </p>
        </>
      ) : state.status === "loading" ? (
        <div role="status" className="flex flex-col gap-3">
          <Skeleton className="h-56 rounded-xl" />
          <p className="text-label-md text-muted-foreground">
            Loading the results. The server may need a minute to wake up.
          </p>
        </div>
      ) : (
        <p
          role="alert"
          className="rounded-xl border p-6 text-body-md text-muted-foreground"
        >
          The results could not load, so no numbers are shown here. Please
          reload the page in a minute.
        </p>
      )}
    </Section>
  );
}

function Term({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-label-md font-medium">{name}</dt>
      <dd className="text-muted-foreground">{children}</dd>
    </div>
  );
}

function Labels() {
  return (
    <Section
      id="labels"
      eyebrow="The labels"
      title="What Verified and Unverified mean"
      intro="The AI must give a quote for every value. Our code then looks for that quote in your PDF."
    >
      <div className="grid gap-4 md:grid-cols-2">
        <GlowCard className="reveal flex flex-col items-start gap-3 p-6">
          <h3>
            <Badge variant="verified">
              <ShieldCheck aria-hidden="true" /> Verified
            </Badge>
          </h3>
          <p className="text-body-md">
            The quote was found in your PDF. You can open the page and read it
            yourself.
          </p>
          <p className="text-body-md text-muted-foreground">
            It does not prove that the value is right. The AI can quote a real
            sentence that is about another card or another charge.
          </p>
        </GlowCard>
        <GlowCard className="reveal flex flex-col items-start gap-3 p-6">
          <h3>
            <Badge variant="warning">
              <TriangleAlert aria-hidden="true" /> Unverified
            </Badge>
          </h3>
          <p className="text-body-md">
            The quote was not found word for word. The value may still be right,
            for example when the text comes from a complicated table.
          </p>
          <p className="text-body-md text-muted-foreground">
            Check it in the PDF before you rely on it.
          </p>
        </GlowCard>
      </div>
      <dl className="grid gap-x-10 gap-y-5 text-body-md md:grid-cols-2">
        <div className="flex gap-3">
          <Quote
            className="mt-1 size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <Term name="Not stated">
            The AI did not find this fee in the document. It does not mean the
            fee is zero, so ask the bank.
          </Term>
        </div>
        <div className="flex gap-3">
          <Flag
            className="mt-1 size-4 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <Term name="Red flag">
            The fee is higher than more than 75% of the values for the same fee
            in our study documents.
          </Term>
        </div>
      </dl>
    </Section>
  );
}

const LIMITS = [
  "Results can be wrong or incomplete. Always check the original document before you sign.",
  "This is a student project, not financial advice.",
  "Only PDFs with real text work. Scanned pages and photos cannot be read.",
  "A document that lists many cards is read for one card or loan at a time.",
  "The test set is small and has only public documents from Indian banks, so results on other documents may differ.",
  "Red flags need at least 5 study values for the same fee. For loans, only penal and foreclosure charges have enough.",
];

function Limits() {
  return (
    <Section id="limits" eyebrow="Limits" title="What it cannot do">
      <ul className="grid max-w-4xl gap-x-10 gap-y-4 md:grid-cols-2">
        {LIMITS.map((limit) => (
          <li
            key={limit}
            className="border-t pt-4 text-body-md text-muted-foreground"
          >
            {limit}
          </li>
        ))}
      </ul>
      <p className="max-w-prose text-body-md">
        Please upload only sample or public documents. The{" "}
        <Link
          to="/privacy"
          className="rounded-sm underline underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring"
        >
          privacy page
        </Link>{" "}
        says who processes the text.
      </p>
    </Section>
  );
}

function Cta() {
  const auth = useAuth();
  if (auth.status === "signed-in") return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button asChild size="lg" className="h-11 px-5">
        <Link to="/register">Sign up free</Link>
      </Button>
      <Button asChild size="lg" variant="outline" className="h-11 px-5">
        <Link to="/login">Sign in</Link>
      </Button>
    </div>
  );
}
