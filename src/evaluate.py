"""Score one prediction run against the ground truth (CLAUDE.md section 9).

Skipped: PENDING rows and UNSURE cells (no trusted answer to compare with).
  accuracy           = correct cells (including correct NOT_PRESENT) / scored cells
  precision          = correct extracted values / all extracted values
  recall             = correct extracted values / values actually present
  f1                 = harmonic mean of precision and recall
  hallucination_rate = extracted values that are (a) for a NOT_PRESENT field or (b) contain a
                       number found nowhere in the document, / all extracted values
  quote_faithfulness = extracted values whose quote appears word for word (whitespace ignored)
                       on the page it cites, / all extracted values
  avg_latency_s      = mean seconds per document
"Correct" uses src.normalize.is_correct (numbers compared after stripping Rs./₹/commas).

Output: results/metrics/<run_id>.csv (one row per field + an ALL row)
Run:    python -m src.evaluate --run-id regex_real   (dataset = last part of the run id)
"""
import argparse
import csv

from src import config
from src.fields import FIELD_KEYS, NOT_PRESENT
from src.normalize import TOLERANCE, is_correct, numbers, quote_matches
from src.verify_ground_truth import UNSURE, load_pages, norm


def score(cells: list[dict]) -> dict:
    """Metrics for a list of cells {pred, truth, correct, unsupported}."""
    extracted = [c for c in cells if c["pred"] != NOT_PRESENT]
    hits = sum(c["correct"] for c in extracted)
    present = sum(c["truth"] != NOT_PRESENT for c in cells)
    p = hits / len(extracted) if extracted else 0.0
    r = hits / present if present else 0.0
    halluc = sum(c["truth"] == NOT_PRESENT or c["unsupported"] for c in extracted)
    faithful = sum(c["quote_ok"] for c in extracted)
    return {"cells": len(cells), "accuracy": sum(c["correct"] for c in cells) / len(cells) if cells else 0.0,
            "precision": p, "recall": r, "f1": 2 * p * r / (p + r) if p + r else 0.0,
            "hallucination_rate": halluc / len(extracted) if extracted else 0.0,
            "quote_faithfulness": faithful / len(extracted) if extracted else 0.0}


def evaluate(run_id: str, dataset: str, normalized_quotes: bool = False) -> list[dict]:
    """normalized_quotes=True: quote_faithfulness uses normalize.quote_matches (additional analysis)."""
    truth = {r["doc_id"]: r for r in csv.DictReader(
        open(config.GROUND_TRUTH_DIR / f"{dataset}_ground_truth.csv", encoding="utf-8"))
        if r["target_variant"] != "PENDING"}
    preds = list(csv.DictReader(open(config.RESULTS_DIR / "predictions" / f"{run_id}.csv", encoding="utf-8")))
    doc_pages, doc_numbers, latency, cells = {}, {}, {}, []
    for p in preds:
        row = truth.get(p["doc_id"])
        if row is None or row[p["field"]] == UNSURE:
            continue
        if p["doc_id"] not in doc_numbers:
            doc_pages[p["doc_id"]] = load_pages(row["file_name"], row["source"])
            doc_numbers[p["doc_id"]] = numbers(" ".join(doc_pages[p["doc_id"]].values()))
        latency[p["doc_id"]] = float(p["latency_s"] or 0)
        unsupported = p["value"] != NOT_PRESENT and not all(
            any(abs(n - d) <= TOLERANCE for d in doc_numbers[p["doc_id"]]) for n in numbers(p["value"]))
        page_text = doc_pages[p["doc_id"]].get(int(p["page"]), "") if p["page"].isdigit() else ""
        quote_ok = quote_matches(p["quote"], page_text) if normalized_quotes \
            else bool(p["quote"]) and norm(p["quote"]) in page_text
        cells.append({"field": p["field"], "pred": p["value"], "truth": row[p["field"]],
                      "correct": is_correct(p["value"], row[p["field"]]), "unsupported": unsupported,
                      "quote_ok": quote_ok})

    avg_latency = sum(latency.values()) / len(latency) if latency else 0.0
    rows = [{"scope": k, **score([c for c in cells if c["field"] == k])} for k in FIELD_KEYS]
    rows.append({"scope": "ALL", **score(cells), "docs": len(latency), "avg_latency_s": avg_latency})
    return [{"run_id": run_id, "dataset": dataset, **r} for r in rows]


def write_metrics(rows: list[dict], name: str):
    """Save metric rows to results/metrics/<name>.csv and return the path."""
    cols = ["run_id", "dataset", "scope", "docs", "cells", "accuracy", "precision", "recall", "f1",
            "hallucination_rate", "quote_faithfulness", "avg_latency_s"]
    out = config.RESULTS_DIR / "metrics" / f"{name}.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=cols)
        writer.writeheader()
        writer.writerows({k: round(v, 4) if isinstance(v, float) else v for k, v in {**r, "run_id": name}.items()}
                         for r in rows)
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--dataset", help="real or synthetic (default: from the run id)")
    args = parser.parse_args()
    dataset = args.dataset or args.run_id.rsplit("_", 1)[-1]
    rows = evaluate(args.run_id, dataset)
    out = write_metrics(rows, args.run_id)
    print(f"{args.run_id} ({dataset})  ->  {out}")
    print(f"{'scope':22}{'cells':>6}{'acc':>7}{'prec':>7}{'rec':>7}{'f1':>7}{'halluc':>8}{'quote':>7}")
    for r in rows:
        print(f"{r['scope']:22}{r['cells']:>6}{r['accuracy']:>7.3f}{r['precision']:>7.3f}"
              f"{r['recall']:>7.3f}{r['f1']:>7.3f}{r['hallucination_rate']:>8.3f}{r['quote_faithfulness']:>7.3f}")


if __name__ == "__main__":
    main()
