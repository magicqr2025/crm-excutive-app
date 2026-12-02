import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// Connecting ZeptoMail and choosing the email templates the team may send (admin only on the server).
// The saved secrets are write-only here: the app never asks the server to hand them back, so a field left empty
// means "keep what is saved".

export const ZEPTOMAIL_REGIONS = ['in', 'com', 'eu', 'com.au', 'jp', 'ca', 'sa'] as const
export type ZeptomailRegion = (typeof ZEPTOMAIL_REGIONS)[number]

export interface EmailConnection {
  configured: boolean
  from_email?: string
  from_name?: string
  region?: ZeptomailRegion
  mail_agent_alias?: string | null
  oauth_client_id?: string | null
  /** The template list can be browsed (alias and Zoho details are saved). */
  template_picker_enabled?: boolean
  can_send_custom_emails?: boolean
}

export interface SaveEmailConnection {
  region: ZeptomailRegion
  from_email: string
  from_name: string
  send_token?: string
  mail_agent_alias?: string
  /** Leaving this out switches the template list off and removes its saved secrets. */
  oauth_client_id?: string
  oauth_client_secret?: string
  oauth_auth_code?: string
}

export interface EmailMapping {
  id: string
  label: string
  template_key: string
  event_type: string
  /** { ourValue: templateField }, or { "=fixed text": templateField }. */
  values: Record<string, string>
  is_active: boolean
}

export interface NewEmailMapping {
  label: string
  template_key: string
  values: Record<string, string>
  is_active: boolean
}

export interface ProviderTemplate {
  template_key: string
  name: string
}

export interface ProviderTemplateDetail {
  template_key: string
  name: string | null
  sample_merge_info: Record<string, string> | null
  merge_fields: string[]
}

const headers = () => crmSessionAuthHeaders()
const idPath = (id: string) => encodeURIComponent(id)

export const EMAIL_CONNECTION_KEY = ['zeptomail-status'] as const
export const EMAIL_MAPPINGS_KEY = ['email-mappings'] as const

export const fetchEmailConnection = () => apiRequest<EmailConnection>('/zeptomail/status', { headers: headers() })

export const saveEmailConnection = (input: SaveEmailConnection) =>
  apiRequest<EmailConnection>('/zeptomail/config', { method: 'PUT', headers: headers(), body: JSON.stringify(input) })

export const disconnectEmail = () => apiRequest<unknown>('/zeptomail/config', { method: 'DELETE', headers: headers() })

export const fetchProviderTemplates = (offset = 0, limit = 100) =>
  apiRequest<{ items: ProviderTemplate[]; has_more: boolean }>(`/zeptomail/templates?offset=${offset}&limit=${limit}`, { headers: headers() })

export const fetchProviderTemplate = (key: string) => apiRequest<ProviderTemplateDetail>(`/zeptomail/templates/${idPath(key)}`, { headers: headers() })

export const fetchEmailMappings = () => apiRequest<EmailMapping[]>('/zeptomail/mappings', { headers: headers() })

export const createEmailMapping = (input: NewEmailMapping) =>
  apiRequest<EmailMapping>('/zeptomail/mappings', { method: 'POST', headers: headers(), body: JSON.stringify(input) })

export const setEmailMappingActive = (id: string, isActive: boolean) =>
  apiRequest<EmailMapping>(`/zeptomail/mappings/${idPath(id)}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ is_active: isActive }) })

export const deleteEmailMapping = (id: string) => apiRequest<unknown>(`/zeptomail/mappings/${idPath(id)}`, { method: 'DELETE', headers: headers() })

/** Sends one real email with sample values to this address. */
export const sendTestEmail = (to: string, mappingId: string) =>
  apiRequest<unknown>('/zeptomail/test-email', { method: 'POST', headers: headers(), body: JSON.stringify({ to, mapping_id: mappingId }) })

/** Only used to say how many automatic emails depend on the connection. */
export const fetchEmailAutomations = () => apiRequest<{ id: string; is_active: boolean }[]>('/zeptomail/automations', { headers: headers() })
