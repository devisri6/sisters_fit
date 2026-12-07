import type { HabitLog, LogEntry, Metric, Profile, WeeklyCheckin } from './types'

/**
 * Formulas mirror the SistersFit spreadsheet (Profiles & Goals tab).
 * BMR uses Mifflin–St Jeor; deficit is capped at 500 kcal/day and surplus at 300 kcal/day.
 */

/** Latest check-in value for a metric, by week. Falls back to starting weight for weight. */
export function latestMetric(profile: Profile, checkins: WeeklyCheckin[], metric: Metric): number | null {
  const mine = checkins
    .filter((c) => c.user_id === profile.id && c[metric] != null)
    .sort((a, b) => a.week_start.localeCompare(b.week_start))
  const last = mine[mine.length - 1]
  if (last) return last[metric]
  return metric === 'weight' ? profile.starting_weight : null
}

/** The latest value recorded before a given week (the sheet's "Previous" columns). */
export function previousMetric(
  profile: Profile,
  checkins: WeeklyCheckin[],
  metric: Metric,
  beforeWeek: string,
): number | null {
  const earlier = checkins
    .filter((c) => c.user_id === profile.id && c.week_start < beforeWeek && c[metric] != null)
    .sort((a, b) => a.week_start.localeCompare(b.week_start))
  const last = earlier[earlier.length - 1]
  if (last) return last[metric]
  return metric === 'weight' ? profile.starting_weight : null
}

export interface Targets {
  weight: number | null
  bmr: number | null
  tdee: number | null
  calories: number | null
  /** Calories added (+) or removed (−) from maintenance to reach the calorie target. */
  adjustment: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  water: number
  missing: string[]
}

/** Grams of protein per kg of body weight. Enough to keep muscle while losing fat when lifting. */
export const PROTEIN_PER_KG = 1.6
/** Share of calories from fat, with a floor so it never drops too low for hormones and recovery. */
export const FAT_SHARE = 0.27
export const FAT_MIN_PER_KG = 0.6

/**
 * Splits a calorie target into protein (by body weight), fat (share of calories) and carbs (the rest).
 * Carbs get whatever is left because they fuel lifting and running.
 */
export function macroTargets(calories: number | null, weight: number | null) {
  const protein = weight == null ? null : Math.round(weight * PROTEIN_PER_KG)
  if (calories == null || weight == null || protein == null) return { protein, carbs: null, fat: null }
  const fat = Math.round(Math.max((calories * FAT_SHARE) / 9, weight * FAT_MIN_PER_KG))
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4))
  return { protein, carbs, fat }
}

export function targetsFor(profile: Profile, weight: number | null): Targets {
  const missing: string[] = []
  if (profile.age == null) missing.push('age')
  if (profile.height_cm == null) missing.push('height')
  if (weight == null) missing.push('weight')
  if (!profile.sex) missing.push('sex')

  const bmr =
    missing.length === 0
      ? 10 * weight! + 6.25 * profile.height_cm! - 5 * profile.age! + (profile.sex === 'M' ? 5 : -161)
      : null
  const tdee = bmr == null ? null : bmr * profile.activity_factor
  const delta = Math.max(0, ((profile.weekly_goal ?? 0) * 7700) / 7)
  let calories: number | null = null
  if (tdee != null) {
    if (profile.goal_type === 'Weight loss') calories = tdee - Math.min(500, delta)
    else if (profile.goal_type === 'Weight gain') calories = tdee + Math.min(300, delta)
    else calories = tdee
  }
  const kcal = calories == null ? null : Math.round(calories)
  return {
    weight,
    bmr: bmr == null ? null : Math.round(bmr),
    tdee: tdee == null ? null : Math.round(tdee),
    calories: kcal,
    adjustment: kcal == null || tdee == null ? null : kcal - Math.round(tdee),
    ...macroTargets(kcal, weight),
    water: profile.water_goal,
    missing,
  }
}

export interface DayTotals {
  calories: number
  protein: number
  carbs: number
  fat: number
  addedSugar: number
  naturalSugar: number
  totalSugar: number
  water: number
  burn: number
  minutes: number
  count: number
}

/** Same SUMIFS the Dashboard uses: calories/sugar from Meal rows, water from Water, burn from Exercise. */
export function dayTotals(entries: LogEntry[]): DayTotals {
  const t: DayTotals = { calories: 0, protein: 0, carbs: 0, fat: 0, addedSugar: 0, naturalSugar: 0, totalSugar: 0, water: 0, burn: 0, minutes: 0, count: entries.length }
  for (const e of entries) {
    if (e.log_type === 'Meal') {
      t.calories += e.calories ?? 0
      t.protein += e.protein ?? 0
      t.carbs += e.carbs ?? 0
      t.fat += e.fat ?? 0
      // Natural sugar is whatever part of total sugar wasn't added. Total can't be less than added.
      const added = e.added_sugar ?? 0
      const total = Math.max(e.total_sugar ?? 0, added)
      t.addedSugar += added
      t.naturalSugar += total - added
      t.totalSugar += total
    } else if (e.log_type === 'Water') {
      t.water += e.water_l ?? 0
    } else if (e.log_type === 'Exercise') {
      t.burn += e.burn_kcal ?? 0
      t.minutes += e.duration_min ?? 0
    }
  }
  return t
}

export const HABITS = [
  { key: 'meals', label: 'Logged all meals honestly', points: 2, hint: 'Once per day when all meals and snacks are logged.' },
  { key: 'hydration', label: 'Met personal hydration goal', points: 1, hint: 'Water goals are individual.' },
  { key: 'workout', label: 'Completed planned workout or recovery', points: 2, hint: 'Rest and recovery count when it is the plan.' },
  { key: 'no_sugar', label: 'No-added-sugar goal met', points: 2, hint: 'Natural sugar in whole fruit or plain milk is fine.' },
  { key: 'checkin', label: 'Completed daily check-in', points: 1, hint: 'Logged activity and/or confirmed a rest day.' },
] as const satisfies ReadonlyArray<{ key: keyof HabitLog; label: string; points: number; hint: string }>

export type HabitKey = (typeof HABITS)[number]['key']
export const WEEKLY_CHECKIN_POINTS = 3
export const DAILY_MAX = HABITS.reduce((s, h) => s + h.points, 0)

export function habitPoints(h: Pick<HabitLog, HabitKey> | undefined | null) {
  if (!h) return 0
  return HABITS.reduce((s, r) => s + (h[r.key] ? r.points : 0), 0)
}

export const round1 = (n: number) => Math.round(n * 10) / 10
export const fmt = (n: number | null | undefined, digits = 0) =>
  n == null || Number.isNaN(n) ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 })

export function signed(n: number | null, digits = 1) {
  if (n == null) return '—'
  const r = Math.round(n * 10 ** digits) / 10 ** digits
  return `${r > 0 ? '+' : ''}${r.toFixed(digits)}`
}

const AVATAR_COLORS = ['#e8577a', '#7c6cf0', '#2bb3a3', '#f0a23a', '#3a8ef0', '#c25ad6']
export function avatarColor(p: Pick<Profile, 'id' | 'avatar_color'>) {
  if (p.avatar_color) return p.avatar_color
  let h = 0
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}
export { AVATAR_COLORS }

export function displayName(p: Pick<Profile, 'name' | 'email'> | undefined | null) {
  return p?.name?.trim() || p?.email?.split('@')[0] || 'Friend'
}
