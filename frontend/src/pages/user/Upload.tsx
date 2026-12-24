// Rebuilt from the Stitch "feelens_ai_upload_scan" screen, wired to POST /api/analyze.
// React Bits Folder (the PDF drops into it), shadcn Attachment + Progress + Spinner for the upload state.
import { FileText, Lock, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "@/lib/toast";
import { CtaButton } from "@/components/CtaButton";
import { PageBody, PageHeader, Panel } from "@/components/PageParts";
import { checkPdf, PdfDropzone } from "@/components/PdfDropzone";
import Folder from "@/components/reactbits/Folder";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { uploadForAnalysis } from "@/lib/analysis";
import { ApiError } from "@/lib/api";
import { useReducedMotion } from "@/lib/effects";
import { useTheme } from "@/lib/theme";

type Stage =
  | { name: "ready" }
  | { name: "uploading"; percent: number }
  | { name: "analyzing" }
  | { name: "failed"; message: string };

const size = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.ceil(bytes / 1024)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Names on the papers in the empty folder: the kinds of document people upload. */
const PAPERS = [{ title: "MITC" }, { title: "KFS" }, { title: "Charges" }];

export default function Upload() {
  const navigate = useNavigate();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const passed = (useLocation().state as { file?: File } | null)?.file;
  const [file, setFile] = useState<File | null>(passed ?? null);
  const [variant, setVariant] = useState("");
  const [error, setError] = useState("");
  const [stage, setStage] = useState<Stage>({ name: "ready" });
  const abort = useRef<AbortController | null>(null);
  const busy = stage.name === "uploading" || stage.name === "analyzing";

  // Leaving the page cancels an upload that is still running.
  useEffect(() => () => abort.current?.abort(), []);

  const choose = (next: File) => {
    const problem = checkPdf(next);
    setError(problem ?? "");
    setFile(problem ? null : next);
    setStage({ name: "ready" });
  };

  const remove = () => {
    abort.current?.abort();
    setFile(null);
    setStage({ name: "ready" });
  };

  const scan = async () => {
    if (!file) return;
    abort.current = new AbortController();
    setStage({ name: "uploading", percent: 0 });
    try {
      const analysis = await uploadForAnalysis(
        file,
        variant,
        (percent) =>
          setStage(
            percent < 100
              ? { name: "uploading", percent }
              : { name: "analyzing" },
          ),
        abort.current.signal,
      );
      toast.success("Analysis ready", {
        description: `${analysis.fields.filter((f) => f.value !== "NOT_PRESENT").length} of 12 fees found.`,
      });
      navigate(`/analyses/${analysis.id}`);
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError")
        return;
      const message =
        caught instanceof ApiError
          ? caught.message
          : "Something went wrong. Please try again.";
      setStage({ name: "failed", message });
      toast.error("The analysis did not finish", { description: message });
    }
  };

  const folder = (
    // Decorative: the dropzone's own button and drag area do the work.
    <div
      aria-hidden="true"
      inert
      className="pointer-events-none flex h-36 w-44 items-end justify-center"
    >
      <Folder
        key={file ? file.name + file.size : "empty"}
        items={file ? [{ title: file.name, description: size(file.size) }] : PAPERS}
        color={theme === "dark" ? "#C6F432" : "#84CC16"}
        paperColor="#FFFFFF"
        theme={theme}
        size={0.8}
        layout="stack"
        open={busy}
        intro={!reduced && Boolean(file)}
        draggable={false}
        zoomOnClick={false}
        peek={false}
      />
    </div>
  );

  return (
    <PageBody className="max-w-3xl">
      <PageHeader
        title="Analyze a Financial Document"
        description="Upload a bank agreement to see every fee, penalty and the exact quote behind it."
      />

      <PdfDropzone
        onFile={choose}
        art={folder}
        disabled={busy}
        title={file ? "Choose a different PDF" : undefined}
      />
      {error && (
        <p role="alert" className="-mt-4 text-label-md text-destructive">
          {error}
        </p>
      )}

      <aside className="glow-card flex items-start gap-3 rounded-xl border bg-card px-5 py-4">
        <Lock
          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <p className="text-body-md text-muted-foreground">
          <span className="font-medium text-foreground">Privacy notice:</span>{" "}
          upload only sample or public bank documents (MITC, KFS, schedule of
          charges), never personal statements. Files are stored in your account
          and read by Google Gemini on its free tier.
        </p>
      </aside>

      {file && (
        <Panel
          as="article"
          aria-label="Selected document"
          className="flex flex-col gap-6 p-6"
        >
          <Attachment
            state={
              stage.name === "uploading"
                ? "uploading"
                : stage.name === "analyzing"
                  ? "processing"
                  : stage.name === "failed"
                    ? "error"
                    : "done"
            }
            className="w-full"
          >
            <AttachmentMedia>
              {busy ? (
                <Spinner className="size-5" />
              ) : (
                <FileText aria-hidden="true" />
              )}
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle className="font-mono text-mono-md">
                {file.name}
              </AttachmentTitle>
              <AttachmentDescription
                className="font-mono text-mono-sm"
                aria-live="polite"
              >
                {stage.name === "uploading" && `Uploading · ${stage.percent}%`}
                {stage.name === "analyzing" &&
                  "Analyzing · reading the document and checking every quote"}
                {stage.name === "failed" && stage.message}
                {stage.name === "ready" && `${size(file.size)} · PDF`}
              </AttachmentDescription>
            </AttachmentContent>
            <AttachmentActions>
              <AttachmentAction
                aria-label={busy ? "Cancel and remove file" : "Remove file"}
                onClick={remove}
              >
                <X aria-hidden="true" />
              </AttachmentAction>
            </AttachmentActions>
          </Attachment>

          {busy && (
            <div className="flex flex-col gap-2">
              <Progress
                value={stage.name === "uploading" ? stage.percent * 0.3 : 30}
                aria-label="Analysis progress"
                className="h-1.5 bg-surface-high"
              />
              <span className="text-label-sm text-faint">
                {stage.name === "uploading"
                  ? "Sending the file…"
                  : "Usually under a minute. A sleeping server can add another minute."}
              </span>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="variant">Card or loan variant (optional)</Label>
            <Input
              id="variant"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
              disabled={busy}
              placeholder="For example: Regalia Gold"
              className="max-w-sm"
            />
            <span className="text-label-sm text-faint">
              Leave empty to use the first variant in the document. You can
              switch variant on the results page.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <CtaButton onClick={scan} disabled={busy}>
              {busy ? (
                <>
                  <Spinner />{" "}
                  {stage.name === "uploading" ? "Uploading…" : "Analyzing…"}
                </>
              ) : (
                "Analyze a document"
              )}
            </CtaButton>
          </div>
        </Panel>
      )}
    </PageBody>
  );
}
