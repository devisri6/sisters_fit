import { useMemo, useState, type ReactNode } from 'react'
import { Droplet, Dumbbell, NotebookPen, Plus, Utensils } from 'lucide-react'
import { useAppData } from '../lib/appData'
import { useEntries } from '../lib/queries'
import { dayTotals, displayName, fmt, round1 } from '../lib/calc'
import { today } from '../lib/dates'
import { Avatar, DatePager, Empty, PageHeader } from '../components/ui'
import { EntrySheet, MEALS } from '../components/EntrySheet'
import type { LogEntry, LogType } from '../lib/types'

export default function Log() {
  const { me, members } = useAppData()
  const [date, setDate] = useState(today())
  const [who, setWho] = useState(me.id)
  const [editing, setEditing] = useState<LogEntry | null>(null)
  const [adding, setAdding] = useState<LogType | null>(null)
  const entries = useEntries(date, date)

  const list = useMemo(() => (entries.data ?? []).filter((e) => e.user_id === who), [entries.data, who])
  const totals = dayTotals(list)
  const isMine = who === me.id
  const person = members.find((m) => m.id === who) ?? me

  const meals = MEALS.map((m) => ({
    name: m,
    rows: list.filter((e) => e.log_type === 'Meal' && (e.meal_activity ?? 'Other') === m),
  })).filter((g) => g.rows.length > 0)
  const water = list.filter((e) => e.log_type === 'Water')
  const moves = list.filter((e) => e.log_type === 'Exercise')

  return (
    <div>
      <PageHeader subtitle={isMine ? 'Your daily log' : `${displayName(person)}'s log`} title="Log" />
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

        <DatePager date={date} onChange={setDate} />

        {entries.isLoading ? (
          <div className="card h-40 animate-pulse" />
        ) : list.length === 0 ? (
          <div className="card">
            <Empty
              icon={<NotebookPen size={28} />}
              title="Nothing logged yet"
              text={isMine ? 'Add your meals, water and movement for this day.' : `${displayName(person)} hasn't logged anything for this day.`}
              action={isMine && <button className="btn-primary" onClick={() => setAdding('Meal')}><Plus size={18} /> Add entry</button>}
            />
          </div>
        ) : (
          <>
            {meals.map((g) => (
              <Section
                key={g.name}
                icon={<Utensils size={16} />}
                tone="text-brand bg-brand-soft"
                title={g.name}
                meta={`${fmt(g.rows.reduce((s, r) => s + (r.calories ?? 0), 0))} kcal`}
              >
                {g.rows.map((e) => (
                  <EntryRow
                    key={e.id}
                    onClick={isMine ? () => setEditing(e) : undefined}
                    title={e.details ?? 'Meal'}
                    sub={[
                      e.quantity != null && `${fmt(e.quantity)} g/ml`,
                      e.protein != null && `P ${fmt(e.protein)}`,
                      e.carbs != null && `C ${fmt(e.carbs)}`,
                      e.fat != null && `F ${fmt(e.fat)}`,
                      (e.added_sugar ?? 0) > 0 && `+sugar ${fmt(e.added_sugar, 1)}g`,
                      !e.confirmed && 'planned',
                    ]}
                    value={e.calories != null ? `${fmt(e.calories)}` : '—'}
                    notes={e.notes}
                  />
                ))}
              </Section>
            ))}
            {water.length > 0 && (
              <Section icon={<Droplet size={16} />} tone="text-water bg-water-soft" title="Water" meta={`${round1(totals.water)} L`}>
                <div className="flex flex-wrap gap-2 p-3">
                  {water.map((e) => (
                    <button
                      key={e.id}
                      disabled={!isMine}
                      onClick={() => setEditing(e)}
                      className="chip bg-water-soft text-water"
                    >
                      {fmt((e.water_l ?? 0) * 1000)} ml
                    </button>
                  ))}
                </div>
              </Section>
            )}
            {moves.length > 0 && (
              <Section icon={<Dumbbell size={16} />} tone="text-move bg-move-soft" title="Movement" meta={`${fmt(totals.minutes)} min`}>
                {moves.map((e) => (
                  <EntryRow
                    key={e.id}
                    onClick={isMine ? () => setEditing(e) : undefined}
                    title={e.details ?? 'Exercise'}
                    sub={[e.duration_min != null && `${fmt(e.duration_min)} min`]}
                    value={e.burn_kcal != null ? `${fmt(e.burn_kcal)}` : '—'}
                    notes={e.notes}
                  />
                ))}
              </Section>
            )}
          </>
        )}
      </div>

      {isMine && (
        <button
          onClick={() => setAdding('Meal')}
          className="fixed bottom-24 right-[max(1rem,calc(50vw-14rem+1rem))] z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 transition active:scale-95"
          style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
          aria-label="Add entry"
        >
          <Plus size={26} />
        </button>
      )}

      <EntrySheet open={!!editing} onClose={() => setEditing(null)} date={date} entry={editing} />
      <EntrySheet open={adding != null} onClose={() => setAdding(null)} date={date} type={adding ?? 'Meal'} />
    </div>
  )
}

function Section({ icon, tone, title, meta, children }: { icon: ReactNode; tone: string; title: string; meta: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-3xl bg-card shadow-card">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className={`rounded-xl p-1.5 ${tone}`}>{icon}</span>
        <h3 className="flex-1 font-bold">{title}</h3>
        <span className="text-sm font-semibold text-muted">{meta}</span>
      </div>
      <div className="divide-y divide-line">{children}</div>
    </section>
  )
}

function EntryRow({
  title,
  sub,
  value,
  notes,
  onClick,
}: {
  title: string
  sub: (string | false | null | undefined)[]
  value: string
  notes: string | null
  onClick?: () => void
}) {
  const parts = sub.filter(Boolean) as string[]
  return (
    <button disabled={!onClick} onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left transition enabled:active:bg-soft">
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{title}</p>
        {parts.length > 0 && <p className="truncate text-xs text-muted">{parts.join(' · ')}</p>}
        {notes && <p className="truncate text-xs italic text-muted">{notes}</p>}
      </div>
      <span className="text-sm font-bold">{value}</span>
    </button>
  )
}
