// Shared layout and text parts of the public Privacy and Terms pages.
import type { ReactNode } from "react";
import { PageBody, PageHeader } from "@/components/PageParts";

const EMAIL = "vardhansuryawanshi14@gmail.com";

export const LINK_CLASS =
  "rounded-sm text-foreground underline underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring";

export const ContactEmail = () => (
  <a href={`mailto:${EMAIL}`} className={`${LINK_CLASS} break-all`}>
    {EMAIL}
  </a>
);

export function LegalPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <PageBody className="max-w-3xl gap-10 py-12">
      <PageHeader title={title} description={description} />
      {children}
      <p className="text-label-sm text-muted-foreground">
        Last updated: 22 December 2026
      </p>
    </PageBody>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-headline-md font-semibold">{title}</h2>
      <div className="flex max-w-prose flex-col gap-3 text-body-md text-muted-foreground [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
