import { CALL_STATUS_FLAG_LABELS, type CallStatusFlagKey, type CrmLead } from '@/api/crmApi'
import type { Conversation } from '@/api/inboxApi'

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

const endOfDay = (date: string) => new Date(`${date}T23:59:59`)

/** The pipeline is handled by the page (it picks the chat list); this checks the rest. */
/** `lead` is the chat contact's CRM lead, if it has one. */
export function matchesInboxFilters(c: Conversation, f: InboxFilters, lead: CrmLead | undefined, now: number) {
  if (f.agentId === 'unassigned' ? c.assignedAgentId : f.agentId && c.assignedAgentId !== f.agentId) return false
  if (f.labelName && !(c.tags ?? []).includes(f.labelName)) return false
  if (f.unreadOnly && c.unreadCount === 0) return false
  if (f.unrepliedOnly && c.lastMessage?.direction !== 'in') return false
  if (f.window) {
    const open = c.sessionExpiresAt ? new Date(c.sessionExpiresAt).getTime() > now : false
    if (open !== (f.window === 'open')) return false
  }
  if (f.dateFrom && new Date(c.lastMessageAt) < new Date(`${f.dateFrom}T00:00:00`)) return false
  if (f.dateTo && new Date(c.lastMessageAt) > endOfDay(f.dateTo)) return false
  if (f.createdFrom && !(lead && new Date(lead.created_at) >= new Date(`${f.createdFrom}T00:00:00`))) return false
  if (f.createdTo && !(lead && new Date(lead.created_at) <= endOfDay(f.createdTo))) return false
  if (f.leadStatus && lead?.lead_status !== f.leadStatus) return false
  if (f.productId && !lead?.products?.some((p) => p.id === f.productId)) return false
  if (f.flag && !leadHasFlag(lead, f.flag)) return false
  return true
}

/** The filter holds a flag id; one saved before flags were editable holds an original key instead. */
function leadHasFlag(lead: CrmLead | undefined, flag: string) {
  if (!lead) return false
  if (lead.flag_id === flag) return true
  return flag in CALL_STATUS_FLAG_LABELS && lead[flag as CallStatusFlagKey] === true
}
