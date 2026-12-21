// Public top bar. Desktop: logo left, React Bits Pill Nav in the middle, Sign in / Analyze (Specular) right.
// Phones: the React Bits Staggered Menu. Layout from the Stitch "Landing" screen (64px, max-w-6xl).
import { forwardRef, lazy, Suspense, type ComponentProps } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { CtaButton } from "@/components/CtaButton";
import { Logo } from "@/components/Logo";
import PillNav from "@/components/reactbits/PillNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/UserMenu";
import { useAuth } from "@/context/AuthContext";
import { useMediaQuery } from "@/lib/effects";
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
  const active = LINKS.find((link) =>
    link.href.includes("#")
      ? pathname === "/" && hash === "#how-it-works"
      : pathname === link.href,
  );

  return (
    <>
      <header className="sticky top-0 z-40 hidden border-b bg-background/90 backdrop-blur md:block">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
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
            indicator="pill"
            highlightColor="#10B981"
            highlightTextColor="#09090B"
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
      </header>

      {/* Phones */}
      <div className="h-16 md:hidden" aria-hidden="true" />
      <div
        className="fixed inset-x-0 top-0 z-30 h-16 border-b bg-background/90 backdrop-blur md:hidden"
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
