// Sign-in / sign-up form in the Stitch "feelens_ai_sign_in" style, connected to Supabase Auth.
import { Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { toast } from "@/lib/toast";
import { CtaButton } from "@/components/CtaButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authMessage } from "@/context/AuthContext";
import { keepReturnPage, rememberedPage } from "@/lib/landing";
import { MIN_PASSWORD, STRENGTH_LABELS, strength } from "@/lib/password";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const callbackUrl = () => `${window.location.origin}/auth/callback`;

function resendConfirmation(email: string) {
  supabase.auth
    .resend({
      type: "signup",
      email,
      options: { emailRedirectTo: callbackUrl() },
    })
    .then(({ error }) =>
      error
        ? toast.error("Could not send the email", {
            description: authMessage(error),
          })
        : toast.success("Confirmation email sent"),
    );
}

/** Google button, divider, then email and password. Checks the input before anything is sent. */
export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const signUp = mode === "sign-up";
  const { state } = useLocation();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const [password, setPassword] = useState("");
  /** Set after sign-up when Supabase wants the email confirmed first. */
  const [confirmEmail, setConfirmEmail] = useState("");

  const google = async () => {
    setBusy("google");
    keepReturnPage(rememberedPage(state));
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callbackUrl() },
    });
    // On success the browser is already leaving for Google.
    if (error) {
      setBusy(null);
      toast.error("Google sign-in did not start", {
        description: authMessage(error),
      });
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const field = (name: string) =>
      form.elements.namedItem(name) as HTMLInputElement | null;
    const found: Record<string, string> = {};
    const name = field("name")?.value.trim() ?? "";
    const email = field("email")?.value.trim() ?? "";
    if (signUp && !name) found.name = "Enter your name.";
    if (!field("email")?.checkValidity())
      found.email = "Enter an email address like name@example.com.";
    if (!password) found.password = "Enter your password.";
    else if (signUp && password.length < MIN_PASSWORD)
      found.password = `Use at least ${MIN_PASSWORD} characters.`;
    setErrors(found);
    const firstWrong = Object.keys(found)[0];
    if (firstWrong) return field(firstWrong)?.focus();

    setBusy("email");
    if (signUp) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name }, emailRedirectTo: callbackUrl() },
      });
      setBusy(null);
      if (error) return fail(error);
      if (data.session)
        toast.success("Account created. Welcome to FeeLens AI.");
      else setConfirmEmail(email); // the route guard moves a signed-in user on by itself
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setBusy(null);
    if (!error) return toast.success("Signed in");
    fail(error);
    if (error.code === "email_not_confirmed") {
      toast.error("Email not confirmed", {
        action: {
          label: "Resend email",
          onClick: () => resendConfirmation(email),
        },
      });
    }
  };

  const fail = (error: Parameters<typeof authMessage>[0]) => {
    const message = authMessage(error);
    setErrors({ form: message });
    if (error.code !== "email_not_confirmed") toast.error(message);
  };

  if (confirmEmail) {
    return (
      <div
        role="status"
        className="flex flex-col items-center gap-4 py-4 text-center"
      >
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
          <MailCheck className="size-6" aria-hidden="true" />
        </span>
        <h2 className="text-headline-md font-semibold">
          Check your email to confirm
        </h2>
        <p className="text-body-md text-muted-foreground">
          We sent a link to{" "}
          <span className="font-medium text-foreground">{confirmEmail}</span>.
          Open it to finish creating your account, then you are signed in.
        </p>
        <Button
          variant="outline"
          onClick={() => resendConfirmation(confirmEmail)}
        >
          Resend email
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full bg-surface-high"
        disabled={!!busy}
        onClick={google}
      >
        {busy === "google" ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <img src="/google-g.svg" alt="" width={18} height={18} />
        )}
        Continue with Google
      </Button>

      <div className="flex items-center gap-3 text-label-sm text-faint">
        <span className="h-px flex-1 bg-border" />
        or continue with email
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {signUp && (
          <Field
            name="name"
            label="Full name"
            autoComplete="name"
            placeholder="Your name"
            error={errors.name}
          />
        )}
        <Field
          name="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="name@example.com"
          error={errors.email}
        />
        <PasswordField
          signUp={signUp}
          error={errors.password}
          value={password}
          onChange={setPassword}
        />
        {errors.form && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-error-container px-3 py-2 text-label-md text-on-error-container"
          >
            {errors.form}
          </p>
        )}
        <CtaButton type="submit" className="mt-1 h-11 w-full" disabled={!!busy}>
          {busy === "email" && (
            <Loader2 className="animate-spin" aria-hidden="true" />
          )}
          {signUp ? "Create account" : "Sign in"}
        </CtaButton>
      </form>
    </div>
  );
}

interface FieldProps extends React.ComponentProps<"input"> {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  /** Shown inside the right end of the input. */
  inside?: React.ReactNode;
}

function Field({ name, label, error, hint, inside, ...input }: FieldProps) {
  const note = error ?? hint;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name} className="text-label-md text-muted-foreground">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={name}
          name={name}
          required
          aria-invalid={!!error}
          aria-describedby={note ? `${name}-note` : undefined}
          className={cn("bg-background", inside && "pr-12")}
          {...input}
        />
        {inside}
      </div>
      {note && (
        <p
          id={`${name}-note`}
          role={error ? "alert" : undefined}
          className={cn(
            "text-label-sm",
            error ? "text-destructive" : "text-faint",
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}

interface PasswordFieldProps {
  signUp: boolean;
  error?: string;
  value: string;
  onChange: (value: string) => void;
}

function PasswordField({ signUp, error, value, onChange }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const { state } = useLocation(); // keeps the remembered page through a password reset
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="flex flex-col gap-1">
      <Field
        name="password"
        label="Password"
        type={visible ? "text" : "password"}
        autoComplete={signUp ? "new-password" : "current-password"}
        placeholder={signUp ? "Choose a password" : "Enter your password"}
        error={error}
        hint={signUp ? `At least ${MIN_PASSWORD} characters.` : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inside={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute inset-y-0 right-0 my-auto size-11 text-faint hover:text-foreground"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible(!visible)}
          >
            <Icon aria-hidden="true" />
          </Button>
        }
      />
      {signUp && <PasswordStrength password={value} />}
      {!signUp && (
        <Link
          to="/forgot-password"
          state={{ from: rememberedPage(state) }}
          className="inline-flex min-h-8 items-center self-end rounded-sm text-label-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          Forgot password?
        </Link>
      )}
    </div>
  );
}

/** Four bars plus a word (Too short ... Strong). The word is read out with the password field. */
export function PasswordStrength({
  password,
  id = "password-strength",
}: {
  password: string;
  id?: string;
}) {
  const score = strength(password);
  return (
    <div className="mt-1 flex items-center gap-3">
      <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <span
            key={n}
            className={cn(
              "h-1 rounded-full",
              n <= score
                ? score >= 3
                  ? "bg-primary"
                  : "bg-warning"
                : "bg-surface-highest",
            )}
          />
        ))}
      </div>
      <span
        id={id}
        aria-live="polite"
        className="w-16 text-right text-label-sm text-muted-foreground"
      >
        {password ? STRENGTH_LABELS[score] : ""}
      </span>
    </div>
  );
}
