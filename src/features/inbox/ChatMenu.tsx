import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, EllipsisVertical, Info, UserPlus, type LucideIcon } from 'lucide-react'
import { useUnreadNotificationCount } from '@/api/queries'
import { useCanAccess } from '@/store/useAuthStore'

/** The chat header's ⋮ menu: chat info, plus what the app's top header offers on other pages. */
export function ChatMenu({ onInfo }: { onInfo: () => void }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const canAddContact = useCanAccess('leads')
  const { data: unread = 0 } = useUnreadNotificationCount()

  const item = (label: string, Icon: LucideIcon, onClick: () => void, count = 0) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        setOpen(false)
        onClick()
      }}
      className="flex h-12 w-full items-center gap-3 px-4 text-left text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
    >
      <Icon size={18} aria-hidden className="text-[var(--text-muted)]" />
      <span className="flex-1">{label}</span>
      {count > 0 && <span className="min-w-5 rounded-full bg-[var(--error)] px-1.5 text-center text-[11px] font-bold leading-5 text-white">{count > 99 ? '99+' : count}</span>}
    </button>
  )

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread > 0 ? `More options, ${unread} new notifications` : 'More options'}
        aria-haspopup="menu"
        aria-expanded={open}
        className="relative flex h-10 w-9 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
      >
        <EllipsisVertical size={20} />
        {unread > 0 && <span aria-hidden className="absolute right-1 top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--error)] ring-2 ring-[var(--surface)]" />}
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-1 shadow-[var(--shadow-lg)]">
            {item('Chat info', Info, onInfo)}
            {item('Notifications', Bell, () => navigate('/notifications'), unread)}
            {canAddContact && item('New contact', UserPlus, () => navigate('/contacts/new'))}
          </div>
        </>
      )}
    </div>
  )
}
