import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Droplet, Dumbbell, Flame, Plus, Sparkles, Trophy, Utensils } from 'lucide-react'
import { useAppData } from '../lib/appData'
import { useCheckins, useEntries, useSaveEntry } from '../lib/queries'
import { useChallengePoints } from '../lib/points'
import { dayTotals, DAILY_MAX, displayName, fmt, latestMetric, round1, targetsFor } from '../lib/calc'
import { dayIndex, today } from '../lib/dates'
import { Avatar, Bar, DatePager, PageHeader, Ring } from '../components/ui'
import { EntrySheet } from '../components/EntrySheet'
import type { LogType } from '../lib/types'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Today() {
  const { me, group, members } = useAppData()
  const [date, setDate] = useState(today())
  const [sheet, setSheet] = useState<LogType | null>(null)
  const entries = useEntries(date, date)
  const checkins = useCheckins()
  const { points } = useChallengePoints(date)
  const quickWater = useSaveEntry()

  const byUser = useMemo(() => {
    const map: Record<string, ReturnType<typeof dayTotals>> = {}
    for (const m of members) map[m.id] = dayTotals((entries.data ?? []).filter((e) => e.user_id === m.id))
    return map
  }, [entries.data, members])

  const targetsByUser = useMemo(() => {
    const map: Record<string, ReturnType<typeof targetsFor>> = {}
    for (const m of members) map[m.id] = targetsFor(m, latestMetric(m, checkins.data ?? [], 'weight'))
    return map
  }, [members, checkins.data])

  const mine = byUser[me.id]
  const myTargets = targetsByUser[me.id]
  const remaining = myTargets.calories != null ? myTargets.calories - mine.calories : null
  const day = dayIndex(group.start_date, date)
  const totalDays = dayIndex(group.start_date, group.end_date)
  const todayPts = points[me.id]?.daily[date] ?? 0

  const ranked = [...members].sort((a, b) => (points[b.id]?.total ?? 0) - (points[a.id]?.total ?? 0))

  return (
    <div>
      <PageHeader
        subtitle={greeting()}
        title={displayName(me)}
        right={
          <div className="rounded-2xl bg-card px-3 py-2 text-right shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Challenge</p>
            <p className="text-sm font-extrabold">
              {day < 1 ? `Starts in ${1 - day}d` : day > totalDays ? 'Finished' : `Day ${day} / ${totalDays}`}
            </p>
          </div>
        }
      />

      <div className="space-y-4 px-4">
        <DatePager date={date} onChange={setDate} />

        {myTargets.missing.length > 0 && (
          <Link to="/profile" className="card flex items-center gap-3 bg-sun-soft">
            <Sparkles className="shrink-0 text-sun" size={22} />
            <p className="text-sm">
              <b>Finish your profile</b> to get your calorie, protein, carb and fat targets. Missing: {myTargets.missing.join(', ')}.
            </p>
          </Link>
        )}

        {/* Hero: my day */}
        <section className="card">
          <div className="flex items-center gap-5">
            <Ring value={mine.calories} max={myTargets.calories} size={136} stroke={13} color="text-brand" track="text-brand-soft">
              <Flame size={18} className="text-brand" />
              <span className="text-2xl font-extrabold leading-none">{fmt(remaining != null ? Math.abs(remaining) : mine.calories)}</span>
              <span className="mt-0.5 text-[11px] font-semibold text-muted">
                {remaining == null ? 'kcal eaten' : remaining >= 0 ? 'kcal left' : 'kcal over'}
              </span>
            </Ring>
            <div className="min-w-0 flex-1 space-y-3">
              <Metric icon={<Utensils size={14} />} label="Eaten" value={`${fmt(mine.calories)} / ${fmt(myTargets.calories)}`} unit="kcal" />
              <div>
                <Metric icon={<Droplet size={14} />} label="Water" value={`${round1(mine.water)} / ${myTargets.water}`} unit="L" />
                <div className="mt-1.5"><Bar value={mine.water} max={myTargets.water} color="bg-water" track="bg-water-soft" /></div>
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <MiniStat label="Burned" value={fmt(mine.burn)} unit="kcal" tone="bg-move-soft text-move" />
            <MiniStat label="Added sugar" value={fmt(mine.addedSugar, 1)} unit="g" tone={mine.addedSugar > 0 ? 'bg-sun-soft text-sun' : 'bg-leaf-soft text-leaf'} />
            <Link to="/habits" className="rounded-2xl bg-brand-soft px-2 py-2.5 text-brand">
              <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Points</p>
              <p className="text-lg font-extrabold leading-tight">
                {todayPts}<span className="text-xs font-semibold opacity-70">/{DAILY_MAX}</span>
              </p>
            </Link>
          </div>
          <Link to="/log" className="mt-2 block rounded-2xl bg-soft px-3 py-3">
            <div className="grid grid-cols-3 gap-3">
              <MacroTarget label="Protein" value={mine.protein} target={myTargets.protein} color="bg-leaf" track="bg-leaf-soft" />
              <MacroTarget label="Carbs" value={mine.carbs} target={myTargets.carbs} color="bg-sun" track="bg-sun-soft" />
              <MacroTarget label="Fat" value={mine.fat} target={myTargets.fat} color="bg-move" track="bg-move-soft" />
            </div>
          </Link>
          <Link to="/log" className="mt-2 grid grid-cols-3 gap-y-2 rounded-2xl bg-soft py-2 text-center">
            <Macro label="Natural sugar" value={mine.naturalSugar} digits={1} />
            <Macro label="Added sugar" value={mine.addedSugar} digits={1} />
            <Macro label="Total sugar" value={mine.totalSugar} digits={1} />
          </Link>
        </section>

        {/* Quick add */}
        <section className="grid grid-cols-4 gap-2">
          <QuickButton tone="bg-brand text-white" icon={<Utensils size={20} />} label="Meal" onClick={() => setSheet('Meal')} />
          <QuickButton
            tone="bg-water text-white"
            icon={<Droplet size={20} />}
            label={quickWater.isPending ? 'Adding…' : '+250 ml'}
            onClick={() => quickWater.mutate({ date, log_type: 'Water', water_l: 0.25, meal_activity: null })}
          />
          <QuickButton tone="bg-move text-white" icon={<Dumbbell size={20} />} label="Move" onClick={() => setSheet('Exercise')} />
          <QuickButton tone="bg-card text-ink shadow-card" icon={<Plus size={20} />} label="Water" onClick={() => setSheet('Water')} />
        </section>

        {/* Group dashboard */}
        <section>
          <div className="mb-2 mt-2 flex items-center justify-between px-1">
            <h2 className="text-lg font-extrabold">{group.name}</h2>
            <span className="flex items-center gap-1 text-xs font-semibold text-muted">
              <Trophy size={14} className="text-sun" /> total points
            </span>
          </div>
          <div className="space-y-3">
            {ranked.map((m, i) => {
              const t = byUser[m.id]
              const tg = targetsByUser[m.id]
              return (
                <div key={m.id} className="card">
                  <div className="flex items-center gap-3">
                    <Avatar profile={m} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">
                        {displayName(m)} {m.id === me.id && <span className="text-xs font-semibold text-muted">(you)</span>}
                      </p>
                      <p className="text-xs text-muted">{m.goal_type}</p>
                    </div>
                    <div className="text-right">
                      <p className="flex items-center justify-end gap-1 text-lg font-extrabold">
                        {i === 0 && (points[m.id]?.total ?? 0) > 0 && <span aria-label="Leader">👑</span>}
                        {points[m.id]?.total ?? 0}
                      </p>
                      <p className="text-[11px] font-semibold text-muted">pts</p>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    <Row label="Calories" value={`${fmt(t.calories)} / ${fmt(tg.calories)}`}>
                      <Bar value={t.calories} max={tg.calories} color={tg.calories && t.calories > tg.calories ? 'bg-sun' : 'bg-brand'} track="bg-brand-soft" />
                    </Row>
                    <Row label="Water" value={`${round1(t.water)} / ${tg.water} L`}>
                      <Bar value={t.water} max={tg.water} color="bg-water" track="bg-water-soft" />
                    </Row>
                  </div>
                  <div className="mt-3 flex gap-4 text-xs text-muted">
                    <span><b className="text-ink">{fmt(t.burn)}</b> kcal burned</span>
                    <span><b className="text-ink">{fmt(t.addedSugar, 1)}</b> g added sugar</span>
                    <span><b className="text-ink">{points[m.id]?.daily[date] ?? 0}</b> pts today</span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <EntrySheet open={sheet != null} onClose={() => setSheet(null)} date={date} type={sheet ?? 'Meal'} />
    </div>
  )
}

function Metric({ icon, label, value, unit }: { icon?: ReactNode; label: string; value: string; unit: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="flex items-center gap-1 text-xs font-semibold text-muted">{icon}{label}</span>
      <span className="truncate text-sm font-bold">
        {value} <span className="text-xs font-semibold text-muted">{unit}</span>
      </span>
    </div>
  )
}

function MiniStat({ label, value, unit, tone }: { label: string; value: string; unit: string; tone: string }) {
  return (
    <div className={`rounded-2xl px-2 py-2.5 ${tone}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{label}</p>
      <p className="text-lg font-extrabold leading-tight">
        {value}<span className="ml-0.5 text-xs font-semibold opacity-70">{unit}</span>
      </p>
    </div>
  )
}

function Macro({ label, value, digits = 0 }: { label: string; value: number; digits?: number }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="text-base font-extrabold leading-tight">
        {fmt(value, digits)}<span className="ml-0.5 text-xs font-semibold text-muted">g</span>
      </p>
    </div>
  )
}

function MacroTarget({ label, value, target, color, track }: { label: string; value: number; target: number | null; color: string; track: string }) {
  const left = target == null ? null : Math.round(target - value)
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="truncate text-base font-extrabold leading-tight">
        {fmt(value)}
        <span className="text-xs font-semibold text-muted"> / {fmt(target)} g</span>
      </p>
      <div className="mt-1.5"><Bar value={value} max={target} color={color} track={track} /></div>
      {left != null && (
        <p className="mt-1 text-[11px] font-semibold text-muted">{left >= 0 ? `${left} g left` : `${-left} g over`}</p>
      )}
    </div>
  )
}

function QuickButton({ icon, label, onClick, tone }: { icon: ReactNode; label: string; onClick: () => void; tone: string }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center gap-1 rounded-3xl py-3.5 text-xs font-bold transition active:scale-95 ${tone}`}>
      {icon}
      {label}
    </button>
  )
}

function Row({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="font-semibold text-muted">{label}</span>
        <span className="font-bold">{value}</span>
      </div>
      {children}
    </div>
  )
}
