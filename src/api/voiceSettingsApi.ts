import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// The Sarvam connection for AI voice calls, its usage, and the "call purposes" that say which Sarvam agent places
// a call. Admin only on the server. The API key is write-only: the server only returns a masked form, so an empty
// key field means "keep the saved one".

export const VOICE_LANGUAGES = ['Assamese', 'Bengali', 'English', 'Gujarati', 'Hindi', 'Kannada', 'Malayalam', 'Marathi', 'Odia', 'Punjabi', 'Sanskrit', 'Tamil', 'Telugu'] as const
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]

export interface VoiceStatus {
  configured: boolean
  /** false when the server has no public address, so Sarvam would have nowhere to send results. */
  webhook_ready: boolean
  /** true when an AI model is connected, which the call analysis needs. */
  analysis_ready?: boolean
  call_window: { start: string; end: string; timezone: string }
  org_id?: string
  workspace_id?: string
  api_key_masked?: string
  webhook_url?: string | null
  last_checked_at?: string | null
  last_error?: string | null
}

export interface VoiceUsage {
  month_start: string
  connected_calls: number
  talk_minutes: number
  estimated_spend: number
  rate_per_minute: number
  note: string
}

export type VariableSource = 'contact.name' | 'contact.first_name' | 'contact.phone' | 'contact.email' | 'lead.status' | 'business.name' | 'fixed'

export interface VariableSpec {
  source: VariableSource
  value?: string
  fallback?: string
}

/** What happens after a call. Only the name and on/off state are used here; the rest is passed through untouched. */
export interface AfterCallRule {
  id: string
  name: string
  enabled: boolean
  [key: string]: unknown
}

export interface Purpose {
  id: string
  name: string
  description: string | null
  app_id: string
  app_version: number
  connection_id: string
  agent_phone_number: string
  language: VoiceLanguage | null
  variable_map: Record<string, VariableSpec>
  outcome_rules: { rules: AfterCallRule[] }
  is_active: boolean
}

/** The whole purpose, always. The server fills in defaults for anything left out, which would erase its rules. */
export interface SavePurpose {
  name: string
  description: string | null
  app_id: string
  app_version: number
  connection_id: string
  agent_phone_number: string
  language: VoiceLanguage | null
  variable_map: Record<string, VariableSpec>
  outcome_rules: { rules: AfterCallRule[] }
  is_active: boolean
}

const headers = () => crmSessionAuthHeaders()
const idPath = (id: string) => encodeURIComponent(id)

export const VOICE_STATUS_KEY = ['voice-status'] as const
export const VOICE_PURPOSES_KEY = ['voice-purposes'] as const
export const VOICE_USAGE_KEY = ['voice-usage'] as const

export const fetchVoiceStatus = () => apiRequest<VoiceStatus>('/voice/connection', { headers: headers() })

/** The server checks the details with Sarvam before keeping them, and refuses a wrong key or workspace. */
export const saveVoiceConnection = (input: { org_id: string; workspace_id: string; api_key?: string }) =>
  apiRequest<VoiceStatus>('/voice/connection', { method: 'PUT', headers: headers(), body: JSON.stringify(input) })

export const testVoiceConnection = () => apiRequest<{ ok: boolean; error: string | null }>('/voice/connection/test', { method: 'POST', headers: headers() })

/** Removes the key. Campaigns already running at Sarvam are not cancelled. */
export const deleteVoiceConnection = () => apiRequest<unknown>('/voice/connection', { method: 'DELETE', headers: headers() })

/** Campaigns already made keep the old link, which then stops working. */
export const rotateVoiceWebhook = () => apiRequest<VoiceStatus>('/voice/connection/rotate-webhook', { method: 'POST', headers: headers() })

export const fetchVoiceUsage = () => apiRequest<VoiceUsage>('/voice/usage', { headers: headers() })

export const fetchPurposes = () => apiRequest<Purpose[]>('/voice/agents', { headers: headers() })

export const createPurpose = (input: SavePurpose) => apiRequest<Purpose>('/voice/agents', { method: 'POST', headers: headers(), body: JSON.stringify(input) })

export const updatePurpose = (id: string, input: SavePurpose) => apiRequest<Purpose>(`/voice/agents/${idPath(id)}`, { method: 'PUT', headers: headers(), body: JSON.stringify(input) })

/** A purpose with calls or campaigns is only switched off, so its history stays. */
export const deletePurpose = (id: string) => apiRequest<{ deleted: boolean; deactivated: boolean }>(`/voice/agents/${idPath(id)}`, { method: 'DELETE', headers: headers() })

/** How many campaigns are still working or waiting to start, which is what disconnecting would leave running. */
export async function fetchRunningCampaignCount(): Promise<number> {
  const totals = await Promise.all(
    ['active', 'scheduled', 'paused'].map(async (status) => (await apiRequest<{ total: number }>(`/voice/campaigns?status=${status}&per_page=1`, { headers: headers() })).total),
  )
  return totals.reduce((n, t) => n + t, 0)
}
