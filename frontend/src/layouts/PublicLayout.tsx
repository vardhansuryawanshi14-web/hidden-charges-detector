import { useEffect } from 'react'
import { Outlet } from 'react-router'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteNavbar } from '@/components/SiteNavbar'
import { wakeServer } from '@/lib/wake'

export function PublicLayout() {
  // Quietly, so the server is awake by the time the visitor signs in.
  useEffect(() => {
    void wakeServer({ quiet: true })
  }, [])
  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <SiteNavbar />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  )
}
