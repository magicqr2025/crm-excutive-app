import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Ban, Bot, Check, CheckCheck, Inbox as InboxIcon, MessageCirclePlus, MessagesSquare, RefreshCw, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { SearchBox } from '@/components/ui/SearchBox'
import { useToast } from '@/components/ui/useToast'
import { cn } from '@/lib/utils'
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import { useMyLeadCampaigns, useStaffList } from '@/api/queries'
import { fetchChatlessLeads, fetchConversationsPage, type ChatlessLead, type Conversation } from '@/api/inboxApi'
import { aiBadge } from './aiChat'
import { formatListTime } from './inboxFormat'
import { InboxFilterDialog } from './InboxFilterDialog'
import { countInboxFilters, EMPTY_INBOX_FILTERS, inboxQueryParams, readInboxFilters, writeInboxFilters, type InboxFilters } from './inboxFilters'
import { useRecentChats, useStartConversation } from './useInbox'

type Filter = 'all' | 'unread' | 'open'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'open', label: 'Open' },
]

/** The tab and search text stay while the app is open, so coming back from a chat shows the same list. */
const VIEW_KEY = 'exec_inbox_view'
const PAGE = 10
const MAX_CHATS = 1000
function readView(): { search: string; filter: Filter; limit: number } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(VIEW_KEY) ?? '{}') as { search?: string; filter?: Filter; limit?: number }
    return { search: saved.search ?? '', filter: FILTERS.some((f) => f.value === saved.filter) ? saved.filter! : 'all', limit: Math.min(MAX_CHATS, Math.max(PAGE, Number(saved.limit) || PAGE)) }
  } catch {
    return { search: '', filter: 'all', limit: PAGE }
  }
}

/** Chat-list preview for a last message that has no text of its own. */
const EMPTY_PREVIEW: Record<string, string> = {
  image: '📷 Photo',
  video: '🎥 Video',
  audio: '🎤 Voice note',
  document: '📄 Document',
  template: 'Template',
  unsupported: 'Unsupported message',
}

// The customer wrote last and nobody has answered yet.
const isAwaiting = (c: Conversation) => c.lastMessage?.direction === 'in'

function DeliveryTick({ status }: { status: NonNullable<Conversation['lastMessage']>['status'] }) {
  if (status === 'failed') return <AlertCircle size={13} className="shrink-0 text-[var(--error)]" />
  if (status === 'read') return <CheckCheck size={13} className="shrink-0 text-[var(--info)]" />
  if (status === 'delivered') return <CheckCheck size={13} className="shrink-0" />
  return <Check size={13} className="shrink-0" />
}

// A flat chat-list row, as in WhatsApp: the avatar, then the text with a hairline under it.
const ROW =
  'relative flex w-full items-stretch gap-3 border-b border-[var(--border)] pl-4 text-left transition-colors hover:bg-[var(--surface-hover)] active:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]'
const ROW_BODY = 'min-w-0 flex-1 py-3 pr-4'
const CHIP = 'inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 font-medium'

function ConversationRow({ conversation: c, agentName, onOpen }: { conversation: Conversation; agentName?: string; onOpen: () => void }) {
  const last = c.lastMessage
  const awaiting = isAwaiting(c)
  const unread = c.unreadCount > 0
  const tags = c.tags ?? []
  const ai = aiBadge(c.ai)
  return (
    <button type="button" onClick={onOpen} className={ROW}>
      {/* A bar on the right edge marks a customer who is waiting for an answer. */}
      {awaiting && (
        <>
          <span aria-hidden className="absolute inset-y-2 right-0 w-1 rounded-l-full bg-[var(--success)]" />
          <span className="sr-only">Awaiting reply</span>
        </>
      )}
      <span className="shrink-0 self-center">
        <Avatar name={c.contactName} size={50} />
      </span>
      <div className={cn(ROW_BODY, 'flex gap-2')}>
        <div className="min-w-0 flex-1">
          <span className={cn('block truncate text-[15.5px] leading-5 text-[var(--text-h)]', unread ? 'font-bold' : 'font-semibold')}>{c.contactName}</span>
          {/* Who spoke last: delivery ticks + "You:" for ours, darker while the message is unread or unanswered. */}
          <p className={cn('mt-1 flex min-w-0 items-center gap-1 text-[13.5px]', unread || awaiting ? 'font-semibold text-[var(--text-h)]' : 'text-[var(--text-muted)]')}>
            {last?.direction === 'out' && (
              <>
                <DeliveryTick status={last.status} />
                <span className="shrink-0">You:</span>
              </>
            )}
            <span className="truncate">{last ? last.body || EMPTY_PREVIEW[last.kind ?? ''] || 'Attachment' : 'No messages yet'}</span>
          </p>
          {(c.blocked || c.inTrash || tags.length > 0 || ai) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10.5px]">
              {c.inTrash && (
                <span className={cn(CHIP, 'bg-[var(--error-bg)] text-[var(--error)]')}>
                  <Trash2 size={10} /> In Trash
                </span>
              )}
              {c.blocked && (
                <span className={cn(CHIP, 'bg-[var(--error-bg)] text-[var(--error)]')}>
                  <Ban size={10} /> Blocked
                </span>
              )}
              {ai && (
                <span
                  className={cn(
                    CHIP,
                    ai.tone === 'accent' && 'bg-[var(--accent-bg)] text-[var(--accent-strong)]',
                    ai.tone === 'warning' && 'bg-[var(--warning-bg)] text-[var(--warning)]',
                    ai.tone === 'neutral' && 'bg-[var(--surface-hover)] text-[var(--text-muted)]',
                  )}
                >
                  <Bot size={10} /> {ai.label}
                </span>
              )}
              {tags.map((tag) => (
                <span key={tag} className={cn(CHIP, 'bg-[var(--surface-hover)] text-[var(--text-muted)]')}>
                  <span className="truncate">#{tag}</span>
                </span>
              ))}
            </div>
          )}
        </div>
        {/* Right column: whose chat it is on top, the unread count, then the time at the bottom. */}
        <div className="flex shrink-0 flex-col items-end justify-between gap-1">
          {agentName ? (
            <span className="inline-flex h-5 max-w-[110px] items-center gap-1 text-[11.5px] font-medium text-[var(--text-muted)]">
              <Avatar name={agentName} size={16} />
              <span className="truncate">{agentName.split(' ')[0]}</span>
            </span>
          ) : (
            <span className="h-5" />
          )}
          {unread && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1.5 text-[11px] font-bold text-[var(--ink)]">
              {c.unreadCount}
            </span>
          )}
          <span className={cn('text-[11.5px]', unread ? 'font-bold text-[var(--accent-strong)]' : 'font-medium text-[var(--text-muted)]')}>
            {formatListTime(c.lastMessageAt)}
          </span>
        </div>
      </div>
    </button>
  )
}

/** A pipeline lead nobody has chatted with yet: tap to start the conversation. */
function LeadRow({ lead, disabled, onOpen }: { lead: ChatlessLead; disabled: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} disabled={disabled} className={cn(ROW, 'disabled:opacity-60')}>
      <span className="shrink-0 self-center">
        <Avatar name={lead.contact_name ?? 'Unknown'} size={50} />
      </span>
      <div className={cn(ROW_BODY, 'flex items-center gap-2')}>
        <div className="min-w-0 flex-1">
        <p className="truncate text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">{lead.contact_name ?? 'Unknown contact'}</p>
        <p className="mt-1 truncate font-mono-num text-[12.5px] text-[var(--text-muted)]">{lead.contact_phone ?? '—'}</p>
        {lead.lead_status && (
          <span
            className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-semibold text-[var(--text-h)]"
            style={{ background: `color-mix(in srgb, var(--accent) 16%, transparent)` }}
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--accent)' }} />
            <span className="truncate">{lead.lead_status}</span>
          </span>
        )}
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-bg)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-strong)]">
          <MessageCirclePlus size={14} /> Start chat
        </span>
      </div>
    </button>
  )
}

/** An empty or error list: an icon, one line on what is going on, and what to do next. */
function ListNote({ icon: Icon, title, hint, tone = 'muted', action }: { icon: typeof InboxIcon; title: string; hint?: string; tone?: 'muted' | 'error'; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl', tone === 'error' ? 'bg-[var(--error-bg)] text-[var(--error)]' : 'bg-[var(--accent-bg)] text-[var(--accent-strong)]')}>
        <Icon size={22} />
      </span>
      <p className="text-[14px] font-semibold text-[var(--text-h)]">{title}</p>
      {hint && <p className="max-w-xs text-[12.5px] text-[var(--text-muted)]">{hint}</p>}
      {action}
    </div>
  )
}

export function InboxPage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const [search, setSearchState] = useState(() => readView().search)
  const [filter, setFilterState] = useState<Filter>(() => readView().filter)
  // How many chats are on screen; grows as the list is scrolled.
  const [limit, setLimit] = useState(() => readView().limit)
  const [chatlessLimit, setChatlessLimit] = useState(PAGE)
  useEffect(() => {
    try {
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ search, filter, limit }))
    } catch {
      // Storage unavailable: the view just isn't remembered.
    }
  }, [search, filter, limit])
  const [filters, setFiltersState] = useState<InboxFilters>(readInboxFilters)
  const [filterOpen, setFilterOpen] = useState(false)

  const startOver = () => {
    setLimit(PAGE)
    setChatlessLimit(PAGE)
  }
  function setSearch(next: string) {
    setSearchState(next)
    startOver()
  }
  function setFilter(next: Filter) {
    setFilterState(next)
    startOver()
  }
  function setFilters(next: InboxFilters) {
    setFiltersState(next)
    writeInboxFilters(next)
    startOver()
  }

  const activeFilterCount = countInboxFilters(filters)
  // While searching or filtering the list stays still: a bar offers to refresh when a message arrives.
  const narrowed = Boolean(search) || activeFilterCount > 0

  const { data: pipelines = [], isLoading: loadingPipelines } = useMyLeadCampaigns()
  // A remembered pipeline that is gone (or not this user's) is ignored.
  const pipeline = pipelines.find((p) => p.id === filters.pipelineId) ?? null
  // A remembered pipeline is waited for, so the unfiltered list never shows in its place.
  const ready = !(filters.pipelineId && loadingPipelines)
  const base = inboxQueryParams(filters, search, pipeline?.name ?? null)
  const tabQuery = (tab: Filter): Record<string, string> => (tab === 'unread' ? { ...base, unread: '1' } : tab === 'open' ? { ...base, window: 'open' } : base)
  // "Open" together with a "window closed" filter can match nothing.
  const possible = (tab: Filter) => !(tab === 'open' && filters.window === 'closed')

  const list = useQuery({
    queryKey: ['conversations', 'list', tabQuery(filter), limit],
    queryFn: () => fetchConversationsPage({ ...tabQuery(filter), page: '1', per_page: String(limit) }),
    enabled: ready && possible(filter),
    placeholderData: keepPreviousData,
    refetchInterval: narrowed ? false : 8000,
    refetchOnWindowFocus: !narrowed,
  })
  const tabCounts = useQueries({
    queries: FILTERS.map((f) => ({
      queryKey: ['conversations', 'count', tabQuery(f.value)],
      queryFn: () => fetchConversationsPage({ ...tabQuery(f.value), page: '1', per_page: '1' }),
      enabled: ready && f.value !== filter && possible(f.value),
      refetchInterval: narrowed ? (false as const) : 30_000,
    })),
  })
  const conversations = possible(filter) ? (list.data?.items ?? []) : []
  const total = possible(filter) ? (list.data?.total ?? 0) : 0
  // Keeping the old rows while new ones load: either more of the same list, or a different search.
  const loadingMore = list.isPlaceholderData && limit > PAGE
  const searching = list.isPlaceholderData && limit === PAGE
  const counts = Object.fromEntries(FILTERS.map((f, i) => [f.value, !possible(f.value) ? 0 : f.value === filter ? total : (tabCounts[i].data?.total ?? '…')])) as Record<Filter, number | string>

  const { data: recent = [] } = useRecentChats(true)
  const newestAt = Math.max(0, ...recent.map((c) => (c.lastCustomerMessageAt ? Date.parse(c.lastCustomerMessageAt) : 0)))
  // The newest customer message there was when the list on screen was read.
  const [seen, setSeen] = useState({ at: 0, list: 0 })
  if (newestAt && seen.list !== list.dataUpdatedAt) setSeen({ at: newestAt, list: list.dataUpdatedAt })
  const hasNew = narrowed && seen.at > 0 && newestAt > seen.at

  // Anyone with the admin role sees every chat, so each row says whose it is.
  const { data: staff = [] } = useStaffList()
  const staffName = useMemo(
    () => new Map(staff.map((s) => [s.user_id, [s.first_name, s.last_name].filter(Boolean).join(' ').trim()])),
    [staff],
  )

  // Leads of the chosen pipeline nobody has chatted with yet. Any other filter is about chats, so it hides them.
  const showChatless = Boolean(pipeline) && filter === 'all' && countInboxFilters({ ...filters, pipelineId: null }) === 0
  const chatless = useQuery({
    queryKey: ['conversations', 'chatless', pipeline?.name, search, chatlessLimit],
    queryFn: () => fetchChatlessLeads(pipeline?.name ?? '', search, chatlessLimit),
    enabled: showChatless,
    placeholderData: keepPreviousData,
  })
  // They come after the last chat.
  const allChatsShown = list.data !== undefined && conversations.length >= total
  const noChatLeads = showChatless && allChatsShown ? (chatless.data?.items ?? []) : []

  const startConversation = useStartConversation()
  function openLead(contactId: string) {
    startConversation.mutate(contactId, {
      onSuccess: (conversation) => navigate(`/inbox/${conversation.id}`),
      onError: (err) => show({ title: err instanceof Error ? err.message : 'Failed to open conversation', tone: 'error' }),
    })
  }

  const isLoading = !ready || list.isLoading
  const isError = list.isError && !list.data
  const visible = conversations
  const activeFilters = activeFilterCount
  const agentFor = (c: Conversation) => (c.assignedAgentId && staffName.get(c.assignedAgentId)) || undefined
  const renderChat = (c: Conversation) => <ConversationRow key={c.id} conversation={c} agentName={agentFor(c)} onOpen={() => navigate(`/inbox/${c.id}`)} />

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col bg-[var(--surface)]">
      <div className="shrink-0 space-y-3 px-3 pb-2 pt-3 sm:px-4">
        <div className="flex items-center gap-2">
          <div className="scroll-x-quiet flex min-w-0 flex-1 items-center gap-2" role="tablist" aria-label="Filter chats">
            {FILTERS.map((f) => {
              const on = filter === f.value
              return (
                <button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    'flex h-10 shrink-0 items-center gap-1.5 rounded-full pl-3.5 pr-2 text-[13.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]',
                    on ? 'bg-[var(--accent)] text-[var(--ink)]' : 'bg-[var(--surface-hover)] text-[var(--text)]',
                  )}
                >
                  {f.label}
                  <span
                    className={cn(
                      'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold',
                      on ? 'bg-[var(--surface)] text-[var(--accent-strong)]' : 'bg-[var(--surface)] text-[var(--text-h)]',
                    )}
                  >
                    {counts[f.value]}
                  </span>
                </button>
              )
            })}
          </div>
          {activeFilters > 0 && (
            <button
              type="button"
              onClick={() => setFilters(EMPTY_INBOX_FILTERS)}
              aria-label="Clear filters"
              title="Clear filters"
              className="flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-[var(--error)] hover:bg-[var(--error-bg)]"
            >
              <X size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label={activeFilters > 0 ? `Filters, ${activeFilters} on` : 'Filters'}
            className={cn(
              'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
              activeFilters > 0 ? 'bg-[var(--accent)] text-[var(--ink)]' : 'bg-[var(--surface-hover)] text-[var(--text-h)]',
            )}
          >
            <SlidersHorizontal size={18} />
            {activeFilters > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--text-h)] px-1 text-[11px] font-bold text-[var(--surface)]">
                {activeFilters}
              </span>
            )}
          </button>
        </div>
        <SearchBox value={search} onSubmit={setSearch} placeholder="Search name or number" />
        {narrowed && (
          <p className="text-[12.5px] text-[var(--text-muted)]" aria-live="polite">
            {searching || isLoading ? (
              'Searching…'
            ) : (
              <>
                Total - <b className="text-[var(--text-h)]">{total.toLocaleString()}</b> chat{total === 1 ? '' : 's'} found{search ? ` for “${search}”` : ''}
                {activeFilters > 0 ? ` · ${activeFilters} filter${activeFilters === 1 ? '' : 's'} on` : ''}
              </>
            )}
          </p>
        )}
        {hasNew && (
          <button
            type="button"
            onClick={() => void list.refetch()}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-bg)] text-[13px] font-semibold text-[var(--accent-strong)]"
          >
            <RefreshCw size={14} className={list.isFetching ? 'animate-spin' : ''} /> New message · Refresh
          </button>
        )}
      </div>

      <InboxFilterDialog open={filterOpen} onClose={() => setFilterOpen(false)} filters={filters} onApply={setFilters} />

      <div className="min-h-0 flex-1 overflow-y-auto pb-6">
        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <ListNote icon={AlertCircle} tone="error" title="Couldn't load your chats" hint="Check your connection, then pull down or reopen Inbox to try again." />
        ) : visible.length === 0 && noChatLeads.length === 0 ? (
          showChatless && chatless.isLoading ? (
            <PageLoader />
          ) : search ? (
            <ListNote icon={Search} title={`No chats match “${search}”`} hint="Try a name or the last digits of the number." />
          ) : activeFilters > 0 ? (
            <ListNote
              icon={SlidersHorizontal}
              title="No chats match these filters"
              hint="Change them from Filters, or clear them."
              action={
                <button type="button" onClick={() => setFilters(EMPTY_INBOX_FILTERS)} className="mt-1 h-10 rounded-xl bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--ink)]">
                  Clear filters
                </button>
              }
            />
          ) : filter !== 'all' ? (
            <ListNote icon={CheckCheck} title={filter === 'unread' ? 'All caught up' : 'No chat has its 24h window open'} hint="Switch to All to see every chat." />
          ) : (
            <ListNote icon={MessagesSquare} title="No chats yet" hint="Open one of your leads and tap Inbox to start a WhatsApp chat." />
          )
        ) : (
          <div className="flex flex-col">
            {visible.length > 0 && <div>{visible.map(renderChat)}</div>}
            {noChatLeads.length > 0 && (
              <>
                <p className="sticky top-0 z-[1] bg-[var(--bg)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  No chat yet · <span className="font-mono-num">{chatless.data?.total ?? noChatLeads.length}</span>
                </p>
                <div>
                  {noChatLeads.map((lead) => (
                    <LeadRow key={lead.id} lead={lead} disabled={startConversation.isPending} onOpen={() => openLead(lead.contact_id)} />
                  ))}
                </div>
              </>
            )}
            {!allChatsShown ? (
              <InfiniteScrollFooter hasNextPage={limit < MAX_CHATS} isFetchingNextPage={loadingMore} onLoadMore={() => setLimit((n) => n + PAGE)} />
            ) : (
              noChatLeads.length > 0 && (
                <InfiniteScrollFooter
                  hasNextPage={noChatLeads.length < (chatless.data?.total ?? 0) && chatlessLimit < MAX_CHATS}
                  isFetchingNextPage={chatless.isFetching && chatless.isPlaceholderData}
                  onLoadMore={() => setChatlessLimit((n) => n + PAGE)}
                />
              )
            )}
            {!allChatsShown && limit >= MAX_CHATS && <p className="py-3 text-center text-[12px] text-[var(--text-muted)]">Search or filter to find older chats.</p>}
          </div>
        )}
      </div>
    </div>
  )
}
