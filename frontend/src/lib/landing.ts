// Which page opens after signing in: one rule for email login, Google login and password reset.
export type Role = "user" | "admin";

/** Pages admins never see: UserLayout sends them to the Overview instead. */
export const USER_ONLY = new Set([
  "/dashboard",
  "/upload",
  "/history",
  "/compare",
  "/calculator",
]);

const homePage = (role: Role) => (role === "admin" ? "/admin" : "/dashboard");

function mayOpen(path: string, role: Role) {
  const page = path.split(/[?#]/)[0]!.toLowerCase().replace(/\/+$/, "");
  return role === "admin"
    ? !USER_ONLY.has(page)
    : page !== "/admin" && !page.startsWith("/admin/");
}

/** The protected page a logged-out visitor opened directly (router state set by the route guard), if any. */
export function rememberedPage(state: unknown): string | null {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === "string" && /^\/(?!\/)/.test(from) ? from : null;
}

/** The remembered page if this role may open it, else the role's own start page. */
export const landingPage = (role: Role, remembered: string | null) =>
  remembered && mayOpen(remembered, role) ? remembered : homePage(role);

// Google sign-in leaves the site, so the remembered page waits in sessionStorage (this tab only).
const RETURN_KEY = "feelens:return-to";

export function keepReturnPage(page: string | null) {
  try {
    if (page) sessionStorage.setItem(RETURN_KEY, page);
    else sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // No storage: the role's start page opens instead.
  }
}

export function takeReturnPage(): string | null {
  try {
    const page = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return rememberedPage({ from: page });
  } catch {
    return null;
  }
}
