import { useState } from 'react'
import { Info } from 'lucide-react'
import { fmt, PROTEIN_PER_KG, type Targets } from '../lib/calc'
import type { GoalType } from '../lib/types'
import { Segmented, Stat } from './ui'

export const ACTIVITY = [
  { value: 1.2, label: 'Sedentary', hint: 'Desk job, little exercise' },
  { value: 1.375, label: 'Light', hint: '1–3 workouts a week' },
  { value: 1.55, label: 'Moderate', hint: '4–5 workouts a week' },
  { value: 1.725, label: 'Very active', hint: '6–7 hard sessions a week' },
] as const

const MACROS = [
  { key: 'protein', label: 'Protein', kcalPerG: 4, color: 'bg-leaf', text: 'text-leaf', why: `${PROTEIN_PER_KG} g per kg body weight, to keep muscle while you lose fat` },
  { key: 'carbs', label: 'Carbs', kcalPerG: 4, color: 'bg-sun', text: 'text-sun', why: 'Fuel for lifting and running. Rice, roti, oats, fruit, potatoes' },
  { key: 'fat', label: 'Fat', kcalPerG: 9, color: 'bg-move', text: 'text-move', why: 'For hormones and recovery. Nuts, ghee, oil, paneer, eggs' },
] as const

/** Daily calorie target with its protein / carbs / fat split, explained in plain words. */
export function TargetsCard({ targets: t, goal, title = 'Your daily targets' }: { targets: Targets; goal: GoalType; title?: string }) {
  const ready = t.calories != null && t.carbs != null && t.fat != null && t.protein != null
  const kcal = (k: (typeof MACROS)[number]) => (t[k.key] ?? 0) * k.kcalPerG
  const total = MACROS.reduce((s, k) => s + kcal(k), 0) || 1

  return (
    <section className="card">
      <h2 className="font-extrabold">{title}</h2>
      {!ready ? (
        <p className="mt-2 rounded-2xl bg-soft px-3 py-3 text-sm text-muted">
          Add your {t.missing.join(', ')} to see your calories, protein, carbs and fat.
        </p>
      ) : (
        <>
          <div className="mt-2 flex items-end justify-between gap-3">
            <p className="text-4xl font-extrabold leading-none tracking-tight">
              {fmt(t.calories)}
              <span className="ml-1 text-base font-semibold text-muted">kcal / day</span>
            </p>
          </div>
          <p className="mt-1 text-xs text-muted">
            Maintenance {fmt(t.tdee)} kcal
            {t.adjustment ? ` ${t.adjustment < 0 ? '−' : '+'} ${fmt(Math.abs(t.adjustment))} ${t.adjustment < 0 ? 'deficit' : 'surplus'}` : ''}
            {goal === 'Weight loss' && t.adjustment ? ` ≈ ${fmt((Math.abs(t.adjustment) * 7) / 7700, 2)} kg/week` : ''}
          </p>

          {/* Split bar */}
          <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-soft">
            {MACROS.map((k) => (
              <div key={k.key} className={k.color} style={{ width: `${(kcal(k) / total) * 100}%` }} />
            ))}
          </div>

          <div className="mt-3 divide-y divide-line">
            {MACROS.map((k) => (
              <div key={k.key} className="flex items-center gap-3 py-2.5">
                <span className={`h-3 w-3 shrink-0 rounded-full ${k.color}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">
                    {k.label} <span className="font-semibold text-muted">· {Math.round((kcal(k) / total) * 100)}%</span>
                  </p>
                  <p className="text-xs text-muted">{k.why}</p>
                </div>
                <p className={`text-xl font-extrabold ${k.text}`}>
                  {fmt(t[k.key])}
                  <span className="ml-0.5 text-xs font-semibold text-muted">g</span>
                </p>
              </div>
            ))}
          </div>

          <div className="mt-2 rounded-2xl bg-soft px-3 py-2.5 text-xs">
            <p className="font-bold">Spread over 3 meals + 1 snack</p>
            <p className="mt-0.5 text-muted">
              Each meal ≈ <b className="text-ink">{fmt(t.protein! * 0.28)} g</b> protein · {fmt(t.carbs! * 0.28)} g carbs ·{' '}
              {fmt(t.fat! * 0.28)} g fat. Snack ≈ {fmt(t.protein! * 0.16)} g protein.
            </p>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <Stat label="Water" value={fmt(t.water, 1)} unit="L" />
            <Stat label="BMR" value={fmt(t.bmr)} unit="kcal" />
            <Stat label="Weight" value={fmt(t.weight, 1)} unit="kg" />
          </div>
        </>
      )}
      <p className="mt-3 flex gap-2 text-xs text-muted">
        <Info size={14} className="mt-0.5 shrink-0" />
        Estimates only (Mifflin–St Jeor). Deficit capped at 500 kcal/day, surplus at 300. If a target seems unusually low, or you're pregnant,
        have a medical condition or a history of disordered eating, please get qualified advice.
      </p>
    </section>
  )
}

export function ActivityPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <span className="label">Activity level</span>
      <div className="grid grid-cols-2 gap-2">
        {ACTIVITY.map((a) => (
          <button
            key={a.value}
            type="button"
            onClick={() => onChange(a.value)}
            className={`rounded-2xl px-3 py-2.5 text-left transition ${value === a.value ? 'bg-brand text-white' : 'bg-soft'}`}
          >
            <span className="block text-sm font-bold">{a.label}</span>
            <span className={`text-xs ${value === a.value ? 'text-white/80' : 'text-muted'}`}>{a.hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Height in cm, typed either as cm or as feet + inches. */
export function HeightField({ value, onChange }: { value: number | null; onChange: (cm: number | null) => void }) {
  const [unit, setUnit] = useState<'ft' | 'cm'>('ft')
  const totalIn = value == null ? null : value / 2.54
  const [ft, setFt] = useState(totalIn == null ? '' : String(Math.floor(totalIn / 12)))
  const [inch, setInch] = useState(totalIn == null ? '' : String(Math.round(totalIn - Math.floor(totalIn / 12) * 12)))

  function fromFeet(f: string, i: string) {
    setFt(f)
    setInch(i)
    if (f === '') return onChange(null)
    onChange(Math.round((Number(f) * 12 + Number(i || 0)) * 2.54 * 10) / 10)
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="label mb-0">Height</span>
        <div className="w-28">
          <Segmented value={unit} onChange={setUnit} options={[{ value: 'ft', label: 'ft/in' }, { value: 'cm', label: 'cm' }]} />
        </div>
      </div>
      {unit === 'cm' ? (
        <Num value={value == null ? '' : String(value)} unit="cm" onChange={(v) => onChange(v === '' ? null : Number(v))} label="Height in cm" />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Num value={ft} unit="ft" onChange={(v) => fromFeet(v, inch)} label="Feet" />
          <Num value={inch} unit="in" onChange={(v) => fromFeet(ft, v)} label="Inches" />
        </div>
      )}
    </div>
  )
}

function Num({ value, unit, onChange, label }: { value: string; unit: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative">
      <input
        className="input pr-10"
        type="number"
        inputMode="decimal"
        step="any"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">{unit}</span>
    </div>
  )
}
