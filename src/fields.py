"""The 12 fee fields (CLAUDE.md section 6) - the single source of truth.

Each field has:
  key             - column name used in ground truth and predictions
  label           - human-readable name shown in the UI
  type            - amount / percent / rate / days / text (used by normalize.py)
  retrieval_query - search text used by RAG to find the right chunks
"""
from dataclasses import dataclass

NOT_PRESENT = "NOT_PRESENT"


@dataclass(frozen=True)
class Field:
    key: str
    label: str
    type: str
    retrieval_query: str


FIELDS: tuple[Field, ...] = (
    Field("annual_fee", "Annual / joining fee", "amount",
          "annual fee joining fee membership fee renewal fee first year fee"),
    Field("interest_rate", "Interest rate (monthly and annual)", "rate",
          "interest rate finance charges per month per annum p.m. p.a. rate of interest"),
    Field("processing_fee", "Processing fee", "amount",
          "processing fee processing charges loan processing fee"),
    Field("late_payment_fee", "Late payment fee", "amount",
          "late payment fee late payment charges payment after due date"),
    Field("penal_charges", "Penal interest / penal charges", "rate",
          "penal charges penal interest default on repayment overdue charges"),
    Field("interest_free_period", "Interest-free period", "days",
          "interest free period grace period interest-free credit days"),
    Field("foreclosure_charge", "Foreclosure / prepayment charge", "percent",
          "foreclosure charges prepayment charges part payment pre-closure charges"),
    Field("cash_advance_fee", "Cash advance fee", "percent",
          "cash advance fee cash withdrawal charges ATM withdrawal fee"),
    Field("overlimit_fee", "Over-limit fee", "amount",
          "over limit fee overlimit charges exceeding credit limit"),
    Field("forex_markup", "Foreign currency markup", "percent",
          "foreign currency transaction markup forex markup cross currency charges"),
    Field("bounce_charge", "Cheque / ECS / NACH bounce charge", "amount",
          "cheque bounce ECS NACH dishonour return charges payment return fee"),
    Field("effective_apr", "Effective annual cost (APR) if stated", "percent",
          "annual percentage rate APR effective annual rate all-inclusive cost"),
)

FIELD_KEYS: tuple[str, ...] = tuple(f.key for f in FIELDS)
FIELD_BY_KEY: dict[str, Field] = {f.key: f for f in FIELDS}

assert len(FIELDS) == 12 and len(set(FIELD_KEYS)) == 12, "field list must hold 12 unique keys"
