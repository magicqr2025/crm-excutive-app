import type { ReactNode } from 'react'
import { useAuthStore } from '@/store/useAuthStore'
import { ArrowRightLeft, Bell, CalendarClock, CalendarDays, Flag, LifeBuoy, ListChecks, MessageSquare, RefreshCw } from 'lucide-react'
import { formatDate } from '@/lib/dateFormat'

const ENTITY_ICONS: Record<string, ReactNode> = {
  followup: <CalendarClock size={15} />,
  meeting: <CalendarDays size={15} />,
  booking: <CalendarDays size={15} />,
  booking_unclaimed: <CalendarDays size={15} />,
  availability: <CalendarClock size={15} />,
  task: <ListChecks size={15} />,
  ticket: <LifeBuoy size={15} />,
  subscription: <RefreshCw size={15} />,
  chat: <MessageSquare size={15} />,
  lead: <ArrowRightLeft size={15} />,
  flag_request: <Flag size={15} />,
}

export const notificationIcon = (entityType: string): ReactNode => ENTITY_ICONS[entityType] ?? <Bell size={15} />

// A name and colour for each kind, so they can be told apart at a glance.
const ENTITY_KINDS: Record<string, { label: string; color: string }> = {
  followup: { label: 'Follow-up', color: '#d97706' },
  meeting: { label: 'Meeting', color: '#2563eb' },
  booking: { label: 'Booking', color: '#2563eb' },
  booking_unclaimed: { label: 'Booking', color: '#2563eb' },
  availability: { label: 'Availability', color: '#0891b2' },
  task: { label: 'Task', color: '#7c3aed' },
  ticket: { label: 'Ticket', color: '#dc2626' },
  subscription: { label: 'Subscription', color: '#0d9488' },
  payment_link: { label: 'Payment', color: '#059669' },
  chat: { label: 'Team chat', color: '#16a34a' },
  lead: { label: 'Lead', color: '#db2777' },
  flag_request: { label: 'Flag', color: '#ea580c' },
}

export const notificationKind = (entityType: string) => ENTITY_KINDS[entityType] ?? { label: 'Update', color: '#64748b' }

/** Where a notification opens in this app, or null when it has no screen here (e.g. team chat). */
export function notificationRoute(entityType: string, entityId?: string | null): string | null {
  switch (entityType) {
    case 'followup':
      return entityId ? `/followups/${entityId}` : '/followups'
    case 'meeting':
      return entityId ? `/meetings/${entityId}` : '/meetings'
    case 'booking':
    case 'booking_unclaimed':
    case 'availability':
      return '/meetings'
    case 'task':
      return entityId ? `/tasks/${entityId}` : '/tasks'
    case 'ticket':
      return entityId ? `/tickets/${entityId}` : '/tickets'
    case 'subscription':
      return '/subscriptions'
    case 'payment_link':
      // "A customer says they paid": only admins have a screen to check it on here.
      return useAuthStore.getState().isAdmin ? '/admin/collect?filter=submitted' : null
    case 'flag_request':
      return '/flags?view=sent'
    case 'lead':
      return entityId ? `/contacts/${entityId}` : '/contacts'
    case 'chat':
      return entityId ? `/team-chat/${entityId}` : '/team-chat'
    default:
      return null
  }
}

export function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatDate(iso)
}
