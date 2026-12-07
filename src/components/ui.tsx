import { useEffect, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { avatarColor, displayName } from '../lib/calc'
import { pushSheet } from '../lib/native'
import { dayLabel, shift, today } from '../lib/dates'
import type { Profile } from '../lib/types'

export function Splash({ message }: { message?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <img src="/icon.svg" alt="" className="h-16 w-16 animate-pulse rounded-2xl" />
      {message && <p className="max-w-xs text-sm text-muted">{message}</p>}
    </div>
  )
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <header className="pt-safe flex items-end justify-between gap-3 px-5 pb-3">
      <div className="min-w-0">
        {subtitle && <p className="text-sm font-medium text-muted">{subtitle}</p>}
        <h1 className="truncate text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
      </div>
      {right}
    </header>
  )
}

export function Avatar({ profile, size = 36 }: { profile: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_color'>; size?: number }) {
  const name = displayName(profile)
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ width: size, height: size, background: avatarColor(profile), fontSize: size * 0.42 }}
      aria-hidden
    >
      {name.charAt(0).toUpperCase()}
    </span>
  )
}

/** Circular progress ring. value/max may exceed 1; the ring caps at full and turns to `over` color. */
export function Ring({
  value,
  max,
  size = 120,
  stroke = 12,
  color,
  track,
  children,
}: {
  value: number
  max: number | null
  size?: number
  stroke?: number
  color: string
  track: string
  children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = max ? Math.min(1, Math.max(0, value / max)) : 0
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={track} stroke="currentColor" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          stroke="currentColor"
          className={`${color} transition-[stroke-dashoffset] duration-700 ease-out`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

export function Bar({ value, max, color, track = 'bg-soft' }: { value: number; max: number | null; color: string; track?: string }) {
  const pct = max ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full ${track}`}>
      <div className={`h-full rounded-full ${color} transition-[width] duration-700 ease-out`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: readonly { value: T; label: ReactNode }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex gap-1 rounded-2xl bg-soft p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-sm font-semibold transition ${
            value === o.value ? 'bg-card text-ink shadow-card' : 'text-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  unit,
  step = 'any',
  placeholder,
}: {
  label: string
  value: number | null | undefined
  onChange: (v: number | null) => void
  unit?: string
  step?: string
  placeholder?: string
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <input
          className="input pr-12"
          type="number"
          inputMode="decimal"
          step={step}
          placeholder={placeholder}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
        {unit && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">{unit}</span>}
      </div>
    </label>
  )
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string
  value: string | null | undefined
  onChange: (v: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" type={type} placeholder={placeholder} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** Bottom sheet modal, the natural pattern for forms on a phone. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => (open ? pushSheet(onClose) : undefined), [open, onClose])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 animate-[fade_.2s_ease-out] bg-black/40" onClick={onClose} />
      <div
        role="dialog"
        aria-label={title}
        className="pb-safe relative max-h-[92vh] w-full max-w-md animate-[rise_.25s_ease-out] overflow-y-auto rounded-t-[28px] bg-bg px-5 pt-3"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-extrabold">{title}</h2>
          <button onClick={onClose} className="rounded-full bg-soft p-2 text-muted" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
        <div className="h-4" />
      </div>
      <style>{`@keyframes rise{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}@keyframes fade{from{opacity:0}}`}</style>
    </div>
  )
}

export function DatePager({ date, onChange, min, max }: { date: string; onChange: (d: string) => void; min?: string; max?: string }) {
  const atMin = min ? date <= min : false
  const atMax = max ? date >= max : false
  return (
    <div className="flex items-center justify-between rounded-2xl bg-card p-1.5 shadow-card">
      <button className="rounded-xl p-2 text-muted disabled:opacity-30" disabled={atMin} onClick={() => onChange(shift(date, -1))} aria-label="Previous day">
        <ChevronLeft size={20} />
      </button>
      <label className="relative flex-1 text-center">
        <span className="text-[15px] font-bold">{dayLabel(date)}</span>
        {date !== today() && (
          <button
            className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand"
            onClick={(e) => {
              e.preventDefault()
              onChange(today())
            }}
          >
            Today
          </button>
        )}
        <input
          type="date"
          className="absolute inset-0 opacity-0"
          value={date}
          min={min}
          max={max}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          aria-label="Pick a date"
        />
      </label>
      <button className="rounded-xl p-2 text-muted disabled:opacity-30" disabled={atMax} onClick={() => onChange(shift(date, 1))} aria-label="Next day">
        <ChevronRight size={20} />
      </button>
    </div>
  )
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <div className="mb-1 rounded-3xl bg-soft p-4 text-muted">{icon}</div>
      <p className="font-bold">{title}</p>
      {text && <p className="max-w-xs text-sm text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null
  return <p className="rounded-2xl bg-brand-soft px-3 py-2 text-sm font-medium text-brand">{(error as Error).message ?? String(error)}</p>
}

export function Stat({ label, value, unit }: { label: string; value: ReactNode; unit?: string }) {
  return (
    <div className="rounded-2xl bg-soft px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="text-lg font-extrabold leading-tight">
        {value}
        {unit && <span className="ml-0.5 text-xs font-semibold text-muted">{unit}</span>}
      </p>
    </div>
  )
}
