// Rebuilt from the Stitch "feelens_ai_analysis_history" screen. Rows come from GET /api/analyses (search + pages)
// once sign-in is connected; until then the table shows its empty state.
import { FileSearch, Plus, Search } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState, PageBody, PageHeader, Panel } from '@/components/PageParts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const COLUMNS = ['Document', 'Bank & variant', 'Method', 'Fees found', 'Status', 'Date', 'Actions']

export default function History() {
  return (
    <PageBody wide>
      <PageHeader
        title="Analysis History"
        description="Every credit card MITC and loan KFS you have scanned."
        actions={
          <Button asChild>
            <Link to="/upload">
              <Plus aria-hidden="true" /> New Upload
            </Link>
          </Button>
        }
      />

      <section aria-label="Filters" className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <Input type="search" aria-label="Search by bank or file name" placeholder="Search by bank or file name" className="bg-card pl-9" />
        </div>
        <Filter label="Filter by status" placeholder="All statuses" items={['Done', 'Processing', 'Failed']} />
        <Filter label="Sort by date" placeholder="Newest first" items={['Newest first', 'Oldest first']} />
      </section>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-background hover:bg-background">
                {COLUMNS.map((name) => (
                  <TableHead key={name} className="px-6 text-label-sm whitespace-nowrap text-faint">
                    {name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
          </Table>
        </div>
        <EmptyState
          icon={FileSearch}
          title="No analyses yet"
          action={
            <Button asChild variant="outline" className="mt-2">
              <Link to="/upload">Upload a PDF</Link>
            </Button>
          }
        >
          Your scans appear here with their fees found, status and date. You can open, compare or delete them.
        </EmptyState>
        <div className="border-t px-6 py-3 font-mono text-mono-sm text-faint">Showing 0 analyses</div>
      </Panel>
    </PageBody>
  )
}

function Filter({ label, placeholder, items }: { label: string; placeholder: string; items: string[] }) {
  return (
    <Select>
      <SelectTrigger aria-label={label} className="w-44 bg-card">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item} value={item}>
            {item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
