import { History, LayoutDashboard, Scale, Upload, UserRound } from 'lucide-react'
import { Navigate, useLocation } from 'react-router'
import { AppShell } from '@/components/AppSidebar'
import { AssistantWidget } from '@/components/AssistantWidget'
import { useAuth } from '@/context/AuthContext'
import { ADMIN_ITEMS } from '@/layouts/AdminLayout'

// Stitch user navigation. Results and the cost calculator open from an analysis; the FeeLens Assistant chat
// widget (bottom right) is on every user page and stays open between pages.
const ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/upload', label: 'Upload', icon: Upload },
  { to: '/history', label: 'History', icon: History, match: ['/analyses/'] },
  { to: '/compare', label: 'Compare', icon: Scale },
  { to: '/profile', label: 'Profile', icon: UserRound },
]
const RAIL = /^\/analyses\/[^/]+(\/ask)?$/

// Admins never see the user pages: those addresses send them to the admin Overview (so every "go to the
// dashboard" link and the login redirect land there). Shared pages (Profile, an analysis) get the admin sidebar.
const USER_ONLY = new Set(['/dashboard', '/upload', '/history', '/compare'])

export function UserLayout() {
  const auth = useAuth()
  const { pathname } = useLocation()
  if (auth.status === 'signed-in' && auth.profile.role === 'admin') {
    if (USER_ONLY.has(pathname.replace(/\/$/, ''))) return <Navigate to="/admin" replace />
    return <AppShell items={ADMIN_ITEMS} admin railPaths={RAIL} />
  }
  return (
    <>
      <AppShell items={ITEMS} railPaths={RAIL} spaceForWidget />
      <AssistantWidget />
    </>
  )
}
