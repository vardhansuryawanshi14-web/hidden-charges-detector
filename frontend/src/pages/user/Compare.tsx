// Rebuilt from the Stitch "feelens_ai_compare" screen. The two pickers list your analyses (GET /api/analyses) and the
// matrix comes from POST /api/compare once sign-in is connected. No example rows are shown.
import { ArrowLeftRight, Scale } from 'lucide-react'
import { EmptyState, PageBody, PageHeader, Panel } from '@/components/PageParts'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FEE_FIELDS } from '@/lib/fields'

export default function Compare() {
  return (
    <PageBody wide>
      <PageHeader title="Compare Financial Products" description="Side-by-side fee comparison of two of your analyses, with the page behind every value." />

      <section aria-label="Choose two analyses" className="grid items-end gap-4 md:grid-cols-[1fr_auto_1fr]">
        <Picker id="doc-a" label="Document A" />
        <Button variant="outline" size="icon" className="justify-self-center" aria-label="Swap documents A and B" disabled>
          <ArrowLeftRight aria-hidden="true" />
        </Button>
        <Picker id="doc-b" label="Document B" />
      </section>

      <Panel className="overflow-hidden">
        <EmptyState icon={Scale} title="Pick two analyses to compare" className="border-b">
          You need at least two analysed documents. The cheaper value in each row is marked once both are chosen.
        </EmptyState>
        <Table>
          <TableHeader>
            <TableRow className="bg-background hover:bg-background">
              <TableHead className="px-6 text-label-sm text-faint">Fee category</TableHead>
              <TableHead className="text-label-sm text-faint">Document A</TableHead>
              <TableHead className="text-label-sm text-faint">Document B</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {FEE_FIELDS.map((f) => (
              <TableRow key={f.key}>
                <TableCell className="px-6 text-label-md">{f.label}</TableCell>
                <TableCell className="font-mono text-mono-sm text-faint">—</TableCell>
                <TableCell className="font-mono text-mono-sm text-faint">—</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </PageBody>
  )
}

function Picker({ id, label }: { id: string; label: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <label htmlFor={id} className="text-label-sm text-faint">
        {label}
      </label>
      <Select disabled>
        <SelectTrigger id={id} className="w-full bg-background">
          <SelectValue placeholder="No analyses yet" />
        </SelectTrigger>
        <SelectContent />
      </Select>
    </div>
  )
}
