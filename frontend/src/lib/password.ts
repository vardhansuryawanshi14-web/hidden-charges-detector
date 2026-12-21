export const MIN_PASSWORD = 8;

/** 0-4: long enough, mixed case, a digit, a symbol. */
export const strength = (password: string) =>
  password.length < MIN_PASSWORD
    ? Math.min(1, password.length)
    : 1 +
      [
        /[a-z]/.test(password) && /[A-Z]/.test(password),
        /\d/.test(password),
        /[^A-Za-z0-9]/.test(password),
      ].filter(Boolean).length;

export const STRENGTH_LABELS = ["Too short", "Weak", "Fair", "Good", "Strong"];
