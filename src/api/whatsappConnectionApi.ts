import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { useAuthStore } from '@/store/useAuthStore'

// Connecting the business's WhatsApp number, checking it with Meta, taking it away, and the "reply STOP to
// unsubscribe" settings. Connecting and disconnecting are admin only on the server.

const headers = () => crmSessionAuthHeaders()
const idPath = (id: string) => encodeURIComponent(id)
const businessId = () => {
  const id = useAuthStore.getState().activeBusinessId
  if (!id) throw new Error('No active business')
  return id
}

export interface ConnectLink {
  /** The one-time sign-in address on the page Meta allows. Good for 10 minutes. */
  url: string
  /** Where the "done" message comes from. */
  origin: string
}

export const createConnectLink = () => apiRequest<ConnectLink>('/meta/embedded-signup/connect-token', { method: 'POST', headers: headers(), body: JSON.stringify({}) })

export interface ConnectionCheck {
  checkedAt: string
  ok: boolean
  phone: {
    displayPhoneNumber: string | null
    verifiedName: string | null
    qualityRating: string | null
    messagingLimit: { tier: string | null; perDay: number | null; unlimited: boolean }
    canSendMessage: string | null
    nameStatus: string | null
    status: string | null
  } | null
  waba: { name: string | null; reviewStatus: string | null; businessVerificationStatus: string | null; businessName: string | null } | null
  webhook: { subscribed: boolean | null }
  chatsMessagedLast24h: number
  errors: { phone?: string; waba?: string; webhook?: string }
}

/** Asks Meta about the number right now. */
export const checkConnection = (botId: string) => apiRequest<ConnectionCheck>(`/meta/bots/${idPath(botId)}/sync`, { method: 'POST', headers: headers(), body: JSON.stringify({}) })

export interface DisconnectImpact {
  displayPhoneNumber: string | null
  verifiedName: string | null
  conversations: number
  unreadConversations: number
  messages: number
  mediaMessages: number
  activeBroadcasts: number
  totalBroadcasts: number
  activeSequences: number
  activeEnrollments: number
  keywordReplies: number
  templates: number
}

export const fetchDisconnectImpact = (botId: string) => apiRequest<DisconnectImpact>(`/meta/bots/${idPath(botId)}/disconnect-impact`, { headers: headers() })

/** Releases the number from WhatsApp on Meta and removes the connection. */
export const disconnectNumber = (botId: string) =>
  apiRequest<unknown>(`/meta/bots/${idPath(botId)}/disconnect`, { method: 'POST', headers: headers(), body: JSON.stringify({ businessId: businessId() }) })

// ---- Reply STOP to unsubscribe ----

export interface OptOutSettings {
  enabled: boolean
  stop_words: string[]
  start_words: string[]
  /** null = the built-in text is sent. */
  opt_out_message: string | null
  opt_in_message: string | null
  default_opt_out_message: string
  default_opt_in_message: string
}

export type SaveOptOut = Pick<OptOutSettings, 'enabled' | 'stop_words' | 'start_words' | 'opt_out_message' | 'opt_in_message'>

export const OPT_OUT_KEY = ['whatsapp-opt-out'] as const

export const fetchOptOutSettings = () => apiRequest<OptOutSettings>('/crm/whatsapp-opt-out/settings', { headers: headers() })

export const saveOptOutSettings = (input: SaveOptOut) =>
  apiRequest<OptOutSettings>('/crm/whatsapp-opt-out/settings', { method: 'PUT', headers: headers(), body: JSON.stringify(input) })
