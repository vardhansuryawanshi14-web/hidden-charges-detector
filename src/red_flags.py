"""Website only: red flags and a plain-English summary for one analysed document.

A fee is a red flag when it is higher than 75% of the values for the same field in our
verified real ground truth (data/ground_truth/real_ground_truth.csv). To compare, each value is
turned into one number:
  amount fields  -> the highest rupee amount (Rs./INR/₹/`), e.g. "3% (min ₹300, max ₹1250)" -> 1250; NIL/free = 0
  yearly rates   -> (interest, penal, APR) the highest percentage, as a yearly rate: below 5% it must be a
                    monthly rate (card rates are ~1-4% p.m., loans ~10-30% p.a.), so it is multiplied by 12
  percent fields -> the first percentage
  days / text    -> not compared (a longer interest-free period is not a cost)
Values with no such number are not compared. A field needs at least MIN_STUDY_VALUES study values.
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


def fee_number(value: str, field_key: str) -> float | None:
    """One comparable number for a fee value, or None if it cannot be compared."""
    kind = FIELD_BY_KEY[field_key].type
    if value in ("", NOT_PRESENT, "UNSURE") or kind in ("days", "text"):
        return None
    if _ZERO.search(value):
        return 0.0
    text = value.replace(",", "")
    if kind == "amount":
        amounts = [float(n) for n in _RUPEES.findall(text)]
        return max(amounts) if amounts else None
    percents = [float(n) for n in _PERCENT.findall(text)]
    if not percents:
        return None
    if field_key in YEARLY_RATE_FIELDS:
        # ponytail: "below 5% = monthly" heuristic; parse p.m./p.a. labels if a document breaks it
        top = max(percents)
        return top * 12 if top < MONTHLY_BELOW else top
    return percents[0]


@cache
def study_values() -> dict[str, list[float]]:
    """Field -> comparable numbers from the verified real ground truth."""
    path = GROUND_TRUTH_DIR / "real_ground_truth.csv"
    rows = [r for r in csv.DictReader(open(path, encoding="utf-8"))
            if r.get("verified") == "yes" and r["target_variant"] != "PENDING"]
    values = {key: [] for key in FIELD_KEYS}
    for row in rows:
        for key in FIELD_KEYS:
            number = fee_number(row[key], key)
            if number is not None:
                values[key].append(number)
    return values


def red_flags(fields: dict[str, str]) -> list[dict]:
    """fields: key -> extracted value. Returns one flag per fee above most study values."""
    flags = []
    for key, value in fields.items():
        number, study = fee_number(value, key), study_values()[key]
        if number is None or len(study) < MIN_STUDY_VALUES:
            continue
        share = sum(s < number for s in study) / len(study)
        if share > SHARE_ABOVE:
            label = FIELD_BY_KEY[key].label
            flags.append({"field": key, "value": value, "share_below": round(share, 2), "study_size": len(study),
                          "text": f"{label} ({value}) is higher than most cards in our study: "
                                  f"higher than {share:.0%} of the {len(study)} values we found in real bank documents."})
    return flags


def summary(fields: dict[str, str], verified: dict[str, bool], flags: list[dict]) -> str:
    """Short plain-English summary of what was found."""
    found = [k for k in FIELD_KEYS if fields.get(k, NOT_PRESENT) != NOT_PRESENT]
    parts = [f"We found {len(found)} of 12 common charges in this document; "
             f"{sum(verified.get(k, False) for k in found)} of them are confirmed by an exact quote from the document."]
    for key in ("interest_rate", "annual_fee", "late_payment_fee"):
        if key in found:
            parts.append(f"{FIELD_BY_KEY[key].label}: {fields[key]}.")
    if flags:
        parts.append(f"{len(flags)} charge(s) are higher than most cards in our study: "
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
    print({k: len(v) for k, v in study_values().items()})
    print(red_flags({"late_payment_fee": "Rs. 5,000", "forex_markup": "0.5%"}))
    print("red_flags OK")
