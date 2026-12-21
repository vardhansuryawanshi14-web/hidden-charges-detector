import { ClipboardCheck, FlaskConical, FolderOpen, LayoutDashboard, ListChecks, ScrollText, Settings, Users } from 'lucide-react'
import { AppShell } from '@/components/AppSidebar'

// Admin navigation: the author's five main items first, then the other admin tools (kept so no page is lost).
const ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/analyses', label: 'Analyses', icon: ListChecks },
  { to: '/admin/demo-documents', label: 'Demo Library', icon: FolderOpen },
  { to: '/admin/audit-log', label: 'Audit Log', icon: ScrollText },
  { to: '/admin/review', label: 'Review & Correct', icon: ClipboardCheck },
  { to: '/admin/research', label: 'Research', icon: FlaskConical },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

export const AdminLayout = () => <AppShell items={ITEMS} admin />
