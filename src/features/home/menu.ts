import { Activity, KanbanSquare, CalendarCheck, CalendarClock, Flag, Handshake, ListChecks, MessageCircle, Phone, Repeat, Target, Ticket, Users, Wallet, type LucideIcon } from 'lucide-react'
import { grantsAny, useAuthStore } from '@/store/useAuthStore'
import { useMyActivity, useRenewalsDueCount, useTicketSummary } from '@/api/queries'
import { toDay } from '@/features/performance/performanceUtils'
import { KIND_COLOR } from '@/features/contacts/lead/leadConstants'

export interface Tile {
  to: string
  label: string
  hint: string
  icon: LucideIcon
  /** The tile's own colour; follow-up, meeting, task, call, deal and payment reuse the lead page's colours. */
  color: string
  /** Role-grid feature(s) it needs (same names as orm-whatsapp's dashboard); admins always see it. */
  feature: string | string[]
}

// Grouped by what the work is, so the page reads as three short lists instead of one long grid.
const SECTIONS: { title: string; tiles: Tile[] }[] = [
  {
    title: 'Your work',
    tiles: [
      { to: '/contacts', label: 'Contacts', hint: 'Your leads and clients', icon: Users, color: '#db2777', feature: 'leads' },
      { to: '/followups', label: 'Follow-ups', hint: 'Calls and reminders due', icon: CalendarClock, color: KIND_COLOR.followup, feature: 'followups' },
      { to: '/flags', label: 'Flags', hint: 'Customers to talk to, and the answers', icon: Flag, color: '#d97706', feature: 'leads' },
      { to: '/meetings', label: 'Meetings', hint: 'Scheduled, completed and rescheduled', icon: CalendarCheck, color: KIND_COLOR.meeting, feature: 'meetings' },
      { to: '/tasks', label: 'Tasks', hint: 'What you need to do next', icon: ListChecks, color: KIND_COLOR.task, feature: 'tasks' },
      { to: '/call-logs', label: 'Call Logs', hint: 'Calls you’ve made and received', icon: Phone, color: KIND_COLOR.call, feature: 'call_logs' },
      { to: '/lead-board', label: 'Lead Board', hint: 'Your leads by status — move them along', icon: KanbanSquare, color: '#4f46e5', feature: 'leads' },
    ],
  },
  {
    title: 'Money',
    tiles: [
      { to: '/payments', label: 'Payments', hint: 'Log and review money received', icon: Wallet, color: KIND_COLOR.payment, feature: 'payments' },
      { to: '/deals', label: 'Deals', hint: 'Deals you’ve closed and what’s unpaid', icon: Handshake, color: KIND_COLOR.deal, feature: 'deals' },
      { to: '/subscriptions', label: 'Subscriptions', hint: 'Renewals coming up for your customers', icon: Repeat, color: KIND_COLOR.paylink, feature: 'subscriptions' },
      { to: '/target', label: 'Target', hint: 'Your month against target, pay and incentive', icon: Target, color: '#ea580c', feature: ['deals', 'payments'] },
    ],
  },
  {
    title: 'Team & you',
    tiles: [
      { to: '/tickets', label: 'Tickets', hint: 'Issues reported and their priority', icon: Ticket, color: '#dc2626', feature: 'tickets' },
      { to: '/team-chat', label: 'Team Chat', hint: 'Message your colleagues and channels', icon: MessageCircle, color: '#9333ea', feature: 'team_chat' },
      { to: '/performance', label: 'My Performance', hint: 'Your calls, follow-ups and work done', icon: Activity, color: '#c97a1a', feature: 'performance' },
    ],
  },
]

export const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`

/** The menu the signed-in person may use, with the small count some tiles carry. Shared by Home (tablet and desktop) and the Menu page. */
export function useMenuSections() {
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const permissions = useAuthStore((s) => s.permissions)
  const userId = useAuthStore((s) => s.user?.id ?? '')
  // Today's own activity (IST day): new leads, payments, deals.
  const today = toDay(new Date())
  const { data: activity } = useMyActivity({ from: today, to: today })
  const mine = activity ? (activity.staff.find((s) => s.staff_id === userId) ?? (activity.staff.length <= 1 ? activity.totals : undefined)) : undefined
  const { data: renewalsDue } = useRenewalsDueCount()
  const { data: ticketSummary } = useTicketSummary()
  const sections = SECTIONS.map((sec) => ({ ...sec, tiles: sec.tiles.filter((t) => isAdmin || grantsAny(permissions, t.feature)) })).filter((sec) => sec.tiles.length > 0)
  const counts: Record<string, { n: number | undefined; suffix: string }> = {
    '/contacts': { n: mine?.leads, suffix: 'new today' },
    '/payments': { n: mine?.payments.count, suffix: 'today' },
    '/deals': { n: mine?.deals, suffix: 'today' },
    '/subscriptions': { n: renewalsDue, suffix: 'due' },
    '/tickets': { n: ticketSummary?.active, suffix: 'open' },
  }
  return { sections, counts, mine }
}
