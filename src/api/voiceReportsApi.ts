import { apiRequest, apiRequestBlob } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import type { VoiceCall, VoiceCallDetail, VoiceCallStatus } from '@/api/voiceApi'

// Every AI voice call the business has made, and reports on them. Admin only on the server.

const auth = (): HeadersInit => crmSessionAuthHeaders()

export interface VoiceCallsPage {
  items: VoiceCall[]
  total: number
  page: number
  per_page: number
}

export interface VoiceCallFilters {
  page?: number
  per_page?: number
  status?: VoiceCallStatus
  search?: string
  campaign_id?: string
  /** ISO time: calls from then on. */
  from?: string
  to?: string
}

export interface StatsSummary {
  total: number
  queued: number
  connected: number
  no_answer: number
  busy: number
  failed: number
  answer_rate: number | null
  avg_duration_seconds: number | null
  avg_duration_label: string | null
  talk_minutes: number
  estimated_spend: number
  scored_calls: number
  avg_score: number | null
  hot_leads: number
  sentiments: Record<string, number>
}

export interface VoiceReport {
  range: { from: string; to: string }
  /** true when the period had more calls than the report can add up, so the numbers are for the newest ones. */
  truncated: boolean
  totals: StatsSummary
  by_agent: (StatsSummary & { id: string; name: string })[]
  by_campaign: (StatsSummary & { id: string; name: string })[]
  by_day: (StatsSummary & { date: string })[]
  by_hour: { hour: number; total: number; connected: number; answer_rate: number | null }[]
}

export interface ReportFilters {
  from?: string
  to?: string
}

function qs(params: object): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '' && value !== null) search.set(key, String(value))
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const fetchVoiceCallsPage = (filters: VoiceCallFilters) => apiRequest<VoiceCallsPage>(`/voice/calls${qs(filters)}`, { headers: auth() })

/** Runs the call's analysis again with the business's own AI model. This uses AI tokens and replaces what was saved. */
export const reanalyseVoiceCall = (id: string) => apiRequest<VoiceCallDetail>(`/voice/calls/${encodeURIComponent(id)}/analyse`, { method: 'POST', headers: auth() })

/** Saves the number of a call made to someone who is not in the CRM yet. */
export const saveVoiceCallContact = (id: string, name?: string) =>
  apiRequest<VoiceCallDetail>(`/voice/calls/${encodeURIComponent(id)}/save-contact`, { method: 'POST', headers: auth(), body: JSON.stringify(name ? { name } : {}) })

export const fetchVoiceReport = (filters: ReportFilters) => apiRequest<VoiceReport>(`/voice/stats/report${qs(filters)}`, { headers: auth() })

/** The CSV of every call in the period (newest 10,000), fetched as a file because it needs the session header. */
export const fetchVoiceCallsCsv = (filters: ReportFilters) => apiRequestBlob(`/voice/calls/export${qs(filters)}`, { headers: auth() })
