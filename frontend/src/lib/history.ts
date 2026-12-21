// GET /api/analyses: the signed-in user's own analyses, newest first (search + pages on the server).
import { api } from "./api";

export interface HistoryItem {
  id: string;
  file_name: string;
  bank: string | null;
  doc_type: string | null;
  target_variant: string | null;
  status: "processing" | "done" | "failed";
  created_at: string;
  fees_found: number;
  red_flag_count: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
}

/** pageIndex counts from 0 (TanStack); the backend counts pages from 1. */
export const listAnalyses = (
  pageIndex: number,
  pageSize: number,
  search: string,
) =>
  api<Page<HistoryItem>>(
    `/api/analyses?${new URLSearchParams({ page: String(pageIndex + 1), page_size: String(pageSize), search })}`,
  );

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
