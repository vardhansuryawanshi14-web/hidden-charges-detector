// Public top bar, CivicPulse style: a small centred floating glass bar (max 640px) with the logo left and
// "Sign in" (ghost) + "Sign up" (lime) right. Signed in: the account menu + "Dashboard". Same bar on phones.
import { Link, useLocation } from "react-router";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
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
            <nav aria-label="Account" className="flex items-center gap-1.5">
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
                  <Button asChild variant="ghost" size="sm" className="h-9">
                    <Link to="/login">Sign in</Link>
                  </Button>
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
