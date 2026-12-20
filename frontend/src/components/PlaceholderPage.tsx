/** Temporary page body: says what will be here. Replaced page by page in the next steps. */
export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-12 sm:px-8">
      <title>{`${title} | Hidden Charges Detector`}</title>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-3 max-w-prose text-muted-foreground">{description}</p>
      <p className="mt-8 rounded-2xl border border-dashed bg-card/60 p-8 text-sm text-muted-foreground">
        This page is not built yet.
      </p>
    </div>
  )
}
