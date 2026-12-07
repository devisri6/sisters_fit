import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ClipboardCheck, Heart, Trophy } from 'lucide-react'
import { useAppData } from '../lib/appData'
import { useEntries, useSaveHabit } from '../lib/queries'
import { useChallengePoints } from '../lib/points'
import { DAILY_MAX, dayTotals, displayName, fmt, HABITS, round1, WEEKLY_CHECKIN_POINTS, type HabitKey } from '../lib/calc'
import { parse, shift, today, weekStart } from '../lib/dates'
import { Avatar, DatePager, PageHeader, Segmented } from '../components/ui'
import { format } from 'date-fns'

export default function Habits() {
  const { me, members, group } = useAppData()
  const [date, setDate] = useState(today())
  const [board, setBoard] = useState<'week' | 'total'>('week')
  const { points, habits, checkins } = useChallengePoints(date)
  const save = useSaveHabit()
  const entries = useEntries(date, date)

  const myHabit = (habits.data ?? []).find((h) => h.user_id === me.id && h.date === date)
  const myTotals = dayTotals((entries.data ?? []).filter((e) => e.user_id === me.id))
  const mealCount = new Set((entries.data ?? []).filter((e) => e.user_id === me.id && e.log_type === 'Meal').map((e) => e.meal_activity)).size
  const inRange = date >= group.start_date && date <= group.end_date
  const ws = weekStart(date)
  const weekDone = (checkins.data ?? []).some((c) => c.user_id === me.id && c.week_start === ws && c.completed)

  const hints: Record<HabitKey, string> = {
    meals: mealCount ? `${mealCount} meal${mealCount > 1 ? 's' : ''} logged` : 'No meals logged yet',
    hydration: `${round1(myTotals.water)} / ${me.water_goal} L logged`,
    workout: myTotals.minutes ? `${fmt(myTotals.minutes)} min logged` : 'Rest days count when planned',
    no_sugar: `${fmt(myTotals.addedSugar, 1)} g added sugar logged`,
    checkin: myTotals.count ? `${myTotals.count} entries today` : 'Log something or confirm rest',
  }

  const dayPts = points[me.id]?.daily[date] ?? 0
  const week = Array.from({ length: 7 }, (_, i) => shift(ws, i))

  const ranked = useMemo(
    () => [...members].sort((a, b) => (points[b.id]?.[board === 'week' ? 'thisWeek' : 'total'] ?? 0) - (points[a.id]?.[board === 'week' ? 'thisWeek' : 'total'] ?? 0)),
    [members, points, board],
  )

  return (
    <div>
      <PageHeader subtitle={group.name} title="Habits" />
      <div className="space-y-4 px-4">
        <DatePager date={date} onChange={setDate} />

        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-extrabold">Daily checklist</h2>
            <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-extrabold text-brand">
              {dayPts} / {DAILY_MAX} pts
            </span>
          </div>
          {!inRange && (
            <p className="mb-3 rounded-2xl bg-sun-soft px-3 py-2 text-xs font-medium text-ink">
              This day is outside the challenge dates, so points won't count toward the total.
            </p>
          )}
          <ul className="space-y-2">
            {HABITS.map((h) => {
              const on = !!myHabit?.[h.key]
              return (
                <li key={h.key}>
                  <button
                    onClick={() => save.mutate({ date, [h.key]: !on })}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition active:scale-[0.99] ${on ? 'bg-leaf-soft' : 'bg-soft'}`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition ${
                        on ? 'border-leaf bg-leaf text-white' : 'border-line bg-card'
                      }`}
                    >
                      {on && <Check size={16} strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{h.label}</span>
                      <span className="block truncate text-xs text-muted">{hints[h.key]}</span>
                    </span>
                    <span className={`text-sm font-extrabold ${on ? 'text-leaf' : 'text-muted'}`}>+{h.points}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <Link
            to="/progress"
            className={`mt-2 flex items-center gap-3 rounded-2xl px-3 py-3 ${weekDone ? 'bg-leaf-soft' : 'bg-sun-soft'}`}
          >
            <ClipboardCheck size={22} className={weekDone ? 'text-leaf' : 'text-sun'} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Weekly check-in</span>
              <span className="block text-xs text-muted">
                {weekDone ? 'Done for this week 🎉' : 'Record weight and measurements on the Progress tab'}
              </span>
            </span>
            <span className={`text-sm font-extrabold ${weekDone ? 'text-leaf' : 'text-muted'}`}>+{WEEKLY_CHECKIN_POINTS}</span>
          </Link>
        </section>

        <section className="card">
          <div className="mb-3 flex items-center gap-2">
            <Trophy size={20} className="text-sun" />
            <h2 className="flex-1 font-extrabold">Leaderboard</h2>
          </div>
          <Segmented
            value={board}
            onChange={setBoard}
            options={[
              { value: 'week', label: 'This week' },
              { value: 'total', label: 'Whole challenge' },
            ]}
          />
          <ol className="mt-3 space-y-2">
            {ranked.map((m, i) => {
              const p = points[m.id]
              const val = board === 'week' ? p?.thisWeek ?? 0 : p?.total ?? 0
              return (
                <li key={m.id} className="rounded-2xl bg-soft px-3 py-3">
                  <div className="flex items-center gap-3">
                    <span className="w-5 text-center text-sm font-extrabold text-muted">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
                    <Avatar profile={m} size={32} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{displayName(m)}</span>
                    <span className="text-lg font-extrabold">{val}</span>
                  </div>
                  {board === 'week' && (
                    <div className="mt-2 grid grid-cols-7 gap-1 pl-8">
                      {week.map((d) => {
                        const pts = p?.daily[d] ?? 0
                        return (
                          <div key={d} className="text-center">
                            <div
                              className="mx-auto h-6 w-full rounded-lg bg-brand transition"
                              style={{ opacity: pts ? 0.25 + (0.75 * pts) / DAILY_MAX : 0.08 }}
                              title={`${pts} pts`}
                            />
                            <span className={`text-[10px] font-semibold ${d === date ? 'text-brand' : 'text-muted'}`}>
                              {format(parse(d), 'EEEEE')}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
          <p className="mt-3 text-xs text-muted">Weekly winner: highest habit points, with honest logging and consistency first.</p>
        </section>

        <section className="card space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <Heart size={18} className="text-brand" />
            <h2 className="font-extrabold">Ground rules</h2>
          </div>
          <p className="text-muted">Friendly accountability: no punishment workouts, skipped meals or compensating for food.</p>
          <p><b>No added sugar:</b> <span className="text-muted">avoid added sugar; log exceptions honestly without punishment.</span></p>
          <p><b>Missed calorie target:</b> <span className="text-muted">no penalty — resume the usual plan at the next meal or day.</span></p>
        </section>
      </div>
    </div>
  )
}
