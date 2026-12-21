// Sign in / sign up, rebuilt from the Stitch "feelens_ai_sign_in" screen (split layout, pill toggle).
import { FileText } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { AuthForm } from "@/components/AuthForm";
import { EtherBackground } from "@/components/EtherBackground";
import { GlowCard } from "@/components/GlowCard";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SignUpForm } from "@/pages/public/Register";

const PILL =
  "h-9 rounded-full border border-transparent text-label-md text-muted-foreground data-active:border-border-strong data-active:bg-surface-high data-active:text-foreground data-active:shadow-none!";

/** The open tab follows the address: /login or /register. */
export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const tab = location.pathname === "/register" ? "/register" : "/login";
  const signIn = tab === "/login";

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <title>{`${signIn ? "Sign In" : "Sign Up"} | FeeLens AI`}</title>
      <ExamplePanel />

      <main className="relative isolate overflow-hidden flex flex-col items-center justify-center gap-6 px-5 py-10 sm:px-8">
        <EtherBackground />
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <Logo className="lg:hidden" />
        {/* shadcn Card inside a React Bits Border Glow (green edge light). */}
        <GlowCard className="w-full max-w-md">
          <Card className="gap-6 border-0 bg-transparent p-6 shadow-none ring-0 sm:p-8">
            <section aria-labelledby="auth-title">
              <CardContent className="flex flex-col gap-6 p-0">
                <h1 id="auth-title" className="sr-only">
                  {signIn
                    ? "Sign in to FeeLens AI"
                    : "Create a FeeLens AI account"}
                </h1>
                <Tabs
                  value={tab}
                  onValueChange={(next) =>
                    navigate(next, { replace: true, state: location.state })
                  }
                  className="gap-6"
                >
                  <TabsList
                    aria-label="Sign in or sign up"
                    className="grid h-auto! w-full grid-cols-2 gap-1 rounded-full border bg-background p-1"
                  >
                    <TabsTrigger value="/login" className={PILL}>
                      Log In
                    </TabsTrigger>
                    <TabsTrigger value="/register" className={PILL}>
                      Sign Up
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="/login">
                    <AuthForm mode="sign-in" />
                  </TabsContent>
                  <TabsContent value="/register">
                    <SignUpForm />
                  </TabsContent>
                </Tabs>
              </CardContent>
            </section>
          </Card>
        </GlowCard>
      </main>
    </div>
  );
}

/** Left half (desktop): dot grid, logo, a stylised document with one real extracted fee, tagline. */
function ExamplePanel() {
  return (
    <aside
      aria-label="Example result"
      className="dot-grid hidden flex-col justify-between border-r bg-background p-8 lg:flex xl:p-12"
    >
      <Logo className="self-start" />
      <figure className="mx-auto my-8 flex w-full max-w-md flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="flex items-center justify-between gap-3 border-b pb-3">
          <span className="flex min-w-0 items-center gap-2">
            <FileText
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="truncate font-mono text-mono-sm">
              hdfc_swiggy_mitc.pdf
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-container px-3 py-1">
            <span
              className="size-1.5 rounded-full bg-primary"
              aria-hidden="true"
            />
            <span className="font-mono text-mono-sm text-on-primary-container">
              Page 2 · Verified
            </span>
          </span>
        </div>
        <div className="flex flex-col gap-3" aria-hidden="true">
          <div className="h-2.5 w-3/4 rounded-full bg-surface-highest" />
          <div className="h-2.5 w-full rounded-full bg-surface-high" />
        </div>
        <div className="flex flex-col gap-2 rounded-lg border bg-background p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-label-sm text-muted-foreground">
              Interest rate
            </span>
            <span className="rounded-full border bg-card px-2 py-0.5 font-mono text-mono-sm">
              3.75% p.m.
            </span>
          </div>
          <blockquote className="font-mono text-mono-sm leading-relaxed text-faint">
            “3.75% per month (45% annually)”
          </blockquote>
        </div>
        <div className="flex flex-col gap-3" aria-hidden="true">
          <div className="h-2.5 w-5/6 rounded-full bg-surface-high" />
          <div className="h-2.5 w-2/3 rounded-full bg-surface-highest" />
        </div>
        <figcaption className="flex items-center justify-between gap-3 border-t pt-3">
          <span className="text-label-sm text-faint">
            Example · HDFC Bank MITC
          </span>
          <span className="font-mono text-mono-sm text-primary-text">
            Quote found word for word
          </span>
        </figcaption>
      </figure>
      <p className="max-w-md text-headline-md font-semibold text-muted-foreground">
        Read the fine print in seconds, not hours.
      </p>
    </aside>
  );
}
