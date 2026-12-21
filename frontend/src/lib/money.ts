// Display only: "Rs. 1,300" / "INR 1,300" -> "₹1,300". Stored values and exact quotes are never changed.
export const rupees = (value: string) =>
  value.replace(/\b(?:Rs\.?|INR)\s*(?=\d)/g, "₹");
