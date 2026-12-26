import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Bot, Building2, CalendarClock, CircleDot, FileText, Filter, Flag, FolderKanban, KeyRound, LayoutDashboard, LifeBuoy, LineChart, Link2, ListOrdered, Mail, Megaphone, MessageCircle, Package, PhoneCall, Plug, ShieldCheck, Sparkles, Tag, Trash2, TrendingUp, UserCircle, UserCog, Users, Wallet, type LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { SearchBox } from '@/components/ui/SearchBox'

interface Tile {
  to: string
  label: string
  hint: string
  icon: LucideIcon
  /** The tile's own colour, used the same way as the Home tiles. */
  color: string
}

// Grouped by what the admin is doing, as icons like the Menu page. The hint shows on hover and is searched too.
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

const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`

export function AdminPage() {
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const sections = SECTIONS.map((sec) => ({ ...sec, tiles: sec.tiles.filter((t) => !term || `${t.label} ${t.hint}`.toLowerCase().includes(term)) })).filter((sec) => sec.tiles.length > 0)

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Admin" />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2.5 px-3 pb-6 pt-3 md:px-6">
        <div className="[&>form]:max-w-none">
          <SearchBox value={search} onSubmit={setSearch} placeholder="Search settings…" />
        </div>
        {sections.length === 0 && <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">Nothing matches “{search}”.</p>}
        {sections.map((section) => (
          <section key={section.title} aria-label={section.title} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-[var(--shadow-sm)]">
            <h2 className="mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">{section.title}</h2>
            <div className="grid grid-cols-4 gap-y-2.5 sm:grid-cols-6 lg:grid-cols-8">
              {section.tiles.map(({ to, label, hint, icon: Icon, color }) => (
                <Link
                  key={to}
                  to={to}
                  title={hint}
                  className="flex min-w-0 flex-col items-center gap-1 rounded-xl px-0.5 py-1 text-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: tint(color, 14), color }}>
                    <Icon size={22} strokeWidth={1.9} aria-hidden />
                  </span>
                  <span className="text-[11px] font-medium leading-tight text-[var(--text-h)]">{label}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
