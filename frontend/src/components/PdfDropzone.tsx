// Drag-and-drop PDF picker (Stitch "Upload" and "Dashboard" quick upload). Checks type and size in the browser;
// the backend checks again (PDF only, 10 MB, 40 pages: CLAUDE.md section 5).
import { FileUp, Plus } from "lucide-react";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const MAX_MB = 10;
export const MAX_PAGES = 40;

/** Returns an error sentence, or null when the file can be sent. */
export function checkPdf(file: File): string | null {
  if (
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  )
    return `${file.name} is not a PDF. Choose a PDF file.`;
  if (file.size > MAX_MB * 1024 * 1024)
    return `${file.name} is larger than ${MAX_MB} MB. Choose a smaller PDF.`;
  return null;
}

interface Props {
  onFile: (file: File) => void;
  compact?: boolean;
  title?: string;
  /** Replaces the upload icon (the Upload page shows the React Bits Folder here). */
  art?: ReactNode;
  disabled?: boolean;
}

export function PdfDropzone({
  onFile,
  compact = false,
  title,
  art,
  disabled = false,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [over, setOver] = useState(false);
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    if (disabled) return;
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };
  const label =
    title ??
    (compact
      ? "Drop a credit card MITC or loan KFS PDF here"
      : "Drag & drop your bank PDF here, or browse files");
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn(
        "glow-card rounded-xl border border-dashed border-border-strong bg-card transition-colors duration-[120ms]",
        over && "border-primary-icon bg-surface-high",
        compact
          ? "flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center"
          : "flex flex-col items-center gap-4 px-6 py-14 text-center",
      )}
    >
      <input
        ref={input}
        id={id}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
      <div
        className={cn(
          "flex gap-4",
          compact ? "items-center" : "flex-col items-center",
        )}
      >
        {art ?? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center justify-center rounded-xl border bg-background text-muted-foreground",
              compact ? "size-11" : "size-14",
            )}
          >
            <FileUp
              className={compact ? "size-5" : "size-6"}
              aria-hidden="true"
            />
          </span>
        )}
        <div className="flex flex-col gap-1">
          <p className="text-title-md font-medium">{label}</p>
          <p className="font-mono text-mono-sm text-faint">
            PDF · up to {MAX_MB} MB · {MAX_PAGES} pages
          </p>
        </div>
      </div>
      <Button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        className={compact ? "shrink-0" : undefined}
      >
        {compact && <Plus aria-hidden="true" />}{" "}
        {compact ? "Upload PDF" : "Browse files"}
      </Button>
    </div>
  );
}
