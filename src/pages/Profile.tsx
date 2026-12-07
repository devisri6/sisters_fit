import { useEffect, useMemo, useState } from 'react'
import { Bell, Check, Copy, History, LogOut, Save, Share2, Smartphone } from 'lucide-react'
import { useAppData } from '../lib/appData'
import { supabase } from '../lib/supabase'
import { isNative } from '../lib/native'
import { loadReminders, saveReminders, type MealReminder } from '../lib/reminders'
import { useCheckins, useGroupActions, useSaveSnapshot, useSnapshots, useUpdateGroup, useUpdateProfile } from '../lib/queries'
import { AVATAR_COLORS, avatarColor, displayName, fmt, latestMetric, targetsFor } from '../lib/calc'
import { short, today, weekStart } from '../lib/dates'
import { Avatar, ErrorNote, NumberField, PageHeader, Segmented, TextField } from '../components/ui'
import { ActivityPicker, HeightField, TargetsCard } from '../components/Targets'
import type { GoalType, Profile } from '../lib/types'

export default function ProfilePage() {
  const { me, group, members } = useAppData()
  const checkins = useCheckins()
  const update = useUpdateProfile()
  const snapshot = useSaveSnapshot()
  const snapshots = useSnapshots(me.id)
  const [form, setForm] = useState<Profile>(me)
  const [saved, setSaved] = useState(false)

  useEffect(() => setForm(me), [me])
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => {
    setSaved(false)
    setForm((f) => ({ ...f, [k]: v }))
  }

  const weight = useMemo(() => latestMetric(form, checkins.data ?? [], 'weight'), [form, checkins.data])
  const t = targetsFor(form, weight)
  const dirty = JSON.stringify(form) !== JSON.stringify(me)

  async function submit() {
    await update.mutateAsync(form)
    // Keep this week's row in Weekly Profile Updates in sync, like the sheet's snapshot step.
    await snapshot.mutateAsync({
      week_start: weekStart(today()),
      age: form.age,
      sex: form.sex,
      height_cm: form.height_cm,
      current_weight: weight,
      goal_type: form.goal_type,
      target_weight: form.target_weight,
      weekly_goal: form.weekly_goal,
      activity_factor: form.activity_factor,
      bmr: t.bmr,
      tdee: t.tdee,
      calorie_target: t.calories,
      protein_target: t.protein,
      water_goal: form.water_goal,
    })
    setSaved(true)
  }

  return (
    <div>
      <PageHeader subtitle="Profile & goals" title="Me" />
      <div className="space-y-4 px-4">
        <section className="card flex items-center gap-4">
          <Avatar profile={form} size={60} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xl font-extrabold">{displayName(form)}</p>
            <p className="truncate text-sm text-muted">{me.email}</p>
          </div>
        </section>

        <TargetsCard targets={t} goal={form.goal_type} />

        <section className="card space-y-4">
          <h2 className="font-extrabold">Details</h2>
          <TextField label="Name" value={form.name} onChange={(v) => set('name', v)} />
          <div>
            <span className="label">Colour</span>
            <div className="flex gap-2">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => set('avatar_color', c)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white"
                  style={{ background: c }}
                  aria-label={`Colour ${c}`}
                >
                  {avatarColor(form) === c && <Check size={16} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Age" unit="yrs" step="1" value={form.age} onChange={(v) => set('age', v)} />
            <NumberField label="Starting weight" unit="kg" value={form.starting_weight} onChange={(v) => set('starting_weight', v)} />
          </div>
          <HeightField value={form.height_cm} onChange={(v) => set('height_cm', v)} />
          <div>
            <span className="label">Sex (for the equation)</span>
            <Segmented value={form.sex ?? 'F'} onChange={(v) => set('sex', v)} options={[{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }]} />
          </div>
          <p className="text-xs text-muted">Enter your starting weight once. After that, your current weight comes from your latest weekly check-in.</p>
        </section>

        <section className="card space-y-4">
          <h2 className="font-extrabold">Goal</h2>
          <Segmented<GoalType>
            value={form.goal_type}
            onChange={(v) => {
              set('goal_type', v)
              if (v === 'Maintain') set('weekly_goal', 0)
            }}
            options={[
              { value: 'Weight loss', label: 'Lose' },
              { value: 'Maintain', label: 'Maintain' },
              { value: 'Weight gain', label: 'Gain' },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Target weight" unit="kg" value={form.target_weight} onChange={(v) => set('target_weight', v)} />
            <NumberField label="Weekly goal" unit="kg/wk" value={form.weekly_goal} onChange={(v) => set('weekly_goal', v)} placeholder="0.25–0.5" />
          </div>
          <ActivityPicker value={form.activity_factor} onChange={(v) => set('activity_factor', v)} />
          <NumberField label="Water goal" unit="L/day" value={form.water_goal} onChange={(v) => set('water_goal', v ?? 2.3)} />
        </section>

        <ErrorNote error={update.error || snapshot.error} />
        <button className="btn-primary sticky bottom-24 z-20 w-full py-3.5 shadow-lg shadow-brand/30" disabled={(!dirty && saved) || update.isPending || snapshot.isPending} onClick={submit}>
          {saved && !dirty ? <><Check size={18} /> Saved</> : <><Save size={18} /> {update.isPending || snapshot.isPending ? 'Saving…' : 'Save profile'}</>}
        </button>

        <section className="card">
          <div className="mb-2 flex items-center gap-2">
            <History size={18} className="text-muted" />
            <h2 className="font-extrabold">Weekly profile snapshots</h2>
          </div>
          <p className="mb-3 text-xs text-muted">Saving your profile updates this week's snapshot. Past weeks stay as they were.</p>
          {(snapshots.data ?? []).length === 0 ? (
            <p className="rounded-2xl bg-soft px-3 py-3 text-center text-sm text-muted">No snapshots yet.</p>
          ) : (
            <div className="-mx-4 overflow-x-auto px-4">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                    <th className="py-1.5 pr-2">Week</th>
                    <th className="pr-2">Weight</th>
                    <th className="pr-2">Goal</th>
                    <th className="pr-2">Activity</th>
                    <th className="pr-2">Calories</th>
                    <th className="pr-2">Protein</th>
                    <th>Water</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshots.data!.map((s) => (
                    <tr key={s.id} className="border-t border-line">
                      <td className="py-2 pr-2 font-semibold">{short(s.week_start)}</td>
                      <td className="pr-2">{fmt(s.current_weight, 1)}</td>
                      <td className="pr-2">{s.goal_type}</td>
                      <td className="pr-2">×{s.activity_factor}</td>
                      <td className="pr-2">{fmt(s.calorie_target)}</td>
                      <td className="pr-2">{fmt(s.protein_target)}g</td>
                      <td>{fmt(s.water_goal, 1)}L</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <GroupCard key={group.id} />
        <RemindersCard />
        <InstallCard />

        <div className="grid grid-cols-2 gap-3 pb-4">
          <LeaveButton />
          <button className="btn-ghost" onClick={() => supabase.auth.signOut()}>
            <LogOut size={18} /> Sign out
          </button>
        </div>
        <p className="pb-6 text-center text-xs text-muted">
          {members.length} member{members.length === 1 ? '' : 's'} · Everyone in the challenge can see each other's logs.
        </p>
      </div>
    </div>
  )
}

function GroupCard() {
  const { group, members } = useAppData()
  const update = useUpdateGroup()
  const [name, setName] = useState(group.name)
  const [start, setStart] = useState(group.start_date)
  const [end, setEnd] = useState(group.end_date)
  const [copied, setCopied] = useState(false)
  const dirty = name !== group.name || start !== group.start_date || end !== group.end_date

  async function share() {
    const text = `Join our ${group.name} on SistersFit! Sign in at ${window.location.origin} and use invite code ${group.invite_code}`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'SistersFit', text })
        return
      } catch {
        /* cancelled — fall through to copy */
      }
    }
    await navigator.clipboard?.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <section className="card space-y-4">
      <h2 className="font-extrabold">Challenge</h2>
      <div className="flex items-center gap-3 rounded-2xl bg-brand-soft p-3">
        <div className="flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-brand">Invite code</p>
          <p className="text-2xl font-extrabold tracking-[0.25em] text-brand">{group.invite_code}</p>
        </div>
        <button className="btn bg-brand px-3 text-white" onClick={share}>
          {copied ? <Check size={18} /> : typeof navigator.share === 'function' ? <Share2 size={18} /> : <Copy size={18} />}
          {copied ? 'Copied' : 'Share'}
        </button>
      </div>
      <div className="flex -space-x-2">
        {members.map((m) => (
          <span key={m.id} className="rounded-full ring-2 ring-card">
            <Avatar profile={m} size={34} />
          </span>
        ))}
      </div>
      <TextField label="Name" value={name} onChange={setName} />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Starts" type="date" value={start} onChange={setStart} />
        <TextField label="Ends" type="date" value={end} onChange={setEnd} />
      </div>
      <ErrorNote error={update.error} />
      {dirty && (
        <button
          className="btn-primary w-full"
          disabled={update.isPending || !start || !end || end < start}
          onClick={() => update.mutate({ id: group.id, name, start_date: start, end_date: end })}
        >
          {update.isPending ? 'Saving…' : 'Save challenge'}
        </button>
      )}
    </section>
  )
}

function RemindersCard() {
  const [list, setList] = useState<MealReminder[]>(loadReminders)
  const [error, setError] = useState<string | null>(null)
  if (!isNative) return null

  async function change(meal: MealReminder['meal'], patch: Partial<MealReminder>) {
    const next = list.map((r) => (r.meal === meal ? { ...r, ...patch } : r))
    setList(next)
    setError(null)
    try {
      const allowed = await saveReminders(next)
      if (!allowed) setError('Notifications are turned off for SistersFit. Allow them in Settings → Apps → SistersFit → Notifications.')
    } catch (e) {
      setError((e as Error).message ?? String(e))
    }
  }

  return (
    <section className="card space-y-3">
      <div className="flex items-center gap-2">
        <Bell size={18} className="text-muted" />
        <h2 className="font-extrabold">Meal reminders</h2>
      </div>
      <p className="text-xs text-muted">A notification on this phone at each meal time, skipped if you've already logged that meal.</p>
      <div className="divide-y divide-line">
        {list.map((r) => (
          <div key={r.meal} className="flex items-center gap-3 py-2.5">
            <span className="flex-1 font-semibold">{r.meal}</span>
            <input
              type="time"
              className="input w-32 py-2 disabled:opacity-50"
              value={r.time}
              disabled={!r.on}
              onChange={(e) => e.target.value && change(r.meal, { time: e.target.value })}
              aria-label={`${r.meal} reminder time`}
            />
            <button
              role="switch"
              aria-checked={r.on}
              aria-label={`${r.meal} reminder`}
              onClick={() => change(r.meal, { on: !r.on })}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${r.on ? 'bg-brand' : 'bg-soft'}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${r.on ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
        ))}
      </div>
      {error && <ErrorNote error={new Error(error)} />}
    </section>
  )
}

function InstallCard() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  if (standalone || isNative) return null
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return (
    <section className="card flex gap-3">
      <Smartphone className="mt-0.5 shrink-0 text-brand" size={22} />
      <div className="text-sm">
        <p className="font-bold">Install on your phone</p>
        <p className="text-muted">
          {ios
            ? 'In Safari, tap the Share button, then “Add to Home Screen”.'
            : 'In Chrome, open the ⋮ menu and tap “Install app” or “Add to Home screen”.'}
        </p>
      </div>
    </section>
  )
}

function LeaveButton() {
  const { leave } = useGroupActions()
  const [confirm, setConfirm] = useState(false)
  if (!confirm)
    return (
      <button className="btn-ghost" onClick={() => setConfirm(true)}>
        Leave challenge
      </button>
    )
  return (
    <button className="btn bg-brand-soft text-brand" disabled={leave.isPending} onClick={() => leave.mutate()}>
      Tap to confirm
    </button>
  )
}
