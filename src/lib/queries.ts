import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { must, supabase } from './supabase'
import { useUserId } from './auth'
import { useAppData } from './appData'
import { weekStart } from './dates'
import type { Group, HabitLog, LogEntry, Profile, ProfileSnapshot, WeeklyCheckin } from './types'

// ───────── Reads ─────────

export function useMe() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['me', uid],
    enabled: !!uid,
    queryFn: async () => must(await supabase.from('profiles').select('*').eq('id', uid).single()) as Profile,
  })
}

export function useGroup(groupId: string | null | undefined) {
  return useQuery({
    queryKey: ['group', groupId],
    enabled: !!groupId,
    queryFn: async () => must(await supabase.from('groups').select('*').eq('id', groupId!).single()) as Group,
  })
}

export function useMembers(groupId: string | null | undefined) {
  return useQuery({
    queryKey: ['members', groupId],
    enabled: !!groupId,
    queryFn: async () =>
      must(await supabase.from('profiles').select('*').eq('group_id', groupId!).order('created_at')) as Profile[],
  })
}

/** Entries for everyone visible to me (me + group) between two dates, inclusive. */
export function useEntries(from: string, to: string) {
  return useQuery({
    queryKey: ['entries', from, to],
    queryFn: async () =>
      must(
        await supabase
          .from('log_entries')
          .select('*')
          .gte('date', from)
          .lte('date', to)
          .order('created_at'),
      ) as LogEntry[],
  })
}

/** My most recent distinct foods, for one-tap re-logging. */
export function useRecentFoods() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['recent-foods', uid],
    enabled: !!uid,
    queryFn: async () => {
      const rows = must(
        await supabase
          .from('log_entries')
          .select('*')
          .eq('user_id', uid)
          .eq('log_type', 'Meal')
          .not('details', 'is', null)
          .order('created_at', { ascending: false })
          .limit(80),
      ) as LogEntry[]
      const seen = new Set<string>()
      return rows.filter((r) => {
        const k = r.details!.trim().toLowerCase()
        if (!k || seen.has(k)) return false
        seen.add(k)
        return true
      }).slice(0, 12)
    },
  })
}

/** Check-ins for weeks inside the current challenge only, so a new challenge starts fresh. */
export function useCheckins() {
  const { from, to } = useChallengeWeeks()
  return useQuery({
    queryKey: ['checkins', from, to],
    queryFn: async () =>
      must(
        await supabase.from('weekly_checkins').select('*').gte('week_start', from).lte('week_start', to).order('week_start'),
      ) as WeeklyCheckin[],
  })
}

/** First and last week_start (Mondays) of the current challenge. */
function useChallengeWeeks() {
  const { group } = useAppData()
  return { from: weekStart(group.start_date), to: group.end_date }
}

export function useHabits(from: string, to: string) {
  return useQuery({
    queryKey: ['habits', from, to],
    queryFn: async () =>
      must(await supabase.from('habit_logs').select('*').gte('date', from).lte('date', to)) as HabitLog[],
  })
}

export function useSnapshots(userId: string) {
  const { from, to } = useChallengeWeeks()
  return useQuery({
    queryKey: ['snapshots', userId, from, to],
    enabled: !!userId,
    queryFn: async () =>
      must(
        await supabase
          .from('profile_snapshots')
          .select('*')
          .eq('user_id', userId)
          .gte('week_start', from)
          .lte('week_start', to)
          .order('week_start', { ascending: false }),
      ) as ProfileSnapshot[],
  })
}

// ───────── Writes ─────────

function useInvalidate() {
  const qc = useQueryClient()
  return (...keys: string[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] })))
}

export type EntryInput = Partial<Omit<LogEntry, 'id' | 'user_id' | 'created_at'>> & Pick<LogEntry, 'date' | 'log_type'>

export function useSaveEntry() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...input }: EntryInput & { id?: string }) => {
      if (id) must(await supabase.from('log_entries').update(input).eq('id', id))
      else must(await supabase.from('log_entries').insert(input))
    },
    onSuccess: () => invalidate('entries', 'recent-foods'),
  })
}

export function useDeleteEntry() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => must(await supabase.from('log_entries').delete().eq('id', id)),
    onSuccess: () => invalidate('entries', 'recent-foods'),
  })
}

export function useSaveCheckin() {
  const invalidate = useInvalidate()
  const uid = useUserId()
  return useMutation({
    mutationFn: async (input: Partial<WeeklyCheckin> & { week_start: string }) =>
      must(await supabase.from('weekly_checkins').upsert({ ...input, user_id: uid }, { onConflict: 'user_id,week_start' })),
    onSuccess: () => invalidate('checkins'),
  })
}

export function useDeleteCheckin() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => must(await supabase.from('weekly_checkins').delete().eq('id', id)),
    onSuccess: () => invalidate('checkins'),
  })
}

export function useSaveHabit() {
  const qc = useQueryClient()
  const uid = useUserId()
  return useMutation({
    mutationFn: async (input: Partial<HabitLog> & { date: string }) =>
      must(await supabase.from('habit_logs').upsert({ ...input, user_id: uid }, { onConflict: 'user_id,date' })),
    // Optimistic so ticking a habit feels instant.
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: ['habits'] })
      const snapshots = qc.getQueriesData<HabitLog[]>({ queryKey: ['habits'] })
      for (const [key, rows] of snapshots) {
        if (!rows) continue
        const existing = rows.find((r) => r.user_id === uid && r.date === input.date)
        const next = existing
          ? rows.map((r) => (r === existing ? { ...r, ...input } : r))
          : [...rows, { id: 'tmp', user_id: uid, meals: false, hydration: false, workout: false, no_sugar: false, checkin: false, ...input }]
        qc.setQueryData(key, next)
      }
      return { snapshots }
    },
    onError: (_e, _v, ctx) => ctx?.snapshots.forEach(([key, rows]) => qc.setQueryData<HabitLog[]>(key, rows)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  })
}

const EDITABLE_PROFILE = new Set<keyof Profile>([
  'name', 'age', 'sex', 'height_cm', 'goal_type', 'target_weight', 'weekly_goal',
  'activity_factor', 'water_goal', 'starting_weight', 'avatar_color',
])

export function useUpdateProfile() {
  const invalidate = useInvalidate()
  const uid = useUserId()
  return useMutation({
    mutationFn: async (input: Partial<Profile>) => {
      // Only these columns are granted for update in schema.sql.
      const allowed = Object.fromEntries(Object.entries(input).filter(([k]) => EDITABLE_PROFILE.has(k as keyof Profile)))
      return must(await supabase.from('profiles').update(allowed).eq('id', uid))
    },
    onSuccess: () => invalidate('me', 'members'),
  })
}

export function useSaveSnapshot() {
  const invalidate = useInvalidate()
  const uid = useUserId()
  return useMutation({
    mutationFn: async (input: Partial<ProfileSnapshot> & { week_start: string }) =>
      must(
        await supabase
          .from('profile_snapshots')
          .upsert({ ...input, user_id: uid, updated_at: new Date().toISOString() }, { onConflict: 'user_id,week_start' }),
      ),
    onSuccess: () => invalidate('snapshots'),
  })
}

export function useUpdateGroup() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...input }: Pick<Group, 'id'> & Partial<Pick<Group, 'name' | 'start_date' | 'end_date'>>) =>
      must(await supabase.from('groups').update(input).eq('id', id)),
    onSuccess: () => invalidate('group'),
  })
}

export function useGroupActions() {
  const invalidate = useInvalidate()
  const refresh = () => invalidate('me', 'group', 'members', 'entries', 'checkins', 'habits')
  const create = useMutation({
    mutationFn: async (v: { name: string; start: string; end: string }) =>
      must(await supabase.rpc('create_group', { p_name: v.name, p_start: v.start, p_end: v.end })),
    onSuccess: refresh,
  })
  const join = useMutation({
    mutationFn: async (code: string) => must(await supabase.rpc('join_group', { p_code: code })),
    onSuccess: refresh,
  })
  const leave = useMutation({
    mutationFn: async () => must(await supabase.rpc('leave_group')),
    onSuccess: refresh,
  })
  return { create, join, leave }
}

