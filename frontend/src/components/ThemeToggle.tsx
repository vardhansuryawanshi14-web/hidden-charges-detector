import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { setTheme, useTheme } from '@/lib/theme'

export function ThemeToggle() {
  const isDark = useTheme() === 'dark'
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme'
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-11"
      aria-label={label}
      title={label}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      <span className="relative grid size-5 place-items-center" aria-hidden="true">
        <Sun className="absolute size-5 scale-50 -rotate-90 opacity-0 transition-[opacity,scale,rotate] duration-200 dark:scale-100 dark:rotate-0 dark:opacity-100" />
        <Moon className="absolute size-5 transition-[opacity,scale,rotate] duration-200 dark:scale-50 dark:rotate-90 dark:opacity-0" />
      </span>
    </Button>
  )
}
