// "Ask the document": RAG answers from this PDF only, with page citations (backend/routes_chat.py).
// Used in the Results page Sheet and on /analyses/:id/ask.
import { ArrowUp, MessageSquare, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "@/lib/toast";
import { EmptyState } from "@/components/PageParts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import type { ChatMessage, Citation } from "@/lib/analysis";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "What happens if I miss a payment?",
  "Is there a forex markup fee?",
  "How does the interest-free period work?",
];

export function ChatPanel({
  analysisId,
  className,
}: {
  analysisId: string;
  className?: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    api<ChatMessage[]>(`/api/analyses/${analysisId}/chat`)
      .then((rows) => live && setMessages(rows))
      .catch(() => live && setMessages([]));
    return () => {
      live = false;
    };
  }, [analysisId]);

  useEffect(
    () => end.current?.scrollIntoView({ block: "end" }),
    [messages, sending],
  );

  const ask = async (event?: FormEvent, text = question) => {
    event?.preventDefault();
    const asked = text.trim();
    if (!asked || sending) return;
    setQuestion("");
    setSending(true);
    setMessages((rows) => [
      ...(rows ?? []),
      { role: "user", content: asked, citations: null },
    ]);
    try {
      const reply = await api<{ answer: string; citations: Citation[] }>(
        `/api/analyses/${analysisId}/chat`,
        {
          method: "POST",
          body: JSON.stringify({ question: asked }),
        },
      );
      setMessages((rows) => [
        ...(rows ?? []),
        {
          role: "assistant",
          content: reply.answer,
          citations: reply.citations,
        },
      ]);
    } catch (caught) {
      // Put the question back so it can be sent again.
      setMessages((rows) => (rows ?? []).slice(0, -1));
      setQuestion(asked);
      toast.error("No answer this time", {
        description:
          caught instanceof ApiError ? caught.message : "Please try again.",
      });
    } finally {
      setSending(false);
    }
  };

  const clear = async () => {
    try {
      await api(`/api/analyses/${analysisId}/chat`, { method: "DELETE" });
      setMessages([]);
      toast.success("Chat cleared");
    } catch (caught) {
      toast.error("Could not clear the chat", {
        description: caught instanceof ApiError ? caught.message : undefined,
      });
    }
  };

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
        aria-live="polite"
      >
        {messages === null ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-10 w-2/3 self-end" />
            <Skeleton className="h-20 w-5/6" />
          </div>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="Ask about any fee or rule"
            className="py-10"
          >
            Answers use only the passages of this PDF that match your question.
            If the document does not say, the answer says so.
          </EmptyState>
        ) : (
          <ol className="flex flex-col gap-4">
            {messages.map((message, index) => (
              <li
                key={message.id ?? `new-${index}`}
                className={cn(
                  "flex flex-col gap-2",
                  message.role === "user" ? "items-end" : "items-start",
                )}
              >
                <p
                  className={cn(
                    "max-w-[90%] rounded-xl px-3.5 py-2.5 text-body-md whitespace-pre-wrap",
                    message.role === "user"
                      ? "bg-surface-high"
                      : "border bg-background",
                  )}
                >
                  <span className="sr-only">
                    {message.role === "user" ? "You: " : "Answer: "}
                  </span>
                  {message.content}
                </p>
                {message.citations && message.citations.length > 0 && (
                  <ul
                    className="flex max-w-[90%] flex-col gap-1.5"
                    aria-label="Sources"
                  >
                    {message.citations.map((citation, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-label-sm text-muted-foreground"
                      >
                        <Badge
                          variant="verified"
                          className="shrink-0 font-mono"
                        >
                          Page {citation.page}
                        </Badge>
                        <span className="line-clamp-2 font-mono text-mono-sm">
                          “{citation.quote}”
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
            {sending && (
              <li className="flex items-center gap-2 text-label-md text-muted-foreground">
                <Spinner /> Reading the matching pages…
              </li>
            )}
          </ol>
        )}
        <div ref={end} />
      </div>

      <div className="flex flex-col gap-3 border-t p-4">
        {messages?.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <Button
                key={s}
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full px-3 text-label-sm"
                onClick={() => ask(undefined, s)}
              >
                {s}
              </Button>
            ))}
          </div>
        )}
        <form onSubmit={ask} className="flex items-center gap-2">
          <label htmlFor={`question-${analysisId}`} className="sr-only">
            Ask anything about this PDF
          </label>
          <Input
            id={`question-${analysisId}`}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask anything about this PDF"
            className="h-11 bg-background"
            maxLength={500}
            disabled={sending}
          />
          <Button
            type="submit"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Send question"
            disabled={!question.trim() || sending}
          >
            {sending ? <Spinner /> : <ArrowUp aria-hidden="true" />}
          </Button>
        </form>
        {Boolean(messages?.length) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start text-muted-foreground"
            onClick={clear}
            disabled={sending}
          >
            <Trash2 aria-hidden="true" /> Clear chat
          </Button>
        )}
      </div>
    </div>
  );
}
