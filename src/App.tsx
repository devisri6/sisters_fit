import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { supabaseConfigured } from './lib/supabase'
import { useGroup, useMe, useMembers } from './lib/queries'
import { AppDataContext } from './lib/appData'
import { useMealReminderSync } from './lib/reminders'
import { BottomNav } from './components/BottomNav'
import { Splash } from './components/ui'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Today from './pages/Today'
import Log from './pages/Log'
import Habits from './pages/Habits'
import Progress from './pages/Progress'
import ProfilePage from './pages/Profile'

export default function App() {
  const { session, loading } = useAuth()

  if (!supabaseConfigured) return <MissingConfig />
  if (loading) return <Splash />
  if (!session) return <Login />
  return <SignedIn />
}

function SignedIn() {
  const me = useMe()
  const group = useGroup(me.data?.group_id)
  const members = useMembers(me.data?.group_id)

  if (me.isLoading || (me.data?.group_id && (group.isLoading || members.isLoading))) return <Splash />
  if (me.error) return <Splash message={me.error.message} />
  if (!me.data?.group_id || !group.data) return <Onboarding />

  return (
    <AppDataContext.Provider value={{ me: me.data, group: group.data, members: members.data ?? [me.data] }}>
      <ReminderSync />
      <div className="mx-auto min-h-screen max-w-md pb-28">
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/log" element={<Log />} />
          <Route path="/habits" element={<Habits />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <BottomNav />
    </AppDataContext.Provider>
  )
}

/** Keeps meal-reminder alarms in step with my log (Android app only). */
function ReminderSync() {
  useMealReminderSync()
  return null
}

function MissingConfig() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-3 p-6">
      <h1 className="text-2xl font-extrabold">Almost there</h1>
      <p className="text-muted">
        Add <code className="rounded bg-soft px-1">VITE_SUPABASE_URL</code> and{' '}
        <code className="rounded bg-soft px-1">VITE_SUPABASE_ANON_KEY</code> to <code>.env.local</code> (or Vercel's
        environment variables), then restart. See README.md.
      </p>
    </div>
  )
}
