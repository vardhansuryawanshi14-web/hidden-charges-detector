import { useEffect, useState } from "react";
import { publicApi } from "@/lib/api";

export type Method = "regex" | "prompting" | "rag";
export type Dataset = "real" | "synthetic";

/** One row of GET /api/experiments (table experiment_results, filled from results/metrics/*.csv). */
export interface ExperimentRow {
  run_id: string;
  experiment: string;
  method: Method;
  dataset: Dataset;
  model: string | null;
  embedding_model: string | null;
  chunk_size: number | null;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  hallucination_rate: number;
  avg_latency_s: number | null;
  config: {
    docs: number | null;
    cells: number | null;
    quote_faithfulness: number | null;
  };
}

export const METHOD_NAMES: Record<Method, string> = {
  regex: "Regex",
  prompting: "Prompting",
  rag: "RAG",
};

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; rows: ExperimentRow[] };

// One request per visit: Landing and Research share it.
let request: Promise<ExperimentRow[]> | null = null;

/** Research results from the backend. Never hard-coded: the page shows a skeleton, then the real numbers. */
export function useExperiments(): State {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    let active = true;
    request ??= publicApi<ExperimentRow[]>("/api/experiments");
    request.then(
      (rows) => active && setState({ status: "ready", rows }),
      () => {
        request = null; // try again on the next visit
        if (active) setState({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, []);
  return state;
}

/** The E1 rows (main comparison) for one dataset, by method; null if any method is missing. */
export function e1(
  rows: ExperimentRow[],
  dataset: Dataset,
): Record<Method, ExperimentRow> | null {
  const pick = (method: Method) =>
    rows.find(
      (r) =>
        r.experiment === "E1" && r.dataset === dataset && r.method === method,
    );
  const regex = pick("regex");
  const prompting = pick("prompting");
  const rag = pick("rag");
  return regex && prompting && rag ? { regex, prompting, rag } : null;
}

/** 0.874 -> "87.4%" */
export const pct = (value: number | null | undefined) =>
  value == null ? "n/a" : `${(value * 100).toFixed(1)}%`;
