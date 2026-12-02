import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// Keys that let other software talk to this business (admin only on the server). The full key is returned once,
// when it is made or replaced; only a short start of it is kept after that.

export type ApiKeyPurpose = 'leads' | 'tickets' | 'workflows' | 'bots'

export interface ApiKey {
  id: string
  name: string
  purpose: ApiKeyPurpose
  allowed_origin: string | null
  /** The first characters of the key, to tell keys apart. */
  key_prefix: string
  default_campaign_id: string | null
  default_status_id: string | null
  default_staff_id: string | null
  is_active: boolean
  revoked_at: string | null
  last_used_at: string | null
  created_at: string
}

/** A key as it is returned the one time its secret is shown. */
export type IssuedApiKey = ApiKey & { key: string }

export interface NewApiKey {
  name: string
  purpose: ApiKeyPurpose
  allowed_origin: string | null
  default_campaign_id: string | null
  default_status_id: string | null
  default_staff_id: string | null
}

/** Only what is sent is changed; null clears a setting. */
export type ApiKeyPatch = Partial<Omit<NewApiKey, 'purpose'>>

const headers = () => crmSessionAuthHeaders()
const idPath = (id: string) => encodeURIComponent(id)

export const API_KEYS_KEY = ['api-keys'] as const

export const fetchApiKeys = () => apiRequest<ApiKey[]>('/crm/api-keys', { headers: headers() })

export const createApiKey = (input: NewApiKey) => apiRequest<IssuedApiKey>('/crm/api-keys', { method: 'POST', headers: headers(), body: JSON.stringify(input) })

export const updateApiKey = (id: string, patch: ApiKeyPatch) =>
  apiRequest<ApiKey>(`/crm/api-keys/${idPath(id)}`, { method: 'PUT', headers: headers(), body: JSON.stringify(patch) })

/** The current secret stops working at once. */
export const regenerateApiKey = (id: string) => apiRequest<IssuedApiKey>(`/crm/api-keys/${idPath(id)}/regenerate`, { method: 'POST', headers: headers() })

/** Can't be undone. */
export const revokeApiKey = (id: string) => apiRequest<unknown>(`/crm/api-keys/${idPath(id)}`, { method: 'DELETE', headers: headers() })
