// Rebuilt from the Stitch "feelens_ai_dashboard" screen. No made-up rows: recent analyses load from
// GET /api/analyses once sign-in is connected; until then the table shows its empty state.
import { FileSearch } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { EmptyState, PageBody, PageHeader, Panel } from '@/components/PageParts'
import { checkPdf, PdfDropzone } from '@/components/PdfDropzone'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/context/AuthContext'

const COLUMNS = ['Bank', 'Card / product', 'Fees found', 'Red flags', 'Date']

export default function Dashboard() {
  const navigate = useNavigate()
  const profile = useAuth()
  const firstName = profile.status === 'signed-in' ? profile.profile.name.split(' ')[0] : null

  return (
    <PageBody>
      {profile.status === 'loading' ? (
        <Skeleton className="h-14 w-72" />
      ) : (
        <PageHeader
          title={firstName ? `Welcome back, ${firstName}` : 'Dashboard'}
          description="Review your recent bank document scans or upload a new agreement."
        />
      )}

      <section aria-label="Quick upload">
        <PdfDropzone
          compact
          onFile={(file) => {
            const error = checkPdf(file)
            if (error) toast.error(error)
            else navigate('/upload', { state: { file } })
          }}
        />
      </section>

      <section aria-labelledby="recent-title" className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 id="recent-title" className="text-headline-md font-semibold">
            Recent Analyses
          </h2>
          <span className="font-mono text-mono-sm text-faint">0 documents</span>
        </div>
        <Panel className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-background hover:bg-background">
                {COLUMNS.map((name) => (
                  <TableHead key={name} className="px-6 text-label-sm text-faint">
                    {name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
          </Table>
          <EmptyState icon={FileSearch} title="No analyses yet">
            Upload a credit card MITC or loan KFS PDF. Each analysis you run is listed here.
          </EmptyState>
        </Panel>
      </section>
    </PageBody>
  )
}
