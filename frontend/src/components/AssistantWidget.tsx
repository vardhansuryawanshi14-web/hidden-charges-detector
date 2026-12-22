// FeeLens Assistant: the chat widget on every signed-in user page (author's decision 2026-12-22; it replaces the
// old "Ask the document" Sheet and page). Not on admin, landing or login pages.
// - "General question": POST /api/chat/general (fee terms + how to use FeeLens AI; the browser keeps the chat).
// - One of the user's analyses: the RAG chat GET/POST/DELETE /api/analyses/{id}/chat, answers with page citations.
// On a Results page that analysis is picked automatically. The widget lives in UserLayout, so it stays open while
// the user moves between pages. openAssistant(id) opens it from anywhere (e.g. the History row menu).
// Why the old chat crashed: its auto-scroll effect was `useEffect(() => el.scrollIntoView(...))`. That arrow
// returns whatever scrollIntoView returns, which is a Promise in current Chrome; React called it as a clean-up
// function ("destroy is not a function") and the page fell over. Effects here always use braces and return nothing.
import {
  ArrowUp,
  FileText,
  MessageCircle,
  MessagesSquare,
  SquarePen,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ChatMessage, Citation } from "@/lib/analysis";
import { api, ApiError } from "@/lib/api";
import { useReducedMotion } from "@/lib/effects";
import { listAnalyses, type HistoryItem } from "@/lib/history";
import { cn } from "@/lib/utils";

const GENERAL = "general";
const OPEN_EVENT = "feelens:assistant";
// backend/routes_chat.py BUSY: Gemini (or Groq) quota used up, its server busy, or the network failed.
const BUSY = "The chat is busy right now, please try later";

const SUGGESTIONS = {
  general: [
    "What is a penal charge?",
    "How is APR different from the interest rate?",
    "How do I compare two cards?",
  ],
  document: [
    "What is the late payment fee?",
    "Is there a foreign currency markup?",
    "How long is the interest-free period?",
  ],
};

/** Open the assistant from anywhere, optionally with one analysis picked. */
export const openAssistant = (analysisId?: string) =>
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: analysisId }));

/** A plain sentence for anything that went wrong while asking. */
function problem(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 503 && error.message === BUSY)
      return "The AI service has used up its free quota or is busy right now. Please try again later.";
    return error.message; // 429 hourly limit, maintenance mode and others: the backend's own words
  }
  return "The FeeLens server cannot be reached. It may be waking up; please try again in a minute.";
}

export function AssistantWidget() {
  const reduced = useReducedMotion();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [docs, setDocs] = useState<HistoryItem[] | null>(null);
  const [selected, setSelected] = useState(GENERAL);
  const [chats, setChats] = useState<Record<string, ChatMessage[] | null>>({
    [GENERAL]: [],
  });
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState<string | null>(null); // the chat waiting for an answer
  const [error, setError] = useState<string | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // On a Results page, that analysis is the one the chat is about.
  const pageAnalysis = pathname.match(/^\/analyses\/([^/]+)/)?.[1] ?? null;
  useEffect(() => {
    if (pageAnalysis) setSelected(pageAnalysis);
  }, [pageAnalysis]);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const id = (event as CustomEvent<string | undefined>).detail;
      if (id) setSelected(id);
      setOpen(true);
      // A menu that opened the assistant gives focus back to its button as it closes; take it after that.
      window.setTimeout(() => input.current?.focus(), 250);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  // The document list, loaded the first time the panel opens.
  useEffect(() => {
    if (!open || docs !== null) return;
    listAnalyses(0, 50, "").then(
      (page) => setDocs(page.items.filter((item) => item.status === "done")),
      () => setDocs([]),
    );
  }, [open, docs]);

  // A document's saved chat, loaded the first time it is picked.
  useEffect(() => {
    if (!open || selected === GENERAL || chats[selected] !== undefined) return;
    setChats((all) => ({ ...all, [selected]: null }));
    api<ChatMessage[]>(`/api/analyses/${selected}/chat`).then(
      (rows) => setChats((all) => ({ ...all, [selected]: rows })),
      (caught) => {
        setChats((all) => ({ ...all, [selected]: [] }));
        setError(problem(caught));
      },
    );
  }, [open, selected, chats]);

  const messages = chats[selected];

  useEffect(() => {
    const box = list.current;
    if (box)
      box.scrollTo({
        top: box.scrollHeight,
        behavior: reduced ? "auto" : "smooth",
      });
  }, [messages, sending, reduced]);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open, selected]);

  const close = useCallback(() => {
    setOpen(false);
    launcher.current?.focus();
  }, []);

  const pick = (value: string) => {
    setSelected(value);
    setError(null);
  };

  const ask = async (event?: FormEvent, text = question) => {
    event?.preventDefault();
    const asked = text.trim();
    const chat = selected;
    if (!asked || sending) return;
    const before = chats[chat] ?? [];
    setQuestion("");
    setError(null);
    setSending(chat);
    setChats((all) => ({
      ...all,
      [chat]: [...before, { role: "user", content: asked, citations: null }],
    }));
    try {
      const reply = await api<{ answer: string; citations: Citation[] }>(
        chat === GENERAL ? "/api/chat/general" : `/api/analyses/${chat}/chat`,
        {
          method: "POST",
          body: JSON.stringify(
            chat === GENERAL
              ? {
                  question: asked,
                  history: before.map(({ role, content }) => ({
                    role,
                    content,
                  })),
                }
              : { question: asked },
          ),
        },
      );
      setChats((all) => ({
        ...all,
        [chat]: [
          ...(all[chat] ?? []),
          {
            role: "assistant",
            content: reply.answer,
            citations: reply.citations,
          },
        ],
      }));
    } catch (caught) {
      // Take the question back out and put it in the box, so it can be sent again.
      setChats((all) => ({ ...all, [chat]: before }));
      setQuestion(asked);
      setError(problem(caught));
    } finally {
      setSending(null);
    }
  };

  const newChat = async () => {
    setError(null);
    if (selected === GENERAL) {
      setChats((all) => ({ ...all, [GENERAL]: [] }));
    } else {
      try {
        await api(`/api/analyses/${selected}/chat`, { method: "DELETE" });
        setChats((all) => ({ ...all, [selected]: [] }));
      } catch (caught) {
        setError(problem(caught));
      }
    }
    input.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Esc inside an open dropdown closes only the dropdown (Radix stops it there).
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.stopPropagation();
      close();
    }
  };

  const doc = docs?.find((item) => item.id === selected);
  const isGeneral = selected === GENERAL;
  const busy = sending !== null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.section
            key="assistant"
            id="feelens-assistant"
            role="dialog"
            aria-label="FeeLens Assistant"
            onKeyDown={onKeyDown}
            initial={{ opacity: 0, scale: reduced ? 1 : 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: reduced ? 1 : 0.95 }}
            transition={
              reduced
                ? { duration: 0.12 }
                : { type: "spring", stiffness: 420, damping: 34 }
            }
            style={{ transformOrigin: "bottom right" }}
            className="fixed inset-0 z-40 flex flex-col overflow-hidden border-border bg-background/80 shadow-2xl backdrop-blur-xl sm:inset-auto sm:right-5 sm:bottom-24 sm:h-[min(560px,calc(100svh-8rem))] sm:w-[380px] sm:rounded-xl sm:border"
          >
            <header className="flex items-center gap-2 border-b px-4 py-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <MessageCircle className="size-4" aria-hidden="true" />
              </span>
              <h2 className="flex-1 font-semibold">FeeLens Assistant</h2>
              <Button
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label="New chat"
                title="New chat"
                onClick={newChat}
                disabled={busy || !messages?.length}
              >
                <SquarePen aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label="Close assistant"
                title="Close (Esc)"
                onClick={close}
              >
                <X aria-hidden="true" />
              </Button>
            </header>

            <div className="border-b px-4 py-3">
              <Select value={selected} onValueChange={pick} disabled={busy}>
                <SelectTrigger
                  aria-label="What the question is about"
                  className="h-10 w-full bg-card"
                >
                  <SelectValue>
                    {isGeneral ? (
                      <span className="flex items-center gap-2">
                        <MessagesSquare aria-hidden="true" /> General question
                      </span>
                    ) : (
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText aria-hidden="true" />
                        <span className="truncate">
                          {doc ? doc.file_name : "This document"}
                        </span>
                      </span>
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-72">
                  <SelectItem value={GENERAL}>
                    <MessagesSquare aria-hidden="true" /> General question
                  </SelectItem>
                  {!isGeneral && !doc && (
                    <SelectItem value={selected}>
                      <FileText aria-hidden="true" /> This document
                    </SelectItem>
                  )}
                  {docs && docs.length > 0 && (
                    <>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>Your analyses</SelectLabel>
                        {docs.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            <FileText aria-hidden="true" />
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate">{item.file_name}</span>
                              {item.target_variant && (
                                <span className="truncate text-label-sm text-muted-foreground">
                                  {item.target_variant}
                                </span>
                              )}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div
              ref={list}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
              aria-live="polite"
              aria-busy={busy}
            >
              {messages === null || messages === undefined ? (
                <p className="flex items-center gap-2 text-label-md text-muted-foreground">
                  <TypingDots /> Loading the chat…
                </p>
              ) : messages.length === 0 ? (
                <div className="flex flex-col gap-4">
                  <p className="text-body-md text-muted-foreground">
                    {isGeneral
                      ? "Ask what a loan or credit card charge means, or how to use FeeLens AI. For a bank's exact numbers, pick one of your analyses above."
                      : "Ask about any fee or rule in this document. Answers quote the document and show the page."}
                  </p>
                  <ul
                    className="flex flex-col gap-2"
                    aria-label="Suggested questions"
                  >
                    {SUGGESTIONS[isGeneral ? "general" : "document"].map(
                      (s) => (
                        <li key={s}>
                          <button
                            type="button"
                            onClick={() => ask(undefined, s)}
                            disabled={busy}
                            className="w-full rounded-lg border bg-card px-3 py-2.5 text-left text-label-md transition-colors duration-120 ease-out outline-none hover:border-primary-icon hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {s}
                          </button>
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              ) : (
                <ol className="flex flex-col gap-4">
                  {messages.map((message, index) => (
                    <Bubble
                      key={message.id ?? `new-${index}`}
                      message={message}
                    />
                  ))}
                  {sending === selected && (
                    <li className="self-start rounded-xl rounded-bl-sm border bg-surface-high px-4 py-3">
                      <span className="sr-only">
                        The assistant is writing an answer
                      </span>
                      <TypingDots />
                    </li>
                  )}
                </ol>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t p-3">
              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-error-container/40 px-3 py-2 text-label-sm"
                >
                  {error}
                </p>
              )}
              <form onSubmit={ask} className="flex items-center gap-2">
                <label htmlFor="assistant-question" className="sr-only">
                  Your question
                </label>
                <Input
                  ref={input}
                  id="assistant-question"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    isGeneral
                      ? "Ask about a fee term…"
                      : "Ask about this document…"
                  }
                  className="h-11 bg-card"
                  maxLength={500}
                  autoComplete="off"
                />
                <Button
                  type="submit"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label="Send question"
                  disabled={!question.trim() || busy}
                >
                  <ArrowUp aria-hidden="true" />
                </Button>
              </form>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <motion.button
        ref={launcher}
        type="button"
        aria-label={open ? "Close FeeLens Assistant" : "Open FeeLens Assistant"}
        aria-expanded={open}
        aria-controls="feelens-assistant"
        onClick={() => (open ? close() : setOpen(true))}
        whileHover={reduced ? undefined : { scale: 1.08 }}
        whileTap={reduced ? undefined : { scale: 0.94 }}
        transition={{ type: "spring", stiffness: 500, damping: 18 }}
        className={cn(
          "fixed right-5 bottom-5 z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_0_28px_-6px_var(--primary)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          open && "max-sm:hidden",
        )}
      >
        {open ? (
          <X className="size-6" aria-hidden="true" />
        ) : (
          <MessageCircle className="size-6" aria-hidden="true" />
        )}
      </motion.button>
    </>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const mine = message.role === "user";
  return (
    <li
      className={cn("flex flex-col gap-2", mine ? "items-end" : "items-start")}
    >
      <p
        className={cn(
          "max-w-[88%] rounded-xl px-3.5 py-2.5 text-body-md whitespace-pre-wrap",
          mine
            ? "rounded-br-sm bg-primary text-primary-foreground"
            : "rounded-bl-sm border bg-surface-high",
        )}
      >
        <span className="sr-only">{mine ? "You: " : "Assistant: "}</span>
        {message.content}
      </p>
      {message.citations && message.citations.length > 0 && (
        <ul className="flex max-w-[88%] flex-col gap-1.5" aria-label="Sources">
          {message.citations.map((citation, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="shrink-0 rounded-full border border-primary-icon/50 bg-primary/15 px-2 py-0.5 font-mono text-mono-sm font-semibold text-primary-text">
                p. {citation.page}
              </span>
              <span
                className="line-clamp-3 font-mono text-mono-sm text-muted-foreground"
                title={citation.quote}
              >
                “{citation.quote}”
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-bounce rounded-full bg-primary-icon motion-reduce:animate-none"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}
