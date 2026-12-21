// Password reset with a 6-digit code, rebuilt from the Stitch "feelens_ai_forgot_password" screen.
// One page, three steps: /forgot-password -> /verify-otp -> /reset-password.
// UI only: the Supabase calls (resetPasswordForEmail, verifyOtp, updateUser) are wired in the next step.
import { ArrowLeft, Check, Eye, EyeOff } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const STEPS = ['Email', 'Verify Code', 'New Password'] as const
const PATHS = ['/forgot-password', '/verify-otp', '/reset-password']
const MIN_PASSWORD = 8

export default function ForgotPassword() {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const step = Math.max(0, PATHS.indexOf(pathname))
  const email = (state as { email?: string } | null)?.email ?? ''
  const go = (next: number, nextEmail = email) => navigate(PATHS[next]!, { state: { email: nextEmail } })

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 px-5 py-10">
      <title>{`${STEPS[step]} | Reset password | FeeLens AI`}</title>
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <Logo />
      <main className="flex w-full max-w-md flex-col gap-6 rounded-xl border bg-card p-6 sm:p-8">
        <Stepper step={step} />
        {step === 0 && <EmailStep defaultEmail={email} onDone={(value) => go(1, value)} />}
        {step === 1 && <CodeStep email={email} onDone={() => go(2)} />}
        {step === 2 && <PasswordStep />}
        <Link
          to="/login"
          className="inline-flex min-h-10 items-center gap-1.5 self-center rounded-sm text-label-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to Login
        </Link>
      </main>
    </div>
  )
}

function Stepper({ step }: { step: number }) {
  return (
    <nav aria-label="Reset steps">
      <ol className="flex items-center gap-2">
        {STEPS.map((label, index) => {
          const done = index < step
          const current = index === step
          return (
            <li key={label} aria-current={current ? 'step' : undefined} className="flex flex-1 items-center gap-2 last:flex-none">
              <span
                className={cn(
                  'inline-flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-mono-sm',
                  done && 'border-transparent bg-primary text-primary-foreground',
                  current && 'border-primary text-primary-text',
                  !done && !current && 'text-faint',
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden="true" /> : index + 1}
              </span>
              <span className={cn('text-label-sm whitespace-nowrap', current ? 'text-foreground' : 'text-faint', !current && 'max-sm:sr-only')}>
                {label}
                {done && <span className="sr-only"> (done)</span>}
              </span>
              {index < STEPS.length - 1 && <span className="h-px min-w-4 flex-1 bg-border" aria-hidden="true" />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function EmailStep({ defaultEmail, onDone }: { defaultEmail: string; onDone: (email: string) => void }) {
  const [error, setError] = useState('')
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('email') as HTMLInputElement
    if (!input.checkValidity()) {
      setError('Enter an email address like name@example.com.')
      input.focus()
      return
    }
    toast.info('If this email is registered, a code has been sent.')
    onDone(input.value)
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-headline-lg font-semibold">Reset your password</h1>
        <p className="text-body-md text-muted-foreground">Enter your account email. We will send a 6-digit code.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email" className="text-label-md text-muted-foreground">
          Email address
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={defaultEmail}
          placeholder="name@example.com"
          aria-invalid={!!error}
          aria-describedby={error ? 'email-error' : undefined}
          className="bg-background"
        />
        {error && (
          <p id="email-error" role="alert" className="text-label-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <Button type="submit" size="lg">
        Send Verification Code
      </Button>
    </form>
  )
}

function CodeStep({ email, onDone }: { email: string; onDone: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [wait, setWait] = useState(60)
  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (code.length !== 6) return setError('Enter all 6 digits from the email.')
    onDone()
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-headline-lg font-semibold">Check your email</h1>
        <p className="text-body-md text-muted-foreground">
          Enter the 6-digit code sent to {email ? <span className="font-medium text-foreground">{email}</span> : 'your email'}.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="otp" className="sr-only">
          6-digit code
        </Label>
        <InputOTP
          id="otp"
          maxLength={6}
          value={code}
          onChange={(value) => {
            setCode(value)
            setError('')
          }}
          inputMode="numeric"
          pattern="^[0-9]*$"
          autoComplete="one-time-code"
          aria-invalid={!!error}
          containerClassName="justify-center"
        >
          <InputOTPGroup className="gap-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <InputOTPSlot key={i} index={i} className="size-12 rounded-lg! border bg-background font-mono text-headline-md" />
            ))}
          </InputOTPGroup>
        </InputOTP>
        {error && (
          <p role="alert" className="text-center text-label-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <Button type="submit" size="lg">
        Verify Code
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled={wait > 0}
        className="self-center text-label-md text-muted-foreground"
        onClick={() => {
          toast.info('If this email is registered, a new code has been sent.')
          setWait(60)
        }}
      >
        {wait > 0 ? `Resend code in 0:${String(wait).padStart(2, '0')}` : 'Resend code'}
      </Button>
    </form>
  )
}

/** 0-4: length, mixed case, a digit, a symbol. */
const strength = (password: string) =>
  password.length < MIN_PASSWORD
    ? Math.min(1, password.length)
    : 1 + [/[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length
const STRENGTH = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']

function PasswordStep() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const score = strength(password)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`)
    if (password !== confirm) return setError('The two passwords do not match.')
    setError('')
    toast.info('Accounts are not open yet', { description: 'Password reset is connected in the next step.' })
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-headline-lg font-semibold">Choose a new password</h1>
        <p className="text-body-md text-muted-foreground">At least {MIN_PASSWORD} characters. Mix letters, numbers and a symbol.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="new-password" className="text-label-md text-muted-foreground">
          New password
        </Label>
        <div className="relative">
          <Input
            id="new-password"
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="strength"
            className="bg-background pr-12"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute inset-y-0 right-0 my-auto size-11 text-faint"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
        <div className="flex items-center gap-3">
          <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={cn('h-1 rounded-full', n <= score ? (score >= 3 ? 'bg-primary' : 'bg-warning') : 'bg-surface-highest')} />
            ))}
          </div>
          <span id="strength" className="w-16 text-right text-label-sm text-muted-foreground">
            {password ? STRENGTH[score] : ''}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="confirm-password" className="text-label-md text-muted-foreground">
          Confirm password
        </Label>
        <Input
          id="confirm-password"
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="bg-background"
        />
      </div>
      {error && (
        <p role="alert" className="text-label-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg">
        Update Password
      </Button>
    </form>
  )
}
