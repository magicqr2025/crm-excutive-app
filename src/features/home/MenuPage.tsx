import { Link } from 'react-router-dom'
import { ShieldCheck, type LucideIcon } from 'lucide-react'
import { useAuthStore } from '@/store/useAuthStore'
import { useChatUnreadTotal } from '@/features/teamChat/useTeamChat'
import { tint, useMenuSections } from './menu'

function MenuItem({ to, label, icon: Icon, color, badge }: { to: string; label: string; icon: LucideIcon; color: string; badge?: number }) {
  return (
    <Link
      to={to}
      className="flex min-w-0 flex-col items-center gap-2 rounded-xl px-1 py-2 text-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none"
    >
      <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: tint(color, 13), color }}>
        <Icon size={24} strokeWidth={1.8} aria-hidden />
        {!!badge && (
          <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-[var(--error)] px-1.5 text-center text-[11px] font-semibold leading-5 text-white">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      <span className="text-[12px] font-medium leading-tight text-[var(--text-h)]">{label}</span>
    </Link>
  )
}

/** Every area of the app as icons, opened from the 9-dot button in the phone's bottom bar. */
export function MenuPage() {
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const { sections, counts } = useMenuSections()
  const chatUnread = useChatUnreadTotal()

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 pb-10 pt-4">
        {sections.map((section) => (
          <section key={section.title} aria-label={section.title} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <h2 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">{section.title}</h2>
            <div className="grid grid-cols-3 gap-y-2 sm:grid-cols-4">
              {section.tiles.map(({ to, label, icon, color }) => (
                <MenuItem key={to} to={to} label={label} icon={icon} color={color} badge={to === '/team-chat' ? chatUnread : to === '/subscriptions' || to === '/tickets' ? counts[to]?.n : undefined} />
              ))}
            </div>
          </section>
        ))}
        {isAdmin && (
          <section aria-label="Manage" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <h2 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">Manage</h2>
            <div className="grid grid-cols-3 sm:grid-cols-4">
              <MenuItem to="/admin" label="Admin" icon={ShieldCheck} color="#4f46e5" />
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
