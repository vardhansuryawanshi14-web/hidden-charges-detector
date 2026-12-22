"""Website only: fee numbers, red flags and a plain-English summary for one analysed document.

A fee is a red flag when it is higher than 75% of the values for the same field in our verified real
ground truth (data/ground_truth/real_ground_truth.csv), comparing within the same kind of document
only (credit cards with credit cards, loans with loans). A group needs at least MIN_STUDY_VALUES values
for a field, otherwise that field is not flagged. To compare, each value is turned into one number
(fee_number, also used by compare and the cost calculator):
  amount fields  -> the highest rupee amount (Rs./INR/₹/`), e.g. "3% (min ₹300, max ₹1250)" -> 1250; NIL/free = 0
  yearly rates   -> (interest, penal, APR) a yearly rate: a rate labelled p.a./per annum/annual(ly) is used as is,
                    one labelled p.m./per month/monthly is multiplied by 12; only when no label is written,
                    the highest percentage is used and a value below 5% is taken as monthly (x12)
  percent fields -> the first percentage
  days / text    -> not compared (a longer interest-free period is not a cost)
"""
import csv
import re
from functools import cache

from src.config import GROUND_TRUTH_DIR
from src.fields import FIELD_BY_KEY, FIELD_KEYS, NOT_PRESENT

SHARE_ABOVE = 0.75
MIN_STUDY_VALUES = 5
_RUPEES = re.compile(r"(?:\brs\.?|\binr\b|₹|`)\s*(\d+(?:\.\d+)?)", re.I)
_PERCENT = re.compile(r"(\d+(?:\.\d+)?)\s*%")
MONTHLY_BELOW = 5.0
YEARLY_RATE_FIELDS = {"interest_rate", "penal_charges", "effective_apr"}
_ZERO = re.compile(r"^\s*(nil|free|waived|zero|not applicable)\b", re.I)
# a number with a % sign and/or a period label right after it, e.g. "3.75% per month", "42 p.a."
_RATE = re.compile(r"(\d+(?:\.\d+)?)\s*(%)?\s*[(\[]?\s*(p\.?\s*m\b\.?|per\s+month|monthly|"
                   r"p\.?\s*a\b\.?|per\s+annum|annual(?:ly)?\b)?", re.I)
GROUP_NAMES = {"card": "credit cards", "loan": "loans"}
DOC_NAMES = {"card": "credit card", "loan": "loan"}


# Website only: shown instead of a fee whose quote excludes the selected card, e.g. "2.5% (Excluding Infinia,
# Infinia Metal Edition)" for Infinia Metal (backend/routes_analyze.py excluded_for). No flag, no cost.
NOT_APPLICABLE = "Not applicable to this card"

def rupee_amounts(value: str) -> list[float]:
    """Every rupee amount written in a value, in order."""
    return [float(n) for n in _RUPEES.findall(str(value).replace(",", ""))]


def percentages(value: str) -> list[float]:
    """Every percentage written in a value, in order."""
    return [float(n) for n in _PERCENT.findall(str(value).replace(",", ""))]


def is_zero(value: str) -> bool:
    """True for NIL / free / waived / not applicable."""
    return bool(_ZERO.search(str(value)))


def doc_kind(text: str) -> str:
    """'loan' or 'card' for a document's text (or a ground-truth doc_type): whichever word is more frequent.
    Matches the doc_type of all 29 verified real documents."""
    text = text.lower()
    if "line of credit" in text and "credit card" not in text:
        return "loan"
    return "loan" if text.count("loan") > text.count("credit card") else "card"


def yearly_rate(text: str) -> float | None:
    """A rate as % per year, using p.m./p.a. labels when written (see module docstring)."""
    monthly, annual, unlabelled = [], [], []
    for number, percent_sign, label in _RATE.findall(text):
        if label:
            (monthly if label.lower().startswith(("p.m", "pm", "p m", "per month", "monthly")) else annual
             ).append(float(number))
        elif percent_sign:
            unlabelled.append(float(number))
    if annual:
        return max(annual)
    if monthly:
        return max(monthly) * 12
    if unlabelled:
        top = max(unlabelled)
        return top * 12 if top < MONTHLY_BELOW else top
    return None


def fee_number(value: str, field_key: str) -> float | None:
    """One comparable number for a fee value, or None if it cannot be compared."""
    kind = FIELD_BY_KEY[field_key].type
    if value in ("", NOT_PRESENT, "UNSURE", NOT_APPLICABLE) or kind in ("days", "text"):
        return None
    if _ZERO.search(value):
        return 0.0
    text = value.replace(",", "")
    if kind == "amount":
        amounts = [float(n) for n in _RUPEES.findall(text)]
        return max(amounts) if amounts else None
    if field_key in YEARLY_RATE_FIELDS:
        return yearly_rate(text)
    percents = [float(n) for n in _PERCENT.findall(text)]
    return percents[0] if percents else None


@cache
def study_values(kind: str) -> dict[str, list[float]]:
    """Field -> comparable numbers from the verified real ground truth, for one kind ('card' or 'loan')."""
    path = GROUND_TRUTH_DIR / "real_ground_truth.csv"
    rows = [r for r in csv.DictReader(open(path, encoding="utf-8"))
            if r.get("verified") == "yes" and r["target_variant"] != "PENDING" and doc_kind(r["doc_type"]) == kind]
    values = {key: [] for key in FIELD_KEYS}
    for row in rows:
        for key in FIELD_KEYS:
            number = fee_number(row[key], key)
            if number is not None:
                values[key].append(number)
    return values


def red_flags(fields: dict[str, str], kind: str) -> list[dict]:
    """fields: key -> extracted value; kind: 'card' or 'loan'. One flag per fee above most study values."""
    flags, group = [], GROUP_NAMES[kind]
    for key, value in fields.items():
        number, study = fee_number(value, key), study_values(kind)[key]
        if number is None or len(study) < MIN_STUDY_VALUES:
            continue
        share = sum(s < number for s in study) / len(study)
        if share > SHARE_ABOVE:
            label = FIELD_BY_KEY[key].label
            flags.append({"field": key, "value": value, "share_below": round(share, 2), "study_size": len(study),
                          "text": f"{label} ({value}) is higher than most {group} in our study: higher than "
                                  f"{share:.0%} of the {len(study)} values we found in real {DOC_NAMES[kind]} documents."})
    return flags


def summary(fields: dict[str, str], verified: dict[str, bool], flags: list[dict], kind: str) -> str:
    """Short plain-English summary of what was found."""
    found = [k for k in FIELD_KEYS if fields.get(k, NOT_PRESENT) != NOT_PRESENT]
    excluded = [k for k in found if fields[k] == NOT_APPLICABLE]
    parts = [f"We found {len(found)} of 12 common charges in this document; "
             f"{sum(verified.get(k, False) for k in found)} of them are confirmed by an exact quote from the document."]
    for key in ("interest_rate", "annual_fee", "late_payment_fee"):
        if key in found and key not in excluded:
            parts.append(f"{FIELD_BY_KEY[key].label}: {fields[key]}.")
    if excluded:
        parts.append("Not applicable to this card: " + ", ".join(FIELD_BY_KEY[k].label for k in excluded) + ".")
    if flags:
        parts.append(f"{len(flags)} charge(s) are higher than most {GROUP_NAMES[kind]} in our study: "
                     + ", ".join(FIELD_BY_KEY[f['field']].label for f in flags) + ".")
    missing = [FIELD_BY_KEY[k].label for k in FIELD_KEYS if k not in found]
    if missing:
        parts.append("Not stated in the document: " + ", ".join(missing) + ".")
    return " ".join(parts)


if __name__ == "__main__":  # quick self-check
    assert fee_number("Rs.1,300", "late_payment_fee") == 1300
    assert fee_number("2% of Payment Amount subject to minimum charges of Rs.500", "bounce_charge") == 500
    assert fee_number("upto 3.75% per month [45% per annum]", "interest_rate") == 45
    assert fee_number("3.50% p.m. (42 p.a.)", "interest_rate") == 42
    assert fee_number("3.75% 45.00%", "interest_rate") == 45
    assert fee_number("3% of TAD (Minimum – `300 & Maximum ₹1250)", "late_payment_fee") == 1250
    assert fee_number("10.5% p.a.", "interest_rate") == 10.5
    assert fee_number("Nil", "annual_fee") == 0 and fee_number("20 to 50 days", "interest_free_period") is None
    assert fee_number(NOT_PRESENT, "forex_markup") is None
    assert fee_number(NOT_APPLICABLE, "cash_advance_fee") is None
    assert fee_number("1.67% per month i.e., 20% per annum", "interest_rate") == 20
    assert fee_number("3.83% 46%", "interest_rate") == 46
    assert fee_number("1.99% (Annualized @ 23.88 %)", "interest_rate") == 23.88
    assert fee_number("3.5% per month", "penal_charges") == 42
    assert fee_number("2% per month on overdue amount", "penal_charges") == 24
    assert doc_kind("Personal loan KFS") == "loan" and doc_kind("Line of credit schedule of charges") == "loan"
    assert doc_kind("Credit card MITC") == "card" and doc_kind("Corporate card MITC") == "card"
    for kind in ("card", "loan"):
        print(kind, {k: len(v) for k, v in study_values(kind).items()})
    flags = red_flags({"late_payment_fee": "Rs. 5,000", "forex_markup": "0.5%"}, "card")
    assert [f["field"] for f in flags] == ["late_payment_fee"] and "most credit cards" in flags[0]["text"]
    print("red_flags OK")
