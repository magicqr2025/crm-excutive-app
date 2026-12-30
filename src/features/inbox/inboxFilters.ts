export type WindowFilter = 'open' | 'closed' | null

export interface InboxFilters {
  /** Pipeline id (a pipeline the user is on). */
  pipelineId: string | null
  labelName: string | null
  /** A staff user id, or 'unassigned'. Only offered to admins / managers. */
  agentId: string | null
  /** WhatsApp 24-hour reply window. */
  window: WindowFilter
  /** Last message date range, YYYY-MM-DD. */
  dateFrom: string | null
  dateTo: string | null
  /** When the customer (lead) was added, YYYY-MM-DD. */
  createdFrom: string | null
  createdTo: string | null
  unreadOnly: boolean
  /** The customer sent the last message. */
  unrepliedOnly: boolean
  /** Lead status name. */
  leadStatus: string | null
  productId: string | null
  /** A call-flag id (or an original flag key on older saves). */
  flag: string | null
}

export const EMPTY_INBOX_FILTERS: InboxFilters = {
  pipelineId: null,
  labelName: null,
  agentId: null,
  window: null,
  dateFrom: null,
  dateTo: null,
  createdFrom: null,
  createdTo: null,
  unreadOnly: false,
  unrepliedOnly: false,
  leadStatus: null,
  productId: null,
  flag: null,
}

const STORAGE_KEY = 'exec_inbox_filters'

export function readInboxFilters(): InboxFilters {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { ...EMPTY_INBOX_FILTERS, ...(JSON.parse(raw) as Partial<InboxFilters>) }
  } catch {
    // Unreadable or storage unavailable: start clean.
  }
  return EMPTY_INBOX_FILTERS
}

export function writeInboxFilters(filters: InboxFilters) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filters))
  } catch {
    // Storage unavailable — the choice just isn't remembered.
  }
}

/** How many filters are on — the date range counts once. */
export function countInboxFilters(f: InboxFilters) {
  return [f.pipelineId, f.labelName, f.agentId, f.window, f.unreadOnly, f.unrepliedOnly, f.leadStatus, f.productId, f.flag, f.dateFrom || f.dateTo, f.createdFrom || f.createdTo].filter(Boolean).length
}

const startOfDay = (date: string) => new Date(`${date}T00:00:00`).toISOString()
const endOfDay = (date: string) => new Date(`${date}T23:59:59`).toISOString()

/** The search and filters as the chat-list request takes them. `campaign` is the chosen pipeline's name. */
export function inboxQueryParams(f: InboxFilters, search: string, campaign: string | null): Record<string, string> {
  const params: Record<string, string | null | false> = {
    // A chat started but never written in stays out of the list.
    has_message: '1',
    search,
    campaign,
    label: f.labelName,
    agent_id: f.agentId,
    window: f.window,
    message_from: f.dateFrom && startOfDay(f.dateFrom),
    message_to: f.dateTo && endOfDay(f.dateTo),
    created_from: f.createdFrom && startOfDay(f.createdFrom),
    created_to: f.createdTo && endOfDay(f.createdTo),
    unread: f.unreadOnly && '1',
    unreplied: f.unrepliedOnly && '1',
    lead_status: f.leadStatus,
    product_id: f.productId,
    flag: f.flag,
  }
  return Object.fromEntries(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])))
}
