import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

/** Shown for an unknown address, and when a page crashes or cannot be loaded. */
export function ErrorPage({ notFound = false }: { notFound?: boolean }) {
  return (
    <div className="mx-auto flex min-h-[60svh] max-w-xl flex-col items-start justify-center px-5 py-16">
      <title>{notFound ? 'Page not found' : 'Page could not open'}</title>
      <h1 className="text-4xl font-bold tracking-tight">{notFound ? 'This page does not exist' : 'This page could not open'}</h1>
      <p className="mt-4 text-muted-foreground">
        {notFound ? 'Check the address, or start again from the home page.' : 'Check your connection, then reload the page.'}
      </p>
      <Button asChild size="lg" className="mt-8">
        {notFound ? <Link to="/">Go to the home page</Link> : <a href="">Reload the page</a>}
      </Button>
    </div>
  )
}
