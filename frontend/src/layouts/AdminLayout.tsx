import { FolderOpen, LayoutDashboard, ListChecks, ScrollText, UserRound, Users } from 'lucide-react'
import { AppShell } from '@/components/AppSidebar'

// Admin navigation (author's decision 2026-12-22: admins see only these). Settings opens from the Overview page;
// Review & Correct is the "Needs review" tab of Analyses; an analysis opened from "Analyses" keeps that item active.
export const ADMIN_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/analyses', label: 'Analyses', icon: ListChecks, match: ['/analyses/'] },
  { to: '/admin/demo-documents', label: 'Demo Library', icon: FolderOpen },
  { to: '/admin/audit-log', label: 'Audit Log', icon: ScrollText },
  { to: '/profile', label: 'Profile', icon: UserRound },
]

export const AdminLayout = () => <AppShell items={ADMIN_ITEMS} admin />
