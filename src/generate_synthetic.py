"""Generate SYNTHETIC loan / credit-card documents with an exactly known answer key.

How it works (values first, text second):
  1. For each document we pick a fictional bank, a product, a style and the 12 field values
     (fields that don't apply, or that the "missing" style drops, are NOT_PRESENT).
  2. The LLM writes the document and must copy every value character-for-character.
  3. A check confirms each value appears, that no NOT_PRESENT topic is mentioned and
     (for the decoy style) that the decoys appear; otherwise we regenerate (max 3 tries).
  4. The ground-truth quote is the exact line holding each value, so
     src/verify_ground_truth.py can check this file the same way as the real one.

Styles: table (clear fee table), fine_print (fees buried in long paragraphs),
        decoy (a second product with different fees + a worked example with other numbers),
        missing (3-5 applicable fees left out on purpose).

Output: data/synthetic/<doc_id>.json (same page-wise schema as data/raw_real_text/)
        data/ground_truth/synthetic_ground_truth.csv
Run:    python -m src.generate_synthetic --n 60 [--provider gemini|groq]
"""
import argparse
import csv
import json
import logging
import random
import re

from src import config
from src.fields import FIELD_BY_KEY, FIELD_KEYS, NOT_PRESENT
from src.llm_client import generate

log = logging.getLogger(__name__)
PAGE_MARK = "<<<PAGE>>>"
STYLES = ("table", "fine_print", "decoy", "missing")
BANKS = ("Aurora Finance Bank", "Meridian Trust Bank", "Kaveri Co-operative Bank", "Sahyadri Bank",
         "Northstar Small Finance Bank", "Indus Valley Credit Ltd", "Lotus Capital Bank", "Ganga Finserv Bank")
CARD_NAMES = ("Platinum", "Rewards", "Cashback", "Travel Elite", "Signature", "Fuel Plus", "Classic", "Prime")
LOAN_NAMES = ("Personal Loan", "Instant Personal Loan", "Salary Advance Loan", "Consumer Durable Loan")

# Fields each product type normally states; others are NOT_PRESENT.
CARD_FIELDS = ("annual_fee", "interest_rate", "late_payment_fee", "interest_free_period",
               "cash_advance_fee", "overlimit_fee", "forex_markup", "bounce_charge")
LOAN_FIELDS = ("interest_rate", "processing_fee", "penal_charges", "foreclosure_charge", "bounce_charge")
OPTIONAL = {"credit_card": {"penal_charges": 0.2, "effective_apr": 0.3},
            "personal_loan": {"late_payment_fee": 0.5, "effective_apr": 0.7}}

# A document must not mention a NOT_PRESENT field at all: (regex used by the check, words shown to the LLM).
FORBIDDEN = {
    "annual_fee": (r"annual fee|joining fee|membership fee|renewal fee", "annual fee, joining fee, membership fee, renewal fee"),
    "interest_rate": (r"interest rate|rate of interest|finance charge", "interest rate, rate of interest, finance charge"),
    "processing_fee": (r"processing fee|processing charge", "processing fee, processing charge"),
    "late_payment_fee": (r"late payment|late fee", "late payment, late fee"),
    "penal_charges": (r"penal", "penal, penal interest, penal charges"),
    "interest_free_period": (r"interest[\s-]free|grace period", "interest-free, interest free, grace period"),
    "foreclosure_charge": (r"foreclos|pre-?payment|pre-?closure", "foreclosure, prepayment, pre-closure"),
    "cash_advance_fee": (r"cash advance|cash withdrawal", "cash advance, cash withdrawal"),
    "overlimit_fee": (r"over[\s-]?limit", "over-limit, overlimit, over limit"),
    "forex_markup": (r"foreign currency|forex|mark[\s-]?up", "foreign currency, forex, markup, mark-up"),
    "bounce_charge": (r"bounce|dishono|cheque return|payment return", "bounce, dishonour, cheque return, payment return"),
    "effective_apr": (r"\bAPR\b|[Aa]nnual [Pp]ercentage [Rr]ate", "APR, annual percentage rate"),
}


def mentions(key: str, text: str) -> bool:
    """True if `text` mentions field `key` (APR check is case-sensitive so 'April' doesn't match)."""
    return re.search(FORBIDDEN[key][0], text, 0 if key == "effective_apr" else re.I) is not None


def money(rng: random.Random, cur: str, amounts) -> str:
    return f"{cur}{rng.choice(amounts)}"


def pick_values(rng: random.Random, doc_type: str, cur: str) -> dict[str, str]:
    """Choose a value string for every field that this document will state."""
    if doc_type == "credit_card":
        m = rng.choice([2.5, 2.99, 3.49, 3.6, 3.75, 3.85])
        v = {
            "annual_fee": money(rng, cur, ["499", "750", "999", "1,499", "2,500", "4,999"]),
            "interest_rate": f"{m}% per month ({round(m * 12, 2):g}% per annum)",
            "late_payment_fee": money(rng, cur, ["700", "950", "1,100", "1,200", "1,300"]),
            "interest_free_period": f"{rng.choice([18, 20])} to {rng.choice([45, 48, 50, 55])} days",
            "cash_advance_fee": f"{rng.choice([2.5, 3])}% of the amount withdrawn, subject to a minimum of {money(rng, cur, ['300', '450', '500'])}",
            "overlimit_fee": f"{rng.choice([2.5, 3])}% of the over-limit amount, subject to a minimum of {money(rng, cur, ['550', '600', '650'])}",
            "forex_markup": f"{rng.choice([1.99, 2.49, 3.49, 3.5])}% of the transaction amount",
            "bounce_charge": f"{money(rng, cur, ['350', '450', '500', '590'])} per instance",
            "penal_charges": f"{rng.choice([0.5, 1, 1.5])}% per month on the overdue amount",
            "effective_apr": f"{((1 + m / 100) ** 12 - 1) * 100:.2f}%",
        }
    else:
        r = rng.choice([10.49, 11.25, 12.99, 14.5, 16.25, 18.75, 21.5])
        v = {
            "interest_rate": f"{r}% per annum",
            "processing_fee": f"{rng.choice([1, 1.5, 2, 2.5, 3])}% of the loan amount",
            "penal_charges": f"{rng.choice([12, 18, 24, 30])}% per annum on the overdue instalment",
            "foreclosure_charge": f"{rng.choice([2, 3, 4, 5])}% of the principal outstanding",
            "bounce_charge": f"{money(rng, cur, ['399', '450', '500', '550'])} per bounced instalment",
            "late_payment_fee": f"{money(rng, cur, ['300', '500', '750'])} per missed instalment",
            "effective_apr": f"{r + rng.choice([0.6, 1.1, 1.8, 2.7]):.2f}%",
        }
    applicable = list(CARD_FIELDS if doc_type == "credit_card" else LOAN_FIELDS)
    applicable += [k for k, p in OPTIONAL[doc_type].items() if rng.random() < p]
    return {k: v[k] for k in applicable}


def make_decoys(rng: random.Random, doc_type: str, cur: str, values: dict) -> dict[str, str]:
    """Different values for up to 3 stated fields, used for a second (non-target) product."""
    decoys = {}
    for key in rng.sample(sorted(values), k=min(3, len(values))):
        for _ in range(20):
            other = pick_values(rng, doc_type, cur).get(key)
            if other and other != values[key] and not any(other in x or x in other for x in values.values()):
                decoys[key] = other
                break
    return decoys


STYLE_TEXT = {
    "table": "Put all fees in a clear 'Schedule of Charges' table (plain-text rows like 'Fee name | Charge'), followed by short terms.",
    "fine_print": "Do NOT use a fee table. Bury each fee inside long, dense legal paragraphs of fine print spread across the pages.",
    "decoy": "Use a fee table plus prose. ALSO describe the second product below with its own different fees, and add a worked "
             "billing example that uses other made-up rupee amounts (e.g. a purchase of Rs. 12,000 and a payment of Rs. 3,000).",
    "missing": "Use a mix of a short fee table and prose. Only the fees listed below exist for this product.",
}


def build_prompt(doc: dict, attempt: int) -> str:
    kind = "credit card Most Important Terms and Conditions (MITC)" if doc["doc_type"] == "credit_card" \
        else "personal loan Key Fact Statement (KFS) and schedule of charges"
    must = "\n".join(f'- {FIELD_BY_KEY[k].label}: "{v}"' for k, v in doc["values"].items())
    absent = [k for k in FIELD_KEYS if k not in doc["values"]]
    banned = "\n".join(f"- {FIELD_BY_KEY[k].label} (do not use: {FORBIDDEN[k][1]})" for k in absent) or "- (none)"
    decoy = ""
    if doc["decoys"]:
        rows = "\n".join(f'- {FIELD_BY_KEY[k].label}: "{v}"' for k, v in doc["decoys"].items())
        decoy = f'\nSECOND PRODUCT (decoy, describe it separately and clearly label it "{doc["decoy_variant"]}"):\n{rows}\n'
    return f"""You are writing a SYNTHETIC (fictional) Indian bank document for a research dataset.
Write the {kind} of "{doc['bank']}" for the product "{doc['variant']}" (the product name must appear on page 1).
Write {doc['pages']} pages of plain text (no markdown, no asterisks). Put a line containing only {PAGE_MARK} between pages.
Style: {STYLE_TEXT[doc['style']]}

FEES OF "{doc['variant']}" - copy each value EXACTLY, character for character, once, next to its fee name.
The topic names below are for you only: name each fee in your own realistic Indian-bank wording, varied, never copying the topic name:
{must}
{decoy}
DO NOT MENTION these topics anywhere in the document, not even to say they are nil or not applicable:
{banned}

Add realistic non-fee content too (eligibility, billing, grievance redressal, contact details using the fictional bank).
Do not invent any other amount or rate for the fees listed above.
(draft {attempt})"""


def check(text: str, doc: dict) -> list[str]:
    """Problems that make a generated document unusable."""
    problems = [f"missing value {k}" for k, v in doc["values"].items() if v not in text]
    problems += [f"mentions absent field {k}" for k in FIELD_KEYS if k not in doc["values"] and mentions(k, text)]
    problems += [f"missing decoy {k}" for k, v in doc["decoys"].items() if v not in text]
    if doc["variant"] not in text:
        problems.append("missing product name")
    if PAGE_MARK not in text:
        problems.append("no page breaks")
    return problems


def find_quote(pages: list[str], value: str, key: str | None) -> tuple[int, str]:
    """Page number and the exact line holding `value` (prefer a line naming the field)."""
    hits = [(n, line.strip()) for n, page in enumerate(pages, 1) for line in page.split("\n") if value in line]
    if key:
        hits = [h for h in hits if mentions(key, h[1])] or hits
    return hits[0]


def make_doc(rng: random.Random, i: int) -> dict:
    doc_type = "credit_card" if i % 2 == 0 else "personal_loan"
    style = STYLES[(i // 2) % len(STYLES)]
    bank = rng.choice(BANKS)
    cur = rng.choice(["Rs. ", "₹", "INR "])
    names = CARD_NAMES if doc_type == "credit_card" else LOAN_NAMES
    variant, other = rng.sample(names, 2)
    suffix = " Credit Card" if doc_type == "credit_card" else ""
    values = pick_values(rng, doc_type, cur)
    if style == "missing":
        for key in rng.sample(sorted(values), k=min(len(values) - 2, rng.randint(3, 5))):
            del values[key]
    doc = {"doc_id": f"S{i + 1:03d}", "doc_type": doc_type, "style": style, "bank": bank,
           "variant": f"{bank.split()[0]} {variant}{suffix}", "decoy_variant": f"{bank.split()[0]} {other}{suffix}",
           "pages": rng.randint(2, 4), "values": values, "decoys": {}}
    if style == "decoy":
        doc["decoys"] = make_decoys(rng, doc_type, cur, values)
    return doc


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--n", type=int, default=60)
    parser.add_argument("--provider", default="gemini", choices=["gemini", "groq"])
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    rng = random.Random(config.SEED)
    config.SYNTHETIC_DIR.mkdir(parents=True, exist_ok=True)
    cols = ["doc_id", "file_name", "bank", "doc_type", "source", "target_variant", "target_variant_page",
            "target_variant_quote"] + [c for k in FIELD_KEYS for c in (k, f"{k}_page", f"{k}_quote")] + ["notes", "verified"]
    rows, failed = [], []
    for i in range(args.n):
        doc = make_doc(rng, i)
        for attempt in range(1, 4):
            text = generate(build_prompt(doc, attempt), provider=args.provider)
            problems = check(text, doc)
            if not problems:
                break
            log.info("%s attempt %d rejected: %s", doc["doc_id"], attempt, "; ".join(problems))
        if problems:
            failed.append(doc["doc_id"])
            continue

        pages = [p.strip() for p in text.split(PAGE_MARK) if p.strip()]
        (config.SYNTHETIC_DIR / f"{doc['doc_id']}.json").write_text(json.dumps({
            "file_name": f"{doc['doc_id']}.json", "page_count": len(pages), "low_text_pages": [],
            "pages": [{"page": n, "text": t, "chars": len(t)} for n, t in enumerate(pages, 1)],
        }, ensure_ascii=False, indent=1), encoding="utf-8")

        row = {c: "" for c in cols}
        vpage, vquote = find_quote(pages, doc["variant"], None)
        row.update(doc_id=doc["doc_id"], file_name=f"{doc['doc_id']}.json", bank=f"{doc['bank']} (synthetic)",
                   doc_type=doc["doc_type"], source="synthetic", target_variant=doc["variant"],
                   target_variant_page=vpage, target_variant_quote=vquote, verified="generated")
        for key in FIELD_KEYS:
            if key in doc["values"]:
                page, quote = find_quote(pages, doc["values"][key], key)
                row.update({key: doc["values"][key], f"{key}_page": page, f"{key}_quote": quote})
            else:
                row[key] = NOT_PRESENT
        decoys = "; ".join(f"{k}={v}" for k, v in doc["decoys"].items())
        row["notes"] = f"SYNTHETIC | style={doc['style']}" + (f" | decoy product {doc['decoy_variant']}: {decoys}" if decoys else "")
        rows.append(row)
        log.info("%s ok (%s, %s, %d pages)", doc["doc_id"], doc["doc_type"], doc["style"], len(pages))

    out = config.GROUND_TRUTH_DIR / "synthetic_ground_truth.csv"
    with open(out, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=cols)
        writer.writeheader()
        writer.writerows(rows)
    log.info("wrote %d documents to %s; failed after 3 tries: %s", len(rows), out, failed or "none")


if __name__ == "__main__":
    main()
