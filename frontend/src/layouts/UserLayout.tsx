import { Calculator, History, LayoutDashboard, Scale, Upload, UserRound } from 'lucide-react'
import { SidebarShell } from '@/components/SidebarShell'

const ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/upload', label: 'Upload and analyze', icon: Upload },
  { to: '/history', label: 'History', icon: History },
  { to: '/compare', label: 'Compare', icon: Scale },
  { to: '/calculator', label: 'Cost calculator', icon: Calculator },
  { to: '/profile', label: 'Profile and settings', icon: UserRound },
]

export const UserLayout = () => <SidebarShell items={ITEMS} />
