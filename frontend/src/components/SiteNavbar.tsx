// Layout from the Stitch "Landing" / "Research" screens (sticky 64px bar, max-w-6xl).
// Mobile menu uses the shadcn Sheet.
import { Menu } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { UserMenu } from '@/components/UserMenu'
import { useAuth } from '@/context/AuthContext'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

const LINKS = [
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/research', label: 'Research' },
  { to: '/demo', label: 'Demo' },
]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'inline-flex min-h-10 items-center rounded-md px-1 text-label-md font-medium text-muted-foreground transition-colors duration-[120ms] outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
    isActive && 'text-foreground',
  )

export function SiteNavbar() {
  const auth = useAuth()
  const signedIn = auth.status === 'signed-in'
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <Logo />
        <nav aria-label="Primary" className="hidden md:block">
          <ul className="flex items-center gap-6">
            {LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} className={link.to.includes('#') ? linkClass({ isActive: false }) : linkClass}>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          {signedIn ? (
            <UserMenu profile={auth.profile} />
          ) : (
            <Button asChild variant="outline" className="hidden h-9 md:inline-flex">
              <Link to="/login">Sign In</Link>
            </Button>
          )}
          <Button asChild className="hidden h-9 md:inline-flex">
            <Link to="/upload">Analyze a document</Link>
          </Button>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent className="bg-background">
              <SheetHeader>
                <SheetTitle>Menu</SheetTitle>
                <SheetDescription className="sr-only">Pages on this website</SheetDescription>
              </SheetHeader>
              <nav aria-label="Mobile" className="flex flex-col px-4">
                {LINKS.map((link) => (
                  <SheetClose asChild key={link.to}>
                    <Link to={link.to} className="flex h-12 items-center rounded-lg px-2 text-body-lg hover:bg-surface-high">
                      {link.label}
                    </Link>
                  </SheetClose>
                ))}
              </nav>
              <div className="mt-auto flex flex-col gap-3 p-4">
                {!signedIn && (
                  <SheetClose asChild>
                    <Button asChild variant="outline" size="lg">
                      <Link to="/login">Sign In</Link>
                    </Button>
                  </SheetClose>
                )}
                <SheetClose asChild>
                  <Button asChild size="lg">
                    <Link to="/upload">Analyze a document</Link>
                  </Button>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
