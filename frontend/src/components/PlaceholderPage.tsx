import { Construction } from "lucide-react";
import {
  EmptyState,
  PageBody,
  PageHeader,
  Panel,
} from "@/components/PageParts";

/** A page that has no Stitch screen yet: header in the shared style plus what will be here. */
export function PlaceholderPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <PageBody>
      <PageHeader title={title} description={description} />
      <Panel>
        <EmptyState icon={Construction} title="Not built yet">
          This page is connected to the backend in a later step.
        </EmptyState>
      </Panel>
    </PageBody>
  );
}
