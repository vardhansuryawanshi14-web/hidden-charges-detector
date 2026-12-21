// Public top bar. Desktop: logo left, React Bits Pill Nav in the middle, Sign in / Analyze (Specular) right.
// Phones: the React Bits Staggered Menu. Layout from the Stitch "Landing" screen (64px, max-w-6xl).
import React, { forwardRef, lazy, Suspense, type ComponentProps } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { CtaButton } from "@/components/CtaButton";
import { Logo } from "@/components/Logo";
import PillNav from "@/components/reactbits/PillNav";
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

const LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/demo", label: "Demo" },
  { href: "/research", label: "Research" },
];

/** Pill Nav renders <a href>; this turns it into a router link (no page reload). */
const RouterLink = forwardRef<HTMLAnchorElement, ComponentProps<"a">>(
  ({ href = "/", ...props }, ref) => <Link ref={ref} to={href} {...props} />,
);

export function SiteNavbar() {
  const auth = useAuth();
  const theme = useTheme();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const signedIn = auth.status === "signed-in";
  const phone = useMediaQuery("(max-width: 767px)");
  const scrolled = useScrolled();
  // On the Landing page the glass bar floats over the hero (Liquid Ether shows through it).
  const overlay = pathname === "/";
  const active = LINKS.find((link) =>
    link.href.includes("#")
      ? pathname === "/" && hash === "#how-it-works"
      : pathname === link.href,
  );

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
            <PillNav
              items={LINKS}
              activeHref={active?.href ?? ""}
              linkComponent={RouterLink}
              theme={theme}
              size="sm"
              surface="glass"
              itemStyle="pill"
              hoverEffect="glide"
              indicator="dot"
              // Glass pills: faint white track, brighter pill on hover, green dot under the active link.
              style={
                (theme === "dark"
                  ? {
                      "--pn-surface": "rgba(255, 255, 255, 0.05)",
                      "--pn-pill": "rgba(255, 255, 255, 0.12)",
                      "--pn-pill-ink": "#F4F4F5",
                      "--pn-pill-shadow":
                        "inset 0 1px 0 rgba(255, 255, 255, 0.1)",
                      "--pn-dot": "#10B981",
                      "--pn-tile": "rgba(255, 255, 255, 0.05)",
                      "--pn-tile-rim":
                        "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
                      "--pn-shadow": "none",
                    }
                  : {
                      "--pn-surface": "rgba(255, 255, 255, 0.4)",
                      "--pn-pill": "rgba(9, 9, 11, 0.07)",
                      "--pn-pill-ink": "#09090B",
                      "--pn-pill-shadow":
                        "inset 0 1px 0 rgba(255, 255, 255, 0.6)",
                      "--pn-dot": "#059669",
                      "--pn-tile": "rgba(255, 255, 255, 0.5)",
                      "--pn-tile-rim": "inset 0 0 0 1px rgba(9, 9, 11, 0.06)",
                      "--pn-shadow": "none",
                    }) as React.CSSProperties
              }
              collapse="never"
              intro={false}
              ariaLabel="Primary"
            />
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
            key={pathname + hash + theme}
            isFixed
            position="right"
            colors={["#047857", "#10B981"]}
            accentColor="#10B981"
            // Effect props need real colours: --foreground in each theme.
            menuButtonColor={theme === "dark" ? "#F4F4F5" : "#09090B"}
            openMenuButtonColor={theme === "dark" ? "#F4F4F5" : "#09090B"}
            displaySocials={false}
            displayItemNumbering={false}
            logo={<Logo />}
            items={LINKS.map((link) => ({
              label: link.label,
              ariaLabel: link.label,
              link: link.href,
            }))}
            onNavigate={(link) => navigate(link)}
            footer={
              <>
                <div className="flex items-center gap-3">
                  <ThemeToggle />
                  {signedIn ? (
                    <UserMenu
                      profile={auth.profile}
                      variant="full"
                      side="top"
                      align="start"
                    />
                  ) : (
                    <Button
                      asChild
                      variant="outline"
                      size="lg"
                      className="flex-1"
                    >
                      <Link to="/login">Sign In</Link>
                    </Button>
                  )}
                </div>
                <Button asChild size="lg">
                  <Link to="/upload">Analyze a document</Link>
                </Button>
              </>
            }
          />
        </Suspense>
      )}
    </>
  );
}
