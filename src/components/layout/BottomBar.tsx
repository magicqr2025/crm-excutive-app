import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { Funnel, Grip, Home } from 'lucide-react'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { useConversations } from '@/features/inbox/useInbox'
import { useCanAccess } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'

/** One of the equal buttons: on the page you are on, its whole share of the bar fills in. */
function BarLink({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <NavLink to={to} aria-label={label} title={label} className="flex h-full min-w-0 flex-1 p-1.5">
      {({ isActive }) => (
        <span
          className={cn(
            'relative flex h-full w-full items-center justify-center rounded-2xl transition-colors',
            isActive ? 'bg-[var(--accent)] text-[var(--ink)] shadow-[0_6px_14px_-6px_var(--accent)]' : 'text-[var(--text-h)]',
          )}
        >
          {children}
        </span>
      )}
    </NavLink>
  )
}

/** The inbox button, with the number of chats not read yet. */
function InboxLink() {
  const { data: conversations } = useConversations()
  const unread = conversations?.filter((c) => (c.unreadCount ?? 0) > 0).length ?? 0
  return (
    <BarLink to="/inbox" label={unread ? `Inbox, ${unread} unread` : 'Inbox'}>
      <WhatsAppIcon size={25} />
      {unread > 0 && (
        <span className="absolute right-[18%] top-1 min-w-5 rounded-full bg-[var(--error)] px-1 text-center text-[11px] font-bold leading-5 text-white ring-2 ring-[var(--surface)]">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </BarLink>
  )
}

/** Phone only: Home, Pipelines, the WhatsApp inbox and the menu page. */
export function BottomBar() {
  const canPipelines = useCanAccess('lead_campaigns')
  const canInbox = useCanAccess('inbox')
  return (
    <nav
      aria-label="Main"
      className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_20px_-12px_rgba(15,11,31,0.25)] md:hidden"
    >
      <div className="flex h-[68px] items-stretch px-1.5">
        <BarLink to="/home" label="Home">
          <Home size={25} strokeWidth={2.2} aria-hidden />
        </BarLink>
        {canPipelines && (
          <BarLink to="/campaigns" label="Pipelines">
            <Funnel size={25} strokeWidth={2.2} aria-hidden />
          </BarLink>
        )}
        {canInbox && <InboxLink />}
        <BarLink to="/menu" label="Menu">
          <Grip size={25} strokeWidth={2.4} aria-hidden />
        </BarLink>
      </div>
    </nav>
  )
}
