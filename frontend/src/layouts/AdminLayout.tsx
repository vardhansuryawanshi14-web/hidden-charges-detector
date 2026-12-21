import { ClipboardCheck, FlaskConical, FolderOpen, LayoutDashboard, ListChecks, ScrollText, Settings, Users } from 'lucide-react'
import { AppShell } from '@/components/AppSidebar'

// Stitch admin navigation (darker sidebar, "Admin" tag). The review count badge is added when the page is connected.
const ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/analyses', label: 'Analyses', icon: ListChecks },
  { to: '/admin/review', label: 'Review & Correct', icon: ClipboardCheck },
  { to: '/admin/demo-documents', label: 'Demo Library', icon: FolderOpen },
  { to: '/admin/research', label: 'Research', icon: FlaskConical },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/audit-log', label: 'Audit Log', icon: ScrollText },
]

export const AdminLayout = () => <AppShell items={ITEMS} admin />
