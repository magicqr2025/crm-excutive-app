import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Megaphone, CalendarClock, Sun, Moon, Menu, X, Handshake, CalendarCheck, Wallet, Users, Settings, MessagesSquare, Target, Home, Bell, ShieldCheck, Building2, ChevronsUpDown, UserPlus, ArrowLeft } from 'lucide-react'
import { grantsAny, useAuthStore, useCanAccess } from '@/store/useAuthStore'
import { useThemeStore } from '@/store/useThemeStore'
import { usePageTitleStore } from '@/store/usePageTitleStore'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { RouteFetchBar } from '@/components/layout/RouteFetchBar'
import { PlanBanner } from '@/components/layout/PlanBanner'
import { BottomBar } from '@/components/layout/BottomBar'
import { BusinessSwitchDialog } from '@/components/layout/BusinessSwitchDialog'
import { cn } from '@/lib/utils'
import { canGoBack } from '@/lib/history'
import { APP_VERSION } from '@/config/appVersion'
import { startDeviceCallSync } from '@/features/callLogs/deviceCallSync'
import { useUnreadNotificationCount } from '@/api/queries'
import { usePushNotifications } from '@/features/notifications/usePushNotifications'
import { NotificationPopups } from '@/features/notifications/NotificationPopups'
import { ContactExportProgress } from '@/features/contacts/admin/ContactExportProgress'
import { useInboxSound } from '@/features/inbox/useInboxSound'
import { LeaveToggle } from '@/features/leave/LeaveToggle'

// feature = the role-grid feature(s) an item needs (same names as orm-whatsapp's sidebar). A staff role allowed nothing
// on it (no view, add, edit or delete) doesn't see the item; admins see everything. Home and Recording are for everyone.
const NAV_ITEMS: { to: string; label: string; icon: typeof Home; feature?: string | string[]; adminOnly?: boolean }[] = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
  { to: '/campaigns', label: 'Pipelines', icon: Megaphone, feature: 'lead_campaigns' },
  { to: '/inbox', label: 'Inbox', icon: MessagesSquare, feature: 'inbox' },
  { to: '/contacts', label: 'Contacts', icon: Users, feature: 'leads' },
  { to: '/followups', label: 'Follow-ups', icon: CalendarClock, feature: 'followups' },
  { to: '/deals', label: 'Deals', icon: Handshake, feature: 'deals' },
  { to: '/meetings', label: 'Meetings', icon: CalendarCheck, feature: 'meetings' },
  { to: '/payments', label: 'Payments', icon: Wallet, feature: 'payments' },
  { to: '/target', label: 'Target', icon: Target, feature: ['deals', 'payments'] },
  { to: '/settings/call-recording', label: 'Recording', icon: Settings },
]

export function AppShell() {
  const navigate = useNavigate()
  const { pathname, state: routeState } = useLocation()
  const canAddContact = useCanAccess('leads')
  // The phone's bottom bar is for the top-level pages; a chat, a form or one record gets the whole screen.
  const onPipeline = /^\/campaigns\/[^/]+\/leads$/.test(pathname)
  // Always there, except inside a chat, where the message box needs the bottom of the screen.
  const showBottomBar = !/^\/(inbox|team-chat)\/[^/]+$/.test(pathname)
  const user = useAuthStore((s) => s.user)
  const isAdmin = useAuthStore((s) => s.isAdmin)
  // One contact's page: the header shows Back instead of the menu button.
  const onContact = /^\/contacts\/(?!new$|import$)[^/]+$/.test(pathname)
  const onNewMeeting = pathname === '/meetings/new'
  const onMeeting = /^\/meetings\/(?!new$|links$)[^/]+$/.test(pathname)
  const onDeal = /^\/deals\/(?!new$)[^/]+$/.test(pathname)
  const onNewDeal = pathname === '/deals/new'
  const onNewFollowup = pathname === '/followups/new'
  const onProjectNotes = /^\/tasks\/projects\/[^/]+\/notes$/.test(pathname)
  const onTask = /^\/tasks\/(?!new$|board$)[^/]+$/.test(pathname)
  const onNewPayment = pathname === '/payments/new'
  const onPayment = /^\/payments\/(?!new$)[^/]+$/.test(pathname)
  const onPending = pathname.startsWith('/payments/pending/')
  const onPerformance = pathname === '/campaigns/performance'
  const onSales = pathname === '/campaigns/dashboard'
  const onPipelineForm = /^\/campaigns\/(new|[^/]+\/edit)$/.test(pathname)
  const onUpload = /^\/campaigns\/[^/]+\/upload$/.test(pathname)
  const onNewTicket = pathname === '/tickets/new'
  const onPipelineSettings = /^\/campaigns\/[^/]+\/settings$/.test(pathname)
  const onPipelineCalls = /^\/campaigns\/[^/]+\/call-logs$/.test(pathname)
  const onAddExisting = /^\/campaigns\/[^/]+\/add-existing$/.test(pathname)
  const onTicket = /^\/tickets\/(?!new$)[^/]+$/.test(pathname)
  // Where the header's Back button leads; null shows the menu button instead.
  const onOverview = pathname === '/admin/overview'
  const meetingTask = /^\/meetings\/(?!links\/)[^/]+\/(edit|complete|reschedule|transfer)$/.exec(pathname)?.[1]
  const onTeamPerformance = pathname === '/admin/performance'
  const onStaffReport = /^\/admin\/performance\/[^/]+$/.test(pathname)
  const onStaffList = pathname === '/admin/staff'
  const onAccount = pathname === '/admin/account'
  const onBusinesses = pathname === '/admin/businesses'
  const onAddBusiness = pathname === '/admin/businesses/new'
  const onLeadStatus = pathname === '/admin/lead-status'
  const onLabels = pathname === '/admin/labels'
  const onGroups = pathname === '/admin/groups'
  const onManageFlags = pathname === '/admin/flags'
  const onTrash = pathname === '/admin/trash'
  const onCollect = pathname === '/admin/collect'
  const onTicketSetup = pathname === '/admin/ticket-setup'
  const onProjects = pathname === '/admin/projects'
  // One project: its own name is the title, which the page supplies.
  const onProject = /^\/admin\/projects\/[^/]+$/.test(pathname)
  const onProducts = pathname === '/admin/products'
  const onSequences = pathname === '/admin/sequences'
  const onSequenceReport = /^\/admin\/sequences\/(?!new$)[^/]+$/.test(pathname)
  const onTemplates = pathname === '/admin/templates'
  const onBots = pathname === '/admin/bots'
  const onAiModels = pathname === '/admin/ai'
  const onEmailSetup = pathname === '/admin/email'
  const onWhatsApp = pathname === '/admin/whatsapp'
  const onBookingLinks = pathname === '/meetings/links'
  const onBroadcasts = pathname === '/admin/broadcasts'
  const backTo = onAiModels ? '/admin' : onEmailSetup ? '/admin' : onWhatsApp ? '/admin' : onBots ? '/admin' : onSequenceReport ? '/admin/sequences' : onSequences ? '/admin' : onTemplates ? '/admin' : onProjects ? '/admin' : onProject ? '/admin/projects' : onTicketSetup ? '/admin' : onCollect ? '/admin' : onTrash ? '/admin' : onManageFlags ? '/admin' : onGroups ? '/admin' : onBusinesses ? '/admin' : onAddBusiness ? '/admin/businesses' : onAccount ? '/admin' : onAddExisting ? `${pathname.slice(0, -'/add-existing'.length)}/leads` : onPipelineCalls ? `${pathname.slice(0, -'/call-logs'.length)}/leads` : onPipelineSettings ? '/campaigns' : onNewTicket ? '/tickets' : onProjectNotes ? '/tasks/board' : onTask ? '/tasks' : onNewFollowup ? '/followups' : onBroadcasts ? '/admin' : onBookingLinks ? '/meetings' : onProducts ? '/admin' : onLabels ? '/admin' : onLeadStatus ? '/admin' : onStaffList ? '/admin' : onStaffReport ? '/admin/performance' + window.location.search.replace('tab=achievements', 'view=salary') : onTeamPerformance ? '/admin' : meetingTask ? pathname.replace(/\/[^/]+$/, '') : onOverview ? '/admin' : onContact ? '/contacts' : onPipeline ? '/campaigns' : onNewMeeting ? ((routeState as { back?: string } | null)?.back ?? '/meetings') : onMeeting ? '/meetings' : onDeal || onNewDeal ? '/deals' : onNewPayment || onPayment || onPending ? '/payments' : onPerformance || onSales ? '/campaigns' : onPipelineForm ? (pathname === '/campaigns/new' ? '/campaigns' : pathname.replace(/edit$/, 'settings')) : onUpload ? pathname.replace(/upload$/, 'leads') : onTicket ? '/tickets' : null
  const pageTitle = onAiModels ? 'AI models' : onEmailSetup ? 'Email (ZeptoMail)' : onWhatsApp ? 'WhatsApp connection' : onBots ? 'Bot Activity' : onSequenceReport ? 'Sequence report' : onSequences ? 'Sequences' : onTemplates ? 'Templates' : onProjects ? 'Projects' : onTicketSetup ? 'Ticket Setup' : onCollect ? 'Collect Payments' : onTrash ? 'Trash' : onManageFlags ? 'Manage flags' : onGroups ? 'Groups' : onBusinesses ? 'Businesses' : onAddBusiness ? 'Add business' : onAccount ? 'My Account' : onAddExisting ? 'Add existing leads' : onPipelineCalls ? 'Call logs' : onPipelineSettings ? 'Pipeline settings' : onNewTicket ? 'New ticket' : onProjectNotes ? 'Project notes' : onTask ? 'Task details' : onNewFollowup ? 'New follow-up' : onBroadcasts ? 'Broadcasts' : onProducts ? 'Products' : onLabels ? 'Labels' : onLeadStatus ? 'Lead Status' : onStaffList ? 'Staff' : onTeamPerformance ? 'Team Performance' : meetingTask ? { edit: 'Edit meeting', complete: 'Complete meeting', reschedule: 'Reschedule meeting', transfer: 'Transfer meeting' }[meetingTask] : onOverview ? 'Business Overview' : onContact ? 'Contact details' : onNewMeeting ? 'New meeting' : onMeeting ? 'Meeting details' : onDeal ? 'Deal details' : onNewDeal ? 'New deal' : onNewPayment ? 'Log payment' : onPayment ? 'Payment details' : onPending ? 'Pending payment' : onPerformance ? 'Campaign Performance' : onSales ? 'Sales Dashboard' : onUpload ? 'Bulk upload' : onTicket ? 'Ticket details' : onPipelineForm ? (pathname === '/campaigns/new' ? 'New pipeline' : 'Edit pipeline') : pathname === '/home' ? 'Dashboard' : pathname === '/menu' ? 'Menu' : pathname === '/inbox' ? 'Inbox' : pathname === '/contacts/new' ? 'New contact' : pathname === '/campaigns' ? (isAdmin ? 'Pipelines' : 'My Pipelines') : null
  const permissions = useAuthStore((s) => s.permissions)
  const navItems = NAV_ITEMS.filter((item) => isAdmin || (!item.adminOnly && (!item.feature || grantsAny(permissions, item.feature))))
  // The owner's business name, with a switcher when there is more than one. Staff see neither.
  const isOwner = useAuthStore((s) => s.isOwner)
  const businesses = useAuthStore((s) => s.businesses)
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId)
  const businessName = businesses.find((b) => b.id === activeBusinessId)?.name
  const canSwitch = businesses.length > 1
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const logout = useAuthStore((s) => s.logout)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)
  const userName = user?.name ?? 'Executive'
  // The job comes first: a manager who was also given admin access is still shown as a manager.
  const roleLabel = user?.role?.trim() || (isAdmin ? 'Admin' : 'Staff')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  // An open WhatsApp chat has its own header, so the app's one steps aside (as in WhatsApp).
  const inChat = /^\/(inbox|team-chat)\/[^/]+$/.test(pathname)

  // Pages with a fixed name above; every other page sends its own.
  const sentTitle = usePageTitleStore((s) => s.title)
  const headerTitle = pageTitle ?? sentTitle

  usePushNotifications()
  useInboxSound()
  const { data: unreadCount = 0 } = useUnreadNotificationCount()

  useEffect(() => {
    startDeviceCallSync()
  }, [])

  // The logout buttons only ask; this runs once the executive confirms.
  // Logout waits (up to ~3s) for the push token to be unregistered, so the
  // dialog stays open with the button disabled until it's done.
  async function confirmLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await logout()
    } finally {
      setLoggingOut(false)
      setConfirmLogoutOpen(false)
      navigate('/login', { replace: true })
    }
  }

  return (
    <div className="flex h-dvh flex-col bg-[var(--bg)] md:flex-row">
      <aside
        className="hidden shrink-0 flex-col items-center border-r border-[var(--border)] bg-[var(--surface)] py-4 md:flex"
        style={{ width: 'var(--rail-width)' }}
      >
        <img src="/logo.png" alt="Staff Crm" className="mb-3 h-9 w-9 rounded-full" />
        <span title={`${userName} · ${roleLabel}`} className="mb-4 shrink-0">
          <Avatar name={userName} size={34} />
        </span>
        {/* Scrolls on a short screen, so no item (or the logout button below) is cut off. */}
        <nav className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-2 [scrollbar-width:none]">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} title={label} className="relative flex w-full shrink-0 flex-col items-center gap-1 rounded-lg py-2.5">
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-colors',
                      isActive ? 'bg-[var(--accent)]' : 'bg-transparent',
                    )}
                  />
                  <Icon size={18} className={isActive ? 'text-[var(--accent-strong)]' : 'text-[var(--text-muted)]'} />
                  <span
                    className={cn(
                      'font-display text-center text-[9.5px] font-medium leading-tight',
                      isActive ? 'text-[var(--accent-strong)]' : 'text-[var(--text-muted)]',
                    )}
                  >
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-2 flex w-full shrink-0 flex-col items-center gap-1 border-t border-[var(--border)] pt-2">
          <LeaveToggle variant="rail" />
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-h)]"
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
        <button
          type="button"
          onClick={() => setConfirmLogoutOpen(true)}
          title="Log out"
          className="flex flex-col items-center gap-1 py-2.5 text-[var(--text-muted)] hover:text-[var(--error)]"
        >
          <LogOut size={17} />
        </button>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!inChat && (
        <header className="relative z-20 flex min-h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-[0_6px_16px_-10px_rgba(15,11,31,0.3)] sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {backTo && (
              <button
                type="button"
                // Back to wherever this page was opened from; the fixed address is only for a freshly opened one.
                onClick={() => (!onPipeline && canGoBack() ? navigate(-1) : navigate(backTo))}
                aria-label="Back"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-h)] hover:bg-[var(--surface-hover)] md:hidden"
              hidden={Boolean(backTo)}
            >
              <Menu size={20} />
            </button>
            {headerTitle && (
              <div className="min-w-0">
                <p className="truncate font-display text-[17.5px] font-bold leading-tight text-[var(--text-h)]">{headerTitle}</p>
                {pathname === '/home' && <p className="truncate text-[11.5px] leading-tight text-[var(--text-muted)]">{roleLabel}</p>}
              </div>
            )}
            {/* Tablet and desktop; on a phone this lives in the side menu. */}
            {isOwner && businessName && (
              <button
                type="button"
                onClick={() => setSwitcherOpen(true)}
                disabled={!canSwitch}
                title={canSwitch ? 'Switch business' : businessName}
                className="hidden h-9 min-w-0 max-w-[260px] items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-[12.5px] font-medium text-[var(--text-h)] enabled:hover:bg-[var(--surface-hover)] md:flex"
              >
                <Building2 size={14} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />
                <span className="truncate">{businessName}</span>
                {canSwitch && <ChevronsUpDown size={13} aria-hidden className="shrink-0 text-[var(--text-muted)]" />}
              </button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
          {canAddContact && pathname !== '/contacts/new' && (
            <button
              type="button"
              onClick={() => navigate('/contacts/new')}
              title="Add new contact"
              aria-label="Add new contact"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--ink)] hover:bg-[var(--accent-strong)]"
            >
              <UserPlus size={18} />
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/notifications')}
            title="Notifications"
            aria-label="Notifications"
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
          >
            <Bell size={19} />
            {unreadCount > 0 && (
              <span className="absolute right-0 top-0 min-w-[16px] rounded-full bg-[var(--error)] px-1 text-center text-[9.5px] font-semibold leading-4 text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
          </div>
        </header>
        )}
        <RouteFetchBar />
        <NotificationPopups />
        <ContactExportProgress />
        <PlanBanner />

        <main className="min-h-0 flex-1 overflow-hidden">
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--text-h)]" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
        {showBottomBar && <BottomBar />}
      </div>

      {drawerOpen && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setDrawerOpen(false)} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[var(--border)] bg-[var(--surface)] p-3 transition-transform duration-200 ease-out md:hidden',
          drawerOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between px-1 py-2">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Staff Crm" className="h-8 w-8 rounded-full" />
            <span className="font-display text-[14px] font-semibold text-[var(--text-h)]">Staff Crm</span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mb-1 flex items-center gap-3 rounded-xl bg-[var(--surface-hover)] px-3 py-2.5">
          <Avatar name={userName} size={38} />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold leading-tight text-[var(--text-h)]">{userName}</p>
            <p className="truncate text-[12px] text-[var(--text-muted)]">{roleLabel}</p>
          </div>
        </div>
        {isOwner && businessName && (
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false)
              setSwitcherOpen(true)
            }}
            disabled={!canSwitch}
            className="mt-1 flex min-h-12 items-center gap-2.5 rounded-xl border border-[var(--border)] px-3 py-2 text-left enabled:hover:bg-[var(--surface-hover)]"
          >
            <Building2 size={17} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] text-[var(--text-muted)]">{canSwitch ? 'Switch business' : 'Business'}</span>
              <span className="block truncate text-[13.5px] font-semibold text-[var(--text-h)]">{businessName}</span>
            </span>
            {canSwitch && <ChevronsUpDown size={15} aria-hidden className="shrink-0 text-[var(--text-muted)]" />}
          </button>
        )}
        <nav className="mt-2 flex-1 space-y-1 overflow-y-auto">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setDrawerOpen(false)} className="relative flex items-center gap-3 rounded-lg px-3 py-2.5">
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full',
                      isActive ? 'bg-[var(--accent)]' : 'bg-transparent',
                    )}
                  />
                  <Icon size={17} className={isActive ? 'text-[var(--accent-strong)]' : 'text-[var(--text-muted)]'} />
                  <span
                    className={cn(
                      'text-[13.5px] font-medium',
                      isActive ? 'text-[var(--accent-strong)]' : 'text-[var(--text)]',
                    )}
                  >
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-2 shrink-0 space-y-1 border-t border-[var(--border)] pt-2">
          <LeaveToggle variant="menu" />
          <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            onClick={toggleTheme}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)]"
          >
            <Moon size={17} aria-hidden className="text-[var(--text-muted)]" />
            <span className="flex-1 text-left">Dark mode</span>
            <span
              aria-hidden
              className={cn('relative inline-flex h-4 w-7 items-center rounded-full transition-colors', theme === 'dark' ? 'bg-[var(--accent)]' : 'bg-[var(--border)]')}
            >
              <span className={cn('inline-block h-3 w-3 rounded-full bg-white transition-transform', theme === 'dark' ? 'translate-x-3.5' : 'translate-x-0.5')} />
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            // Close the side menu first so the question shows on a clean page.
            setDrawerOpen(false)
            setConfirmLogoutOpen(true)
          }}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--error)]"
        >
          <LogOut size={17} />
          Logout
        </button>
        <p className="px-3 pb-1 pt-2 text-[11.5px] text-[var(--text-muted)]">Version {APP_VERSION}</p>
      </aside>

      <BusinessSwitchDialog open={switcherOpen} onClose={() => setSwitcherOpen(false)} />

      <Dialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        // A small centred card with space around it on a phone, not a strip touching both edges.
        className="!w-[calc(100%-2.5rem)] max-w-sm self-center sm:!w-full !h-auto rounded-[var(--radius-card)] border border-[var(--border)]"
      >
        <Dialog.Header className="border-b-0 pb-1">
          <Dialog.Title>Log out?</Dialog.Title>
          <Dialog.CloseButton onClose={() => setConfirmLogoutOpen(false)} />
        </Dialog.Header>
        <Dialog.Body>
          <p className="text-[14px] text-[var(--text)]">You’ll need to sign in again to use the app.</p>
        </Dialog.Body>
        <Dialog.Footer className="border-t-0 pt-1">
          <Button variant="secondary" className="flex-1 justify-center sm:flex-none" onClick={() => setConfirmLogoutOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" className="flex-1 justify-center sm:flex-none" onClick={confirmLogout} disabled={loggingOut}>
            {loggingOut ? 'Logging out…' : 'Yes, log out'}
          </Button>
        </Dialog.Footer>
      </Dialog>
    </div>
  )
}
