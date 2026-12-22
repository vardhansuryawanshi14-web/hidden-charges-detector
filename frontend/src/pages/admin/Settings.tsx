// Admin: System Settings (GET / PATCH /api/admin/settings): active LLM, upload limits, maintenance mode.
// Changes apply from the next request and are written to the audit log by the backend.
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { LoadError, PageBody, PageHeader, Panel } from "@/components/PageParts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { errorText, useAdminData } from "@/lib/admin";
import { api } from "@/lib/api";

interface AppSettings {
  active_llm: "gemini" | "groq";
  max_upload_mb: number;
  max_pages: number;
  maintenance_mode: boolean;
}

export default function Settings() {
  const { data, error, loading, reload } =
    useAdminData<AppSettings>("/api/admin/settings");
  const [form, setForm] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setForm(data), [data]);

  const changes =
    form && data
      ? (Object.keys(form) as (keyof AppSettings)[]).filter((k) => form[k] !== data[k])
      : [];

  async function save() {
    if (!form || changes.length === 0) return;
    setSaving(true);
    try {
      const body = Object.fromEntries(changes.map((k) => [k, form[k]]));
      await api<AppSettings>("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      toast.success("Settings saved", { description: "They apply from the next request." });
      reload();
    } catch (caught) {
      toast.error("Settings were not saved", { description: errorText(caught) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageBody>
      <PageHeader
        title="System Settings"
        description="The active model, upload limits and maintenance mode. Every change is written to the audit log."
      />
      {error && !data ? (
        <LoadError title="Settings could not load" message={error} onRetry={reload} retrying={loading} />
      ) : !form ? (
        <Panel glow={false} className="flex flex-col gap-4 p-6">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </Panel>
      ) : (
        <Panel glow={false} className="flex flex-col gap-6 p-6">
          <div className="flex flex-col gap-2">
            <Label htmlFor="llm">Active model</Label>
            <Select
              value={form.active_llm}
              onValueChange={(v) => setForm({ ...form, active_llm: v as AppSettings["active_llm"] })}
            >
              <SelectTrigger id="llm" className="h-10 w-56 bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gemini">Google Gemini</SelectItem>
                <SelectItem value="groq">Groq</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-label-sm text-faint">Used for new analyses and chat answers.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <NumberField
              id="mb"
              label="Largest upload (MB)"
              hint="1 to 10 (storage refuses bigger files)"
              min={1}
              max={10}
              value={form.max_upload_mb}
              onChange={(n) => setForm({ ...form, max_upload_mb: n })}
            />
            <NumberField
              id="pages"
              label="Most pages per PDF"
              hint="1 to 100"
              min={1}
              max={100}
              value={form.max_pages}
              onChange={(n) => setForm({ ...form, max_pages: n })}
            />
          </div>
          <div className="flex items-start justify-between gap-4 rounded-lg border bg-background p-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="maintenance">Maintenance mode</Label>
              <p className="text-label-sm text-faint">
                Users cannot upload or chat while it is on; admins still can.
              </p>
            </div>
            <Switch
              id="maintenance"
              checked={form.maintenance_mode}
              onCheckedChange={(on) => setForm({ ...form, maintenance_mode: on })}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={save} disabled={saving || changes.length === 0}>
              {saving && <Spinner />} Save changes
            </Button>
            <Button
              variant="outline"
              onClick={() => setForm(data)}
              disabled={saving || changes.length === 0}
            >
              Undo
            </Button>
          </div>
        </Panel>
      )}
    </PageBody>
  );
}

function NumberField({
  id,
  label,
  hint,
  min,
  max,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  min: number;
  max: number;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Math.round(Number(e.target.value));
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        className="h-10 w-32 bg-background font-mono"
      />
      <p className="text-label-sm text-faint">{hint}</p>
    </div>
  );
}
