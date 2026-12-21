// Admin list endpoints (backend/routes_admin.py). Lists come back as { items, page, page_size, total }.
import { useEffect, useState } from "react";
import { toast } from "sonner";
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
    : "Something went wrong. Please try again.";

/** Loads one page of an admin list; `reload()` fetches it again after a change. */
export function usePaged<T>(
  path: string,
  params: Record<string, string>,
  pageIndex: number,
  pageSize: number,
) {
  const [data, setData] = useState<Page<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const query = new URLSearchParams({
    ...params,
    page: String(pageIndex + 1),
    page_size: String(pageSize),
  }).toString();
  useEffect(() => {
    let live = true;
    setLoading(true);
    api<Page<T>>(`${path}?${query}`)
      .then((page) => live && setData(page))
      .catch(
        (caught) =>
          live &&
          toast.error("The list could not load", {
            description: errorText(caught),
          }),
      )
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [path, query, version]);
  return { data, loading, reload: () => setVersion((n) => n + 1) };
}
