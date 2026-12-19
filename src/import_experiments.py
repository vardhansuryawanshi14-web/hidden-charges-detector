"""Copy results/metrics/*.csv into the experiment_results table (shown on the website's Research page).

One row per CSV file: the metric columns hold the file's "ALL" row exactly as written; its per-field rows,
the number of documents and cells, and quote_faithfulness go into `config` (they have no column of their own).
Running it again replaces the rows with the same run_id. Files with an unknown name are skipped and reported.
E2 (real vs synthetic) has no files of its own: it compares the real and synthetic rows of E1.

Run:  python -m src.import_experiments
"""
import csv
import json
import re

from sqlalchemy import text

from src import config
from src.db import check_connection, engine

METRICS_DIR = config.RESULTS_DIR / "metrics"
METRICS = ("accuracy", "precision", "recall", "f1", "hallucination_rate", "avg_latency_s")
# What the saved runs really used (every LLM answer in cache/ is from this model), not today's .env values.
RUN_LLM = "gemini-3.5-flash-lite"
RUN_GEMINI_EMBEDDINGS = "gemini-embedding-001"
RUN_BGE_EMBEDDINGS = "BAAI/bge-small-en-v1.5"
METHODS = {"regex": "regex", "llm": "prompting", "rag": "rag"}
ADDITIONAL = "additional: normalized quote"   # not a planned experiment (CLAUDE.md rule 11)


def describe(run_id: str) -> dict | None:
    """What a run was, from its file name; None if the name is not one of our planned or additional runs."""
    if match := re.fullmatch(r"rag_bge_c(\d+)_(real|synthetic)", run_id):
        return {"experiment": "E3", "method": "rag", "dataset": match[2], "model": RUN_LLM,
                "embedding_model": RUN_BGE_EMBEDDINGS, "chunk_size": int(match[1])}
    if match := re.fullmatch(r"(regex|llm|rag)_(real|synthetic)(_normalized_quote)?", run_id):
        rag = match[1] == "rag"
        return {"experiment": ADDITIONAL if match[3] else "E1", "method": METHODS[match[1]], "dataset": match[2],
                "model": None if match[1] == "regex" else RUN_LLM,
                "embedding_model": RUN_GEMINI_EMBEDDINGS if rag else None,
                "chunk_size": config.DEFAULT_CHUNK_SIZE if rag else None}
    return None


def _numbers(row: dict, names: tuple) -> dict:
    return {name: float(row[name]) if row[name] else None for name in names}


def import_metrics(conn) -> dict:
    """Import every known file inside the caller's transaction; return {imported, skipped} run ids."""
    imported, skipped = [], []
    for path in sorted(METRICS_DIR.glob("*.csv")):
        run_id, info = path.stem, describe(path.stem)
        if info is None:
            skipped.append(run_id)
            continue
        with open(path, encoding="utf-8") as f:
            rows = {r["scope"]: r for r in csv.DictReader(f)}
        total = rows.pop("ALL")
        per_field = ("cells", *METRICS[:-1], "quote_faithfulness")
        details = {**_numbers(total, ("docs", "cells", "quote_faithfulness")),
                   "by_field": {scope: _numbers(r, per_field) for scope, r in rows.items()}}
        conn.execute(text("delete from public.experiment_results where run_id = :id"), {"id": run_id})
        conn.execute(text(
            "insert into public.experiment_results (run_id, experiment, method, model, embedding_model, chunk_size, "
            "dataset, accuracy, precision, recall, f1, hallucination_rate, avg_latency_s, config) values (:run_id, "
            ":experiment, :method, :model, :embedding_model, :chunk_size, :dataset, :accuracy, :precision, :recall, "
            ":f1, :hallucination_rate, :avg_latency_s, cast(:config as jsonb))"),
            {"run_id": run_id, **info, **_numbers(total, METRICS), "config": json.dumps(details)})
        imported.append(run_id)
    return {"imported": imported, "skipped": skipped}


if __name__ == "__main__":
    check_connection()
    with engine.begin() as connection:
        result = import_metrics(connection)
        count = connection.execute(text("select count(*) from public.experiment_results")).scalar_one()
    print(f"imported {len(result['imported'])}, skipped {result['skipped']}, rows in experiment_results: {count}")
