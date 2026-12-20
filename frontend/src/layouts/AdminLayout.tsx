import { ChartColumn, FileSearch, FlaskConical, Library, PencilLine, Settings, Users } from 'lucide-react'
import { SidebarShell } from '@/components/SidebarShell'

const ITEMS = [
  { to: '/admin', label: 'Admin dashboard', icon: ChartColumn },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/analyses', label: 'All analyses', icon: FileSearch },
  { to: '/admin/review', label: 'Review and correct', icon: PencilLine },
  { to: '/admin/demo-documents', label: 'Demo library', icon: Library },
  { to: '/admin/research', label: 'Research results', icon: FlaskConical },
  { to: '/admin/settings', label: 'System settings', icon: Settings },
]

export const AdminLayout = () => <SidebarShell items={ITEMS} admin />
