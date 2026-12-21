// Admin list endpoints (backend/routes_admin.py). Lists come back as { items, page, page_size, total }.
import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { Page } from "./history";

export interface AdminUser {
  id: string;
  email: string;
  full_name: string | null;
  role: "user" | "admin";
  is_blocked: boolean;
  created_at: string;
  analyses: number;
}

export interface AdminAnalysis {
  id: string;
  user_id: string | null;
  email: string | null;
  file_name: string;
  bank: string | null;
  doc_type: string | null;
  source: "upload" | "demo" | "research";
  target_variant: string | null;
  model: string;
  status: "processing" | "done" | "failed";
  error: string | null;
  created_at: string;
  unverified_fields: number;
}

export interface AuditEntry {
  id: number;
  admin_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface DemoDocument {
  id: string;
  file_name: string;
  bank: string | null;
  doc_type: string | null;
  page_count: number | null;
  is_public: boolean;
  created_at: string;
  analyses: number;
}

export const errorText = (caught: unknown) =>
  caught instanceof ApiError
    ? caught.message
    : caught instanceof DOMException && caught.name === "TimeoutError"
      ? `The server did not answer within ${LOAD_TIMEOUT_S} seconds. It may be waking up (free hosting sleeps when idle): try again.`
      : caught instanceof TypeError
        ? "The server could not be reached. Check that the backend is running, then try again."
        : "Something went wrong. Please try again.";

/** Admin pages give up after this long, so a skeleton never stays forever. */
export const LOAD_TIMEOUT_S = 15;

export interface Loaded<T> {
  data: T | null;
  /** Message to show when the last load failed (data may still hold the previous result). */
  error: string | null;
  loading: boolean;
  /** Load again (Retry button, or after a change). */
  reload: () => void;
}

/** GET an admin endpoint with a 15 s timeout; keeps the error so the page can show it with a Retry button.
 *  path null = nothing to load yet. */
export function useAdminData<T>(path: string | null): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    if (!path) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    api<T>(path, { signal: AbortSignal.timeout(LOAD_TIMEOUT_S * 1000) })
      .then((result) => live && setData(result))
      .catch((caught) => live && setError(errorText(caught)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [path, version]);
  return { data, error, loading, reload: () => setVersion((n) => n + 1) };
}

/** One page of an admin list ({ items, page, page_size, total }). */
export function usePaged<T>(
  path: string,
  params: Record<string, string>,
  pageIndex: number,
  pageSize: number,
): Loaded<Page<T>> {
  const query = new URLSearchParams({
    ...params,
    page: String(pageIndex + 1),
    page_size: String(pageSize),
  }).toString();
  return useAdminData<Page<T>>(`${path}?${query}`);
}
