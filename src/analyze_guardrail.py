"""Which values did the RAG quote guardrail reject, and were they right? (cache only, no API calls)

Replays a finished RAG run: retrieval comes from the database (chunks and query embeddings are
already stored/cached) and the LLM reply from cache/. Any real API call is blocked, so this
costs nothing and returns exactly the answers of the original run.

Each rejected value is compared with the ground truth (src.normalize.is_correct):
  correct            - the value was right, the guardrail threw away a good answer
  wrong_value        - the fee exists but the value was wrong
  blocked_hallucination - the ground truth is NOT_PRESENT, so the guardrail stopped a hallucination
  not_scored         - ground truth cell is UNSURE
quote_in_document = yes if the quote is found word for word anywhere in the full document
(i.e. the model quoted text outside the chunks retrieved for that field), no if it was altered.

Output: results/analysis/rag_guardrail_rejections.csv          (one row per rejected value)
        results/analysis/rag_guardrail_rejections_by_field.csv (counts per field + ALL)
Run:    python -m src.analyze_guardrail [--dataset real] [--chunk-size 600]
"""
import argparse
import csv
from collections import Counter

from src import config, llm_client
from src.db import check_connection, engine
from src.embeddings import embed
from src.fields import FIELDS, FIELD_KEYS, NOT_PRESENT
from src.normalize import is_correct
from src.rag_pipeline import extract
from src.verify_ground_truth import UNSURE, load_pages, norm

VERDICTS = ("correct", "wrong_value", "blocked_hallucination", "not_scored")


def _no_api(*_args, **_kwargs):
    raise RuntimeError("cache miss: this analysis must not call the API")


def verdict(value: str, truth: str) -> str:
    if truth == UNSURE:
        return "not_scored"
    if truth == NOT_PRESENT:
        return "blocked_hallucination"
    return "correct" if is_correct(value, truth) else "wrong_value"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", default="real", choices=["real", "synthetic"])
    parser.add_argument("--chunk-size", type=int, default=config.DEFAULT_CHUNK_SIZE)
    args = parser.parse_args()
    llm_client.with_retry = _no_api  # block LLM calls (generate looks it up at call time)
    import src.embeddings
    src.embeddings.with_retry = _no_api  # block embedding calls
    check_connection()

    gt = config.GROUND_TRUTH_DIR / f"{args.dataset}_ground_truth.csv"
    rows = [r for r in csv.DictReader(open(gt, encoding="utf-8")) if r["target_variant"] != "PENDING"]
    query_vecs = dict(zip(FIELD_KEYS, embed([f.retrieval_query for f in FIELDS], task="RETRIEVAL_QUERY")))
    found = []
    with engine.connect() as conn:
        for row in rows:
            _, _, rejected = extract(conn, args.dataset, row, args.chunk_size, query_vecs)
            full_text = " ".join(load_pages(row["file_name"], row["source"]).values())
            for key, value, quote in rejected:
                found.append({"doc_id": row["doc_id"], "field": key, "rejected_value": value,
                              "quote_given": quote, "ground_truth": row[key], "verdict": verdict(value, row[key]),
                              "quote_in_document": "yes" if quote and norm(quote) in full_text else "no"})

    out_dir = config.RESULTS_DIR / "analysis"
    out_dir.mkdir(parents=True, exist_ok=True)
    with open(out_dir / "rag_guardrail_rejections.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(found[0]) if found else ["doc_id"])
        writer.writeheader()
        writer.writerows(found)

    summary = []
    for scope in [*FIELD_KEYS, "ALL"]:
        counts = Counter(r["verdict"] for r in found if scope == "ALL" or r["field"] == scope)
        if counts or scope == "ALL":
            summary.append({"field": scope, "rejected": sum(counts.values()), **{v: counts[v] for v in VERDICTS}})
    with open(out_dir / "rag_guardrail_rejections_by_field.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["field", "rejected", *VERDICTS])
        writer.writeheader()
        writer.writerows(summary)

    print(f"{'field':22}{'rejected':>9}{'correct':>9}{'wrong':>7}{'halluc':>8}{'unsure':>8}")
    for s in summary:
        print(f"{s['field']:22}{s['rejected']:>9}{s['correct']:>9}{s['wrong_value']:>7}"
              f"{s['blocked_hallucination']:>8}{s['not_scored']:>8}")


if __name__ == "__main__":
    main()
