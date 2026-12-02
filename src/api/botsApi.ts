import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { useAuthStore } from '@/store/useAuthStore'
import type { FlowLike } from '@/features/automation/viewer/flowOutline'
import type { ReplyConfig } from '@/features/automation/viewer/settingsLines'

// Admin: the connected number's bot replies and failed messages. Same endpoints as orm-whatsapp's Automation page.

export interface Bot {
  id: string
  name: string
  /** Often empty: the real number comes with the WhatsApp connection. */
  number: string | null
  status: 'active' | 'inactive'
  /** Null until a WhatsApp number is connected. */
  meta: { verifiedName: string | null; displayPhoneNumber: string | null; subscribedToWebhooks?: boolean } | null
}

/** "Name · number" as the admin web app shows it, leaving out what is missing. */
export const botLabel = (bot: Bot) => [bot.meta?.verifiedName || bot.name, bot.meta?.displayPhoneNumber || bot.number].filter(Boolean).join(' · ')

export interface BotReply {
  id: string
  botId: string
  uniqueId: string
  referenceName: string
  keywords: string[]
  folder: string
  updatedAt: string
  /** The flow drawn in the admin web app; only what this screen shows is typed. */
  flow?: { nodes: { id: string; type?: string; data: { blockType?: string; text?: string } }[] }
  config?: { matchType?: string }
}

/** One automation in full, for the read-only flow viewer. */
export interface BotReplyDetail extends Omit<BotReply, 'flow' | 'config'> {
  flow?: FlowLike
  config?: ReplyConfig
}

export interface BotErrorLog {
  id: string
  conversationId: string
  contactName: string
  contactPhone: string
  messageType: string
  body: string | null
  /** WhatsApp's reason; null when Meta gave none. */
  reason: string | null
  source: 'broadcast' | 'chat'
  campaignName: string | null
  timestamp: string
}

const businessId = () => {
  const id = useAuthStore.getState().activeBusinessId
  if (!id) throw new Error('No active business')
  return id
}
const request = <T>(path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET') => apiRequest<T>(path, { method, headers: crmSessionAuthHeaders() })

export const fetchBots = () => request<Bot[]>(`/automation/bots?business_id=${encodeURIComponent(businessId())}`)

export const fetchBotReplies = (botId: string) =>
  request<BotReply[]>(`/automation/keyword-replies/list?${new URLSearchParams({ bot_id: botId, business_id: businessId() })}`)

/** One automation with its whole flow. Read only. */
export const fetchBotReply = (id: string) => request<BotReplyDetail>(`/automation/keyword-replies/detail/${encodeURIComponent(id)}`)

/** The copy keeps the same keywords and is live at once. */
export const duplicateBotReply = (id: string) => request<BotReply>(`/automation/keyword-replies/duplicate/${encodeURIComponent(id)}`, 'POST')

export const deleteBotReply = (id: string) => request<unknown>(`/automation/keyword-replies/delete/${encodeURIComponent(id)}`, 'DELETE')

/** Messages WhatsApp reported as failed, newest first (the server returns at most 200). */
export const fetchBotErrorLogs = (botId: string, days: number) =>
  request<{ total: number; days: number; items: BotErrorLog[] }>(`/automation/error-logs?${new URLSearchParams({ bot_id: botId, days: String(days) })}`)
