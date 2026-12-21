// User and admin sidebars from the Stitch screens: 240px list with an account block at the bottom,
// or a 64px icon rail on the Results and Ask the document screens. Built on the shadcn Sidebar.
import type { LucideIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Logo, LogoMark } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { Skeleton } from '@/components/ui/skeleton'
import { initials, useProfile } from '@/lib/profile'
import { cn } from '@/lib/utils'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Also active on these path prefixes (e.g. Results lives under /analyses/...). */
  match?: string[]
  badge?: string
}

interface Props {
  items: NavItem[]
  admin?: boolean
  /** Paths that show the compact 64px rail instead of the full list. */
  railPaths?: RegExp
}

export function AppShell({ items, admin = false, railPaths }: Props) {
  const { pathname } = useLocation()
  const rail = railPaths?.test(pathname) ?? false
  const style = {
    ...(admin && { '--sidebar': 'var(--admin-sidebar)' }),
  } as CSSProperties
  return (
    // key: the rail and the full list are separate layouts, so switching between them starts fresh.
    <SidebarProvider key={rail ? 'rail' : 'full'} defaultOpen={!rail} style={style}>
      <Sidebar collapsible="icon" className="border-r">
        <SidebarHeader className="p-4 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
          <div className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:hidden">
            <Logo />
            {admin && (
              <span className="rounded-md border bg-card px-1.5 py-1 font-mono text-mono-sm text-muted-foreground">Admin</span>
            )}
          </div>
          <Link
            to="/"
            aria-label="FeeLens AI home"
            className="hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring group-data-[collapsible=icon]:inline-flex"
          >
            <LogoMark className="size-9" />
          </Link>
        </SidebarHeader>
        <SidebarContent className="px-4 group-data-[collapsible=icon]:px-0">
          <nav aria-label={admin ? 'Admin navigation' : 'Dashboard navigation'}>
            <SidebarMenu className="gap-1 group-data-[collapsible=icon]:items-center">
              {items.map((item) => {
                const active = pathname === item.to || (item.match?.some((m) => pathname.startsWith(m)) ?? false)
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.label}
                      className={cn(
                        'h-9 gap-3 rounded-lg border border-transparent px-3 text-label-md text-muted-foreground group-data-[collapsible=icon]:size-9! group-data-[collapsible=icon]:justify-center',
                        'data-active:border-border data-active:bg-surface-high data-active:text-foreground data-active:[&>svg]:text-primary-text',
                      )}
                    >
                      <NavLink to={item.to} end>
                        <item.icon aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {item.badge && (
                      <SidebarMenuBadge className="rounded-full bg-warning-container font-mono text-on-warning-container">
                        {item.badge}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </nav>
        </SidebarContent>
        <SidebarFooter className="gap-3 p-4 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
          <ThemeToggle className="self-start group-data-[collapsible=icon]:self-center" />
          <Account admin={admin} />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0 bg-background">
        <MobileBar />
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}

/** Name and email (or role) of the logged-in person; a sign-in link when nobody is signed in. */
function Account({ admin }: { admin: boolean }) {
  const state = useProfile()
  const box = 'flex w-full items-center gap-3 border-t pt-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-t-0'
  if (state.status === 'loading') {
    return (
      <div className={box}>
        <Skeleton className="size-8 rounded-full" />
        <Skeleton className="h-4 flex-1 group-data-[collapsible=icon]:hidden" />
      </div>
    )
  }
  if (state.status === 'signed-out') {
    return (
      <div className={box}>
        <Button asChild variant="outline" className="h-9 w-full group-data-[collapsible=icon]:hidden">
          <Link to="/login">Sign In</Link>
        </Button>
      </div>
    )
  }
  const { profile } = state
  return (
    <div className={box} title={`${profile.name} (${profile.email})`}>
      <Avatar className="size-8 border">
        {profile.avatarUrl && <AvatarImage src={profile.avatarUrl} alt="" />}
        <AvatarFallback className="bg-surface-high font-mono text-mono-sm">{initials(profile.name)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
        <span className="truncate text-label-md font-medium">{profile.name}</span>
        <span className="truncate text-label-sm text-faint">{admin ? 'Admin' : profile.email}</span>
      </div>
    </div>
  )
}

/** Phones: the sidebar becomes a sheet, opened from this bar. */
function MobileBar() {
  const { isMobile } = useSidebar()
  if (!isMobile) return null
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-3">
      <SidebarTrigger className="size-10" aria-label="Open navigation" />
      <Logo />
    </header>
  )
}
