// Credit: layout adapted from "Footer 2" by shadcnblocks (https://www.shadcnblocks.com), also listed on 21st.dev.
import { Link } from 'react-router'
import { Logo } from '@/components/Logo'

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { to: '/upload', label: 'Analyze a document' },
      { to: '/demo', label: 'Try a demo' },
      { to: '/about', label: 'How it works' },
    ],
  },
  {
    title: 'Project',
    links: [{ to: '/research', label: 'Research results' }],
  },
  {
    title: 'Account',
    links: [
      { to: '/login', label: 'Sign in' },
      { to: '/register', label: 'Sign up' },
    ],
  },
]

export function SiteFooter() {
  return (
    <footer className="border-t bg-background">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.6fr_repeat(3,1fr)]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">
            A B.Sc. Computer Science research project at the University of Mumbai.
          </p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="text-sm font-semibold">{column.title}</h2>
            <ul className="mt-2">
              {column.links.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-flex min-h-10 items-center rounded text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <p className="border-t py-6 text-sm text-muted-foreground">
          This is not financial advice. Always check the original document before you sign.
        </p>
      </div>
    </footer>
  )
}
