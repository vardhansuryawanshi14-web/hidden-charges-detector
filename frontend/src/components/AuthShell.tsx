// Full-screen frame for Sign In / Sign Up / Forgot password: calm Liquid Ether behind a centred glass card,
// "Back to home" top left, theme toggle top right.
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { EtherBackground } from "@/components/EtherBackground";
import { GlowCard } from "@/components/GlowCard";
import { LogoMark } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-svh flex-col items-center justify-center overflow-x-clip px-5 pt-20 pb-10 sm:px-8">
      <EtherBackground className="fixed" />
      <Link
        to="/"
        className="absolute top-4 left-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-label-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <LogoMark className="size-7 rounded-md" />
        Back to home
      </Link>
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <GlowCard glass className="w-full max-w-md">
        {children}
      </GlowCard>
    </div>
  );
}
