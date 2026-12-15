"""Turn fee values into comparable numbers and decide if a prediction matches the truth.

Rule (same for every method): strip currency marks (Rs., INR, ₹, `) and commas, read all
numbers; "NIL" / "free" / "waived" with no number counts as 0. A prediction is correct when
EVERY number in the ground-truth value appears in the prediction (tolerance 0.01), e.g.
truth "Rs. 1,300" matches "₹1300" but truth "3.75% p.m. (45% p.a.)" needs both rates.
"""
import re

from src.fields import NOT_PRESENT

TOLERANCE = 0.01
_NUMBER = re.compile(r"\d+(?:\.\d+)?")
_ZERO = re.compile(r"\b(nil|free|waived|zero)", re.I)


def numbers(text: str) -> list[float]:
    """All numbers in a value string; [0.0] for NIL/free/waived."""
    found = [float(n) for n in _NUMBER.findall(str(text).replace(",", ""))]
    return found or ([0.0] if _ZERO.search(str(text)) else [])


def is_correct(pred: str, truth: str) -> bool:
    """True if the predicted value matches the ground-truth value."""
    if truth == NOT_PRESENT or pred == NOT_PRESENT:
        return pred == truth
    want, got = numbers(truth), numbers(pred)
    if not want:  # text-only value: compare words
        return " ".join(truth.lower().split()) == " ".join(pred.lower().split())
    return all(any(abs(w - g) <= TOLERANCE for g in got) for w in want)


if __name__ == "__main__":  # quick self-check
    assert is_correct("₹1300", "Rs. 1,300")
    assert is_correct("`500", "₹500")
    assert is_correct("NIL", "Nil")
    assert not is_correct("3.75%", "3.75% per month (45% per annum)")
    assert is_correct("3.75% per month i.e. 45.0% p.a.", "3.75% per month (45% per annum)")
    assert not is_correct("Rs. 500", NOT_PRESENT) and is_correct(NOT_PRESENT, NOT_PRESENT)
    print("normalize OK")
