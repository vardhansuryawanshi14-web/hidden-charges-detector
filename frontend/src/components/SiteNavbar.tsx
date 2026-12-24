// Public top bar, CivicPulse style: a small centred floating glass bar (max 640px) with the logo left and
// "How it works", "Sign in" (ghost) + "Sign up" (lime) right. Signed in: the account menu + "Dashboard".
// Phones: "How it works" and "Sign in" move into a menu button; signed in, the footer has the link.
import { Menu } from "lucide-react";
import { Link, useLocation } from "react-router";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserMenu } from "@/components/UserMenu";
import { useAuth } from "@/context/AuthContext";
import { useScrolled } from "@/lib/effects";
import { cn } from "@/lib/utils";

export function SiteNavbar() {
  const auth = useAuth();
  const { pathname } = useLocation();
  const scrolled = useScrolled();
  // On the Landing page the bar floats over the hero; other pages get a spacer below it.
  const overlay = pathname === "/";
  return (
    <>
      <header className="sticky top-0 z-40 h-0">
        <div className="mx-auto max-w-160 px-3 pt-3">
          <div
            className={cn(
              "flex h-14 items-center justify-between gap-3 rounded-xl border border-black/5 bg-white/50 pr-2 pl-4 shadow-lg shadow-black/5 backdrop-blur-xl transition-[background-color,box-shadow] duration-300 ease-out dark:border-white/10 dark:bg-black/40 dark:shadow-black/30",
              scrolled && "bg-white/75 shadow-black/10 dark:bg-black/65",
            )}
          >
            <Logo />
            <nav aria-label="Main" className="flex items-center gap-1.5">
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-9 max-sm:hidden"
              >
                <Link to="/about">How it works</Link>
              </Button>
              {auth.status === "signed-in" ? (
                <>
                  <UserMenu profile={auth.profile} />
                  <Button asChild size="sm" className="h-9">
                    {auth.profile.role === "admin" ? (
                      <Link to="/admin">Admin</Link>
                    ) : (
                      <Link to="/dashboard">Dashboard</Link>
                    )}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="h-9 max-sm:hidden"
                  >
                    <Link to="/login">Sign in</Link>
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-10 sm:hidden"
                        aria-label="Open menu"
                      >
                        <Menu aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem asChild className="min-h-10">
                        <Link to="/about">How it works</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild className="min-h-10">
                        <Link to="/login">Sign in</Link>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button asChild size="sm" className="h-9">
                    <Link to="/register">Sign up</Link>
                  </Button>
                </>
              )}
            </nav>
          </div>
        </div>
      </header>
      {!overlay && <div className="h-24" aria-hidden="true" />}
    </>
  );
}
