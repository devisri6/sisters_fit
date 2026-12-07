import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronDown, ClipboardCheck, Scale, Trash2 } from 'lucide-react'
import { useAppData } from '../lib/appData'
import { useCheckins, useDeleteCheckin, useSaveCheckin } from '../lib/queries'
import { displayName, fmt, latestMetric, previousMetric, signed } from '../lib/calc'
import { short, today, weekStart, weeksBetween } from '../lib/dates'
import { Avatar, Empty, ErrorNote, PageHeader, Sheet, Stat, TextField } from '../components/ui'
import { MEASUREMENTS, type Metric, type WeeklyCheckin } from '../lib/types'

const LABELS: Record<Metric, string> = {
  weight: 'Weight',
  neck: 'Neck',
  chest: 'Chest',
  waist: 'Waist',
  abdomen: 'Abdomen',
  hips: 'Hips',
  arm: 'Arm',
  thigh: 'Thigh',
  calf: 'Calf',
}

export default function Progress() {
  const { me, members, group } = useAppData()
  const [who, setWho] = useState(me.id)
  const [editWeek, setEditWeek] = useState<string | null>(null)
  const checkins = useCheckins()
  const person = members.find((m) => m.id === who) ?? me
  const isMine = who === me.id

  const mine = useMemo(
    () => (checkins.data ?? []).filter((c) => c.user_id === who).sort((a, b) => b.week_start.localeCompare(a.week_start)),
    [checkins.data, who],
  )
  const all = checkins.data ?? []
  const current = latestMetric(person, all, 'weight')
  const start = person.starting_weight
  const thisWeek = weekStart(today())
  const thisWeekDone = mine.some((c) => c.week_start === thisWeek && c.completed)

  const chart = [...mine]
    .reverse()
    .filter((c) => c.weight != null)
    .map((c) => ({ week: short(c.week_start), weight: c.weight }))
  if (start != null && chart.length > 0) chart.unshift({ week: 'Start', weight: start })

  return (
    <div>
      <PageHeader subtitle={isMine ? 'Your weekly check-ins' : `${displayName(person)}'s check-ins`} title="Progress" />
      <div className="space-y-4 px-4">
        {members.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
            {members.map((m) => (
              <button
                key={m.id}
                onClick={() => setWho(m.id)}
                className={`chip flex shrink-0 items-center gap-2 pl-1.5 ${who === m.id ? 'bg-ink text-bg' : 'bg-card text-ink shadow-card'}`}
              >
                <Avatar profile={m} size={24} />
                {m.id === me.id ? 'Me' : displayName(m)}
              </button>
            ))}
          </div>
        )}

        {isMine && (
          <button
            onClick={() => setEditWeek(thisWeek)}
            className={`card flex w-full items-center gap-3 text-left ${thisWeekDone ? '' : 'bg-gradient-to-br from-brand to-[#f39a6b] text-white'}`}
          >
            <span className={`rounded-2xl p-3 ${thisWeekDone ? 'bg-leaf-soft text-leaf' : 'bg-white/20'}`}>
              <ClipboardCheck size={24} />
            </span>
            <span className="flex-1">
              <span className="block font-extrabold">{thisWeekDone ? 'This week is checked in ✓' : 'Weekly check-in'}</span>
              <span className={`block text-sm ${thisWeekDone ? 'text-muted' : 'text-white/85'}`}>
                Week of {short(thisWeek)} · {thisWeekDone ? 'tap to update' : 'weight + measurements, +3 pts'}
              </span>
            </span>
          </button>
        )}

        <section className="card">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Start" value={fmt(start, 1)} unit="kg" />
            <Stat label="Now" value={fmt(current, 1)} unit="kg" />
            <Stat label="Change" value={start != null && current != null ? signed(current - start) : '—'} unit="kg" />
          </div>
          {person.target_weight != null && current != null && (
            <p className="mt-3 text-sm text-muted">
              <b className="text-ink">{fmt(Math.abs(current - person.target_weight), 1)} kg</b> to target of {fmt(person.target_weight, 1)} kg
            </p>
          )}
          {chart.length >= 2 ? (
            <div className="-ml-3 mt-4 h-44">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
                  <XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} />
                  <YAxis
                    domain={['dataMin - 1', 'dataMax + 1']}
                    tickLine={false}
                    axisLine={false}
                    width={36}
                    tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }}
                    tickFormatter={(v: number) => v.toFixed(0)}
                  />
                  <Tooltip
                    contentStyle={{ background: 'rgb(var(--card))', border: '1px solid rgb(var(--line))', borderRadius: 12, fontSize: 12 }}
                    formatter={(v: number) => [`${v} kg`, 'Weight']}
                  />
                  {person.target_weight != null && (
                    <ReferenceLine y={person.target_weight} stroke="rgb(var(--leaf))" strokeDasharray="4 4" />
                  )}
                  <Line type="monotone" dataKey="weight" stroke="rgb(var(--brand))" strokeWidth={3} dot={{ r: 4, fill: 'rgb(var(--brand))' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-soft px-3 py-3 text-center text-sm text-muted">The weight chart appears after two weigh-ins.</p>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 font-extrabold">Latest measurements</h2>
          <div className="grid grid-cols-4 gap-2">
            {MEASUREMENTS.map((m) => (
              <div key={m} className="rounded-2xl bg-soft px-2 py-2 text-center">
                <p className="text-[11px] font-semibold text-muted">{LABELS[m]}</p>
                <p className="font-extrabold">{fmt(latestMetric(person, all, m), 1)}<span className="text-[10px] text-muted">in</span></p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-lg font-extrabold">History</h2>
          {mine.length === 0 ? (
            <div className="card">
              <Empty icon={<Scale size={28} />} title="No check-ins yet" text="Weigh in once a week under similar conditions, e.g. Monday morning." />
            </div>
          ) : (
            <div className="space-y-2">
              {mine.map((c) => (
                <HistoryRow key={c.id} c={c} all={all} person={person} onEdit={isMine ? () => setEditWeek(c.week_start) : undefined} />
              ))}
            </div>
          )}
        </section>

        {isMine && (
          <WeekPicker weeks={weeksBetween(group.start_date, group.end_date)} onPick={setEditWeek} done={new Set(mine.map((c) => c.week_start))} />
        )}
      </div>

      {isMine && <CheckinSheet week={editWeek} onClose={() => setEditWeek(null)} existing={mine.find((c) => c.week_start === editWeek)} all={all} />}
    </div>
  )
}

function HistoryRow({ c, all, person, onEdit }: { c: WeeklyCheckin; all: WeeklyCheckin[]; person: ReturnType<typeof useAppData>['me']; onEdit?: () => void }) {
  const [open, setOpen] = useState(false)
  const prevW = previousMetric(person, all, 'weight', c.week_start)
  const dW = c.weight != null && prevW != null ? c.weight - prevW : null
  return (
    <div className="card p-0">
      <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(!open)}>
        <div className="flex-1">
          <p className="font-bold">Week of {short(c.week_start)}</p>
          <p className="text-xs text-muted">{c.completed ? 'Completed' : 'Not marked complete'}</p>
        </div>
        <div className="text-right">
          <p className="font-extrabold">{fmt(c.weight, 1)} kg</p>
          <p className={`text-xs font-bold ${dW == null ? 'text-muted' : dW <= 0 ? 'text-leaf' : 'text-sun'}`}>{signed(dW)}</p>
        </div>
        <ChevronDown size={18} className={`text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-line px-4 pb-4 pt-3">
          <div className="grid grid-cols-4 gap-2">
            {MEASUREMENTS.map((m) => {
              const prev = previousMetric(person, all, m, c.week_start)
              const d = c[m] != null && prev != null ? c[m]! - prev : null
              return (
                <div key={m} className="rounded-xl bg-soft px-1.5 py-1.5 text-center">
                  <p className="text-[10px] font-semibold text-muted">{LABELS[m]}</p>
                  <p className="text-sm font-bold">{fmt(c[m], 1)}</p>
                  <p className={`text-[10px] font-bold ${d == null ? 'text-muted' : d <= 0 ? 'text-leaf' : 'text-sun'}`}>{signed(d)}</p>
                </div>
              )
            })}
          </div>
          {c.notes && <p className="mt-3 text-sm italic text-muted">{c.notes}</p>}
          {onEdit && (
            <button className="btn-ghost mt-3 w-full" onClick={onEdit}>
              Edit this week
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function WeekPicker({ weeks, onPick, done }: { weeks: string[]; onPick: (w: string) => void; done: Set<string> }) {
  return (
    <section className="card">
      <h2 className="mb-1 font-extrabold">Challenge weeks</h2>
      <p className="mb-3 text-xs text-muted">Missed one? Tap a week to fill it in.</p>
      <div className="flex flex-wrap gap-2">
        {weeks.map((w) => (
          <button key={w} onClick={() => onPick(w)} className={`chip ${done.has(w) ? 'bg-leaf-soft text-leaf' : 'bg-soft text-muted'}`}>
            {done.has(w) ? '✓ ' : ''}
            {short(w)}
          </button>
        ))}
      </div>
    </section>
  )
}

type Form = Partial<Record<Metric, number | null>> & { notes?: string | null; completed?: boolean }

function CheckinSheet({ week, onClose, existing, all }: { week: string | null; onClose: () => void; existing?: WeeklyCheckin; all: WeeklyCheckin[] }) {
  const { me } = useAppData()
  const save = useSaveCheckin()
  const del = useDeleteCheckin()
  const [form, setForm] = useState<Form>({})

  useEffect(() => {
    if (!week) return
    save.reset()
    setForm(existing ? { ...existing } : { completed: true })
    // Only reset when a different week opens.
  }, [week])

  if (!week) return null
  const metrics: Metric[] = ['weight', ...MEASUREMENTS]

  async function submit() {
    const payload: Partial<WeeklyCheckin> & { week_start: string } = { week_start: week!, notes: form.notes ?? null, completed: form.completed ?? true }
    for (const m of metrics) payload[m] = form[m] ?? null
    await save.mutateAsync(payload)
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={`Week of ${short(week)}`}>
      <div className="space-y-4">
        <p className="text-sm text-muted">Enter this week's numbers. “Previous” is filled from your latest earlier check-in. Measurements are in inches.</p>
        <div className="overflow-hidden rounded-3xl bg-card shadow-card">
          <div className="grid grid-cols-[1fr_4.5rem_6rem_3.5rem] items-center gap-2 border-b border-line px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
            <span />
            <span className="text-right">Previous</span>
            <span className="text-center">Current</span>
            <span className="text-right">Change</span>
          </div>
          {metrics.map((m) => {
            const prev = previousMetric(me, all, m, week)
            const cur = form[m] ?? null
            const d = cur != null && prev != null ? cur - prev : null
            return (
              <div key={m} className="grid grid-cols-[1fr_4.5rem_6rem_3.5rem] items-center gap-2 border-b border-line px-4 py-1.5 last:border-0">
                <span className="text-sm font-semibold">
                  {LABELS[m]} <span className="text-xs text-muted">{m === 'weight' ? 'kg' : 'in'}</span>
                </span>
                <span className="text-right text-sm text-muted">{fmt(prev, 1)}</span>
                <input
                  className="input px-2 py-2 text-center"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={cur ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, [m]: e.target.value === '' ? null : Number(e.target.value) }))}
                />
                <span className={`text-right text-sm font-bold ${d == null ? 'text-muted' : d <= 0 ? 'text-leaf' : 'text-sun'}`}>{signed(d)}</span>
              </div>
            )
          })}
        </div>
        <TextField label="Notes" value={form.notes} onChange={(v) => setForm((f) => ({ ...f, notes: v }))} placeholder="How did the week feel?" />
        <label className="flex items-center justify-between rounded-2xl bg-soft px-4 py-3">
          <span className="text-sm font-semibold">Check-in completed</span>
          <input
            type="checkbox"
            className="h-5 w-5 accent-[rgb(var(--brand))]"
            checked={form.completed ?? true}
            onChange={(e) => setForm((f) => ({ ...f, completed: e.target.checked }))}
          />
        </label>
        <ErrorNote error={save.error || del.error} />
        <div className="flex gap-3">
          {existing && (
            <button
              className="btn-ghost text-brand"
              aria-label="Delete check-in"
              onClick={async () => {
                await del.mutateAsync(existing.id)
                onClose()
              }}
            >
              <Trash2 size={18} />
            </button>
          )}
          <button className="btn-primary flex-1 py-3.5" onClick={submit} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save check-in'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
