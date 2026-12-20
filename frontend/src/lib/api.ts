const API_URL = import.meta.env.VITE_API_URL

/** The backend answered with an error. `message` is the backend's own "detail" text. */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit, headers: Headers): Promise<T> {
  // A JSON string body needs this header; FormData (file upload) sets its own.
  if (typeof init.body === 'string') headers.set('Content-Type', 'application/json')
  const response = await fetch(`${API_URL}${path}`, { ...init, headers })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(response.status, typeof body?.detail === 'string' ? body.detail : `Request failed (${response.status})`)
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

/** Call a public endpoint (no login, no token). */
export const publicApi = <T>(path: string, init: RequestInit = {}) => request<T>(path, init, new Headers(init.headers))

/** Call a protected endpoint: sends the logged-in user's Supabase token. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  // Loaded on demand, so public pages do not download the Supabase library.
  const { supabase } = await import('./supabase')
  const { data } = await supabase.auth.getSession()
  const headers = new Headers(init.headers)
  if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`)
  return request<T>(path, init, headers)
}

/** One row of GET /api/experiments (the columns the website uses). */
export interface Experiment {
  experiment: string
  method: 'regex' | 'prompting' | 'rag'
  dataset: 'real' | 'synthetic'
  accuracy: number
  config: { docs: number }
}
