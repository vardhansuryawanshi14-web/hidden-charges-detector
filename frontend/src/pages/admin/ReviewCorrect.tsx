// Rebuilt from the Stitch "feelens_ai_admin_review_correct" screen (human-in-the-loop correction).
// Values load from GET /api/admin/analyses and corrections go to PATCH /api/admin/fields/{id} once sign-in is connected.
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  History,
} from "lucide-react";
import {
  EmptyState,
  PageBody,
  PageHeader,
  Panel,
} from "@/components/PageParts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function ReviewCorrect() {
  return (
    <PageBody wide>
      <PageHeader
        title="Review & Correct Extraction"
        description="Compare an AI value with the document text and correct it. The original value is kept; the correction is shown to the user."
        actions={
          <div className="flex items-center gap-2">
            <span className="font-mono text-mono-sm text-faint">
              Queue empty
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous item"
              disabled
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next item"
              disabled
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        }
      />

      <section className="grid items-start gap-4 lg:grid-cols-2">
        <Panel as="article" className="flex flex-col gap-5 p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-headline-md font-semibold">
              AI extraction & correction
            </h2>
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
          <div className="flex flex-col gap-2 rounded-lg border bg-background p-4">
            <span className="text-label-sm text-faint">AI-extracted value</span>
            <Skeleton className="h-7 w-1/2" />
          </div>
          <div className="flex flex-col gap-2">
            <Label
              htmlFor="corrected"
              className="text-label-md text-muted-foreground"
            >
              Corrected value
            </Label>
            <Input
              id="corrected"
              disabled
              placeholder="Type the value exactly as the document states it"
              className="bg-background"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button disabled>
              <Check aria-hidden="true" /> Save Correction
            </Button>
            <Button variant="outline" disabled>
              Mark as Correct
            </Button>
          </div>
        </Panel>

        <Panel as="article" className="flex flex-col gap-4 p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-headline-md font-semibold">
              Source document quote
            </h2>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <div className="flex flex-col gap-3 rounded-lg border bg-background p-5">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <EmptyState
            icon={ClipboardCheck}
            title="Nothing to review"
            className="py-6"
          >
            Unverified values from users' analyses appear here one by one.
          </EmptyState>
        </Panel>
      </section>

      <Panel glow={false} as="article" className="overflow-hidden">
        <div className="flex flex-col gap-1 border-b p-6">
          <h2 className="text-headline-md font-semibold">Correction history</h2>
          <p className="text-label-sm text-faint">From the admin audit log</p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-background hover:bg-background">
                {[
                  "Time",
                  "Admin",
                  "Document & field",
                  "Old value → new value",
                ].map((name) => (
                  <TableHead
                    key={name}
                    className="px-6 text-label-sm whitespace-nowrap text-faint"
                  >
                    {name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
          </Table>
        </div>
        <EmptyState icon={History} title="No corrections yet" />
      </Panel>
    </PageBody>
  );
}
