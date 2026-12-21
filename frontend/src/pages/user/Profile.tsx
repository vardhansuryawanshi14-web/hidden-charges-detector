// Profile page: who you are (photo, name, email, sign-in method, member since), password, theme,
// your data (count, download as JSON, delete all analyses) and deleting the account.
// Name and photo are saved straight to the user's own `profiles` row (RLS + column grant allow only
// full_name and avatar_url). Photos go to the Supabase Storage bucket "avatars" (migration
// 20261221000000_avatars_bucket.sql). Analyses are read and deleted through the backend API.
import {
  Camera,
  Download,
  KeyRound,
  Monitor,
  Moon,
  Sun,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { PasswordStrength } from "@/components/AuthForm";
import { GlowCard } from "@/components/GlowCard";
import { PageBody, PageHeader } from "@/components/PageParts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { UserAvatar } from "@/components/UserMenu";
import {
  authMessage,
  reloadProfile,
  signOut,
  useAuth,
  type Profile as ProfileData,
} from "@/context/AuthContext";
import { useNavigate } from "react-router";
import { api } from "@/lib/api";
import { listAnalyses, shortDate, type HistoryItem } from "@/lib/history";
import { MIN_PASSWORD, strength } from "@/lib/password";
import { supabase } from "@/lib/supabase";
import { setTheme, useThemeChoice, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

export default function Profile() {
  const auth = useAuth();
  if (auth.status !== "signed-in") {
    return (
      <PageBody>
        <PageHeader title="Profile" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </PageBody>
    );
  }
  const user = auth.session.user;
  // Google accounts have no FeeLens password; email accounts do.
  const providers: string[] = user.app_metadata.providers ?? [
    user.app_metadata.provider ?? "email",
  ];
  const google = providers.includes("google");
  const emailLogin = providers.includes("email");
  return (
    <PageBody>
      <PageHeader
        title="Profile"
        description="Your account details, password, theme and the analyses saved for you."
      />
      <AccountCard
        userId={user.id}
        profile={auth.profile}
        method={
          google && emailLogin
            ? "Google and email"
            : google
              ? "Google"
              : "Email and password"
        }
        memberSince={user.created_at}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        {emailLogin ? <PasswordCard /> : <GooglePasswordNote />}
        <AppearanceCard />
      </div>
      <DataCard />
      <DangerCard />
    </PageBody>
  );
}

/** One profile section: a glowing card with a heading and an optional short line under it. */
function Section({
  title,
  description,
  danger = false,
  children,
}: {
  title: string;
  description?: string;
  danger?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <GlowCard
      as="section"
      aria-labelledby={id}
      className={cn("flex flex-col gap-5 p-6", danger && "border-destructive/40")}
    >
      <div className="flex flex-col gap-1">
        <h2
          id={id}
          className={cn(
            "text-headline-md font-semibold",
            danger && "text-destructive",
          )}
        >
          {title}
        </h2>
        {description && (
          <p className="text-body-md text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </GlowCard>
  );
}

// ---------- Account: photo, name, email, sign-in method, member since ----------

const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_PHOTO = 2 * 1024 * 1024;

function AccountCard({
  userId,
  profile,
  method,
  memberSince,
}: {
  userId: string;
  profile: ProfileData;
  method: string;
  memberSince: string;
}) {
  const [name, setName] = useState(profile.name);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const trimmed = name.trim();
  const changed = trimmed !== profile.name && trimmed.length > 0;

  async function saveName(event: FormEvent) {
    event.preventDefault();
    if (!changed) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: trimmed })
      .eq("id", userId);
    setSaving(false);
    if (error) {
      toast.error("Could not save your name", { description: error.message });
      return;
    }
    toast.success("Name saved");
    reloadProfile();
  }

  async function uploadPhoto(file: File) {
    if (!PHOTO_TYPES.includes(file.type)) {
      toast.error("Choose a PNG, JPG or WebP image");
      return;
    }
    if (file.size > MAX_PHOTO) {
      toast.error("This photo is too large", {
        description: "The limit is 2 MB.",
      });
      return;
    }
    setUploading(true);
    try {
      // A new file name each time, so browsers never show the old cached photo.
      const path = `${userId}/avatar-${Date.now()}.${file.type.split("/")[1]}`;
      const upload = await supabase.storage
        .from("avatars")
        .upload(path, file, { contentType: file.type });
      if (upload.error) {
        toast.error("Could not upload the photo", {
          description: /bucket not found/i.test(upload.error.message)
            ? "Photo storage is not set up yet. Ask the site admin."
            : upload.error.message,
        });
        return;
      }
      const url = supabase.storage.from("avatars").getPublicUrl(path)
        .data.publicUrl;
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: url })
        .eq("id", userId);
      if (error) {
        toast.error("Could not save the photo", { description: error.message });
        return;
      }
      toast.success("Photo updated");
      reloadProfile();
    } finally {
      setUploading(false);
    }
  }

  return (
    <Section title="Account">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div className="flex flex-col items-center gap-3">
          <UserAvatar profile={profile} className="size-20 text-lg" />
          <input
            ref={fileInput}
            type="file"
            accept={PHOTO_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void uploadPhoto(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? <Spinner /> : <Camera aria-hidden="true" />}
            {uploading ? "Uploading…" : "Change photo"}
          </Button>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <form onSubmit={saveName} className="flex flex-col gap-2">
            <Label
              htmlFor="full-name"
              className="text-label-md text-muted-foreground"
            >
              Full name
            </Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="full-name"
                value={name}
                maxLength={80}
                autoComplete="name"
                onChange={(e) => setName(e.target.value)}
                className="min-w-0 flex-1 basis-56 bg-background"
              />
              <Button type="submit" disabled={!changed || saving}>
                {saving && <Spinner />}
                Save name
              </Button>
            </div>
          </form>
          <dl className="grid gap-4 sm:grid-cols-3">
            <Detail label="Email" value={profile.email} mono />
            <Detail label="Sign-in method" value={method} />
            <Detail label="Member since" value={shortDate(memberSince)} />
          </dl>
        </div>
      </div>
    </Section>
  );
}

function Detail({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-label-sm text-faint">{label}</dt>
      <dd
        className={cn("truncate text-label-md", mono && "font-mono text-mono-md")}
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}

// ---------- Password (email accounts only) ----------

function PasswordCard() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const mismatch = confirm.length > 0 && confirm !== password;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD || strength(password) < 2) {
      toast.error("Choose a stronger password", {
        description: `At least ${MIN_PASSWORD} characters, with numbers or symbols.`,
      });
      return;
    }
    if (password !== confirm) {
      toast.error("The two passwords are different");
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) {
      toast.error("Could not change your password", {
        description: authMessage(error),
      });
      return;
    }
    setPassword("");
    setConfirm("");
    toast.success("Password changed");
  }

  return (
    <Section
      title="Password"
      description="You are already signed in, so only the new password is needed."
    >
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label
            htmlFor="new-password"
            className="text-label-md text-muted-foreground"
          >
            New password
          </Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="profile-strength"
            className="bg-background"
          />
          <PasswordStrength password={password} id="profile-strength" />
        </div>
        <div className="flex flex-col gap-2">
          <Label
            htmlFor="confirm-password"
            className="text-label-md text-muted-foreground"
          >
            Confirm new password
          </Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch || undefined}
            aria-describedby={mismatch ? "confirm-error" : undefined}
            className="bg-background"
          />
          {mismatch && (
            <p id="confirm-error" className="text-label-sm text-destructive">
              The two passwords are different.
            </p>
          )}
        </div>
        <Button
          type="submit"
          className="self-start"
          disabled={saving || !password || !confirm}
        >
          {saving ? <Spinner /> : <KeyRound aria-hidden="true" />}
          Change password
        </Button>
      </form>
    </Section>
  );
}

function GooglePasswordNote() {
  return (
    <Section
      title="Password"
      description="You sign in with Google, so there is no FeeLens password to change. Manage it in your Google account."
    />
  );
}

// ---------- Appearance ----------

const THEMES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "dark", label: "Dark", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
];

function AppearanceCard() {
  const choice = useThemeChoice();
  return (
    <Section
      title="Appearance"
      description="System follows your device's dark or light setting."
    >
      <div role="group" aria-label="Theme" className="grid grid-cols-3 gap-2">
        {THEMES.map(({ value, label, icon: Icon }) => {
          const selected = choice === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                if (selected) return;
                setTheme(value);
                toast.success(`Theme set to ${label.toLowerCase()}`);
              }}
              className={cn(
                "flex min-h-20 flex-col items-center justify-center gap-2 rounded-lg border bg-background text-label-md text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                selected &&
                  "border-primary-icon bg-primary-container text-on-primary-container hover:text-on-primary-container",
              )}
            >
              <Icon aria-hidden="true" className="size-5" />
              {label}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

// ---------- Your data ----------

/** Every one of the user's analyses, page by page (the API returns at most 50 per page). */
async function allAnalyses(): Promise<HistoryItem[]> {
  const items: HistoryItem[] = [];
  for (let page = 0; ; page++) {
    const result = await listAnalyses(page, 50, "");
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0)
      return items;
  }
}

function DataCard() {
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState<"download" | "delete" | null>(null);

  const refreshCount = () =>
    listAnalyses(0, 1, "").then(
      (page) => setCount(page.total),
      () => setCount(null),
    );

  useEffect(() => {
    void refreshCount();
  }, []);

  async function download() {
    setBusy("download");
    try {
      const list = await allAnalyses();
      const full = await Promise.all(
        list.map((item) => api<unknown>(`/api/analyses/${item.id}`)),
      );
      const file = new Blob(
        [
          JSON.stringify(
            { exported_at: new Date().toISOString(), analyses: full },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = `feelens-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success("Your data was downloaded", {
        description: `${full.length} ${full.length === 1 ? "analysis" : "analyses"} in one JSON file.`,
      });
    } catch (error) {
      toast.error("Could not download your data", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(null);
    }
  }

  async function deleteAll() {
    setBusy("delete");
    try {
      // One by one: the backend also removes each PDF and saved report from Storage.
      for (const item of await allAnalyses())
        await api<void>(`/api/analyses/${item.id}`, { method: "DELETE" });
      toast.success("All your analyses were deleted");
    } catch (error) {
      toast.error("Could not delete every analysis", {
        description:
          error instanceof Error
            ? `${error.message} Some may already be deleted; try again for the rest.`
            : undefined,
      });
    } finally {
      setBusy(null);
      void refreshCount();
    }
  }

  return (
    <Section
      title="Your data"
      description="Analyses are saved to your account so you can open them again."
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-2">
          {count === null ? (
            <Skeleton className="h-8 w-12" />
          ) : (
            <span className="font-mono text-headline-lg font-semibold tabular-nums">
              {count}
            </span>
          )}
          <span className="text-body-md text-muted-foreground">
            saved {count === 1 ? "analysis" : "analyses"}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={download}
            disabled={busy !== null || !count}
          >
            {busy === "download" ? <Spinner /> : <Download aria-hidden="true" />}
            Download my data
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="text-destructive hover:text-destructive"
                disabled={busy !== null || !count}
              >
                {busy === "delete" ? <Spinner /> : <Trash2 aria-hidden="true" />}
                Delete all my analyses
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Delete all {count} {count === 1 ? "analysis" : "analyses"}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Every analysis, its chat and its uploaded PDF are removed.
                  This cannot be undone. Your account stays.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep them</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={deleteAll}>
                  Delete all
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </Section>
  );
}

// ---------- Danger zone ----------

function DangerCard() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function deleteAccount() {
    setDeleting(true);
    try {
      // The backend deletes files, data and the login (the browser may not delete a Supabase Auth user itself).
      await api<void>("/api/me", { method: "DELETE" });
      setOpen(false);
      // The login no longer exists, so signing out may report an error; the local session is cleared anyway.
      await signOut().catch(() => undefined);
      navigate("/", { replace: true });
      toast.success("Your account was deleted", {
        description: "Your files, analyses and chats were removed.",
      });
    } catch (error) {
      toast.error("Could not delete your account", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Section
      title="Danger zone"
      description="Deleting your account removes your profile, every analysis and every uploaded PDF."
      danger
    >
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setTyped("");
        }}
      >
        <AlertDialogTrigger asChild>
          <Button variant="destructive" className="self-start">
            <TriangleAlert aria-hidden="true" />
            Delete account
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. Type DELETE to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-2">
            <Label
              htmlFor="confirm-delete"
              className="text-label-md text-muted-foreground"
            >
              Type DELETE
            </Label>
            <Input
              id="confirm-delete"
              value={typed}
              autoComplete="off"
              onChange={(e) => setTyped(e.target.value)}
              className="bg-background font-mono"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my account</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={typed !== "DELETE" || deleting}
              onClick={deleteAccount}
            >
              {deleting && <Spinner />}
              Delete account
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
