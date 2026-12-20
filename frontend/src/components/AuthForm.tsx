import { Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const MIN_PASSWORD = 8

// UI only for now: the real Supabase calls are added in the next step.
const notConnected = () => toast.info('Accounts are not open yet', { description: 'You can try a demo without an account.' })

/** Sign in or sign up form: Google button, then email and password. */
export function AuthForm({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const signUp = mode === 'sign-up'
  const [errors, setErrors] = useState<Record<string, string>>({})

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | null
    const found: Record<string, string> = {}
    if (signUp && !field('name')?.value.trim()) found.name = 'Enter your name.'
    if (!field('email')?.checkValidity()) found.email = 'Enter an email address like name@example.com.'
    const password = field('password')?.value ?? ''
    if (!password) found.password = 'Enter your password.'
    else if (signUp && password.length < MIN_PASSWORD) found.password = `Use at least ${MIN_PASSWORD} characters.`
    setErrors(found)
    const firstWrong = Object.keys(found)[0]
    if (firstWrong) field(firstWrong)?.focus()
    else notConnected()
  }

  return (
    <div className="space-y-6">
      <Button type="button" variant="outline" size="lg" className="w-full" onClick={notConnected}>
        <GoogleMark /> Continue with Google
      </Button>

      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} noValidate className="space-y-5">
        {signUp && <Field name="name" label="Full name" autoComplete="name" error={errors.name} />}
        <Field name="email" label="Email" type="email" autoComplete="email" error={errors.email} />
        <PasswordField signUp={signUp} error={errors.password} />
        <Button type="submit" size="lg" className="w-full">
          {signUp ? 'Create account' : 'Sign in'}
        </Button>
      </form>
    </div>
  )
}

interface FieldProps extends React.ComponentProps<'input'> {
  name: string
  label: string
  error?: string
  hint?: string
  /** Shown on the right of the label. */
  aside?: React.ReactNode
  /** Shown inside the right end of the input. */
  inside?: React.ReactNode
}

function Field({ name, label, error, hint, aside, inside, ...input }: FieldProps) {
  const note = error ?? hint
  return (
    // The link in `aside` comes after the input in the HTML, so Tab goes email, password, then the link.
    <div className="relative space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <div className="relative">
        <Input
          id={name}
          name={name}
          required
          aria-invalid={!!error}
          aria-describedby={note ? `${name}-note` : undefined}
          className={inside ? 'pr-12' : undefined}
          {...input}
        />
        {inside}
      </div>
      {note && (
        <p id={`${name}-note`} role={error ? 'alert' : undefined} className={error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
          {note}
        </p>
      )}
      {aside}
    </div>
  )
}

function PasswordField({ signUp, error }: { signUp: boolean; error?: string }) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <Field
      name="password"
      label="Password"
      type={visible ? 'text' : 'password'}
      autoComplete={signUp ? 'new-password' : 'current-password'}
      error={error}
      hint={signUp ? `At least ${MIN_PASSWORD} characters.` : undefined}
      aside={
        !signUp && (
          <Link
            to="/forgot-password"
            className="absolute -top-2 right-0 rounded py-2 text-sm leading-none font-medium text-cyan-text underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Forgot password?
          </Link>
        )
      }
      inside={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute inset-y-0 right-0 size-11 text-muted-foreground"
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible(!visible)}
        >
          <Icon aria-hidden="true" />
        </Button>
      }
    />
  )
}

// One colour on purpose: the theme allows no other green, red or yellow.
const GoogleMark = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
    <path d="M12.24 10.29v3.63h5.14c-.22 1.35-1.57 3.96-5.14 3.96-3.1 0-5.62-2.56-5.62-5.72s2.53-5.72 5.62-5.72c1.76 0 2.94.75 3.61 1.4l2.46-2.37C16.73 3.99 14.69 3.1 12.24 3.1 7.2 3.1 3.12 7.17 3.12 12.16s4.08 9.06 9.12 9.06c5.26 0 8.75-3.7 8.75-8.91 0-.6-.06-1.06-.14-1.51z" />
  </svg>
)
