// Full-page "Ask the Document" (Stitch screen). The same chat also opens in a Sheet on the Results page.
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ChatPanel } from "@/components/ChatPanel";
import { Skeleton } from "@/components/ui/skeleton";
import { getAnalysis } from "@/lib/analysis";

export default function AskDocument() {
  const { id = "" } = useParams();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    getAnalysis(id).then(
      (a) => setName(a.file_name),
      () => setName(""),
    );
  }, [id]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-5 py-6 sm:px-6">
      <title>Ask the Document | FeeLens AI</title>
      <Link
        to={`/analyses/${id}`}
        className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-sm text-label-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to Results
      </Link>
      <section
        aria-labelledby="chat-title"
        className="glow-card glow-flat flex h-[75svh] flex-col rounded-xl border bg-card"
      >
        <header className="border-b px-6 py-4">
          <h1 id="chat-title" className="text-headline-md font-semibold">
            Ask the Document
          </h1>
          {name === null ? (
            <Skeleton className="mt-1 h-4 w-48" />
          ) : (
            <p className="text-label-sm text-faint">
              {name
                ? `Answers quote ${name} and cite its pages.`
                : "Answers quote this document and cite its pages."}
            </p>
          )}
        </header>
        <ChatPanel analysisId={id} />
      </section>
    </div>
  );
}
