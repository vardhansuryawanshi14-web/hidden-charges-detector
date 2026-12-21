// Public top bar (floating glass). Desktop: logo left; theme, Sign In, Analyze (Specular) right.
// Phones: the React Bits Staggered Menu. Layout from the Stitch "Landing" screen (64px, max-w-6xl).
import { lazy, Suspense } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { CtaButton } from "@/components/CtaButton";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/UserMenu";
import { useAuth } from "@/context/AuthContext";
import { useMediaQuery, useScrolled } from "@/lib/effects";
import { cn } from "@/lib/utils";
import { useTheme } from "@/lib/theme";

// Phones only: the menu (and GSAP) download only on small screens.
const StaggeredMenu = lazy(
  () => import("@/components/reactbits/StaggeredMenu"),
);

export function SiteNavbar() {
  const auth = useAuth();
  const theme = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const signedIn = auth.status === "signed-in";
  const phone = useMediaQuery("(max-width: 767px)");
  const scrolled = useScrolled();
  // On the Landing page the glass bar floats over the hero (Liquid Ether shows through it).
  const overlay = pathname === "/";
  return (
    <>
      {/* Glass bar: floats, inset from the edges; a little more opaque once the page scrolls. */}
      <header className="sticky top-0 z-40 hidden h-0 md:block">
        <div className="mx-auto max-w-6xl px-3 pt-3">
          <div
            className={cn(
              "flex h-16 items-center justify-between gap-6 rounded-2xl border border-black/5 bg-white/50 px-4 shadow-lg shadow-black/5 backdrop-blur-xl transition-[background-color,backdrop-filter,box-shadow] duration-300 ease-out dark:border-white/10 dark:bg-black/40 dark:shadow-black/30",
              scrolled &&
                "bg-white/70 shadow-black/10 backdrop-blur-2xl dark:bg-black/60",
            )}
          >
            <Logo />
            <div className="flex items-center gap-3">
              <ThemeToggle />
              {signedIn ? (
                <UserMenu profile={auth.profile} />
              ) : (
                <Button asChild variant="outline" className="h-9">
                  <Link to="/login">Sign In</Link>
                </Button>
              )}
              <CtaButton to="/upload" size="sm">
                Analyze a document
              </CtaButton>
            </div>
          </div>
        </div>
      </header>
      {!overlay && <div className="hidden h-24 md:block" aria-hidden="true" />}

      {/* Phones */}
      <div className="h-16 md:hidden" aria-hidden="true" />
      <div
        className="fixed inset-x-0 top-0 z-30 h-16 border-b border-black/5 bg-white/50 backdrop-blur-xl dark:border-white/10 dark:bg-black/40 md:hidden"
        aria-hidden="true"
      />
      {phone && (
        <Suspense
          fallback={
            <div className="fixed top-0 left-0 z-40 flex h-16 items-center px-5">
              <Logo />
            </div>
          }
        >
          <StaggeredMenu
            // A new page closes the menu (the footer links do not go through onNavigate).
            key={pathname + theme}
            isFixed
            position="right"
            colors={theme === "dark" ? ["#3F5208", "#C6F432"] : ["#65A30D", "#C6F432"]}
            accentColor={theme === "dark" ? "#C6F432" : "#4D7C0F"}
            // Effect props need real colours: --foreground in each theme.
            menuButtonColor={theme === "dark" ? "#FFFFFF" : "#0B0B0C"}
            openMenuButtonColor={theme === "dark" ? "#FFFFFF" : "#0B0B0C"}
            displaySocials={false}
            displayItemNumbering={false}
            logo={<Logo />}
            items={[
              signedIn
                ? {
                    label: "Dashboard",
                    ariaLabel: "Dashboard",
                    link: "/dashboard",
                  }
                : { label: "Sign In", ariaLabel: "Sign In", link: "/login" },
              {
                label: "Analyze a document",
                ariaLabel: "Analyze a document",
                link: "/upload",
              },
            ]}
            onNavigate={(link) => navigate(link)}
            footer={
              <div className="flex items-center gap-3">
                <ThemeToggle />
                {signedIn && (
                  <UserMenu
                    profile={auth.profile}
                    variant="full"
                    side="top"
                    align="start"
                  />
                )}
              </div>
            }
          />
        </Suspense>
      )}
    </>
  );
}
