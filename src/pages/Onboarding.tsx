import { useState, type FormEvent } from 'react'
import { LogOut, PlusCircle, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useGroupActions, useMe, useUpdateProfile } from '../lib/queries'
import { targetsFor } from '../lib/calc'
import { shift, today } from '../lib/dates'
import { ErrorNote, NumberField, Segmented, TextField } from '../components/ui'
import { ActivityPicker, HeightField, TargetsCard } from '../components/Targets'
import type { GoalType, Profile } from '../lib/types'

export default function Onboarding() {
  const me = useMe()
  const updateProfile = useUpdateProfile()
  const { create, join } = useGroupActions()
  const [form, setForm] = useState<Profile>(() => ({ ...me.data!, name: me.data?.name ?? '', starting_weight: null }))
  const [mode, setMode] = useState<'join' | 'create'>('join')
  const [code, setCode] = useState('')
  const [groupName, setGroupName] = useState('SistersFit Challenge')
  const [start, setStart] = useState(today())
  const [end, setEnd] = useState(shift(today(), 31))

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setForm((f) => ({ ...f, [k]: v }))
  const targets = targetsFor(form, form.starting_weight)
  const name = form.name?.trim() ?? ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    await updateProfile.mutateAsync({ ...form, name })
    if (mode === 'join') await join.mutateAsync(code)
    else await create.mutateAsync({ name: groupName, start, end })
  }

  const busy = updateProfile.isPending || create.isPending || join.isPending

  return (
    <div className="pt-safe mx-auto min-h-screen max-w-md px-6 pb-10">
      <div className="mt-8 flex items-center justify-between">
        <img src="/icon.svg" alt="" className="h-12 w-12 rounded-2xl" />
        <button onClick={() => supabase.auth.signOut()} className="flex items-center gap-1 text-sm font-semibold text-muted">
          <LogOut size={16} /> Sign out
        </button>
      </div>
      <h1 className="mt-6 text-3xl font-extrabold leading-tight">Welcome! 👋</h1>
      <p className="mt-1 text-muted">Tell us about you and your goal, and we'll work out your calories, protein, carbs and fat.</p>

      <form onSubmit={submit} className="mt-8 space-y-5">
        <TextField label="Your name" value={form.name} onChange={(v) => set('name', v)} placeholder="e.g. Madhu" />

        <h2 className="pt-2 text-lg font-extrabold">1 · About you</h2>
        <div>
          <span className="label">Sex (for the calorie equation)</span>
          <Segmented value={form.sex ?? 'F'} onChange={(v) => set('sex', v)} options={[{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }]} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Age" unit="yrs" step="1" value={form.age} onChange={(v) => set('age', v)} />
          <NumberField label="Weight today" unit="kg" value={form.starting_weight} onChange={(v) => set('starting_weight', v)} />
        </div>
        <p className="-mt-3 text-xs text-muted">Your progress in this challenge is measured from this weight.</p>
        <HeightField value={form.height_cm} onChange={(v) => set('height_cm', v)} />

        <h2 className="pt-2 text-lg font-extrabold">2 · Your goal</h2>
        <Segmented<GoalType>
          value={form.goal_type}
          onChange={(v) => {
            set('goal_type', v)
            if (v === 'Maintain') set('weekly_goal', 0)
          }}
          options={[
            { value: 'Weight loss', label: 'Lose fat' },
            { value: 'Maintain', label: 'Maintain' },
            { value: 'Weight gain', label: 'Gain' },
          ]}
        />
        {form.goal_type !== 'Maintain' && (
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Target weight" unit="kg" value={form.target_weight} onChange={(v) => set('target_weight', v)} />
            <NumberField label="Pace" unit="kg/wk" value={form.weekly_goal} onChange={(v) => set('weekly_goal', v)} placeholder="0.25–0.5" />
          </div>
        )}
        <ActivityPicker value={form.activity_factor} onChange={(v) => set('activity_factor', v)} />

        <TargetsCard targets={targets} goal={form.goal_type} title="Your daily targets" />

        <h2 className="pt-2 text-lg font-extrabold">3 · Your challenge</h2>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'join', label: <><Users size={16} /> Join with code</> },
            { value: 'create', label: <><PlusCircle size={16} /> Start new</> },
          ]}
        />

        {mode === 'join' ? (
          <label className="block">
            <span className="label">Invite code</span>
            <input
              className="input text-center text-xl font-bold uppercase tracking-[0.3em]"
              placeholder="ABC123"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <span className="mt-1.5 block text-xs text-muted">Ask whoever started the challenge — it's on their “Me” tab.</span>
          </label>
        ) : (
          <div className="space-y-4">
            <TextField label="Challenge name" value={groupName} onChange={setGroupName} />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Starts" type="date" value={start} onChange={setStart} />
              <TextField label="Ends" type="date" value={end} onChange={setEnd} />
            </div>
          </div>
        )}

        <ErrorNote error={updateProfile.error || create.error || join.error} />
        <button
          className="btn-primary w-full py-3.5"
          disabled={busy || !name || form.starting_weight == null || (mode === 'join' ? code.length !== 6 : !start || !end || end < start)}
        >
          {busy ? 'One moment…' : mode === 'join' ? 'Join challenge' : 'Create challenge'}
        </button>
        <p className="text-center text-xs text-muted">You can change any of this later on the “Me” tab.</p>
      </form>
    </div>
  )
}
