// Rebuilt from the Stitch "feelens_ai_ask_the_document" screen. Answers come from RAG (top matching passages
// of this document) with page citations: POST /api/analyses/{id}/chat, connected with sign-in.
import { ArrowLeft, ArrowUp, FileText, MessageSquare } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState, Panel } from '@/components/PageParts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'

const SUGGESTIONS = ['What happens if I miss a payment?', 'Is there a forex markup fee?', 'How does the interest-free period work?']

export default function AskDocument() {
  const { id = '' } = useParams()
  const [question, setQuestion] = useState('')
  const ask = (event?: FormEvent) => {
    event?.preventDefault()
    if (!question.trim()) return
    toast.info('The chat opens with sign-in', { description: 'Sign-in is connected in the next step.' })
  }

  return (
    <div className="mx-auto grid w-full max-w-7xl items-start gap-6 px-5 py-6 sm:px-6 lg:grid-cols-12">
      <title>Ask the Document | FeeLens AI</title>
      <aside aria-label="Document" className="lg:sticky lg:top-6 lg:col-span-4">
        <Panel as="article" className="flex flex-col gap-5 p-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground">
              <FileText className="size-5" aria-hidden="true" />
            </span>
            <Skeleton className="h-5 flex-1" />
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 border-y py-4">
            {['Bank', 'Variant', 'Pages'].map((term) => (
              <div key={term} className="contents">
                <dt className="text-label-sm text-faint">{term}</dt>
                <dd>
                  <Skeleton className="h-4 w-3/4" />
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-3">
            <h2 className="text-label-md font-medium">Flagged fees</h2>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
          <Link
            to={`/analyses/${id}`}
            className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-sm text-label-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to Results
          </Link>
        </Panel>
      </aside>

      <section aria-labelledby="chat-title" className="flex min-h-[70svh] flex-col rounded-xl border bg-card lg:col-span-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4">
          <div className="flex flex-col">
            <h1 id="chat-title" className="text-headline-md font-semibold">
              Ask the Document
            </h1>
            <p className="text-label-sm text-faint">Answers quote this document and cite its pages.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container px-3 py-1 font-mono text-mono-sm text-on-primary-container">
            RAG · quotes checked
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center" aria-live="polite">
          <EmptyState icon={MessageSquare} title="Ask about any fee or rule">
            Answers use only the passages of this PDF that match your question. If the document does not say, the answer says so.
          </EmptyState>
        </div>

        <div className="flex flex-col gap-3 border-t p-4">
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <Button key={s} type="button" variant="outline" size="sm" className="h-8 rounded-full px-3 text-label-sm" onClick={() => setQuestion(s)}>
                {s}
              </Button>
            ))}
          </div>
          <form onSubmit={ask} className="relative flex items-center">
            <label htmlFor="question" className="sr-only">
              Ask anything about this PDF
            </label>
            <Input
              id="question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything about this PDF"
              className="h-12 bg-background pr-14"
              maxLength={500}
            />
            <Button type="submit" size="icon" className="absolute right-1.5" aria-label="Send question" disabled={!question.trim()}>
              <ArrowUp aria-hidden="true" />
            </Button>
          </form>
        </div>
      </section>
    </div>
  )
}
