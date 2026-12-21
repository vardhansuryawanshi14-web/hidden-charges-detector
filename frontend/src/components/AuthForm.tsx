// Sign-in / sign-up form in the Stitch "feelens_ai_sign_in" style. UI only: Supabase calls come in the next step.
import { Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const MIN_PASSWORD = 8

const notConnected = () => toast.info('Accounts are not open yet', { description: 'You can try a demo without an account.' })

/** Google button, divider, then email and password. Checks the input before anything is sent. */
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
    <div className="flex flex-col gap-6">
      <Button type="button" variant="outline" size="lg" className="w-full bg-surface-high" onClick={notConnected}>
        <img src="/google-g.svg" alt="" width={18} height={18} /> Continue with Google
      </Button>

      <div className="flex items-center gap-3 text-label-sm text-faint">
        <span className="h-px flex-1 bg-border" />
        or continue with email
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {signUp && <Field name="name" label="Full name" autoComplete="name" placeholder="Your name" error={errors.name} />}
        <Field
          name="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="name@example.com"
          error={errors.email}
        />
        <PasswordField signUp={signUp} error={errors.password} />
        <Button type="submit" size="lg" className="mt-1 w-full">
          {signUp ? 'Create Account' : 'Sign In'}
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
  /** Shown inside the right end of the input. */
  inside?: React.ReactNode
}

function Field({ name, label, error, hint, inside, ...input }: FieldProps) {
  const note = error ?? hint
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name} className="text-label-md text-muted-foreground">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={name}
          name={name}
          required
          aria-invalid={!!error}
          aria-describedby={note ? `${name}-note` : undefined}
          className={cn('bg-background', inside && 'pr-12')}
          {...input}
        />
        {inside}
      </div>
      {note && (
        <p
          id={`${name}-note`}
          role={error ? 'alert' : undefined}
          className={cn('text-label-sm', error ? 'text-destructive' : 'text-faint')}
        >
          {note}
        </p>
      )}
    </div>
  )
}

function PasswordField({ signUp, error }: { signUp: boolean; error?: string }) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <div className="flex flex-col gap-1">
      <Field
        name="password"
        label="Password"
        type={visible ? 'text' : 'password'}
        autoComplete={signUp ? 'new-password' : 'current-password'}
        placeholder={signUp ? 'Choose a password' : 'Enter your password'}
        error={error}
        hint={signUp ? `At least ${MIN_PASSWORD} characters.` : undefined}
        inside={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute inset-y-0 right-0 my-auto size-11 text-faint hover:text-foreground"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible(!visible)}
          >
            <Icon aria-hidden="true" />
          </Button>
        }
      />
      {!signUp && (
        <Link
          to="/forgot-password"
          className="inline-flex min-h-8 items-center self-end rounded-sm text-label-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          Forgot password?
        </Link>
      )}
    </div>
  )
}
