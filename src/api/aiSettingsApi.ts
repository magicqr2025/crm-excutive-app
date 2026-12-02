import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// The business's own AI connection: a provider, its API key and a model. Admin only on the server. The key is
// write-only: the server never sends it back, only a masked form, so an empty key field means "keep the saved one".
// Every AI feature (call analysis, customer insight, AI agents) reads this one connection.

export type AiProviderId = 'openai' | 'gemini' | 'claude' | 'kie'

export interface AiProviderInfo {
  id: AiProviderId
  label: string
  key_hint: string
}

/** A job the AI does, which can have a model of its own. */
export interface AiFeatureInfo {
  id: string
  label: string
  hint: string
}

export interface AiFeatureUsage {
  feature: string
  calls: number
  input_tokens: number
  output_tokens: number
}

export interface AiMonthUsage {
  month_start: string
  calls: number
  input_tokens: number
  output_tokens: number
  total_tokens: number
  by_feature: AiFeatureUsage[]
}

export interface AiConnection {
  configured: boolean
  providers: AiProviderInfo[]
  provider?: AiProviderId
  provider_label?: string
  model?: string
  features?: AiFeatureInfo[]
  /** The model chosen for a job; a job not listed uses `model`. */
  feature_models?: Record<string, string>
  api_key_masked?: string
  monthly_token_limit?: number | null
  last_checked_at?: string | null
  last_error?: string | null
  usage?: AiMonthUsage
}

export interface AiModelOption {
  id: string
  label: string
}

export interface SaveAiConnection {
  provider: AiProviderId
  model: string
  /** Left out = keep the saved key (only while the provider is the same). */
  api_key?: string
  /** null = no limit. */
  monthly_token_limit: number | null
  feature_models: Record<string, string>
}

const headers = () => crmSessionAuthHeaders()

export const AI_CONNECTION_KEY = ['ai-connection'] as const

export const fetchAiConnection = () => apiRequest<AiConnection>('/ai/connection', { headers: headers() })

/** The server proves the key and every chosen model with a tiny real request before keeping them. */
export const saveAiConnection = (input: SaveAiConnection) => apiRequest<AiConnection>('/ai/connection', { method: 'PUT', headers: headers(), body: JSON.stringify(input) })

export const testAiConnection = () => apiRequest<{ ok: boolean; error: string | null; credits?: number | null }>('/ai/connection/test', { method: 'POST', headers: headers() })

/** Removes the key: every AI feature stops. */
export const deleteAiConnection = () => apiRequest<unknown>('/ai/connection', { method: 'DELETE', headers: headers() })

export const fetchAiModels = (input: { provider: AiProviderId; api_key?: string }) =>
  apiRequest<{ models: AiModelOption[]; suggested: string | null; credits?: number | null }>('/ai/connection/models', { method: 'POST', headers: headers(), body: JSON.stringify(input) })

/** Only used to say how many AI agents depend on the connection. */
export const fetchAiAgentCount = async () => {
  const agents = await apiRequest<{ id: string; is_active: boolean }[]>('/ai/agents', { headers: headers() })
  return { total: agents.length, active: agents.filter((a) => a.is_active).length }
}
