import { useEffect, useState } from 'react'
import { Droplet, Dumbbell, Sparkles, Trash2, Utensils } from 'lucide-react'
import { NumberField, Segmented, Sheet, ErrorNote, TextField } from './ui'
import { useDeleteEntry, useRecentFoods, useSaveEntry, type EntryInput } from '../lib/queries'
import { useNutrientLookup } from '../lib/nutrition'
import type { LogEntry, LogType } from '../lib/types'

export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Other'] as const
const WATER_PRESETS = [0.25, 0.5, 0.75, 1]

function mealForNow() {
  const h = new Date().getHours()
  if (h < 11) return 'Breakfast'
  if (h < 16) return 'Lunch'
  if (h < 18) return 'Snack'
  return 'Dinner'
}

function blank(date: string, type: LogType): EntryInput {
  return { date, log_type: type, meal_activity: type === 'Meal' ? mealForNow() : null, confirmed: true }
}

export function EntrySheet({
  open,
  onClose,
  date,
  type = 'Meal',
  entry,
}: {
  open: boolean
  onClose: () => void
  date: string
  type?: LogType
  entry?: LogEntry | null
}) {
  const [form, setForm] = useState<EntryInput>(blank(date, type))
  const save = useSaveEntry()
  const del = useDeleteEntry()
  const recent = useRecentFoods()
  const ai = useNutrientLookup()

  useEffect(() => {
    if (!open) return
    save.reset()
    ai.reset()
    setForm(entry ? { ...entry } : blank(date, type))
  }, [open, entry, date, type])

  const set = <K extends keyof EntryInput>(k: K, v: EntryInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const t = form.log_type

  async function getNutrients() {
    const { totals } = await ai.mutateAsync(form.details!.trim())
    setForm((f) => ({
      ...f,
      quantity: totals.grams,
      calories: totals.kcal,
      protein: totals.protein,
      carbs: totals.carbs,
      fat: totals.fat,
      total_sugar: totals.total_sugar,
      added_sugar: totals.added_sugar,
    }))
  }

  async function submit() {
    const { id: _id, user_id: _u, created_at: _c, ...clean } = form as EntryInput & Partial<LogEntry>
    await save.mutateAsync({ ...clean, id: entry?.id })
    onClose()
  }

  async function remove() {
    if (!entry) return
    await del.mutateAsync(entry.id)
    onClose()
  }

  const valid =
    t === 'Meal' ? !!form.details?.trim() : t === 'Water' ? (form.water_l ?? 0) > 0 : !!form.details?.trim() || (form.duration_min ?? 0) > 0

  return (
    <Sheet open={open} onClose={onClose} title={entry ? 'Edit entry' : 'Add to log'}>
      <div className="space-y-4">
        {!entry && (
          <Segmented<LogType>
            value={t}
            onChange={(v) => setForm(blank(form.date, v))}
            options={[
              { value: 'Meal', label: <><Utensils size={15} /> Meal</> },
              { value: 'Water', label: <><Droplet size={15} /> Water</> },
              { value: 'Exercise', label: <><Dumbbell size={15} /> Move</> },
            ]}
          />
        )}

        {t === 'Meal' && (
          <>
            <div className="flex flex-wrap gap-2">
              {MEALS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => set('meal_activity', m)}
                  className={`chip ${form.meal_activity === m ? 'bg-brand text-white' : 'bg-soft text-muted'}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <TextField
              label="Food / details"
              value={form.details}
              onChange={(v) => {
                set('details', v)
                ai.reset()
              }}
              placeholder="e.g. 2 idli + 1 katori sambar"
            />
            <button
              type="button"
              onClick={() => getNutrients().catch(() => {})}
              className="btn-ghost w-full py-3 text-brand"
              disabled={!form.details?.trim() || ai.isPending}
            >
              <Sparkles size={16} /> {ai.isPending ? 'Looking up…' : 'Get nutrients'}
            </button>
            <ErrorNote error={ai.error} />
            {ai.data && (
              <div className="rounded-2xl bg-soft px-4 py-3 text-sm">
                <ul className="space-y-1">
                  {ai.data.items.map((i, n) => (
                    <li key={n} className="flex justify-between gap-3">
                      <span className="min-w-0">
                        <span className="font-semibold capitalize">{i.name}</span> <span className="text-muted">{i.grams} g</span>
                        {i.estimated && <span className="ml-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[11px] font-bold text-brand">estimated</span>}
                      </span>
                      <span className="shrink-0 font-semibold">{Math.round(i.kcal)} kcal</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted">
                  Check the numbers below and adjust if needed · {ai.data.remaining} of {ai.data.limit} lookups left today
                </p>
              </div>
            )}
            {!entry && (recent.data?.length ?? 0) > 0 && (
              <div>
                <span className="label">Recent</span>
                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
                  {recent.data!.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          details: r.details,
                          quantity: r.quantity,
                          calories: r.calories,
                          protein: r.protein,
                          carbs: r.carbs,
                          fat: r.fat,
                          total_sugar: r.total_sugar,
                          added_sugar: r.added_sugar,
                        }))
                      }
                      className="chip shrink-0 bg-card text-ink shadow-card"
                    >
                      {r.details} {r.calories != null && <span className="text-muted">· {r.calories}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Calories" unit="kcal" value={form.calories} onChange={(v) => set('calories', v)} />
              <NumberField label="Quantity" unit="g/ml" value={form.quantity} onChange={(v) => set('quantity', v)} />
              <NumberField label="Protein" unit="g" value={form.protein} onChange={(v) => set('protein', v)} />
              <NumberField label="Carbs" unit="g" value={form.carbs} onChange={(v) => set('carbs', v)} />
              <NumberField label="Fat" unit="g" value={form.fat} onChange={(v) => set('fat', v)} />
              <NumberField label="Total sugar" unit="g" value={form.total_sugar} onChange={(v) => set('total_sugar', v)} />
              <NumberField label="Added sugar" unit="g" value={form.added_sugar} onChange={(v) => set('added_sugar', v)} />
            </div>
            <label className="flex items-center justify-between rounded-2xl bg-soft px-4 py-3">
              <span>
                <span className="block text-sm font-semibold">Confirmed</span>
                <span className="block text-xs text-muted">Turn off if this is a plan you haven't eaten yet</span>
              </span>
              <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--brand))]" checked={form.confirmed ?? true} onChange={(e) => set('confirmed', e.target.checked)} />
            </label>
          </>
        )}

        {t === 'Water' && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {WATER_PRESETS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => set('water_l', l)}
                  className={`rounded-2xl py-4 text-center font-bold transition ${form.water_l === l ? 'bg-water text-white' : 'bg-water-soft text-water'}`}
                >
                  <Droplet size={18} className="mx-auto mb-1" />
                  {l * 1000} ml
                </button>
              ))}
            </div>
            <NumberField label="Or custom amount" unit="L" value={form.water_l} onChange={(v) => set('water_l', v)} placeholder="0.33" />
          </>
        )}

        {t === 'Exercise' && (
          <>
            <TextField label="Activity" value={form.details} onChange={(v) => set('details', v)} placeholder="e.g. Brisk walk, yoga, rest day" />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Duration" unit="min" value={form.duration_min} onChange={(v) => set('duration_min', v)} />
              <NumberField label="Burn (est.)" unit="kcal" value={form.burn_kcal} onChange={(v) => set('burn_kcal', v)} />
            </div>
            <p className="text-xs text-muted">Exercise calories are estimates and aren't subtracted from food intake.</p>
          </>
        )}

        <TextField label="Notes" value={form.notes} onChange={(v) => set('notes', v)} placeholder="Optional" />

        <ErrorNote error={save.error || del.error} />
        <div className="flex gap-3">
          {entry && (
            <button type="button" onClick={remove} className="btn-ghost text-brand" disabled={del.isPending} aria-label="Delete entry">
              <Trash2 size={18} />
            </button>
          )}
          <button type="button" onClick={submit} className="btn-primary flex-1 py-3.5" disabled={!valid || save.isPending}>
            {save.isPending ? 'Saving…' : entry ? 'Save changes' : 'Add'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
