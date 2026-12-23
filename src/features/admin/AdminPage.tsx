import { Link } from 'react-router-dom'
import { ArrowUpRight, BarChart3, Bot, Building2, CalendarClock, CircleDot, FileText, Filter, Flag, FolderKanban, KeyRound, LayoutDashboard, LifeBuoy, LineChart, Link2, ListOrdered, Mail, Megaphone, MessageCircle, Package, PhoneCall, Plug, ShieldCheck, Sparkles, Tag, Trash2, TrendingUp, UserCircle, UserCog, Users, Wallet, type LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'

interface Tile {
  to: string
  label: string
  hint: string
  icon: LucideIcon
  /** The tile's own colour, used the same way as the Home tiles. */
  color: string
}

// Grouped by what the admin is doing, with the same section + tinted-tile look as Home.
const SECTIONS: { title: string; tiles: Tile[] }[] = [
  {
    title: 'Overview',
    tiles: [
      { to: '/admin/overview', label: 'Business Overview', hint: 'Today’s work, targets and growth', icon: LayoutDashboard, color: '#6d4cff' },
      { to: '/admin/performance', label: 'Team Performance', hint: 'Activity, targets and salary', icon: BarChart3, color: '#c97a1a' },
      { to: '/campaigns/dashboard', label: 'Sales Dashboard', hint: 'Key numbers, trends and what needs attention', icon: LineChart, color: '#4f46e5' },
      { to: '/campaigns/performance', label: 'Campaign Performance', hint: 'Compare your pipelines', icon: TrendingUp, color: '#16a36a' },
    ],
  },
  {
    title: 'Team & access',
    tiles: [
      { to: '/admin/staff', label: 'Staff', hint: 'Logins, access and new leads', icon: UserCog, color: '#db2777' },
      { to: '/admin/roles', label: 'Roles & Permissions', hint: 'What each role can see and do', icon: ShieldCheck, color: '#9333ea' },
      { to: '/admin/businesses', label: 'Businesses', hint: 'Your businesses; owners can add one', icon: Building2, color: '#1e86b0' },
      { to: '/admin/account', label: 'My Account', hint: 'Your details, password and plan', icon: UserCircle, color: '#6d4cff' },
    ],
  },
  {
    title: 'Sales setup',
    tiles: [
      { to: '/campaigns', label: 'Sales Pipelines', hint: 'Create, edit and choose who gets leads', icon: Filter, color: '#4f46e5' },
      { to: '/admin/lead-status', label: 'Lead Status', hint: 'Statuses for each stage', icon: CircleDot, color: '#16a36a' },
      { to: '/admin/flags', label: 'Flags', hint: 'Call flags on leads', icon: Flag, color: '#dc2626' },
      { to: '/admin/labels', label: 'Labels', hint: 'Tags on contacts', icon: Tag, color: '#ea580c' },
      { to: '/admin/groups', label: 'Contact Groups', hint: 'Lists of contacts', icon: Users, color: '#db2777' },
      { to: '/admin/trash', label: 'Trash', hint: 'Restore deleted contacts or delete them forever', icon: Trash2, color: '#dc2626' },
      { to: '/admin/products', label: 'Products', hint: 'Prices, categories, taxes and AI notes', icon: Package, color: '#c97a1a' },
      { to: '/admin/collect', label: 'Collect Payments', hint: 'Payment links, approvals and payment details', icon: Wallet, color: '#16a36a' },
    ],
  },
  {
    title: 'Messaging & automation',
    tiles: [
      { to: '/admin/whatsapp', label: 'WhatsApp connection', hint: 'Your number and unsubscribe settings', icon: MessageCircle, color: '#16a34a' },
      { to: '/admin/templates', label: 'Templates', hint: 'Create, sync and check WhatsApp templates', icon: FileText, color: '#1e86b0' },
      { to: '/admin/broadcasts', label: 'Broadcasts', hint: 'WhatsApp and email campaigns', icon: Megaphone, color: '#ea580c' },
      { to: '/admin/sequences', label: 'Sequences', hint: 'Create follow-up message series and see reports', icon: ListOrdered, color: '#4f46e5' },
      { to: '/admin/bots', label: 'Bot Activity', hint: 'Bot replies, run history and failed messages', icon: Bot, color: '#9333ea' },
      { to: '/admin/email', label: 'Email (ZeptoMail)', hint: 'Connect your email account and choose templates', icon: Mail, color: '#dc2626' },
    ],
  },
  {
    title: 'AI & calling',
    tiles: [
      { to: '/admin/ai/agents', label: 'AI agents', hint: 'Assistants that answer customers on WhatsApp', icon: Bot, color: '#c026d3' },
      { to: '/admin/ai', label: 'AI models', hint: 'Connect your own AI key', icon: Sparkles, color: '#c026d3' },
      { to: '/admin/voice', label: 'Voice calls', hint: 'Connect Sarvam and manage call purposes', icon: PhoneCall, color: '#16a36a' },
    ],
  },
  {
    title: 'Work & support',
    tiles: [
      { to: '/admin/scheduling', label: 'Scheduling', hint: 'Working hours and booking settings', icon: CalendarClock, color: '#1e86b0' },
      { to: '/meetings/links', label: 'Booking Links', hint: 'Create and edit links people book from', icon: Link2, color: '#4f46e5' },
      { to: '/admin/projects', label: 'Projects', hint: 'Task projects, members and statuses', icon: FolderKanban, color: '#c97a1a' },
      { to: '/admin/ticket-setup', label: 'Ticket Setup', hint: 'Ticket categories and products', icon: LifeBuoy, color: '#dc2626' },
    ],
  },
  {
    title: 'Connections',
    tiles: [
      { to: '/admin/integrations', label: 'Integrations', hint: 'Google Calendar and AI assistants', icon: Plug, color: '#6d4cff' },
      { to: '/admin/api-keys', label: 'API Keys', hint: 'Let other software send leads, tickets and more', icon: KeyRound, color: '#7c7798' },
    ],
  },
]

// The admin areas still to be built. Each one moves up into a section when its page exists.
const UPCOMING: { label: string; hint: string; icon: LucideIcon }[] = [{ label: 'Advanced', hint: 'The flow builder', icon: Bot }]

const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`

export function AdminPage() {
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Admin" subtitle="Manage your team and business." />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-7 px-4 pb-10 pt-5 md:px-6">
        {SECTIONS.map((section) => (
          <section key={section.title} aria-label={section.title} className="flex flex-col gap-3">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">{section.title}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {section.tiles.map(({ to, label, hint, icon: Icon, color }) => (
                <Link
                  key={to}
                  to={to}
                  className="group flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[var(--border)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: tint(color, 13), color }}>
                    <Icon size={20} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">{label}</span>
                    <span className="mt-0.5 block truncate text-[12px] text-[var(--text-muted)]">{hint}</span>
                  </span>
                  <ArrowUpRight size={16} aria-hidden className="shrink-0 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-h)]" />
                </Link>
              ))}
            </div>
          </section>
        ))}

        <section aria-label="Coming soon" className="flex flex-col gap-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">Coming soon</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {UPCOMING.map(({ label, hint, icon: Icon }) => (
              <div key={label} className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                  <Icon size={20} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">{label}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-[var(--text-muted)]">{hint}</span>
                </span>
                <span className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">Soon</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
