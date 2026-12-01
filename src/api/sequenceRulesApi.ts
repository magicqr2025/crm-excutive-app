import type { RuleChanges, RuleEvent, RuleInput, RuleMatchInput, SavedRule } from '@/features/sequences/rules/ruleDraft'
import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// Admin: the rules that add contacts to a sequence by themselves. Same endpoints as orm-whatsapp's "Auto-enrol rules".

export interface SequenceRule extends SavedRule {
  id: string
  event: RuleEvent
  enabled: boolean
  /** With "include existing" off, only what happened from this moment counts. */
  activeFrom: string
  lastRunAt: string | null
  totalEnrolled: number
}

export interface MatchPreview {
  count: number
  /** There are more than the server counted. */
  more: boolean
  sample: string[]
}

const request = <T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown) =>
  apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const base = (sequenceId: string) => `/automation/sequences/${encodeURIComponent(sequenceId)}/triggers`
const one = (sequenceId: string, ruleId: string) => `${base(sequenceId)}/${encodeURIComponent(ruleId)}`

/** Under the sequence's own key, so refreshing the sequence refreshes its rules too. */
export const rulesKey = (sequenceId: string) => ['sequence', sequenceId, 'rules']

export const fetchRules = (sequenceId: string) => request<SequenceRule[]>(base(sequenceId))

/** If it is switched on, contacts can join at the next check, a few minutes later. */
export const createRule = (sequenceId: string, input: RuleInput) => request<SequenceRule>(base(sequenceId), 'POST', input)
export const updateRule = (sequenceId: string, ruleId: string, changes: RuleChanges) => request<SequenceRule>(one(sequenceId, ruleId), 'PUT', changes)

/** Contacts already in the sequence stay in it. */
export const deleteRule = (sequenceId: string, ruleId: string) => request<unknown>(one(sequenceId, ruleId), 'DELETE')

/** Who matches today and isn't in the sequence yet. Nobody is added. */
export const previewRule = (sequenceId: string, match: RuleMatchInput) => request<MatchPreview>(`${base(sequenceId)}/preview`, 'POST', { ...match, includeExisting: true })
