import { useEffect, useState } from 'react'
import { App } from '@capacitor/app'
import { LocalNotifications } from '@capacitor/local-notifications'
import { isNative } from './native'
import { useUserId } from './auth'
import { useEntries } from './queries'
import { shift, today } from './dates'

/**
 * Meal reminders, scheduled on the phone itself (Android app only).
 * Settings live on the device, not in Supabase, because the alarms do too.
 *
 * Instead of one repeating alarm per meal, each day gets its own one-off alarm for the next
 * DAYS_AHEAD days. Whenever the log changes, alarms for meals already logged are dropped, so
 * nobody is reminded about a meal they've entered. Opening the app tops the window back up.
 */

export const REMINDER_MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'] as const
export type ReminderMeal = (typeof REMINDER_MEALS)[number]

export interface MealReminder {
  meal: ReminderMeal
  on: boolean
  time: string // HH:mm
}

const KEY = 'sistersfit.mealReminders'
const CHANNEL = 'meal-reminders'
const DAYS_AHEAD = 30 // 4 meals × 30 days stays well under Android's 500-alarm limit
const DEFAULT_TIMES: Record<ReminderMeal, string> = { Breakfast: '08:30', Lunch: '13:00', Snack: '17:00', Dinner: '20:00' }

/** "2026-11-04" + Lunch → 202611042. Unique per day and meal, and fits in a 32-bit int. */
const idFor = (date: string, meal: ReminderMeal) => Number(date.replace(/-/g, '')) * 10 + REMINDER_MEALS.indexOf(meal) + 1

export function loadReminders(): MealReminder[] {
  let saved: Partial<Record<ReminderMeal, MealReminder>> = {}
  try {
    for (const r of JSON.parse(localStorage.getItem(KEY) ?? '[]') as MealReminder[]) saved[r.meal] = r
  } catch {
    saved = {}
  }
  return REMINDER_MEALS.map((meal) => saved[meal] ?? { meal, on: false, time: DEFAULT_TIMES[meal] })
}

/** "date|meal" keys of meals already logged, from the latest sync. */
let logged = new Set<string>()
let lastPlan = ''

/** Saves the settings and reschedules. Asks for permission; returns false if notifications are blocked. */
export async function saveReminders(list: MealReminder[]): Promise<boolean> {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    /* storage unavailable — this session's alarms still get scheduled */
  }
  if (list.some((r) => r.on)) {
    let perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions()
    if (perm.display !== 'granted') return false
  }
  await reschedule(true)
  return true
}

// One reschedule at a time, so a cancel from one can't land between another's cancel and schedule.
let queue = Promise.resolve()
function reschedule(force = false) {
  const run = queue.then(() => doReschedule(force))
  queue = run.catch(() => {})
  return run
}

async function doReschedule(force: boolean) {
  const now = new Date()
  const start = today()
  const settings = loadReminders().filter((r) => r.on)
  const plan: { id: number; meal: ReminderMeal; at: Date }[] = []
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = shift(start, i)
    for (const r of settings) {
      if (logged.has(`${date}|${r.meal}`)) continue
      const [hour, minute] = r.time.split(':').map(Number)
      const at = new Date(`${date}T00:00:00`)
      at.setHours(hour, minute, 0, 0)
      if (at > now) plan.push({ id: idFor(date, r.meal), meal: r.meal, at })
    }
  }

  const key = plan.map((p) => p.id + '@' + p.at.getTime()).join(',')
  if (!force && key === lastPlan) return

  const pending = await LocalNotifications.getPending()
  if (pending.notifications.length > 0) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
  }
  if (plan.length > 0) {
    // Don't prompt here: this runs on its own. If it's blocked, try again next time.
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') {
      lastPlan = ''
      return
    }

    await LocalNotifications.createChannel({
      id: CHANNEL,
      name: 'Meal reminders',
      description: 'A nudge to log breakfast, lunch, snack and dinner',
      importance: 4,
      vibration: true,
    })
    await LocalNotifications.schedule({
      notifications: plan.map((p) => ({
        id: p.id,
        channelId: CHANNEL,
        title: `${p.meal} time`,
        body: `Don't forget to log your ${p.meal.toLowerCase()} in SistersFit.`,
        schedule: { at: p.at, allowWhileIdle: true },
        extra: { meal: p.meal },
      })),
    })
  }
  lastPlan = key
}

/** Keeps the alarms in step with my log. Mount once, inside the signed-in app. */
export function useMealReminderSync() {
  const uid = useUserId()
  const [day, setDay] = useState(today())
  const [resumed, setResumed] = useState(0)
  const entries = useEntries(day, shift(day, DAYS_AHEAD - 1))

  // On return to the app: move the window forward if it's a new day, and retry in case
  // notifications were just allowed in Settings.
  useEffect(() => {
    if (!isNative) return
    const sub = App.addListener('resume', () => {
      setDay(today())
      setResumed((n) => n + 1)
    })
    return () => void sub.then((s) => s.remove())
  }, [])

  useEffect(() => {
    if (!isNative || !entries.data) return
    // Planned (unconfirmed) meals still get a reminder, as a nudge to confirm them.
    logged = new Set(
      entries.data
        .filter((e) => e.user_id === uid && e.log_type === 'Meal' && e.confirmed && e.meal_activity)
        .map((e) => `${e.date}|${e.meal_activity}`),
    )
    reschedule().catch(() => {})
  }, [entries.data, uid, day, resumed])
}
