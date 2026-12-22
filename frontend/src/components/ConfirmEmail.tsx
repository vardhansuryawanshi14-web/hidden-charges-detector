// "Check your email to confirm", shown after sign-up. The link may be opened on another device, so this screen tries
// to sign in by itself until the email is confirmed.
// - Email and password come from AuthForm's React state and are never stored or logged. `forget` empties them;
//   leaving the screen removes them with the component.
// - The link opened in this browser: supabase-js tells every tab, the route guard moves on and this screen unmounts.
import type { Session } from "@supabase/supabase-js";
import { CircleCheck, Loader2, MailCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { useCountdown } from "@/lib/countdown";
import { createMemoryClient, supabase } from "@/lib/supabase";

const CHECK_EVERY_MS = 15_000;
const MIN_GAP_MS = 5_000;
const RATE_LIMIT_PAUSE_MS = 60_000;
const GIVE_UP_MS = 10 * 60_000;
const SHOW_CONFIRMED_MS = 1_500;
const RESEND_SECONDS = 60;

interface Props {
  email: string;
  password: string;
  /** Empty the password, or the password and the email. */
  forget: (what: "password" | "both") => void;
  resend: (email: string) => void;
}

export function ConfirmEmail({ email, password, forget, resend }: Props) {
  const { state } = useLocation(); // the page to open after signing in, if the visitor came from one
  const [session, setSession] = useState<Session | null>(null);
  const [stopped, setStopped] = useState(false);
  const [wait, restartWait] = useCountdown(RESEND_SECONDS);
  const forgetRef = useRef(forget);
  useEffect(() => {
    forgetRef.current = forget;
  });

  useEffect(() => {
    if (!password) return;
    // A client of its own: it stores nothing, and a late answer can never replace a session this browser already has.
    const { auth } = createMemoryClient();
    const deadline = Date.now() + GIVE_UP_MS;
    let notBefore = 0;
    let checking = false;
    let over = false;

    const stop = (what: "password" | "both") => {
      over = true;
      setStopped(true);
      forgetRef.current(what);
    };
    const check = async () => {
      if (over || checking) return;
      if (Date.now() >= deadline) return stop("both");
      if (document.visibilityState !== "visible" || Date.now() < notBefore)
        return;
      checking = true;
      notBefore = Date.now() + MIN_GAP_MS;
      const { data, error } = await auth.signInWithPassword({
        email,
        password,
      });
      checking = false;
      if (over) return;
      if (data.session) {
        over = true;
        setSession(data.session);
        forgetRef.current("both");
      } else if (
        error?.status === 429 ||
        error?.code === "over_request_rate_limit"
      ) {
        notBefore = Date.now() + RATE_LIMIT_PAUSE_MS;
      } else if (error?.code !== "email_not_confirmed") {
        stop("password");
      }
    };

    const timer = setInterval(check, CHECK_EVERY_MS);
    const end = setTimeout(() => !over && stop("both"), GIVE_UP_MS);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      over = true;
      clearInterval(timer);
      clearTimeout(end);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [email, password]);

  // "Email confirmed" is shown for a moment. Then the session goes to the real client, and the route guard opens the
  // right page for the role, exactly as after a normal sign-in.
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(async () => {
      const { error } = await supabase.auth.setSession(session);
      if (error) {
        setSession(null);
        setStopped(true);
      }
    }, SHOW_CONFIRMED_MS);
    return () => clearTimeout(timer);
  }, [session]);

  const Icon = session ? CircleCheck : MailCheck;
  return (
    <div className="flex flex-col items-center gap-4 py-4 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <div role="status" className="flex flex-col items-center gap-4">
        <h2 className="text-headline-md font-semibold">
          {session ? "Email confirmed" : "Check your email to confirm"}
        </h2>
        {session ? (
          <p className="text-body-md text-muted-foreground">Signing you in…</p>
        ) : (
          <>
            <p className="text-body-md text-muted-foreground">
              We sent a link to{" "}
              <span className="font-medium break-words text-foreground">
                {email || "your email"}
              </span>
              . Open it to finish creating your account.
            </p>
            {stopped ? (
              <p className="text-label-md text-muted-foreground">
                This page has stopped checking. After you open the link, sign in
                to continue.
              </p>
            ) : (
              <p className="flex items-start gap-2 text-label-md text-muted-foreground">
                <Loader2
                  className="mt-0.5 size-4 shrink-0 motion-safe:animate-spin"
                  aria-hidden="true"
                />
                Waiting for confirmation. You can open the link on any device.
              </p>
            )}
          </>
        )}
      </div>
      {!session && (
        <>
          {stopped && (
            <Button asChild size="lg">
              <Link to="/login" replace state={state}>
                I have confirmed, sign in
              </Link>
            </Button>
          )}
          <p className="text-label-md text-muted-foreground">
            No email? Check Spam.
          </p>
          {email && (
            <Button
              variant="outline"
              disabled={wait > 0}
              onClick={() => {
                restartWait();
                resend(email);
              }}
            >
              {wait > 0
                ? `Resend email in 0:${String(wait).padStart(2, "0")}`
                : "Resend email"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
