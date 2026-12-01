import type { ConditionSpec } from '@/features/conditions/conditionCatalog'
import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import type { SequenceChanges, StepInput } from '@/features/sequences/form/sequenceDraft'

// Admin: WhatsApp sequences (messages sent one after another). Same endpoints as orm-whatsapp's Sequences tab.

export type SequenceStatus = 'active' | 'paused'

export interface SequenceStep {
  id: string
  position: number
  /** Wait after the previous step (step 1: after joining). */
  delayMinutes: number
  messageType: 'text' | 'image' | 'template'
  body: string | null
  /** An image is either a stored link, or (older ones, and the admin web app's) a WhatsApp media id. */
  mediaId: string | null
  mediaUrl?: string | null
  mediaMimeType: string | null
  caption: string | null
  templateId: string | null
  templateName: string | null
}

export interface Sequence {
  id: string
  botId: string
  name: string
  status: SequenceStatus
  stopOnReply: boolean
  /** Extra stop rules: a contact who matches them is taken out before their next message (null = none). */
  exitFilters: ConditionSpec | null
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

const request = <T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown) =>
  apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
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

/** A new sequence starts active; nothing is sent until contacts join it. */
export const createSequence = (input: { botId: string; name: string; stopOnReply: boolean; steps: StepInput[]; exitFilters: ConditionSpec | null }) => request<Sequence>('/automation/sequences/add', 'POST', input)

/** Only what is sent changes. New steps replace the old ones; contacts part-way keep their step number. */
export const updateSequence = (sequenceId: string, changes: SequenceChanges) => request<Sequence>(`/automation/sequences/update/${id(sequenceId)}`, 'PUT', changes)
