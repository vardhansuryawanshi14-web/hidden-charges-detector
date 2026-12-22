// Google sign-in and the "confirm your email" link land here. supabase-js reads the tokens from the
// address by itself (detectSessionInUrl); this page waits for that, then moves the user on.
import { useEffect } from 'react'
import { Navigate } from 'react-router'
import { toast } from '@/lib/toast'
import { FullPageLoader } from '@/components/RouteGuards'
import { useAuth } from '@/context/AuthContext'
import { landingPage, takeReturnPage } from '@/lib/landing'
import { callbackParams } from '@/lib/supabase'

const urlError = callbackParams.get('error_description')
const kind = callbackParams.get('type')
const remembered = takeReturnPage() // read once, when the page loads (React dev mode renders twice)
const once = { id: 'auth-callback' } // React dev mode runs effects twice; one toast is enough.

export default function AuthCallback() {
  const auth = useAuth()

  useEffect(() => {
    if (urlError) toast.error('Sign-in did not finish', { ...once, description: urlError.replaceAll('+', ' ') })
    else if (auth.status === 'signed-in') toast.success(kind === 'signup' ? 'Email confirmed. Welcome to FeeLens AI.' : 'Signed in', once)
    // A blocked account was signed out on purpose; AuthContext already said so.
    else if (auth.status === 'signed-out' && !auth.blocked) toast.error('Sign-in did not finish', { ...once, description: 'The link may have expired. Try again.' })
  }, [auth.status])

  if (urlError || auth.status === 'signed-out') return <Navigate to="/login" replace />
  if (auth.status === 'loading') return <FullPageLoader />
  return <Navigate to={landingPage(auth.profile.role, remembered)} replace />
}
