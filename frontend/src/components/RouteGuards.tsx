// Route guards: user pages need a login, admin pages need role = admin, /login sends signed-in users on.
import { ShieldAlert } from "lucide-react";
import { useEffect } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router";
import { LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { landingPage, rememberedPage } from "@/lib/landing";
import { wakeServer } from "@/lib/wake";

export function FullPageLoader() {
  return (
    <div
      role="status"
      className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background"
    >
      <LogoMark className="size-10 motion-safe:animate-pulse" />
      <span className="text-label-md text-muted-foreground">
        Checking your login…
      </span>
    </div>
  );
}

export function RequireUser() {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === "loading") return <FullPageLoader />;
  if (auth.status === "signed-out") {
    return (
      <Navigate
        to="/login"
        replace
        // Remembered only when a logged-out visitor opened this page. After a sign-out the next person to log in
        // may be someone else, so nothing is saved.
        state={
          auth.afterSession
            ? null
            : { from: location.pathname + location.search + location.hash }
        }
      />
    );
  }
  return <Outlet />;
}

export function RequireAdmin() {
  const auth = useAuth();
  if (auth.status === "signed-in" && auth.profile.role !== "admin")
    return <Forbidden />;
  return <RequireUser />;
}

/** For /login and /register: a signed-in user goes straight on. "signed-in" means the role is loaded too. */
export function RedirectIfSignedIn() {
  const auth = useAuth();
  const { state } = useLocation();
  // Quietly, so the server is awake by the time the visitor has signed in.
  useEffect(() => {
    void wakeServer({ quiet: true });
  }, []);
  if (auth.status === "signed-in")
    return (
      <Navigate
        to={landingPage(auth.profile.role, rememberedPage(state))}
        replace
      />
    );
  return <Outlet />;
}

function Forbidden() {
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col items-start justify-center gap-4 px-5 py-16">
      <title>Admins only | FeeLens AI</title>
      <ShieldAlert className="size-8 text-warning" aria-hidden="true" />
      <h1 className="text-headline-lg font-semibold">
        This area is for admins only
      </h1>
      <p className="text-body-md text-muted-foreground">
        Your account does not have admin access (error 403). Your own analyses
        are on the dashboard.
      </p>
      <Button asChild size="lg">
        <Link to="/dashboard">Go to the dashboard</Link>
      </Button>
    </main>
  );
}
