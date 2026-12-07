import { NavLink } from 'react-router-dom'
import { CalendarCheck, Home, LineChart, NotebookPen, UserRound } from 'lucide-react'

const TABS = [
  { to: '/', label: 'Today', icon: Home },
  { to: '/log', label: 'Log', icon: NotebookPen },
  { to: '/habits', label: 'Habits', icon: CalendarCheck },
  { to: '/progress', label: 'Progress', icon: LineChart },
  { to: '/profile', label: 'Me', icon: UserRound },
]

export function BottomNav() {
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-md justify-around px-1 pt-1.5">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-semibold transition ${
                isActive ? 'text-brand' : 'text-muted'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`rounded-full px-3.5 py-1 transition ${isActive ? 'bg-brand-soft' : ''}`}>
                  <Icon size={21} strokeWidth={isActive ? 2.4 : 2} />
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
