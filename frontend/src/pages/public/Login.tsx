import { FileText, GraduationCap, Quote } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import { AuthForm } from '@/components/AuthForm'
import { FeePreviewCard } from '@/components/FeePreviewCard'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SignUpForm } from '@/pages/public/Register'

const TRUST_POINTS = [
  { icon: FileText, text: 'Reads any bank PDF' },
  { icon: Quote, text: 'Shows the exact page and quote' },
  { icon: GraduationCap, text: 'Free for students' },
]

const TAB = 'h-full rounded-lg text-base data-active:bg-primary-solid! data-active:text-primary-foreground!'

/** Sign in and sign up. The open tab follows the address: /login or /register. */
export default function Login() {
  const navigate = useNavigate()
  const tab = useLocation().pathname === '/register' ? '/register' : '/login'
  const signIn = tab === '/login'

  return (
    <div className="flex min-h-svh flex-col">
      <title>{`${signIn ? 'Sign in' : 'Sign up'} | Hidden Charges Detector`}</title>
      <header className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-5 sm:px-8">
        <Logo />
        <ThemeToggle />
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 items-start gap-x-16 gap-y-24 px-5 pt-6 pb-20 sm:px-8 lg:grid-cols-2 lg:pt-16">
        <section aria-label="Sign in or sign up" className="mx-auto w-full max-w-md lg:order-2">
          <div className="rounded-2xl border bg-card p-6 glow-brand sm:p-8">
            <h1 className="text-2xl font-bold tracking-tight">{signIn ? 'Welcome back' : 'Create your account'}</h1>
            <Tabs value={tab} onValueChange={(next) => navigate(next, { replace: true })} className="mt-6 gap-6">
              <TabsList className="h-12! w-full rounded-xl p-1">
                <TabsTrigger value="/login" className={TAB}>
                  Sign in
                </TabsTrigger>
                <TabsTrigger value="/register" className={TAB}>
                  Sign up
                </TabsTrigger>
              </TabsList>
              <TabsContent value="/login">
                <AuthForm mode="sign-in" />
              </TabsContent>
              <TabsContent value="/register">
                <SignUpForm />
              </TabsContent>
            </Tabs>
          </div>
        </section>

        <section aria-label="What you get">
          <p className="max-w-lg text-4xl leading-[1.08] font-extrabold tracking-[-0.03em] text-balance xl:text-5xl">
            Know what your loan <span className="text-brand">really costs</span>
          </p>
          <FeePreviewCard className="mt-20 max-lg:mx-auto lg:ml-10" />
          <ul className="mt-16 space-y-3">
            {TRUST_POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 font-medium">
                <Icon className="size-5 text-primary" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  )
}
