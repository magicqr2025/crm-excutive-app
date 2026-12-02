import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// AI voice campaigns: one Sarvam agent phones a whole list of contacts. Admin only on the server. Creating one
// starts it (Sarvam is told the schedule and gets the whole contact list at once), so it is made with great care.

export type CampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'ended' | 'cancelled' | 'failed'
export type CampaignAction = 'pause' | 'resume' | 'cancel'

export interface AudienceConfig {
  /** Comma-separated label names. */
  includeLabelIds: string
  excludeLabelIds: string
  country: string
  useRecentSubscribers: boolean
  groupIds: string[]
  leadIds: string[]
}

export interface AudiencePreview {
  count: number
  over_limit: boolean
  limit: number
  invalid_phone: number
  do_not_call: number
}

export interface CampaignCounts {
  attempts: number
  connected: number
  no_answer: number
  busy: number
  failed: number
  queued: number
}

export interface VoiceCampaign {
  id: string
  name: string
  description: string | null
  status: CampaignStatus
  agent_id: string
  agent_name: string | null
  start_at: string
  end_at: string
  allowed_schedule: { allowed_days?: string[]; allowed_start_time?: string; allowed_end_time?: string; timezone?: string }
  retry_config: { max_retries?: number; retry_interval_minutes?: number; retry_on?: Partial<Record<'busy' | 'no_answer' | 'failed', { enabled: boolean }>> }
  attempts_per_second: number
  config: Partial<AudienceConfig>
  estimated_count: number
  submitted_count: number
  skipped_count: number
  error: string | null
  counts: CampaignCounts
  answer_rate: number | null
  created_at: string
  /** Only on the detail response: how many different numbers were dialled. */
  contacts_reached?: number
}

export interface CampaignsPage {
  items: VoiceCampaign[]
  total: number
  page: number
  per_page: number
}

export interface CreateCampaignInput {
  name: string
  description: string | null
  agent_id: string
  config: AudienceConfig
  start_at: string
  end_at: string
  allowed_days: string[]
  allowed_start_time: string
  allowed_end_time: string
  timezone: string
  attempts_per_second: number
  max_retries: number
  retry_interval_minutes: number
  retry_on: { busy: { enabled: boolean }; no_answer: { enabled: boolean }; failed: { enabled: boolean } }
  consent_confirmed: true
}

const headers = (): HeadersInit => crmSessionAuthHeaders()
const idPath = (id: string) => encodeURIComponent(id)

export const CAMPAIGNS_KEY = ['voice-campaigns'] as const
export const campaignKey = (id: string) => ['voice-campaign', id] as const

export const fetchCampaignsPage = (params: { page?: number; per_page?: number; status?: CampaignStatus }) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined) q.set(k, String(v))
  return apiRequest<CampaignsPage>(`/voice/campaigns?${q}`, { headers: headers() })
}

/** One campaign with live counts. The server also asks Sarvam for its current status first. */
export const fetchCampaign = (id: string) => apiRequest<VoiceCampaign>(`/voice/campaigns/${idPath(id)}`, { headers: headers() })

/** Who would be called, counted fresh. Nothing is started. */
export const previewAudience = (config: AudienceConfig) => apiRequest<AudiencePreview>('/voice/campaigns/audience-preview', { method: 'POST', headers: headers(), body: JSON.stringify({ config }) })

/** Creating it starts it. It can't be safely sent twice, so a failure that isn't clearly a refusal must be checked in the list first. */
export const createCampaign = (input: CreateCampaignInput) => apiRequest<VoiceCampaign>('/voice/campaigns', { method: 'POST', headers: headers(), body: JSON.stringify(input) })

export const actOnCampaign = (id: string, action: CampaignAction) => apiRequest<VoiceCampaign>(`/voice/campaigns/${idPath(id)}/action`, { method: 'POST', headers: headers(), body: JSON.stringify({ action }) })
