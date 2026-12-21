// Layout from the Stitch "Landing" footer. The privacy line was changed: see MEMORY.md (design changes).
import { Link } from "react-router";
import { LogoMark } from "@/components/Logo";

const LINKS = [
  { to: "/#how-it-works", label: "How it works" },
  { to: "/demo", label: "Demo" },
  { to: "/login", label: "Sign In" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-black/5 bg-white/50 backdrop-blur-xl dark:border-white/10 dark:bg-black/40">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center">
        <div className="flex max-w-md flex-col gap-2">
          <div className="flex items-center gap-2">
            <LogoMark className="size-6 rounded-md" />
            <span className="text-label-md font-medium">FeeLens AI</span>
          </div>
          <p className="text-label-sm text-faint">
            Upload only sample or public bank documents: files are read by
            Google Gemini. Not financial advice; check the original document
            before you sign.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center gap-x-6 gap-y-1"
        >
          {LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="inline-flex min-h-10 items-center rounded-sm text-label-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {link.label}
            </Link>
          ))}
          <span className="font-mono text-mono-sm text-faint">
            © 2026 FeeLens AI · University of Mumbai B.Sc. project
          </span>
        </nav>
      </div>
    </footer>
  );
}
