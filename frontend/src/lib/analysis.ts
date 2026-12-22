// Types and calls for one analysis (backend/routes_analyze.py, routes_analyses.py, routes_chat.py).
import { api, ApiError, serverAwake } from "./api";

export interface ExtractedField {
  id: number;
  field_key: string;
  label: string;
  /** What the site shows: an admin's correction if there is one, else the AI's value. */
  value: string;
  value_raw: string;
  page: number | null;
  quote: string | null;
  verified: boolean;
  /** The quote excludes the selected card; `value` is then "Not applicable to this card". */
  not_applicable: boolean;
  corrected_by_admin: boolean;
}

export interface RedFlag {
  field: string;
  value: string;
  share_below: number;
  study_size: number;
  text: string;
}

export interface Analysis {
  id: string;
  document_id: string;
  status: "processing" | "done" | "failed";
  error: string | null;
  model: string;
  method: string;
  target_variant: string | null;
  variants: string[] | null;
  summary_text: string | null;
  red_flags: RedFlag[] | null;
  created_at: string;
  file_name: string;
  page_count: number | null;
  fields: ExtractedField[];
}

export interface Citation {
  page: number;
  quote: string;
}

export interface ChatMessage {
  id?: number;
  role: "user" | "assistant";
  content: string;
  citations: Citation[] | null;
}

export const NOT_PRESENT = "NOT_PRESENT";

export const getAnalysis = (id: string) => api<Analysis>(`/api/analyses/${id}`);
export const deleteAnalysis = (id: string) =>
  api<void>(`/api/analyses/${id}`, { method: "DELETE" });
export const rerunAnalysis = (id: string, target_variant: string) =>
  api<Analysis>(`/api/analyses/${id}/rerun`, {
    method: "POST",
    body: JSON.stringify({ target_variant }),
  });

/** Save the one-page PDF report (GET /api/analyses/{id}/report). */
export async function downloadReport(id: string, fileName: string) {
  const { supabase } = await import("./supabase");
  const { data } = await supabase.auth.getSession();
  await serverAwake();
  const response = await fetch(
    `${import.meta.env.VITE_API_URL}/api/analyses/${id}/report`,
    {
      headers: data.session
        ? { Authorization: `Bearer ${data.session.access_token}` }
        : {},
    },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      body?.detail ?? `Request failed (${response.status})`,
    );
  }
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: `FeeLens report - ${fileName.replace(/\.pdf$/i, "")}.pdf`,
  });
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * POST /api/analyze with upload progress. fetch() cannot report upload progress, so this uses XMLHttpRequest.
 * onProgress gets 0-100 while the file is sent; after that the server reads and analyses it.
 */
export async function uploadForAnalysis(
  file: File,
  targetVariant: string,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
) {
  await serverAwake();
  signal?.throwIfAborted(); // cancelled while the server was waking up
  const { supabase } = await import("./supabase");
  const { data } = await supabase.auth.getSession();
  const form = new FormData();
  form.append("file", file);
  if (targetVariant.trim()) form.append("target_variant", targetVariant.trim());
  return new Promise<Analysis>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${import.meta.env.VITE_API_URL}/api/analyze`);
    if (data.session)
      xhr.setRequestHeader(
        "Authorization",
        `Bearer ${data.session.access_token}`,
      );
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) =>
      event.lengthComputable &&
      onProgress(Math.round((event.loaded / event.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300)
        resolve(xhr.response as Analysis);
      else
        reject(
          new ApiError(
            xhr.status,
            typeof xhr.response?.detail === "string"
              ? xhr.response.detail
              : `Request failed (${xhr.status})`,
          ),
        );
    };
    xhr.onerror = () =>
      reject(
        new ApiError(
          0,
          "Could not reach the server. Check your connection and try again.",
        ),
      );
    xhr.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(form);
  });
}
