"""Method 2 - plain LLM prompting: the whole document in ONE prompt, all 12 fields back as JSON.

The same fixed prompt is used for every document and model. Pages are marked "=== Page N ===",
the target card/loan variant from the ground truth is named, and the model must answer
{"fields": [{"field", "value", "page", "quote"}, ...]} with NOT_PRESENT for missing fees.
Invalid JSON is retried up to LLM_MAX_JSON_RETRIES times; documents longer than
MAX_DOC_CHARS are truncated and the truncation is logged.

Output: results/predictions/llm_<dataset>.csv (same columns as regex_*.csv)
Run:    python -m src.llm_prompting [--dataset real|synthetic|both] [--provider gemini|groq]
"""
import argparse
import csv
import json
import logging
import re

from src import config, llm_client
from src.fields import FIELDS, FIELD_KEYS, NOT_PRESENT
from src.verify_ground_truth import load_pages

log = logging.getLogger(__name__)
MAX_DOC_CHARS = 400_000  # ~100k tokens; the largest real document is ~128k characters

PROMPT = """You extract fees from an Indian bank document (credit card terms or loan key fact statement).
Answer ONLY for this product: {variant}
If the document lists several products or variants, use the values that apply to that product.

Fields to extract:
{fields}

Rules:
- "value": copy the fee exactly as written in the document (keep Rs./₹/%, "per month", "p.a." etc.).
  For interest_rate give both the monthly and the annual rate if both are stated.
  If a fee has slabs, give the highest slab.
- "page": the page number where the value appears (from the "=== Page N ===" markers).
- "quote": the exact sentence or table row from the document that contains the value.
- If the document does not state a fee, use "value": "NOT_PRESENT", "page": null, "quote": null.
  Never guess and never use outside knowledge.
Return strict JSON only, no other text:
{{"fields": [{{"field": "<key>", "value": "...", "page": <int or null>, "quote": "..."}}, ...]}}
with exactly one entry for each of the 12 keys.

DOCUMENT:
{document}"""


VARIANTS_PROMPT = """List the credit card or loan product names (variants) that this Indian bank document gives
fees for, in the order they first appear. Copy each name exactly as written. If the document describes
only one product, list just that one. Return strict JSON only, no other text:
{{"products": ["...", ...]}}

DOCUMENT:
{document}"""


def document_text(pages: dict[int, str]) -> str:
    """All pages with "=== Page N ===" markers, truncated to MAX_DOC_CHARS (logged)."""
    document = "\n\n".join(f"=== Page {n} ===\n{text}" for n, text in pages.items())
    if len(document) > MAX_DOC_CHARS:
        log.warning("document truncated from %d to %d characters", len(document), MAX_DOC_CHARS)
        document = document[:MAX_DOC_CHARS]
    return document


def build_prompt(pages: dict[int, str], variant: str) -> str:
    document = document_text(pages)
    fields = "\n".join(f"- {f.key}: {f.label}" for f in FIELDS)
    if variant in ("UNSURE", ""):
        variant = "the main product this document describes"
    return PROMPT.format(variant=variant, fields=fields, document=document)


def parse(text: str) -> dict[str, tuple[str, str, str]]:
    """JSON reply -> {field: (value, page, quote)}; raises ValueError if unusable."""
    match = re.search(r"\{.*\}", text, re.S)
    if not match:
        raise ValueError("no JSON object in reply")
    out = {}
    for item in json.loads(match.group())["fields"]:
        key = item.get("field")
        if key in FIELD_KEYS:
            value = str(item.get("value") or NOT_PRESENT).strip()
            page = "" if value == NOT_PRESENT or item.get("page") is None else str(item["page"])
            quote = "" if value == NOT_PRESENT else str(item.get("quote") or "")
            out[key] = (value, page, quote)
    if not out:
        raise ValueError("no known fields in reply")
    return out


def list_variants(pages: dict[int, str], provider: str = "gemini") -> list[str]:
    """Website only (not used in experiments): product names in the document, [] if none / bad JSON.
    One cached LLM call."""
    reply = llm_client.generate(VARIANTS_PROMPT.format(document=document_text(pages)), provider=provider)
    try:
        products = json.loads(re.search(r"\{.*\}", reply, re.S).group())["products"]
    except (AttributeError, ValueError, KeyError, TypeError) as error:
        log.warning("variant list unusable: %s", error)
        return []
    return list(dict.fromkeys(str(p).strip() for p in products if str(p).strip()))  # unique, in order


def extract(pages: dict[int, str], variant: str, provider: str) -> tuple[dict, float]:
    """Ask the LLM; retry with a marked prompt (new cache key) when the JSON is invalid."""
    prompt = build_prompt(pages, variant)
    for attempt in range(1, config.LLM_MAX_JSON_RETRIES + 1):
        reply = llm_client.generate(prompt if attempt == 1 else f"{prompt}\n(retry {attempt}: return valid JSON only)",
                                    provider=provider)
        try:
            return parse(reply), llm_client.last_latency
        except (ValueError, KeyError, TypeError, json.JSONDecodeError) as error:
            log.warning("invalid JSON (attempt %d): %s", attempt, error)
    return {}, llm_client.last_latency  # every field counts as NOT_PRESENT


def run(dataset: str, provider: str) -> None:
    gt = config.GROUND_TRUTH_DIR / f"{dataset}_ground_truth.csv"
    run_id = f"llm_{dataset}" if provider == "gemini" else f"llm_{provider}_{dataset}"
    out = config.RESULTS_DIR / "predictions" / f"{run_id}.csv"
    rows = [r for r in csv.DictReader(open(gt, encoding="utf-8")) if r["target_variant"] != "PENDING"]
    with open(out, "w", newline="", encoding="utf-8") as g:
        writer = csv.writer(g)
        writer.writerow(["doc_id", "field", "value", "page", "quote", "latency_s"])
        for row in rows:
            preds, latency = extract(load_pages(row["file_name"], row["source"]), row["target_variant"], provider)
            missing = [k for k in FIELD_KEYS if k not in preds]
            log.info("%s done in %.1fs%s", row["doc_id"], latency, f" (missing: {missing})" if missing else "")
            for key in FIELD_KEYS:
                writer.writerow([row["doc_id"], key, *preds.get(key, (NOT_PRESENT, "", "")), latency])
    log.info("wrote %s", out)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", default="both", choices=["real", "synthetic", "both"])
    parser.add_argument("--provider", default="gemini", choices=["gemini", "groq"])
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    for dataset in (["real", "synthetic"] if args.dataset == "both" else [args.dataset]):
        run(dataset, args.provider)


if __name__ == "__main__":
    main()
