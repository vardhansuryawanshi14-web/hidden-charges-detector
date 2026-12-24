// Minimal public footer (CivicPulse style): logo left, page links right, one line of fine print.
import { Link } from "react-router";
import { Logo } from "@/components/Logo";

const LINKS = [
  { to: "/about", label: "How it works" },
  { to: "/login", label: "Sign in" },
  { to: "/register", label: "Sign up" },
  { to: "/privacy", label: "Privacy" },
  { to: "/terms", label: "Terms" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-black/5 bg-white/50 backdrop-blur-xl dark:border-white/10 dark:bg-black/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Logo />
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-1">
            {LINKS.map((link, index) => (
              <span key={link.to} className="flex items-center gap-1">
                {index > 0 && (
                  <span aria-hidden="true" className="text-faint">
                    ·
                  </span>
                )}
                <Link
                  to={link.to}
                  className="inline-flex min-h-10 items-center rounded-sm px-2 text-label-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {link.label}
                </Link>
              </span>
            ))}
          </nav>
        </div>
        <p className="text-label-sm text-faint">
          Upload only sample or public bank documents: files are read by Google
          Gemini. Not financial advice. © 2026 FeeLens AI · University of Mumbai
          B.Sc. project
        </p>
      </div>
    </footer>
  );
}
