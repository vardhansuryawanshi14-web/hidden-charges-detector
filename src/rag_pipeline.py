"""Method 3 - RAG: chunk -> embed -> pgvector -> per-field retrieval -> LLM -> quote guardrail.

1. Index: each page is split into overlapping word chunks (~chunk_size tokens, 1 word ~ 1.3
   tokens), embedded with Gemini (768 dims, cached) and stored in research_chunks_gemini.
2. Retrieve: for each of the 12 fields, its retrieval_query (src/fields.py) is embedded and
   the TOP_K closest chunks of THIS document are fetched (cosine distance, pgvector <=>).
3. Generate: ONE LLM call per document lists the retrieved excerpts once (with ids and pages)
   and, per field, which excerpt ids it may use; the model returns all 12 fields as JSON.
   (Same answers as 12 separate calls, but 12x fewer free-tier requests.)
4. Guardrail: a value is kept only if its quote is found word for word (whitespace ignored)
   in one of the excerpts retrieved FOR THAT FIELD; the page is taken from that excerpt.
   Otherwise the value is rejected and recorded as NOT_PRESENT.

Output: results/predictions/rag_<dataset>.csv  (rag_c<size>_<dataset>.csv for other chunk sizes)
Run:    python -m src.rag_pipeline [--dataset real|synthetic|both] [--chunk-size 600]
"""
import argparse
import csv
import json
import logging
import time

from sqlalchemy import text

from src import config, llm_client
from src.db import check_connection, engine
from src.embeddings import embed, embed_bge
from src.fields import FIELDS, FIELD_KEYS, NOT_PRESENT
from src.llm_prompting import parse
from src.verify_ground_truth import load_pages, norm

log = logging.getLogger(__name__)
TABLE = "research_chunks_gemini"
# embedder -> (table, embed chunks, embed queries). gemini = E1 (planned); bge = E3 (local, 384 dims).
EMBEDDERS = {
    "gemini": (TABLE, embed, lambda qs: embed(qs, task="RETRIEVAL_QUERY")),
    "bge": ("research_chunks_bge", embed_bge, lambda qs: embed_bge(qs, query=True)),
}

PROMPT = """You extract fees from EXCERPTS of an Indian bank document (credit card terms or loan key fact statement).
Answer ONLY for this product: {variant}
If the excerpts list several products or variants, use the values that apply to that product.

EXCERPTS:
{excerpts}

For each field, use ONLY the excerpts listed after it:
{fields}

Rules:
- "value": copy the fee exactly as written (keep Rs./₹/%, "per month", "p.a." etc.).
  For interest_rate give both the monthly and the annual rate if both are stated.
  If a fee has slabs, give the highest slab.
- "quote": copy, character for character, the sentence or table row from ONE of that field's excerpts
  that contains the value. Do not shorten, join or rephrase it.
- "page": the page of that excerpt.
- If the field's excerpts do not state the fee, use "value": "NOT_PRESENT", "page": null, "quote": null.
  Never guess and never use outside knowledge.
Return strict JSON only, no other text:
{{"fields": [{{"field": "<key>", "value": "...", "page": <int or null>, "quote": "..."}}, ...]}}
with exactly one entry for each of the 12 keys."""


def chunk_pages(pages: dict[int, str], size_tokens: int) -> list[tuple[int, str]]:
    """(page, chunk text) pairs; chunks never cross a page so every chunk has one page number."""
    size = max(1, round(size_tokens / 1.3))
    step = max(1, size - round(config.CHUNK_OVERLAP / 1.3))
    chunks = []
    for page, page_text in pages.items():
        words = page_text.split()
        for start in range(0, len(words), step):
            chunks.append((page, " ".join(words[start:start + size])))
            if start + size >= len(words):
                break
    return chunks


def index_document(dataset: str, doc_id: str, pages: dict[int, str], chunk_size: int, embedder: str = "gemini") -> int:
    """Store the document's chunks once; return how many chunks it has.
    Embedding runs with no database connection open, so long quota waits cannot break a transaction."""
    table, embed_chunks, _ = EMBEDDERS[embedder]
    key = {"ds": dataset, "doc": doc_id, "cs": chunk_size}
    with engine.connect() as conn:
        count = conn.execute(text(f"select count(*) from {table} where dataset=:ds and doc_id=:doc and chunk_size=:cs"),
                             key).scalar()
    if count:
        return count
    chunks = chunk_pages(pages, chunk_size)
    vectors = embed_chunks([c for _, c in chunks])
    with engine.begin() as conn:
        conn.execute(text(f"insert into {table} (dataset, doc_id, chunk_size, chunk_index, page, text, embedding) "
                          "values (:ds, :doc, :cs, :i, :page, :text, cast(:emb as vector))"),
                     [{**key, "i": i, "page": p, "text": c, "emb": json.dumps(v)}
                      for i, ((p, c), v) in enumerate(zip(chunks, vectors))])
    return len(chunks)


def nearest_chunks(conn, table: str, where: str, params: dict, query_vec: list[float],
                   top_k: int) -> list[tuple[int, int, str]]:
    """The top_k (chunk_index, page, text) rows matching `where` that are closest to the query vector.
    Shared by the experiments and the website chat. `table` and `where` are fixed strings from our code.
    "materialized" picks one document's rows first and then compares all of them (exact search); an
    approximate index over all documents could otherwise miss chunks of this one."""
    rows = conn.execute(text(
        f"with doc as materialized (select chunk_index, page, text, embedding from {table} where {where}) "
        "select chunk_index, page, text from doc order by embedding <=> cast(:q as vector) limit :k"),
        {**params, "q": json.dumps(query_vec), "k": top_k})
    return [tuple(r) for r in rows]


def retrieve(conn, dataset: str, doc_id: str, chunk_size: int, query_vec: list[float],
             table: str = TABLE) -> list[tuple[int, int, str]]:
    """TOP_K (chunk_index, page, text) of this document closest to the query vector."""
    return nearest_chunks(conn, table, "dataset=:ds and doc_id=:doc and chunk_size=:cs",
                          {"ds": dataset, "doc": doc_id, "cs": chunk_size}, query_vec, config.TOP_K)


def exact_match(quote: str, chunk_text: str) -> bool:
    """The planned guardrail: quote found word for word (whitespace ignored)."""
    return norm(quote) in chunk_text


def extract(conn, dataset: str, row: dict, chunk_size: int, query_vecs: dict,
            quote_match=exact_match, table: str = TABLE) -> tuple[dict, float, list]:
    """Predictions {field: (value, page, quote)}, latency in seconds, rejected [(field, value, quote)]."""
    started = time.perf_counter()
    per_field = {k: retrieve(conn, dataset, row["doc_id"], chunk_size, query_vecs[k], table) for k in FIELD_KEYS}
    retrieval_s = time.perf_counter() - started

    chunks = {c[0]: c for hits in per_field.values() for c in hits}
    excerpts = "\n\n".join(f"[C{i}, page {page}] {body}" for i, page, body in sorted(chunks.values()))
    fields = "\n".join(f"- {f.key} ({f.label}): " + ", ".join(f"C{c[0]}" for c in per_field[f.key]) for f in FIELDS)
    variant = row["target_variant"] if row["target_variant"] not in ("UNSURE", "") \
        else "the main product this document describes"
    prompt = PROMPT.format(variant=variant, excerpts=excerpts, fields=fields)

    answer = {}
    for attempt in range(1, config.LLM_MAX_JSON_RETRIES + 1):
        reply = llm_client.generate(prompt if attempt == 1 else f"{prompt}\n(retry {attempt}: return valid JSON only)")
        try:
            answer = parse(reply)
            break
        except (ValueError, KeyError, TypeError, json.JSONDecodeError) as error:
            log.warning("%s invalid JSON (attempt %d): %s", row["doc_id"], attempt, error)

    preds, rejected = {}, []
    for key, (value, _, quote) in answer.items():
        if value == NOT_PRESENT:
            continue
        source = next((c for c in per_field[key] if quote and quote_match(quote, c[2])), None)
        if source is None:  # guardrail: quote not in this field's retrieved text
            rejected.append((key, value, quote))
            continue
        preds[key] = (value, str(source[1]), quote)
    return preds, round(retrieval_s + llm_client.last_latency, 2), rejected


def run(dataset: str, chunk_size: int, embedder: str = "gemini") -> None:
    gt = config.GROUND_TRUTH_DIR / f"{dataset}_ground_truth.csv"
    if embedder == "gemini":
        run_id = f"rag_{dataset}" if chunk_size == config.DEFAULT_CHUNK_SIZE else f"rag_c{chunk_size}_{dataset}"
    else:
        run_id = f"rag_{embedder}_c{chunk_size}_{dataset}"
    table, _, embed_queries = EMBEDDERS[embedder]
    out = config.RESULTS_DIR / "predictions" / f"{run_id}.csv"
    rows = [r for r in csv.DictReader(open(gt, encoding="utf-8")) if r["target_variant"] != "PENDING"]
    query_vecs = dict(zip(FIELD_KEYS, embed_queries([f.retrieval_query for f in FIELDS])))

    total_rejected = 0
    with open(out, "w", newline="", encoding="utf-8") as g:
        writer = csv.writer(g)
        writer.writerow(["doc_id", "field", "value", "page", "quote", "latency_s"])
        for row in rows:
            pages = load_pages(row["file_name"], row["source"])
            n_chunks = index_document(dataset, row["doc_id"], pages, chunk_size, embedder)
            with engine.connect() as conn:
                preds, latency, rejected = extract(conn, dataset, row, chunk_size, query_vecs, table=table)
            total_rejected += len(rejected)
            log.info("%s: %d chunks, %d values kept, %d rejected by guardrail, %.1fs",
                     row["doc_id"], n_chunks, len(preds), len(rejected), latency)
            for key in FIELD_KEYS:
                writer.writerow([row["doc_id"], key, *preds.get(key, (NOT_PRESENT, "", "")), latency])
    log.info("wrote %s (%d values rejected by the quote guardrail)", out, total_rejected)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", default="both", choices=["real", "synthetic", "both"])
    parser.add_argument("--chunk-size", type=int, default=config.DEFAULT_CHUNK_SIZE)
    parser.add_argument("--embedder", default="gemini", choices=list(EMBEDDERS))
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    check_connection()
    for dataset in (["real", "synthetic"] if args.dataset == "both" else [args.dataset]):
        run(dataset, args.chunk_size, args.embedder)


if __name__ == "__main__":
    main()
