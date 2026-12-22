const API_URL = import.meta.env.VITE_API_URL;

/** The backend answered with an error. `message` is the backend's own "detail" text. */
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  init: RequestInit,
  headers: Headers,
): Promise<T> {
  // A JSON string body needs this header; FormData (file upload) sets its own.
  if (typeof init.body === "string")
    headers.set("Content-Type", "application/json");
  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      typeof body?.detail === "string"
        ? body.detail
        : `Request failed (${response.status})`,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

/** Call a public endpoint (no login, no token). */
export const publicApi = <T>(path: string, init: RequestInit = {}) =>
  request<T>(path, init, new Headers(init.headers));

/** Call a protected endpoint: sends the logged-in user's Supabase token. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  // Loaded on demand, so public pages do not download the Supabase library.
  const { supabase } = await import("./supabase");
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session)
    headers.set("Authorization", `Bearer ${data.session.access_token}`);
  try {
    return await request<T>(path, init, headers);
  } catch (error) {
    // Blocked while signed in: the backend refuses every call, so end the session with a clear message.
    if (
      error instanceof ApiError &&
      error.status === 403 &&
      error.message === "This account is blocked"
    ) {
      const { toast } = await import("sonner");
      await supabase.auth.signOut();
      toast.error("This account is blocked", {
        id: "account-blocked", // same id as BLOCKED_TOAST in AuthContext: shown once
        description: "You have been signed out.",
      });
    }
    throw error;
  }
}
