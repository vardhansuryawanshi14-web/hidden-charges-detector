// Rebuilt from the Stitch "feelens_ai_analysis_results" screen, wired to GET /api/analyses/{id}.
// React Bits: Animated List (the 12 fees), Glass Surface (floating "Ask the document" button), Dock (quick actions,
// desktop). shadcn: Context Menu (right-click a fee), Sheet (chat), Dialog + Combobox (re-run for another variant),
// Alert Dialog (delete), Dropdown Menu (quick actions on phones), Badge, Skeleton, Spinner.
import {
  Copy,
  Download,
  Ellipsis,
  FileText,
  Flag,
  MessageSquare,
  Quote,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { ChatPanel } from "@/components/ChatPanel";
import { Combobox } from "@/components/Combobox";
import { EmptyState, Panel } from "@/components/PageParts";
import AnimatedList from "@/components/reactbits/AnimatedList";
import Dock from "@/components/reactbits/Dock";
import GlassSurface from "@/components/reactbits/GlassSurface";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  deleteAnalysis,
  downloadReport,
  getAnalysis,
  NOT_PRESENT,
  rerunAnalysis,
  type Analysis,
  type ExtractedField,
  type RedFlag,
} from "@/lib/analysis";
import { ApiError } from "@/lib/api";
import { useReducedMotion } from "@/lib/effects";
import { useTheme } from "@/lib/theme";
import { rupees } from "@/lib/money";
import { cn } from "@/lib/utils";

type Load =
  | { status: "loading" }
  | { status: "error"; message: string; notFound: boolean }
  | { status: "ready"; analysis: Analysis };
type Actions = {
  report: () => void;
  compare: () => void;
  ask: () => void;
  rerun: () => void;
  remove: () => void;
};

const message = (caught: unknown) =>
  caught instanceof ApiError
    ? caught.message
    : "Something went wrong. Please try again.";

export default function Results() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [selected, setSelected] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  // History's "Re-run" opens this page with the variant picker already open.
  const [rerunOpen, setRerunOpen] = useState(
    Boolean((useLocation().state as { rerun?: boolean } | null)?.rerun),
  );
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState<"report" | "delete" | null>(null);

  useEffect(() => {
    let live = true;
    setLoad({ status: "loading" });
    getAnalysis(id)
      .then((analysis) => live && setLoad({ status: "ready", analysis }))
      .catch(
        (caught) =>
          live &&
          setLoad({
            status: "error",
            message: message(caught),
            notFound: caught instanceof ApiError && caught.status === 404,
          }),
      );
    return () => {
      live = false;
    };
  }, [id]);

  if (load.status === "loading") return <ResultsSkeleton />;
  if (load.status === "error")
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16">
        <title>Analysis | FeeLens AI</title>
        <h1 className="sr-only">Analysis</h1>
        <EmptyState
          icon={ShieldAlert}
          title={
            load.notFound
              ? "This analysis was not found"
              : "The analysis could not load"
          }
        >
          {load.notFound
            ? "It may have been deleted, or it belongs to another account."
            : load.message}
        </EmptyState>
        <Button asChild className="mx-auto mt-4 flex w-fit">
          <Link to="/history">Open history</Link>
        </Button>
      </div>
    );

  const { analysis } = load;
  const flags = new Map(
    (analysis.red_flags ?? []).map((flag) => [flag.field, flag]),
  );
  const fields = analysis.fields;
  const field = fields[selected];
  const found = fields.filter((f) => f.value !== NOT_PRESENT);
  const hasVariants = (analysis.variants?.length ?? 0) > 1;

  const report = async () => {
    setBusy("report");
    try {
      await downloadReport(analysis.id, analysis.file_name);
    } catch (caught) {
      toast.error("The report could not be made", {
        description: message(caught),
      });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("delete");
    try {
      await deleteAnalysis(analysis.id);
      toast.success("Analysis deleted");
      navigate("/history");
    } catch (caught) {
      toast.error("The analysis was not deleted", {
        description: message(caught),
      });
      setBusy(null);
    }
  };

  const copy = (f: ExtractedField) =>
    navigator.clipboard.writeText(f.value).then(
      () => toast.success("Value copied"),
      () => toast.error("Copy is not allowed in this browser"),
    );

  const actions: Actions = {
    report,
    compare: () => navigate(`/compare?first=${analysis.id}`),
    ask: () => setChatOpen(true),
    rerun: () => setRerunOpen(true),
    remove: () => setDeleteOpen(true),
  };

  return (
    <div className="flex min-h-full flex-col pb-28">
      <title>{`${analysis.file_name} | FeeLens AI`}</title>
      <header className="border-b bg-background px-5 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <FileText
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <h1 className="min-w-0 truncate text-title-md font-semibold">
              {analysis.file_name}
            </h1>
            {analysis.target_variant && (
              <Badge variant="outline">{analysis.target_variant}</Badge>
            )}
            <span className="font-mono text-mono-sm text-faint">
              {analysis.page_count ? `${analysis.page_count} pages · ` : ""}
              {new Date(analysis.created_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
          </div>
          <MobileActions actions={actions} hasVariants={hasVariants} />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-6 sm:px-6">
        {analysis.status !== "done" ? (
          <Panel className="flex items-start gap-3 p-6" role="alert">
            <ShieldAlert
              className="mt-0.5 size-5 shrink-0 text-destructive"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1">
              <h2 className="text-title-md font-semibold">
                This analysis{" "}
                {analysis.status === "failed" ? "failed" : "is still running"}
              </h2>
              <p className="text-body-md text-muted-foreground">
                Upload the document again to start a new analysis.
              </p>
            </div>
          </Panel>
        ) : (
          <Summary
            analysis={analysis}
            found={found.length}
            verified={found.filter((f) => f.verified).length}
          />
        )}

        <div className="grid items-start gap-6 lg:grid-cols-12 [&>*]:min-w-0">
          <section
            aria-labelledby="fees-title"
            className="flex flex-col gap-3 lg:col-span-7"
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="fees-title" className="text-headline-md font-semibold">
                The 12 Fees
              </h2>
              <span className="hidden text-label-sm text-faint md:inline">
                Right-click a fee for more
              </span>
            </div>
            <FeeList
              fields={fields}
              flags={flags}
              selected={selected}
              onSelect={setSelected}
              onCopy={copy}
              actions={actions}
            />
          </section>

          <aside
            aria-label="Source proof"
            className="lg:sticky lg:top-6 lg:col-span-5"
          >
            {field && (
              <Evidence
                field={field}
                flag={flags.get(field.field_key)}
                onCopy={() => copy(field)}
              />
            )}
          </aside>
        </div>
      </div>

      <QuickDock actions={actions} busy={busy} hasVariants={hasVariants} />
      <AskButton onClick={actions.ask} />

      <Sheet open={chatOpen} onOpenChange={setChatOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b">
            <SheetTitle>Ask the Document</SheetTitle>
            <SheetDescription>
              Answers quote {analysis.file_name} and cite its pages.
            </SheetDescription>
          </SheetHeader>
          {chatOpen && <ChatPanel analysisId={analysis.id} />}
        </SheetContent>
      </Sheet>

      <RerunDialog
        open={rerunOpen}
        onOpenChange={setRerunOpen}
        analysis={analysis}
        onDone={(next) => {
          toast.success("New analysis ready", {
            description: next.target_variant ?? undefined,
          });
          navigate(`/analyses/${next.id}`);
        }}
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this analysis?</AlertDialogTitle>
            <AlertDialogDescription>
              {analysis.file_name}, its 12 fees and its chat are removed for
              good. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={busy === "delete"}
              onClick={(event) => {
                event.preventDefault();
                void remove();
              }}
            >
              {busy === "delete" && <Spinner />} Delete analysis
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Summary({
  analysis,
  found,
  verified,
}: {
  analysis: Analysis;
  found: number;
  verified: number;
}) {
  const flagCount = analysis.red_flags?.length ?? 0;
  return (
    <Panel aria-label="Total cost summary" className="flex flex-col gap-3 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-1 text-label-md font-medium">Total cost summary</h2>
        <Badge variant="secondary" className="font-mono">
          {found} of 12 fees found
        </Badge>
        <Badge variant="verified" className="font-mono">
          {verified} verified
        </Badge>
        {flagCount > 0 && (
          <Badge variant="risk" className="font-mono">
            <Flag aria-hidden="true" /> {flagCount} red{" "}
            {flagCount === 1 ? "flag" : "flags"}
          </Badge>
        )}
      </div>
      {analysis.summary_text && (
        <p className="max-w-prose text-body-md text-muted-foreground">
          {analysis.summary_text}
        </p>
      )}
    </Panel>
  );
}

function FeeList({
  fields,
  flags,
  selected,
  onSelect,
  onCopy,
  actions,
}: {
  fields: ExtractedField[];
  flags: Map<string, RedFlag>;
  selected: number;
  onSelect: (index: number) => void;
  onCopy: (field: ExtractedField) => void;
  actions: Actions;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatedList
      ariaLabel="Fees found in this document"
      items={fields.map((f) => ({ id: f.field_key, title: f.label }))}
      initialSelectedIndex={selected}
      onItemSelect={(_, index) => onSelect(index)}
      selectOnHover={false}
      showGradients={false}
      displayScrollbar={false}
      frame={false}
      animation={reduced ? "none" : "slide"}
      animateOnce
      width="100%"
      maxHeight="none"
      radius={8}
      gap={6}
      itemClassName="glow-card"
      accentColor="var(--primary-icon)"
      style={
        {
          "--al-tile": "var(--card)",
          "--al-tile-edge": "var(--border)",
          "--al-tile-highlight": "transparent",
          "--al-tile-shadow": "none",
          "--al-ink": "var(--foreground)",
          "--al-muted": "var(--muted-foreground)",
          "--al-ring-fill": "transparent",
        } as CSSProperties
      }
      renderItem={(_, index, isSelected) => {
        const f = fields[index]!;
        const missing = f.value === NOT_PRESENT;
        const flag = flags.get(f.field_key);
        return (
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-0.5">
                <span
                  className={cn(
                    "text-label-md",
                    isSelected ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {f.label}
                </span>
                <span className="flex flex-wrap items-center justify-end gap-2">
                  <span
                    className={cn(
                      "font-mono text-mono-md font-medium",
                      missing && "text-faint",
                    )}
                  >
                    {missing ? "Not stated" : rupees(f.value)}
                  </span>
                  {!missing && f.page && (
                    <Badge variant="outline" className="font-mono">
                      p{f.page}
                    </Badge>
                  )}
                  {!missing &&
                    (f.verified ? (
                      <Badge variant="verified">
                        <ShieldCheck aria-hidden="true" /> Verified
                      </Badge>
                    ) : (
                      <Badge variant="warning">Unverified</Badge>
                    ))}
                  {flag && (
                    <Badge variant="risk">
                      <Flag aria-hidden="true" /> Red flag
                    </Badge>
                  )}
                </span>
              </span>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-52">
              <ContextMenuItem onSelect={() => onSelect(index)}>
                <Quote aria-hidden="true" /> Open source quote
              </ContextMenuItem>
              <ContextMenuItem disabled={missing} onSelect={() => onCopy(f)}>
                <Copy aria-hidden="true" /> Copy value
              </ContextMenuItem>
              <ContextMenuItem onSelect={actions.report}>
                <Download aria-hidden="true" /> Download report
              </ContextMenuItem>
              <ContextMenuItem onSelect={actions.rerun}>
                <RefreshCw aria-hidden="true" /> Re-run
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" onSelect={actions.remove}>
                <Trash2 aria-hidden="true" /> Delete analysis
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        );
      }}
    />
  );
}

function Evidence({
  field,
  flag,
  onCopy,
}: {
  field: ExtractedField;
  flag?: RedFlag;
  onCopy: () => void;
}) {
  const missing = field.value === NOT_PRESENT;
  return (
    <Panel as="article" className="flex flex-col gap-4 p-6" aria-live="polite">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-md font-semibold">{field.label}</h2>
        <p className={cn("font-mono text-mono-lg", missing && "text-faint")}>
          {missing ? "Not stated in this document" : rupees(field.value)}
        </p>
      </div>
      {!missing && (
        <div className="flex flex-wrap gap-2">
          {field.page && (
            <Badge variant="outline" className="font-mono">
              Page {field.page}
            </Badge>
          )}
          {field.verified ? (
            <Badge variant="verified">
              <ShieldCheck aria-hidden="true" /> Quote found in the PDF
            </Badge>
          ) : (
            <Badge variant="warning">
              Quote not found word for word: check the PDF
            </Badge>
          )}
          {field.corrected_by_admin && (
            <Badge variant="secondary">Corrected by a reviewer</Badge>
          )}
        </div>
      )}
      {field.quote ? (
        <figure className="flex flex-col gap-2 rounded-lg border bg-background p-4">
          <figcaption className="text-label-sm text-faint">
            Exact quote from the PDF
          </figcaption>
          <blockquote className="font-mono text-mono-sm leading-relaxed text-muted-foreground">
            “{field.quote}”
          </blockquote>
        </figure>
      ) : (
        <EmptyState
          icon={Quote}
          title={missing ? "Nothing to quote" : "No quote returned"}
          className="py-6"
        >
          {missing
            ? "The document does not mention this fee for this variant."
            : "Treat this value with care and check the PDF."}
        </EmptyState>
      )}
      {flag && (
        <p className="flex items-start gap-2 rounded-lg bg-error-container p-3 text-body-md text-on-error-container">
          <Flag className="mt-1 size-4 shrink-0" aria-hidden="true" />{" "}
          {flag.text}
        </p>
      )}
      {!missing && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={onCopy}
        >
          <Copy aria-hidden="true" /> Copy value
        </Button>
      )}
    </Panel>
  );
}

/** React Bits Dock: desktop quick actions along the bottom of the screen. */
function QuickDock({
  actions,
  busy,
  hasVariants,
}: {
  actions: Actions;
  busy: "report" | "delete" | null;
  hasVariants: boolean;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const icon = (Icon: typeof Download) => (
    <Icon className="size-5" aria-hidden="true" />
  );
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 hidden justify-center md:flex">
      <div className="pointer-events-auto">
        <Dock
          theme={theme}
          baseItemSize={44}
          magnification={reduced ? 44 : 58}
          accentColor={theme === "dark" ? "#C6F432" : "#65A30D"}
          items={[
            {
              icon:
                busy === "report" ? (
                  <Spinner className="size-5" />
                ) : (
                  icon(Download)
                ),
              label: "Download report",
              onClick: actions.report,
            },
            { icon: icon(Scale), label: "Compare", onClick: actions.compare },
            {
              icon: icon(MessageSquare),
              label: "Ask the document",
              onClick: actions.ask,
            },
            ...(hasVariants
              ? [
                  {
                    icon: icon(RefreshCw),
                    label: "Re-run for another variant",
                    onClick: actions.rerun,
                  },
                ]
              : []),
            { separator: true },
            {
              icon: icon(Trash2),
              label: "Delete analysis",
              onClick: actions.remove,
            },
          ]}
        />
      </div>
    </div>
  );
}

/** Phones: the same actions in a shadcn dropdown (the Dock needs a pointer to magnify). */
function MobileActions({
  actions,
  hasVariants,
}: {
  actions: Actions;
  hasVariants: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 md:hidden">
          <Ellipsis aria-hidden="true" /> Actions
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onSelect={actions.report}>
          <Download aria-hidden="true" /> Download report
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={actions.compare}>
          <Scale aria-hidden="true" /> Compare
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={actions.ask}>
          <MessageSquare aria-hidden="true" /> Ask the document
        </DropdownMenuItem>
        {hasVariants && (
          <DropdownMenuItem onSelect={actions.rerun}>
            <RefreshCw aria-hidden="true" /> Re-run for another variant
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={actions.remove}>
          <Trash2 aria-hidden="true" /> Delete analysis
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** React Bits Glass Surface: small floating button that opens the chat Sheet. */
function AskButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed right-5 bottom-5 z-40 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring md:bottom-24"
    >
      <GlassSurface
        width={196}
        height={48}
        borderRadius={24}
        backgroundOpacity={0.12}
        blur={10}
        className="text-foreground"
      >
        <span className="flex items-center gap-2 text-label-md font-medium">
          <MessageSquare
            className="size-4 text-primary-text"
            aria-hidden="true"
          />{" "}
          Ask the document
        </span>
      </GlassSurface>
    </button>
  );
}

function RerunDialog({
  open,
  onOpenChange,
  analysis,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  analysis: Analysis;
  onDone: (next: Analysis) => void;
}) {
  const [variant, setVariant] = useState("");
  const [running, setRunning] = useState(false);
  const options = (analysis.variants ?? []).map((v) => ({
    value: v,
    label: v,
    hint: v === analysis.target_variant ? "Current" : undefined,
  }));

  const run = async () => {
    setRunning(true);
    try {
      const next = await rerunAnalysis(analysis.id, variant);
      onOpenChange(false);
      onDone(next);
    } catch (caught) {
      toast.error("The re-run did not finish", {
        description: message(caught),
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !running && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Re-run for another variant</DialogTitle>
          <DialogDescription>
            {options.length > 1
              ? `This document lists ${options.length} variants. A new analysis is made; this one stays in your history.`
              : "This document lists only one variant, so there is nothing else to re-run."}
          </DialogDescription>
        </DialogHeader>
        {options.length > 1 && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="rerun-variant">Variant</Label>
            <Combobox
              id="rerun-variant"
              options={options}
              value={variant}
              onChange={setVariant}
              placeholder="Choose a variant"
              searchPlaceholder="Search variants…"
              empty="No variant matches."
            />
          </div>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={running}
          >
            Cancel
          </Button>
          <Button onClick={run} disabled={!variant || running}>
            {running && <Spinner />}{" "}
            {running ? "Analyzing…" : "Re-run analysis"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResultsSkeleton() {
  return (
    <div className="flex min-h-full flex-col" aria-busy="true">
      <title>Analysis results | FeeLens AI</title>
      <h1 className="sr-only">Loading analysis</h1>
      <div className="border-b px-5 py-3 sm:px-6">
        <Skeleton className="mx-auto h-6 w-full max-w-7xl" />
      </div>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-6 sm:px-6">
        <Skeleton className="h-28 w-full" />
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-2 lg:col-span-7">
            {Array.from({ length: 12 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full lg:col-span-5" />
        </div>
      </div>
    </div>
  );
}
