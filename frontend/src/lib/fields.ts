/**
 * The 12 fee fields, in the same order and with the same keys as src/fields.py (the single source of truth).
 * Keys and labels are copied from there, for page layouts that show all 12 before data arrives.
 */
export const FEE_FIELDS = [
  { key: "annual_fee", label: "Annual / joining fee" },
  { key: "interest_rate", label: "Interest rate (monthly and annual)" },
  { key: "processing_fee", label: "Processing fee" },
  { key: "late_payment_fee", label: "Late payment fee" },
  { key: "penal_charges", label: "Penal interest / penal charges" },
  { key: "interest_free_period", label: "Interest-free period" },
  { key: "foreclosure_charge", label: "Foreclosure / prepayment charge" },
  { key: "cash_advance_fee", label: "Cash advance fee" },
  { key: "overlimit_fee", label: "Over-limit fee" },
  { key: "forex_markup", label: "Foreign currency markup" },
  { key: "bounce_charge", label: "Cheque / ECS / NACH bounce charge" },
  { key: "effective_apr", label: "Effective annual cost (APR) if stated" },
] as const;
