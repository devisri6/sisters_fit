import { useState, type FormEvent } from 'react'
import { ArrowLeft, Mail, Sparkles } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { isNative } from '../lib/native'
import { ErrorNote } from '../components/ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  async function sendLink(e?: FormEvent) {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      // In the Android app a tapped link opens the browser, not the app, so the code is used instead.
      options: { emailRedirectTo: isNative ? undefined : window.location.origin, shouldCreateUser: true },
    })
    setBusy(false)
    if (error) setError(error)
    else setStep('code')
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setError(error)
  }

  return (
    <div className="pt-safe mx-auto flex min-h-screen max-w-md flex-col px-6 pb-10">
      <div className="relative mt-10 overflow-hidden rounded-[32px] bg-gradient-to-br from-brand to-[#f39a6b] p-7 text-white shadow-card">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15" />
        <div className="absolute -bottom-14 right-10 h-32 w-32 rounded-full bg-white/10" />
        <img src="/icon.svg" alt="" className="relative mb-5 h-14 w-14 rounded-2xl ring-4 ring-white/30" />
        <h1 className="relative text-3xl font-extrabold leading-tight">SistersFit</h1>
        <p className="relative mt-1 text-white/85">Eat well, drink water, move, and cheer each other on.</p>
      </div>

      {step === 'email' ? (
        <form onSubmit={sendLink} className="mt-8 space-y-4">
          <div>
            <h2 className="text-xl font-extrabold">Sign in</h2>
            <p className="text-sm text-muted">No password needed. We'll email you a {isNative ? 'sign-in code' : 'magic link and a code'}.</p>
          </div>
          <label className="block">
            <span className="label">Email</span>
            <input
              className="input"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <ErrorNote error={error} />
          <button className="btn-primary w-full py-3.5" disabled={busy || !email}>
            <Mail size={18} /> {busy ? 'Sending…' : isNative ? 'Email me a code' : 'Email me a sign-in link'}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-8 space-y-4">
          <button type="button" onClick={() => setStep('email')} className="flex items-center gap-1 text-sm font-semibold text-muted">
            <ArrowLeft size={16} /> Change email
          </button>
          <div>
            <h2 className="text-xl font-extrabold">Check your inbox</h2>
            <p className="text-sm text-muted">
              We sent an email to <b className="text-ink">{email}</b>.{' '}
              {isNative
                ? 'Type the code from the email below.'
                : 'Tap the link, or type the code from the email here. Using the code keeps you signed in inside the home-screen app.'}
            </p>
          </div>
          <label className="block">
            <span className="label">Code</span>
            <input
              className="input text-center text-2xl font-bold tracking-[0.4em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={10}
              placeholder="••••••"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <ErrorNote error={error} />
          <button className="btn-primary w-full py-3.5" disabled={busy || code.length < 6}>
            <Sparkles size={18} /> {busy ? 'Checking…' : 'Sign in'}
          </button>
          <button type="button" className="btn-ghost w-full" disabled={busy} onClick={() => sendLink()}>
            Resend email
          </button>
        </form>
      )}
    </div>
  )
}
