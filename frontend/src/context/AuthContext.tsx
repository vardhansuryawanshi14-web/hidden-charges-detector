// Who is logged in: the Supabase session plus the user's own `profiles` row (name, avatar, role, blocked).
// RLS lets each user read only their own profile row, so no backend call is needed here.
import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { toast } from '@/lib/toast'
import { keepReturnPage, type Role } from '@/lib/landing'
import { supabase } from '@/lib/supabase'

export interface Profile {
  name: string
  email: string
  role: Role
  avatarUrl: string | null
}

export type AuthState =
  | { status: 'loading' }
  // blocked: signed out because the account is blocked. afterSession: someone was signed in since the page loaded.
  | { status: 'signed-out'; blocked?: boolean; afterSession?: boolean }
  | { status: 'signed-in'; session: Session; profile: Profile }

/** One id for every "account is blocked" toast, so the profile check and the API never show it twice. */
export const BLOCKED_TOAST = { id: 'account-blocked' }

const AuthContext = createContext<AuthState>({ status: 'loading' })

export const useAuth = () => useContext(AuthContext)

// The Profile page calls reloadProfile() after saving a new name or photo, so the sidebar shows it at once.
const reloaders = new Set<() => void>()
export const reloadProfile = () => reloaders.forEach((reload) => reload())

/** Sign out: first leave for the landing page, so no route guard sees a protected page without a session. The
 *  signed-in pages (and the user data they hold in memory) are gone by then; Supabase clears the saved login. */
export function useSignOut() {
  const navigate = useNavigate()
  return async () => {
    keepReturnPage(null)
    await navigate('/', { replace: true })
    const { error } = await supabase.auth.signOut()
    if (error) toast.error('Could not sign out', { description: authMessage(error) })
    else toast.success('Signed out')
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined = not known yet, null = nobody signed in.
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const [version, setVersion] = useState(0)
  // True from the moment a blocked profile is found until the next sign-in, so /auth/callback knows why.
  const blocked = useRef(false)
  const hadSession = useRef(false)

  useEffect(() => {
    const reload = () => setVersion((v) => v + 1)
    reloaders.add(reload)
    return () => {
      reloaders.delete(reload)
    }
  }, [])

  useEffect(() => {
    // Fires once at start (INITIAL_SESSION) and on every sign-in, sign-out and token refresh.
    // No Supabase calls inside this callback (supabase-js can deadlock); the profile loads in the effect below.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (session === undefined) return
    if (!session) return setState({ status: 'signed-out', blocked: blocked.current, afterSession: hadSession.current })
    blocked.current = false
    hadSession.current = true
    // A new person: "loading" until their profile is read, so guards never see a stale "signed-out".
    // A reload for the same person keeps the page as it is while the new row loads.
    setState((prev) => (prev.status === 'signed-in' && prev.session.user.id === session.user.id ? prev : { status: 'loading' }))
    let active = true
    ;(async () => {
      const load = () =>
        supabase
          .from('profiles')
          .select('full_name, avatar_url, role, is_blocked')
          .eq('id', session.user.id)
          .maybeSingle()
      let { data: row, error } = await load()
      // The role decides which page opens, so a failed read gets a second try before falling back to "user".
      if (error && active) ({ data: row, error } = await load())
      if (!active) return
      if (row?.is_blocked) {
        blocked.current = true
        toast.error('This account is blocked', { ...BLOCKED_TOAST, description: 'Contact the site admin if you think this is a mistake.' })
        await supabase.auth.signOut()
        return
      }
      if (error) toast.error('Could not load your profile', { description: error.message })
      const meta = session.user.user_metadata
      setState({
        status: 'signed-in',
        session,
        profile: {
          name: row?.full_name || meta.full_name || meta.name || session.user.email?.split('@')[0] || 'Account',
          email: session.user.email ?? '',
          role: row?.role === 'admin' ? 'admin' : 'user',
          avatarUrl: row?.avatar_url || meta.avatar_url || meta.picture || null,
        },
      })
    })()
    return () => {
      active = false
    }
    // Reload the profile only when the person changes, not on every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, session === null, version])

  return <AuthContext value={state}>{children}</AuthContext>
}

/** "Vardhan Suryawanshi" -> "VS" */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('')

/** Plain-language text for a Supabase Auth error (codes: supabase.com/docs/guides/auth/debugging/error-codes). */
export function authMessage(error: { code?: string; message: string; status?: number }): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'Wrong email or password.'
    case 'email_not_confirmed':
      return 'Confirm your email first: open the link we sent you.'
    case 'user_banned':
      return 'This account is blocked.'
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Sign in instead.'
    case 'weak_password':
      return 'This password is too weak. Use a longer one with numbers and symbols.'
    case 'same_password':
      return 'Choose a password that is different from your old one.'
    case 'otp_expired':
      return 'That code is wrong or has expired. Check the latest email or send a new code.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a minute, then try again.'
    case 'signup_disabled':
      return 'New accounts are turned off right now.'
  }
  if (error.status === 0 || /fetch/i.test(error.message)) return 'Could not reach the login server. Check your connection.'
  return error.message
}
