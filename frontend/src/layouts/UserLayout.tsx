import { History, LayoutDashboard, Scale, Upload, UserRound } from 'lucide-react'
import { AppShell } from '@/components/AppSidebar'

// Stitch user navigation. Results, Ask the document and the cost calculator open from an analysis.
const ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/upload', label: 'Upload', icon: Upload },
  { to: '/history', label: 'History', icon: History, match: ['/analyses/'] },
  { to: '/compare', label: 'Compare', icon: Scale },
  { to: '/profile', label: 'Profile', icon: UserRound },
]

export const UserLayout = () => <AppShell items={ITEMS} railPaths={/^\/analyses\/[^/]+(\/ask)?$/} />
