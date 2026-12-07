import { useMemo } from 'react'
import { useAppData } from './appData'
import { useCheckins, useHabits } from './queries'
import { habitPoints, WEEKLY_CHECKIN_POINTS } from './calc'
import { shift, weekStart } from './dates'

export interface MemberPoints {
  total: number
  thisWeek: number
  daily: Record<string, number>
}

/**
 * Challenge points within the group's date range (the Dashboard's Challenge Points column):
 * daily habits + 3 points for each completed weekly check-in.
 */
export function useChallengePoints(onDate: string) {
  const { group, members } = useAppData()
  const habits = useHabits(group.start_date, group.end_date)
  const checkins = useCheckins()

  const data = useMemo(() => {
    const thisWeek = weekStart(onDate)
    const weekEnd = shift(thisWeek, 6)
    const out: Record<string, MemberPoints> = {}
    for (const m of members) out[m.id] = { total: 0, thisWeek: 0, daily: {} }

    for (const h of habits.data ?? []) {
      const p = out[h.user_id]
      if (!p) continue
      const pts = habitPoints(h)
      p.total += pts
      p.daily[h.date] = pts
      if (h.date >= thisWeek && h.date <= weekEnd) p.thisWeek += pts
    }
    for (const c of checkins.data ?? []) {
      const p = out[c.user_id]
      if (!p || !c.completed || c.week_start > group.end_date || shift(c.week_start, 6) < group.start_date) continue
      p.total += WEEKLY_CHECKIN_POINTS
      if (c.week_start === thisWeek) p.thisWeek += WEEKLY_CHECKIN_POINTS
    }
    return out
  }, [habits.data, checkins.data, members, group, onDate])

  return { points: data, habits, checkins, loading: habits.isLoading || checkins.isLoading }
}
