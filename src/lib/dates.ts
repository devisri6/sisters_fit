import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns'

/** Dates are stored as local 'yyyy-MM-dd' strings so a day means the same thing on every phone. */
export const iso = (d: Date) => format(d, 'yyyy-MM-dd')
export const today = () => iso(new Date())
export const parse = (s: string) => parseISO(s)
export const shift = (s: string, days: number) => iso(addDays(parseISO(s), days))

/** Week starts on Monday, like WEEKDAY(date, 2) in the sheet. */
export const weekStart = (s: string) => iso(startOfWeek(parseISO(s), { weekStartsOn: 1 }))

export const pretty = (s: string) => format(parseISO(s), 'EEE, d MMM')
export const short = (s: string) => format(parseISO(s), 'd MMM')

export function dayLabel(s: string) {
  const diff = differenceInCalendarDays(parseISO(s), new Date())
  if (diff === 0) return 'Today'
  if (diff === -1) return 'Yesterday'
  if (diff === 1) return 'Tomorrow'
  return pretty(s)
}

/** Every Monday from the week containing start up to end. */
export function weeksBetween(start: string, end: string) {
  const out: string[] = []
  for (let w = weekStart(start); w <= end; w = shift(w, 7)) out.push(w)
  return out
}

export function dayIndex(start: string, s: string) {
  return differenceInCalendarDays(parseISO(s), parseISO(start)) + 1
}
