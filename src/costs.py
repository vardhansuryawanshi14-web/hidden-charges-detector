"""Website only: compare two analyses and estimate extra costs, using ONLY the extracted fees.

Both use the number rules of src/red_flags.py (fee_number etc.); nothing is guessed: a fee that is
missing, or written in a way we cannot turn into one clear number, gives "not comparable" /
"cannot calculate" instead of an estimate.
"""
from src.fields import FIELD_BY_KEY, FIELD_KEYS, NOT_PRESENT
from src.red_flags import NOT_APPLICABLE, fee_number, is_zero, percentages, rupee_amounts

def _why(label: str, value: str, problem: str = "unclear: ") -> str:
    """Why a cost could not be worked out from this value."""
    if value == NOT_PRESENT:
        return f"{label} is not in the document"
    if value == NOT_APPLICABLE:
        return f"{label} does not apply to this card"
    return f"{label} is {problem}{value}"


GST_NOTE = ("Estimates use only the fees found in this document, exclude GST and other taxes, "
            "and use simple interest (no compounding). Check the original document.")


def compare_fees(first: dict[str, str], second: dict[str, str]) -> list[dict]:
    """For each of the 12 fields: both values and which is cheaper ('first', 'second', 'same',
    or 'not comparable' when either value has no comparable number)."""
    rows = []
    for key in FIELD_KEYS:
        a, b = first.get(key, NOT_PRESENT), second.get(key, NOT_PRESENT)
        na, nb = fee_number(a, key), fee_number(b, key)
        if na is None or nb is None:
            cheaper = "not comparable"
        else:
            cheaper = "same" if na == nb else ("first" if na < nb else "second")
        rows.append({"field": key, "label": FIELD_BY_KEY[key].label, "values": [a, b],
                     "numbers": [na, nb], "cheaper": cheaper})
    return rows


def _line(item: str, cost: float | None = None, formula: str = "", reason: str = "") -> dict:
    if cost is None:
        return {"item": item, "status": "cannot calculate", "cost": None, "formula": None, "reason": reason}
    return {"item": item, "status": "ok", "cost": round(cost, 2), "formula": formula, "reason": None}


def _flat_fee(value: str) -> float | None:
    """A fixed rupee fee (highest slab); None if missing, not for this card, or it depends on a percentage."""
    if value in (NOT_PRESENT, NOT_APPLICABLE):
        return None
    if is_zero(value):
        return 0.0
    if percentages(value):
        return None
    amounts = rupee_amounts(value)
    return max(amounts) if amounts else None


def _percent_or_minimum(value: str, base: float) -> tuple[float, str] | None:
    """Fee on `base` for values like '2.5%', 'Rs. 500', '2.5% or Rs. 500 whichever is higher'."""
    if value in (NOT_PRESENT, NOT_APPLICABLE):
        return None
    if is_zero(value):
        return 0.0, "fee is nil"
    pcts, amounts = percentages(value), rupee_amounts(value)
    if pcts and amounts and "higher" in value.lower():
        cost = max(base * pcts[0] / 100, amounts[0])
        return cost, f"higher of {base:g} × {pcts[0]:g}% and Rs. {amounts[0]:g}"
    if pcts and not amounts:
        return base * pcts[0] / 100, f"{base:g} × {pcts[0]:g}%"
    if amounts and not pcts:
        return max(amounts), f"flat fee Rs. {max(amounts):g}"
    return None


def calculate(fields: dict[str, str], amount: float | None = None, months_late: int | None = None,
              cash_withdrawal: float | None = None, early_closure: bool = False) -> dict:
    """Extra-cost lines for simple scenarios. `amount` = outstanding balance (card) or loan amount."""
    lines = []
    if months_late:
        value = fields.get("late_payment_fee", NOT_PRESENT)
        fee = _flat_fee(value)
        lines.append(_line("Late payment fee", None if fee is None else fee * months_late,
                           f"Rs. {fee:g} late fee × {months_late} month(s)" if fee is not None else "",
                           _why("late payment fee", value, "not a fixed amount: ")))
        for key, item in (("interest_rate", "Interest on the unpaid amount"),
                          ("penal_charges", "Penal charges on the overdue amount")):
            value = fields.get(key, NOT_PRESENT)
            rate = fee_number(value, key)
            if amount is None:
                lines.append(_line(item, reason="enter the amount"))
            elif rate is None:
                lines.append(_line(item, reason=_why(FIELD_BY_KEY[key].label, value)))
            else:
                lines.append(_line(item, amount * rate / 100 / 12 * months_late,
                                   f"{amount:g} × {rate:g}% per year ÷ 12 × {months_late} month(s)"))
    if cash_withdrawal:
        value = fields.get("cash_advance_fee", NOT_PRESENT)
        result = _percent_or_minimum(value, cash_withdrawal)
        lines.append(_line("Cash withdrawal fee", *(result or (None, "")),
                           reason=_why("cash advance fee", value)))
    if early_closure:
        value = fields.get("foreclosure_charge", NOT_PRESENT)
        result = _percent_or_minimum(value, amount) if amount is not None else None
        reason = ("enter the amount" if amount is None else
                  _why("foreclosure charge", value))
        lines.append(_line("Early closure (foreclosure) charge", *(result or (None, "")), reason=reason))
    total = round(sum(line["cost"] for line in lines if line["cost"] is not None), 2)
    return {"lines": lines, "total_known": total, "note": GST_NOTE}


if __name__ == "__main__":  # quick self-check
    fields = {"late_payment_fee": "Rs. 1,300", "interest_rate": "3.75% per month (45% annually)",
              "cash_advance_fee": "2.5% of amount withdrawn or Rs. 500 whichever is higher",
              "foreclosure_charge": NOT_PRESENT, "penal_charges": NOT_PRESENT}
    out = calculate(fields, amount=10000, months_late=2, cash_withdrawal=10000, early_closure=True)
    by_item = {line["item"]: line for line in out["lines"]}
    assert by_item["Late payment fee"]["cost"] == 2600
    assert by_item["Interest on the unpaid amount"]["cost"] == 750       # 10000 × 45% / 12 × 2
    assert by_item["Cash withdrawal fee"]["cost"] == 500                 # 2.5% of 10000 = 250 < 500
    excluded = calculate({**fields, "cash_advance_fee": NOT_APPLICABLE}, cash_withdrawal=10000)["lines"][0]
    assert excluded["cost"] is None and excluded["reason"] == "cash advance fee does not apply to this card"
    assert by_item["Penal charges on the overdue amount"]["status"] == "cannot calculate"
    assert by_item["Early closure (foreclosure) charge"]["status"] == "cannot calculate"
    assert out["total_known"] == 3850
    assert calculate({"late_payment_fee": "15% of total amount due"}, months_late=1)["lines"][0]["cost"] is None
    rows = {r["field"]: r["cheaper"] for r in compare_fees({"annual_fee": "Rs. 500", "interest_free_period": "50 days"},
                                                           {"annual_fee": "Nil", "interest_free_period": "20 days"})}
    assert rows["annual_fee"] == "second" and rows["interest_free_period"] == "not comparable"
    print("costs OK")
