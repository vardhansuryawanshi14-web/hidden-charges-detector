"""ADDITIONAL ANALYSIS (not one of the planned experiments E1-E5): normalized quote matching.

Original results stay unchanged. Everything here is replayed from cache - API calls are blocked.

Part A - why were some rejected RAG values rejected although their quote IS in the document?
  For every rejected value (chunk 600, real) whose quote is found word for word in the full
  document, report where the quote really is: in an excerpt retrieved for ANOTHER field
  (the model saw it, but the guardrail only accepts the field's own excerpts), in a chunk
  that was not retrieved at all, or across a chunk boundary.
  -> results/analysis/rag_rejected_quote_in_document.csv

Part B - normalized matcher (src.normalize.quote_matches: lowercase, collapse whitespace and
  line breaks, unify quote marks, Rs./INR/₹/` = one currency symbol; nothing fuzzier).
  - RAG: the same cached LLM answers go through the guardrail again with this matcher.
    -> results/predictions/<rag run>_normalized_quote.csv
  - All methods: evaluation with quote_faithfulness computed by the same matcher.
    -> results/metrics/<run>_normalized_quote.csv
Run: python -m src.additional_normalized_quote
"""
import csv

from sqlalchemy import text

from src import config, llm_client
from src.db import check_connection, engine
from src.embeddings import embed
from src.evaluate import evaluate, write_metrics
from src.fields import FIELDS, FIELD_KEYS, NOT_PRESENT
from src.normalize import quote_matches
from src.rag_pipeline import TABLE, extract, retrieve
from src.verify_ground_truth import load_pages, norm

SUFFIX = "_normalized_quote"


def _no_api(*_args, **_kwargs):
    raise RuntimeError("cache miss: this analysis must not call the API")


def rag_run_id(dataset: str, chunk_size: int) -> str:
    return f"rag_{dataset}" if chunk_size == config.DEFAULT_CHUNK_SIZE else f"rag_c{chunk_size}_{dataset}"


def ground_truth(dataset: str) -> list[dict]:
    gt = config.GROUND_TRUTH_DIR / f"{dataset}_ground_truth.csv"
    return [r for r in csv.DictReader(open(gt, encoding="utf-8")) if r["target_variant"] != "PENDING"]


def part_a(conn, query_vecs: dict) -> None:
    out = []
    for row in ground_truth("real"):
        _, _, rejected = extract(conn, "real", row, config.DEFAULT_CHUNK_SIZE, query_vecs)
        full = " ".join(load_pages(row["file_name"], row["source"]).values())
        for key, value, quote in rejected:
            q = norm(quote)
            if not quote or q not in full:
                continue
            per_field = {k: retrieve(conn, "real", row["doc_id"], config.DEFAULT_CHUNK_SIZE, query_vecs[k])
                         for k in FIELD_KEYS}
            own = [f"C{c[0]}" for c in per_field[key]]
            other = sorted({(k, c[0]) for k, hits in per_field.items() if k != key for c in hits if q in c[2]})
            all_chunks = conn.execute(text(f"select chunk_index, page, text from {TABLE} where dataset='real' "
                                           "and doc_id=:d and chunk_size=:cs order by chunk_index"),
                                      {"d": row["doc_id"], "cs": config.DEFAULT_CHUNK_SIZE}).all()
            holding = [f"C{c[0]} (page {c[1]})" for c in all_chunks if q in c[2]]
            if other:
                reason = "quote is in an excerpt retrieved for another field (" + \
                         ", ".join(f"{k}: C{i}" for k, i in other) + "); guardrail accepts only the field's own excerpts"
            elif holding:
                reason = f"quote is in {', '.join(holding)}, which was not retrieved for any field"
            else:
                reason = "quote crosses a chunk/page boundary, so no single chunk contains it"
            out.append({"doc_id": row["doc_id"], "field": key, "rejected_value": value, "quote_given": quote,
                        "field_excerpts": " ".join(own), "chunks_containing_quote": " ".join(holding) or "none",
                        "reason": reason})
    path = config.RESULTS_DIR / "analysis" / "rag_rejected_quote_in_document.csv"
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(out[0]) if out else ["doc_id"])
        writer.writeheader()
        writer.writerows(out)
    print(f"Part A: {len(out)} rejected values had their quote in the document -> {path}")
    for r in out[:3]:
        print(f"  {r['doc_id']} {r['field']}: {r['rejected_value'][:40]!r} | {r['reason']}")


def part_b(conn, query_vecs: dict) -> None:
    for dataset in ("real", "synthetic"):
        rows = ground_truth(dataset)
        for chunk_size in config.CHUNK_SIZES:
            run_id = rag_run_id(dataset, chunk_size)
            if not (config.RESULTS_DIR / "predictions" / f"{run_id}.csv").exists():
                print(f"skip {run_id}: no original run")
                continue
            out = config.RESULTS_DIR / "predictions" / f"{run_id}{SUFFIX}.csv"
            with open(out, "w", newline="", encoding="utf-8") as g:
                writer = csv.writer(g)
                writer.writerow(["doc_id", "field", "value", "page", "quote", "latency_s"])
                for row in rows:
                    preds, latency, _ = extract(conn, dataset, row, chunk_size, query_vecs, quote_match=quote_matches)
                    for key in FIELD_KEYS:
                        writer.writerow([row["doc_id"], key, *preds.get(key, (NOT_PRESENT, "", "")), latency])
            write_metrics(evaluate(f"{run_id}{SUFFIX}", dataset, normalized_quotes=True), f"{run_id}{SUFFIX}")
        for method in ("regex", "llm"):
            write_metrics(evaluate(f"{method}_{dataset}", dataset, normalized_quotes=True), f"{method}_{dataset}{SUFFIX}")
    print("Part B: metrics written to results/metrics/*_normalized_quote.csv")


def main() -> None:
    llm_client.with_retry = _no_api  # block LLM calls
    import src.embeddings
    src.embeddings.with_retry = _no_api  # block embedding calls
    check_connection()
    query_vecs = dict(zip(FIELD_KEYS, embed([f.retrieval_query for f in FIELDS], task="RETRIEVAL_QUERY")))
    with engine.connect() as conn:
        part_a(conn, query_vecs)
        part_b(conn, query_vecs)


if __name__ == "__main__":
    main()
