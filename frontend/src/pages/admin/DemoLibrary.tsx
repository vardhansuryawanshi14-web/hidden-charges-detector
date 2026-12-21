// Admin: Demo Document Library (GET /api/admin/demo-documents). Delete asks first (Alert Dialog).
// Uploading a new demo PDF is the next pass.
import { FileText, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  EmptyState,
  PageBody,
  PageHeader,
  Panel,
} from "@/components/PageParts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { errorText, type DemoDocument } from "@/lib/admin";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/history";

export default function DemoLibrary() {
  const [docs, setDocs] = useState<DemoDocument[] | null>(null);
  const [toDelete, setToDelete] = useState<DemoDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    api<DemoDocument[]>("/api/admin/demo-documents").then(setDocs, (caught) => {
      setDocs([]);
      toast.error("Demo documents could not load", {
        description: errorText(caught),
      });
    });
  }, [version]);

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api(`/api/admin/demo-documents/${toDelete.id}`, {
        method: "DELETE",
      });
      toast.success("Demo document deleted", {
        description: toDelete.file_name,
      });
      setToDelete(null);
      setVersion((n) => n + 1);
    } catch (caught) {
      toast.error("The demo document was not deleted", {
        description: errorText(caught),
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PageBody wide>
      <PageHeader
        title="Demo Document Library"
        description="Sample bank PDFs that visitors can try without signing up."
      />
      <Panel glow={false} className="overflow-hidden">
        {docs === null ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <EmptyState icon={FileText} title="No demo documents">
            Demo PDFs added by an admin appear here.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <caption className="sr-only">Demo documents</caption>
              <TableHeader>
                <TableRow className="bg-background hover:bg-background">
                  {[
                    "Document",
                    "Bank",
                    "Pages",
                    "Public",
                    "Analyses",
                    "Added",
                    "",
                  ].map((name, i) => (
                    <TableHead
                      key={i}
                      className="px-4 text-label-sm text-faint"
                    >
                      {name || <span className="sr-only">Actions</span>}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {docs.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell className="px-4 font-medium">
                      {doc.file_name}
                    </TableCell>
                    <TableCell className="px-4 text-muted-foreground">
                      {doc.bank ?? "—"}
                    </TableCell>
                    <TableCell className="px-4 font-mono">
                      {doc.page_count ?? "—"}
                    </TableCell>
                    <TableCell className="px-4">
                      {doc.is_public ? (
                        <Badge variant="verified">Public</Badge>
                      ) : (
                        <Badge variant="outline">Hidden</Badge>
                      )}
                    </TableCell>
                    <TableCell className="px-4 font-mono">
                      {doc.analyses}
                    </TableCell>
                    <TableCell className="px-4 font-mono text-mono-sm text-muted-foreground">
                      {shortDate(doc.created_at)}
                    </TableCell>
                    <TableCell className="px-4 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${doc.file_name}`}
                        onClick={() => setToDelete(doc)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>

      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && !deleting && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this demo document?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.file_name}, its PDF and its cached analyses are
              removed. Visitors can no longer try it. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void remove();
              }}
            >
              {deleting && <Spinner />} Delete document
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageBody>
  );
}
