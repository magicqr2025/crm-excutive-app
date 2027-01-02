// Read-only pipeline reports. Same data as orm-whatsapp's Call Logs and Campaign Performance pages.
import type { CrmMeeting } from '@/api/crmApi'
import type { PipelineStats } from '@/features/campaigns/reports/performanceData'
import { apiRequest, apiRequestWithMeta } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { toPageResult, type PageResult } from '@/lib/paging'
import { useAuthStore } from '@/store/useAuthStore'

export type CallResult = 'connected' | 'not_connected' | 'unreviewed'

export interface TeamCall {
  id: string
  staff_name: string | null
  lead_id: string | null
  contact_name: string | null
  contact_phone: string | null
  lead_status: string | null
  /** null = synced from a phone, with no notes filed yet. */
  outcome: 'connected' | 'not_connected' | null
  reason: string | null
  remark: string | null
  duration_seconds: number | null
  call_type: 'incoming' | 'outgoing' | 'missed' | null
  followup_date: string | null
  followup_time: string | null
  occurred_at: string
}

export interface CallStaffRow {
  staff_id: string | null
  staff_name: string
  calls: number
  connected: number
  not_connected: number
  total_seconds: number
  last_call_at: string | null
}

export interface CallSummary {
  totals: { calls: number; connected: number; not_connected: number; unreviewed: number; total_seconds: number }
  by_staff: CallStaffRow[]
}

export interface CallFilters {
  staffId: string
  /** YYYY-MM-DD, inclusive; the server takes both or neither. */
  from: string
  to: string
  result: CallResult | ''
  search: string
}

export const CALLS_PER_PAGE = 25

export async function fetchTeamCalls(pipelineId: string, filters: CallFilters, page: number): Promise<PageResult<TeamCall>> {
  const query = new URLSearchParams({ campaign_id: pipelineId, page: String(page), per_page: String(CALLS_PER_PAGE) })
  if (filters.staffId) query.set('staff_id', filters.staffId)
  if (filters.from && filters.to) {
    query.set('from', filters.from)
    query.set('to', filters.to)
  }
  if (filters.result) query.set('outcome', filters.result)
  if (filters.search) query.set('search', filters.search)
  const result = await apiRequestWithMeta<TeamCall[], { summary?: CallSummary }>(`/crm/call-log/team?${query}`, { headers: crmSessionAuthHeaders() })
  // The shared list type expects a summary of plain numbers; the page reads this one back as CallSummary.
  return { ...toPageResult(result.data, result.meta), summary: result.summary as unknown as Record<string, number> | undefined }
}

/** Lead, payment and follow-up counts for the whole business (or one person's leads). */
export function fetchPipelineStats(staffId: string): Promise<PipelineStats> {
  const query = new URLSearchParams({ business_id: useAuthStore.getState().activeBusinessId ?? '', stats: '1', tz_offset: String(-new Date().getTimezoneOffset()) })
  if (staffId) query.set('assign_to_staff_id', staffId)
  return apiRequest<PipelineStats>(`/crm/cust-res/get-list?${query}`, { headers: crmSessionAuthHeaders() })
}

/** Meetings still scheduled from the start of today, soonest first. */
export function fetchComingMeetings(): Promise<CrmMeeting[]> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const query = new URLSearchParams({ business_id: useAuthStore.getState().activeBusinessId ?? '', upcoming_from: today.toISOString() })
  return apiRequest<CrmMeeting[]>(`/crm/meetings/list?${query}`, { headers: crmSessionAuthHeaders() })
}
