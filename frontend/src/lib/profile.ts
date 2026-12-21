import { useEffect, useState } from 'react'

export interface Profile {
  name: string
  email: string
  role: 'user' | 'admin'
  avatarUrl: string | null
}

type State = { status: 'loading' } | { status: 'signed-out' } | { status: 'ready'; profile: Profile }

/**
 * The logged-in person, from the Supabase session and their own `profiles` row (RLS lets each user read only their row).
 * Sign-in itself is wired in the next step; until then this reports "signed-out".
 */
export function useProfile(): State {
  const [state, setState] = useState<State>({ status: 'loading' })
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const { supabase } = await import('./supabase')
        const { data } = await supabase.auth.getSession()
        const user = data.session?.user
        if (!user) return active && setState({ status: 'signed-out' })
        const { data: row } = await supabase.from('profiles').select('full_name, avatar_url, role').eq('id', user.id).single()
        if (!active) return
        setState({
          status: 'ready',
          profile: {
            name: row?.full_name || user.email?.split('@')[0] || 'Account',
            email: user.email ?? '',
            role: row?.role === 'admin' ? 'admin' : 'user',
            avatarUrl: row?.avatar_url ?? null,
          },
        })
      } catch {
        if (active) setState({ status: 'signed-out' })
      }
    })()
    return () => {
      active = false
    }
  }, [])
  return state
}

/** "Vardhan Suryawanshi" -> "VS" */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('')
