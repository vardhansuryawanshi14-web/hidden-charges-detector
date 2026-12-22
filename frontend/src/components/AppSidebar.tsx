// User and admin sidebar: shadcn Sidebar (collapsible="icon": slim icon rail, toggle button + Ctrl+B,
// state remembered in the "sidebar_state" cookie, tooltips when collapsed) with the React Bits "Line Sidebar"
// look on the links: numbered items with a short line before each; items near the pointer shift right and
// brighten (CSS variable --near, set in onPointerMove; styles in index.css), the hovered line grows, and the
// active page has a full lime line and a glowing dot that slide between items (Framer Motion layoutId).
// Phones get the same items in a slide-in sheet (shadcn does that by itself).
// Bottom of the sidebar: role badge (USER / ADMIN), theme toggle, Log out. Above every page: a slim glass
// header with the page title left and the account (name, role, avatar menu) right (CivicPulse layout).
import { LogOut, type LucideIcon } from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { useRef, type CSSProperties, type PointerEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { WakingNotice } from "@/components/WakingNotice";
import { Logo, LogoMark } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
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
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { UserAvatar, UserMenu } from "@/components/UserMenu";
import { signOut, useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Also active on these path prefixes (e.g. Results lives under /analyses/...). */
  match?: string[];
  badge?: string;
}

interface Props {
  items: NavItem[];
  admin?: boolean;
  /** Paths that start with the slim icon rail (Results, Ask the document) to give the page more room. */
  railPaths?: RegExp;
  /** Room at the bottom of every page, so the chat button never covers its last buttons. */
  spaceForWidget?: boolean;
}

/** The open / collapsed choice the shadcn sidebar saved last time (cookie "sidebar_state"). */
function rememberedOpen(): boolean {
  const saved = document.cookie.match(/(?:^|; )sidebar_state=(true|false)/)?.[1];
  return saved !== "false";
}

export function AppShell({ items, admin = false, railPaths, spaceForWidget = false }: Props) {
  const { pathname } = useLocation();
  const rail = railPaths?.test(pathname) ?? false;
  const style = {
    ...(admin && { "--sidebar": "var(--admin-sidebar)" }),
  } as CSSProperties;
  return (
    // key: entering or leaving a rail page starts the sidebar fresh (collapsed there, remembered elsewhere).
    <SidebarProvider
      key={rail ? "rail" : "full"}
      defaultOpen={!rail && rememberedOpen()}
      style={style}
    >
      <Sidebar collapsible="icon" className="border-r border-sidebar-border">
        <SidebarHeader className="gap-3 p-4 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
          <div className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:hidden">
            <Logo />
            <SidebarTrigger
              className="hidden size-8 text-muted-foreground hover:text-foreground md:inline-flex"
              aria-label="Collapse sidebar (Ctrl+B)"
              title="Collapse sidebar (Ctrl+B)"
            />
          </div>
          <Link
            to="/"
            aria-label="FeeLens AI home"
            className="group/logo hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring group-data-[collapsible=icon]:inline-flex"
          >
            <LogoMark className="size-9 transition-[box-shadow,transform] duration-250 ease-out group-hover/logo:scale-105 group-hover/logo:shadow-[0_0_20px_color-mix(in_oklab,var(--glow-edge)_45%,transparent)] motion-reduce:transition-none" />
          </Link>
          <SidebarTrigger
            className="hidden size-9 text-muted-foreground hover:text-foreground group-data-[collapsible=icon]:md:inline-flex"
            aria-label="Expand sidebar (Ctrl+B)"
            title="Expand sidebar (Ctrl+B)"
          />
        </SidebarHeader>
        <SidebarContent className="px-3 group-data-[collapsible=icon]:px-0">
          <nav aria-label={admin ? "Admin navigation" : "Main navigation"}>
            <NavList items={items} admin={admin} />
          </nav>
        </SidebarContent>
        <SidebarFooter className="p-4 group-data-[collapsible=icon]:px-0">
          <SidebarBottom admin={admin} />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0 bg-background">
        <TopBar items={items} />
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        {/* SidebarInset is already the page's <main> landmark; this is only the skip-link target. */}
        <div id="main" tabIndex={-1} className={cn("flex-1 outline-none", spaceForWidget && "pb-24")}>
          <Outlet />
        </div>
      </SidebarInset>
      <WakingNotice />
    </SidebarProvider>
  );
}

const SLIDE = { type: "spring", stiffness: 520, damping: 40 } as const;

/** The numbered links with the Line Sidebar effect. */
function NavList({ items, admin }: { items: NavItem[]; admin: boolean }) {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const list = useRef<HTMLUListElement>(null);

  // How near the pointer is to each item, 0 (far) to 1 (on it). CSS turns it into a shift and brightness.
  const setNear = (event: PointerEvent | null) => {
    for (const item of list.current?.children ?? []) {
      const box = item.getBoundingClientRect();
      const distance = event
        ? Math.abs(event.clientY - (box.top + box.height / 2))
        : Infinity;
      (item as HTMLElement).style.setProperty(
        "--near",
        Math.max(0, 1 - distance / 90).toFixed(3),
      );
    }
  };

  return (
    // reducedMotion="user": with reduced motion the active line jumps instead of sliding.
    <MotionConfig reducedMotion="user">
      <SidebarMenu
        ref={list}
        className="gap-0.5 group-data-[collapsible=icon]:items-center"
        onPointerMove={setNear}
        onPointerLeave={() => setNear(null)}
      >
        {items.map((item, index) => {
          const active =
            pathname === item.to ||
            (item.match?.some((m) => pathname.startsWith(m)) ?? false);
          const number = String(index + 1).padStart(2, "0");
          return (
            <SidebarMenuItem key={item.to} className="nav-item">
              <SidebarMenuButton
                asChild
                isActive={active}
                tooltip={item.label}
                className={cn(
                  "relative h-10 gap-3 rounded-lg px-2 text-label-md hover:bg-transparent active:bg-transparent data-active:bg-transparent data-active:font-medium data-active:text-foreground",
                  "group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:hover:bg-sidebar-accent group-data-[collapsible=icon]:data-active:bg-sidebar-accent",
                )}
              >
                <NavLink to={item.to} end onClick={() => setOpenMobile(false)}>
                  {/* The line: short by default, longer near the pointer and on hover, full and lime when active. */}
                  <span
                    aria-hidden="true"
                    className="relative flex h-full w-7 shrink-0 items-center group-data-[collapsible=icon]:hidden"
                  >
                    <span className="nav-line h-px rounded-full bg-current opacity-60" />
                    {active && (
                      <motion.span
                        layoutId={`nav-line-${admin}`}
                        transition={SLIDE}
                        className="absolute left-0 h-0.5 w-7 rounded-full bg-primary-icon shadow-[0_0_10px_color-mix(in_oklab,var(--glow-edge)_70%,transparent)]"
                      />
                    )}
                  </span>
                  <item.icon
                    aria-hidden="true"
                    className={cn(
                      "hidden group-data-[collapsible=icon]:block",
                      active && "text-primary-icon",
                    )}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "font-mono text-mono-sm tabular-nums group-data-[collapsible=icon]:hidden",
                      active ? "text-primary-text" : "text-faint",
                    )}
                  >
                    {number}
                  </span>
                  <span className="nav-label truncate transition-[opacity,filter] duration-300 ease-out group-data-[collapsible=icon]:w-0 group-data-[collapsible=icon]:opacity-0 group-data-[collapsible=icon]:blur-sm motion-reduce:transition-none">
                    {item.label}
                  </span>
                  {active && (
                    <motion.span
                      aria-hidden="true"
                      layoutId={`nav-dot-${admin}`}
                      transition={SLIDE}
                      className="ml-auto size-1.5 shrink-0 rounded-full bg-primary-icon shadow-[0_0_8px_2px_color-mix(in_oklab,var(--glow-edge)_55%,transparent)] group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-1 group-data-[collapsible=icon]:right-1"
                    />
                  )}
                </NavLink>
              </SidebarMenuButton>
              {item.badge && (
                <SidebarMenuBadge className="rounded-full bg-warning-container font-mono text-on-warning-container">
                  {item.badge}
                </SidebarMenuBadge>
              )}
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </MotionConfig>
  );
}

/** The signed-in person (avatar, name, role; opens Profile), theme toggle and Log out. Collapsed: stacked icons. */
function SidebarBottom({ admin }: { admin: boolean }) {
  const navigate = useNavigate();
  const auth = useAuth();
  const { setOpenMobile } = useSidebar();
  return (
    <div className="flex items-center justify-between gap-2 border-t border-sidebar-border pt-3 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:border-t-0">
      {auth.status === "signed-in" ? (
        <Link
          to="/profile"
          onClick={() => setOpenMobile(false)}
          title="Open your profile"
          className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring group-data-[collapsible=icon]:flex-none"
        >
          <UserAvatar profile={auth.profile} />
          <span className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-label-md font-medium">
              {auth.profile.name}
            </span>
            <span
              className={cn(
                "eyebrow text-[0.625rem]",
                admin ? "text-primary-text" : "text-faint",
              )}
            >
              {auth.profile.role === "admin" ? "Admin" : "User"}
            </span>
          </span>
        </Link>
      ) : (
        <Skeleton className="size-8 rounded-full" />
      )}
      <div className="flex items-center gap-0.5 group-data-[collapsible=icon]:flex-col">
        <ThemeToggle />
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-foreground"
          aria-label="Log out"
          title="Log out"
          onClick={async () => {
            await signOut();
            navigate("/", { replace: true });
          }}
        >
          <LogOut aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

// Titles for pages that are not sidebar items.
const EXTRA_TITLES: [RegExp, string][] = [
  [/^\/analyses\/[^/]+$/, "Results"],
  [/^\/calculator/, "Cost calculator"],
];

function pageTitle(items: NavItem[], pathname: string) {
  const item = items.find((i) => i.to === pathname);
  return (
    item?.label ??
    EXTRA_TITLES.find(([pattern]) => pattern.test(pathname))?.[1] ??
    items.find((i) => pathname.startsWith(`${i.to}/`))?.label ??
    ""
  );
}

/** Slim glass header: (phone: menu button) page title left; name, role and avatar menu right. */
function TopBar({ items }: { items: NavItem[] }) {
  const { pathname } = useLocation();
  const { isMobile } = useSidebar();
  const auth = useAuth();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/70 px-3 backdrop-blur-xl sm:px-5">
      {isMobile && (
        <SidebarTrigger className="size-10" aria-label="Open navigation" />
      )}
      <p className="min-w-0 flex-1 truncate text-label-lg font-medium">
        {pageTitle(items, pathname)}
      </p>
      {auth.status === "signed-in" ? (
        <UserMenu profile={auth.profile} variant="full" />
      ) : (
        <Skeleton className="size-8 rounded-full" />
      )}
    </header>
  );
}
