import type { LucideIcon } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Badge } from '@/components/ui/badge'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'

export interface SidebarItem {
  to: string
  label: string
  icon: LucideIcon
}

const ACTIVE_USER = 'data-active:bg-sidebar-primary data-active:text-sidebar-primary-foreground'
const ACTIVE_ADMIN = 'data-active:bg-secondary data-active:text-secondary-foreground'

/** Sidebar + top bar shared by the user and admin areas. Admin uses cyan, so the two are never confused. */
export function SidebarShell({ items, admin = false }: { items: SidebarItem[]; admin?: boolean }) {
  const { pathname } = useLocation()
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="px-3 pt-3">
          <Logo />
          {admin && <Badge className="bg-secondary text-secondary-foreground">Admin area</Badge>}
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <nav aria-label={admin ? 'Admin' : 'Your account'}>
              <SidebarMenu>
                {items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname === item.to}
                      className={`h-10 ${admin ? ACTIVE_ADMIN : ACTIVE_USER}`}
                    >
                      <NavLink to={item.to} end>
                        <item.icon aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="bg-transparent">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b bg-background/90 px-3 backdrop-blur-md">
          <SidebarTrigger className="size-11" />
          <ThemeToggle />
        </header>
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  )
}
