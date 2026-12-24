// GET /api/analyses: the signed-in user's own analyses, newest first (search + pages on the server).
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { errorText } from "./admin";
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

/** Finished analyses (of the newest 50) for a Combobox. `choices` is null while loading; `failed`: could not load. */
export function useFinishedAnalyses() {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    listAnalyses(0, 50, "").then(
      (page) => setItems(page.items.filter((item) => item.status === "done")),
      (caught) => {
        setItems([]);
        setFailed(true);
        toast.error("Your analyses could not load", {
          description: errorText(caught),
        });
      },
    );
  }, []);
  const choices =
    items?.map((item) => ({
      value: item.id,
      label: item.file_name,
      hint: [item.target_variant, shortDate(item.created_at)]
        .filter(Boolean)
        .join(" · "),
    })) ?? null;
  return { choices, failed };
}
