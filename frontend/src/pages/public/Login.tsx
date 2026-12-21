// Sign in / sign up: centred glass card over Liquid Ether (AuthShell), pill toggle from the Stitch screen.
import { useLocation, useNavigate } from "react-router";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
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
    <AuthShell>
      <title>{`${signIn ? "Sign in" : "Sign up"} | FeeLens AI`}</title>
      <main>
        <Card glow={false} className="gap-6 border-0 bg-transparent p-6 shadow-none ring-0 sm:p-8">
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
                    Sign in
                  </TabsTrigger>
                  <TabsTrigger value="/register" className={PILL}>
                    Sign up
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
      </main>
    </AuthShell>
  );
}
