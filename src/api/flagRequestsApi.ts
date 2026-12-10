// Flag requests: an admin / manager sends a flag to a lead's owner, who answers it once (crmbackend /crm/flag-requests).
import { apiRequest, apiRequestWithMeta } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { PAGE_SIZE, toPageResult, type PageResult } from '@/lib/paging'

export type FlagRequestStatus = 'waiting' | 'not_talked' | 'talked'
export type FlagReplyReason = 'no_answer' | 'busy' | 'wrong_number' | 'other'

export interface FlagReply {
  id: string
  result: 'talked' | 'not_talked'
  reason: FlagReplyReason | null
  note: string | null
  by_name: string
  at: string
}

export interface FlagRequest {
  id: string
  lead_id: string
  contact_name: string | null
  contact_phone: string | null
  flag_id: string | null
  flag_name: string
  flag_color: string
  message: string
  due_at: string | null
  status: FlagRequestStatus
  assignee_name: string | null
  sent_by_name: string
  created_at: string
  /** The signed-in user may answer it (it is still waiting and they hold the lead). */
  can_reply: boolean
  replies: FlagReply[]
}

export interface FlagRequestFilters {
  status?: FlagRequestStatus
  leadId?: string
  /** The contact's name, number or email. */
  search?: string
}

/** One page, newest first. `summary` holds the count per status (for the same search). */
export async function fetchFlagRequestsPage(filters: FlagRequestFilters & { page: number }): Promise<PageResult<FlagRequest>> {
  const params = new URLSearchParams({
    page: String(filters.page),
    per_page: String(PAGE_SIZE),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.leadId ? { lead_id: filters.leadId } : {}),
    ...(filters.search ? { search: filters.search } : {}),
  })
  const result = await apiRequestWithMeta<FlagRequest[], { counts: Record<FlagRequestStatus, number> }>(`/crm/flag-requests?${params}`, {
    headers: crmSessionAuthHeaders(),
  })
  return toPageResult(result.data, result.meta, result.counts)
}

export async function sendFlagRequest(input: { leadId: string; flagId: string; message: string; dueAt?: string }): Promise<FlagRequest> {
  return apiRequest<FlagRequest>('/crm/flag-requests', {
    method: 'POST',
    headers: crmSessionAuthHeaders(),
    body: JSON.stringify({ lead_id: input.leadId, flag_id: input.flagId, message: input.message, ...(input.dueAt ? { due_at: input.dueAt } : {}) }),
  })
}

export async function replyToFlagRequest(input: { id: string; result: 'talked' | 'not_talked'; reason?: FlagReplyReason; note?: string }): Promise<FlagRequest> {
  return apiRequest<FlagRequest>(`/crm/flag-requests/${input.id}/reply`, {
    method: 'POST',
    headers: crmSessionAuthHeaders(),
    body: JSON.stringify({ result: input.result, reason: input.reason, note: input.note }),
  })
}
