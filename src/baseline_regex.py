"""Method 1 - rule-based regex baseline (no AI).

For each field: find a keyword (e.g. "late payment") on any page, then take the first value
of the field's type (rupee amount, %, rate, days) within the next WINDOW characters.
The quote is the page text from the keyword to the end of the value. No keyword with a
value nearby -> NOT_PRESENT. Known limits: ignores the target card variant and tables
whose values sit far from their labels.

Output: results/predictions/regex_<dataset>.csv (doc_id, field, value, page, quote, latency_s)
Run:    python -m src.baseline_regex [--dataset real|synthetic|both]
"""
import argparse
import csv
import re
import time

from src import config
from src.fields import FIELD_BY_KEY, FIELD_KEYS, NOT_PRESENT
from src.verify_ground_truth import load_pages

WINDOW = 200
KEYWORDS = {
    "annual_fee": r"annual fee|renewal fee|annual membership|membership fee|joining fee",
    "interest_rate": r"interest rate|rate of interest|finance charge|interest charge",
    "processing_fee": r"processing fee|processing charge",
    "late_payment_fee": r"late payment|late fee",
    "penal_charges": r"penal|overdue interest|default interest",
    "interest_free_period": r"interest[\s-]free|grace period|free credit period",
    "foreclosure_charge": r"foreclos|pre-?payment|pre-?closure|part[\s-]payment",
    "cash_advance_fee": r"cash advance|cash withdrawal",
    "overlimit_fee": r"over[\s-]?limit",
    "forex_markup": r"foreign currency|forex|mark[\s-]?up|cross[\s-]currency",
    "bounce_charge": r"bounce|dishono|cheque return|return of cheque|payment return|auto[\s-]debit return|ECS return",
    "effective_apr": r"\bAPR\b|annual percentage rate",
}
AMOUNT = r"(?:Rs\.?|INR|₹|`)\s?\d[\d,]*(?:\.\d+)?|\bnil\b|\bfree\b|\bwaived\b"
PERCENT = r"\d+(?:\.\d+)?\s?%"
RATE = PERCENT + r"(?:\s*(?:per month|p\.\s?m\.?|per annum|p\.\s?a\.?|monthly|annually))?"
DAYS = r"(?:\d+\s*(?:to|-|–)\s*)?\d+\s*days"
VALUE = {  # first alternative found in the window wins
    "amount": f"{AMOUNT}|{PERCENT}", "percent": f"{PERCENT}|{AMOUNT}",
    "rate": f"{RATE}|{AMOUNT}", "days": DAYS, "text": f"{AMOUNT}|{PERCENT}",
}


def extract_field(pages: dict[int, str], key: str) -> tuple[str, str, str]:
    """(value, page, quote) for one field, or (NOT_PRESENT, '', '')."""
    value_re = re.compile(VALUE[FIELD_BY_KEY[key].type], re.I)
    flags = 0 if key == "effective_apr" else re.I  # case-sensitive APR so 'April' won't match
    for page, text in pages.items():
        for kw in re.finditer(KEYWORDS[key], text, flags):
            hit = value_re.search(text, kw.start(), kw.start() + WINDOW)
            if hit:
                return hit.group().strip(), str(page), text[kw.start():hit.end()]
    return NOT_PRESENT, "", ""


def run(dataset: str) -> None:
    gt = config.GROUND_TRUTH_DIR / f"{dataset}_ground_truth.csv"
    out = config.RESULTS_DIR / "predictions" / f"regex_{dataset}.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(gt, encoding="utf-8") as f, open(out, "w", newline="", encoding="utf-8") as g:
        writer = csv.writer(g)
        writer.writerow(["doc_id", "field", "value", "page", "quote", "latency_s"])
        for row in csv.DictReader(f):
            start = time.perf_counter()
            pages = load_pages(row["file_name"], row["source"])
            preds = [(key, *extract_field(pages, key)) for key in FIELD_KEYS]
            latency = round(time.perf_counter() - start, 4)
            writer.writerows([row["doc_id"], *p, latency] for p in preds)
    print(f"wrote {out}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", default="both", choices=["real", "synthetic", "both"])
    args = parser.parse_args()
    for dataset in (["real", "synthetic"] if args.dataset == "both" else [args.dataset]):
        run(dataset)


if __name__ == "__main__":
    main()
