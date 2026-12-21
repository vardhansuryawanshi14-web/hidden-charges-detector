// Rebuilt from the Stitch "feelens_ai_upload_scan" screen. UI only: POST /api/analyze is connected with sign-in.
import { Check, FileText, Lock, X } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { toast } from 'sonner'
import { PageBody, PageHeader, Panel } from '@/components/PageParts'
import { checkPdf, PdfDropzone } from '@/components/PdfDropzone'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

// The four stages of POST /api/analyze: read text, one Gemini call for all 12 fees, quote check, save.
const STEPS = ['Reading', 'Finding charges', 'Checking proof', 'Done']

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

export default function Upload() {
  const passed = (useLocation().state as { file?: File } | null)?.file
  const [file, setFile] = useState<File | null>(passed ?? null)
  const [error, setError] = useState('')

  const choose = (next: File) => {
    const problem = checkPdf(next)
    setError(problem ?? '')
    setFile(problem ? null : next)
  }

  return (
    <PageBody className="max-w-3xl">
      <PageHeader title="Analyze a Financial Document" description="Upload a bank agreement to see every fee, penalty and the exact quote behind it." />

      <PdfDropzone onFile={choose} />
      {error && (
        <p role="alert" className="-mt-4 text-label-md text-destructive">
          {error}
        </p>
      )}

      <aside className="flex items-start gap-3 rounded-xl border bg-card px-5 py-4">
        <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="text-body-md text-muted-foreground">
          <span className="font-medium text-foreground">Privacy notice:</span> upload only sample or public bank documents (MITC,
          KFS, schedule of charges), never personal statements. Files are stored in your account and read by Google Gemini on
          its free tier.
        </p>
      </aside>

      {file && (
        <Panel as="article" aria-label="Selected document" className="flex flex-col gap-6 p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground">
                <FileText className="size-5" aria-hidden="true" />
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-mono text-mono-md">{file.name}</span>
                <span className="font-mono text-mono-sm text-faint">{size(file.size)}</span>
              </div>
            </div>
            <Button variant="ghost" size="icon" aria-label="Remove file" onClick={() => setFile(null)}>
              <X aria-hidden="true" />
            </Button>
          </div>

          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Analysis steps">
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-center gap-2">
                <span className={cn('inline-flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-mono-sm text-faint')}>
                  {index === STEPS.length - 1 ? <Check className="size-3.5" aria-hidden="true" /> : index + 1}
                </span>
                <span className="text-label-md text-muted-foreground">{step}</span>
              </li>
            ))}
          </ol>

          <div className="flex flex-col gap-2">
            <Progress value={0} aria-label="Analysis progress" className="h-1.5 bg-surface-high" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-label-sm text-faint">Ready to scan. The server may take a minute to wake up.</span>
              <span className="font-mono text-mono-sm text-faint">Prompting + quote check</span>
            </div>
          </div>

          <Button
            size="lg"
            className="self-start"
            onClick={() => toast.info('Analysis opens with sign-in', { description: 'Sign-in is connected in the next step.' })}
          >
            Scan Document for Hidden Fees
          </Button>
        </Panel>
      )}
    </PageBody>
  )
}
