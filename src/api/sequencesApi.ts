import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// Admin: WhatsApp sequences (messages sent one after another). Same endpoints as orm-whatsapp's Sequences tab.

export type SequenceStatus = 'active' | 'paused'

export interface SequenceStep {
  id: string
  position: number
  /** Wait after the previous step (step 1: after joining). */
  delayMinutes: number
  messageType: 'text' | 'image' | 'template'
  body: string | null
  caption: string | null
  templateName: string | null
}

export interface Sequence {
  id: string
  botId: string
  name: string
  status: SequenceStatus
  stopOnReply: boolean
  steps: SequenceStep[]
  /** Contacts by where they are. `active` ones are still due messages. */
  counts: { active: number; completed: number; unsubscribed: number; failed: number; replied: number; exited: number }
  /** `targeted` is every step for every contact who joined; `unreached` includes messages not sent yet. */
  stats: { targeted: number; sent: number; delivered: number; opened: number; unreached: number; lastSentAt: string | null }
}

export interface SequenceReportStep {
  position: number
  delayMinutes: number
  targeted: number
  sent: number
  delivered: number
  opened: number
  failed: number
}

export interface SequenceReport {
  totals: { targeted: number; sent: number; delivered: number; opened: number }
  steps: SequenceReportStep[]
}

export type SequenceMessageStatus = 'sent' | 'delivered' | 'read' | 'failed'

export interface SequenceMessage {
  id: string
  step: number | null
  phone: string
  name: string | null
  status: SequenceMessageStatus
  sentAt: string | null
  deliveredAt: string | null
  openedAt: string | null
  failedAt: string | null
  failureReason: string | null
}

const request = <T>(path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET') => apiRequest<T>(path, { method, headers: crmSessionAuthHeaders() })
const id = encodeURIComponent

export const fetchSequences = (botId: string) => request<Sequence[]>(`/automation/sequences/list?bot_id=${id(botId)}`)
export const fetchSequence = (sequenceId: string) => request<Sequence>(`/automation/sequences/detail/${id(sequenceId)}`)
export const fetchSequenceReport = (sequenceId: string) => request<SequenceReport>(`/automation/sequences/report/${id(sequenceId)}`)

export const MESSAGES_PER_PAGE = 25

export async function fetchSequenceMessages(sequenceId: string, { step, search, page }: { step: number | null; search: string; page: number }) {
  const query = new URLSearchParams({ page: String(page), per_page: String(MESSAGES_PER_PAGE) })
  if (step) query.set('step', String(step))
  if (search) query.set('search', search)
  const { rows, total } = await request<{ rows: SequenceMessage[]; total: number }>(`/automation/sequences/report/${id(sequenceId)}/messages?${query}`)
  return { items: rows, total, page, totalPages: Math.max(1, Math.ceil(total / MESSAGES_PER_PAGE)) }
}

/** How many rules are switched on to add contacts by themselves. */
export const fetchActiveRuleCount = async (sequenceId: string) => (await request<{ enabled: boolean }[]>(`/automation/sequences/${id(sequenceId)}/triggers`)).filter((r) => r.enabled).length

export const pauseSequence = (sequenceId: string) => request<Sequence>(`/automation/sequences/pause/${id(sequenceId)}`, 'POST')
/** Messages that fell due while paused go out within minutes. */
export const resumeSequence = (sequenceId: string) => request<Sequence>(`/automation/sequences/resume/${id(sequenceId)}`, 'POST')
/** Everyone still in it stops receiving its messages. */
export const deleteSequence = (sequenceId: string) => request<unknown>(`/automation/sequences/delete/${id(sequenceId)}`, 'DELETE')
