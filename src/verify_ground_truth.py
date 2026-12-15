"""Check a ground-truth CSV against the extracted document text.

For every labelled cell it checks that:
  * the quote appears word for word on the tagged page of data/raw_real_text/<doc>.json
    (runs of spaces / line breaks count as one space, since PDF line breaks are layout only);
  * the value appears inside its quote (UNSURE cells only need a valid quote, if any);
  * NOT_PRESENT cells carry no page or quote.
Rows whose target_variant is PENDING are skipped.

Run:  python -m src.verify_ground_truth [path/to/file.csv]
      (default: data/ground_truth/real_ground_truth_DRAFT.csv)
"""
import csv
import json
import sys
from pathlib import Path

from src.config import GROUND_TRUTH_DIR, RAW_REAL_TEXT_DIR, SYNTHETIC_DIR
from src.fields import FIELD_KEYS, NOT_PRESENT

UNSURE = "UNSURE"


def norm(text: str) -> str:
    """Collapse all whitespace to single spaces."""
    return " ".join(str(text).split())


def load_pages(file_name: str, source: str = "real") -> dict[int, str]:
    """Page number -> normalised page text for one document (real or synthetic)."""
    folder = SYNTHETIC_DIR if source == "synthetic" else RAW_REAL_TEXT_DIR
    doc = json.loads((folder / f"{Path(file_name).stem}.json").read_text(encoding="utf-8"))
    return {p["page"]: norm(p["text"]) for p in doc["pages"]}


def check_row(row: dict) -> list[str]:
    """Return a list of problems found in one CSV row."""
    doc_id = row["doc_id"]
    try:
        pages = load_pages(row["file_name"], row.get("source", "real"))
    except FileNotFoundError:
        return [f"{doc_id}: no extracted text for {row['file_name']}"]

    def check_quote(label: str, page: str, quote: str, value: str | None) -> list[str]:
        if not quote:
            return []
        if not str(page).isdigit() or int(page) not in pages:
            return [f"{doc_id}.{label}: bad page {page!r}"]
        problems = []
        if norm(quote) not in pages[int(page)]:
            problems.append(f"{doc_id}.{label}: quote not on page {page}: {quote[:70]!r}")
        if value is not None and norm(value) not in norm(quote):
            problems.append(f"{doc_id}.{label}: value {value!r} not inside quote")
        return problems

    problems = check_quote("target_variant", row.get("target_variant_page", ""), row.get("target_variant_quote", ""), None)
    for key in FIELD_KEYS:
        value, page, quote = row.get(key, ""), row.get(f"{key}_page", ""), row.get(f"{key}_quote", "")
        if value == "":
            problems.append(f"{doc_id}.{key}: empty (use a value, {NOT_PRESENT} or {UNSURE})")
        elif value == NOT_PRESENT:
            if page or quote:
                problems.append(f"{doc_id}.{key}: {NOT_PRESENT} but has page/quote")
        elif value != UNSURE and not quote:
            problems.append(f"{doc_id}.{key}: value without quote")
        else:
            problems += check_quote(key, page, quote, None if value == UNSURE else value)
    return problems


def main() -> None:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else GROUND_TRUTH_DIR / "real_ground_truth_DRAFT.csv"
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    problems, checked, pending, unsure = [], 0, 0, 0
    for row in rows:
        if row.get("target_variant") == "PENDING":
            pending += 1
            continue
        checked += 1
        unsure += sum(row.get(k) == UNSURE for k in FIELD_KEYS)
        problems += check_row(row)
    print(f"{path.name}: {checked} rows checked, {pending} pending, {unsure} UNSURE cells left")
    print(f"{len(problems)} problem(s)")
    for p in problems:
        print("  " + p)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
