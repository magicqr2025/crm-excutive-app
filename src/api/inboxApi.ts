import { apiRequest, apiRequestBlob, apiRequestForm, apiRequestWithMeta } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { useAuthStore } from '@/store/useAuthStore'

// WhatsApp chat through the business's connected number. crmbackend only lets
// an executive reach conversations of leads assigned to them (admin sees all),
// so every call here is already scoped to "my" leads.

function authHeaders(): HeadersInit {
  return crmSessionAuthHeaders()
}

function getActiveBusinessId(): string {
  const id = useAuthStore.getState().activeBusinessId
  if (!id) throw new Error('No active business')
  return id
}

export type MessageStatus = 'sent' | 'delivered' | 'read' | 'failed'

export type ConversationAiStatus = 'active' | 'stopped' | 'handed_over'

/** The AI agent working a chat. */
export interface ConversationAi {
  agentId: string
  agentName: string
  /** false when an admin switched the agent off: the chat stays assigned but nothing is answered. */
  agentActive: boolean
  status: ConversationAiStatus
  /** Why it is stopped or handed over, in words for the team. */
  reason: string | null
  /** AI replies since it was assigned or resumed. */
  replies: number
}

export interface Conversation {
  id: string
  contactId: string | null
  contactName: string
  contactPhone: string
  status: 'open' | 'resolved'
  unreadCount: number
  /** An admin or manager blocked this number. */
  blocked?: boolean
  /** The contact is in Trash. Only admins see this chat; replies are blocked until the contact is restored. */
  inTrash?: boolean
  /** The staff member the chat is assigned to. */
  assignedAgentId?: string | null
  /** Names of the pipelines (lead campaigns) this contact's leads are in. */
  leadCampaignNames?: string[]
  /** The contact's labels. */
  tags?: string[]
  lastMessageAt: string
  /** When the customer last wrote. */
  lastCustomerMessageAt?: string | null
  sessionExpiresAt: string | null
  lastMessage: { body: string | null; direction: 'in' | 'out'; status: MessageStatus; kind?: MessageKind } | null
  /** The AI agent working this chat, or null when none was ever given it. */
  ai?: ConversationAi | null
}

// 'location' / 'contact': body holds the text crmbackend builds (inbox/inboundContent.js), which
// MessageBubble turns into a card. 'unsupported': something WhatsApp didn't pass on (view-once, poll…).
export type MessageKind = 'text' | 'template' | 'interactive' | 'image' | 'video' | 'audio' | 'document' | 'location' | 'contact' | 'unsupported'

export interface ConversationMessage {
  id: string
  conversationId: string
  direction: 'in' | 'out'
  kind: MessageKind
  body: string
  timestamp: string
  status: MessageStatus
  mediaUrl?: string | null
  mediaFilename?: string | null
  /** The customer's emoji reaction on this message. */
  reaction?: string | null
  /** Our own (staff) emoji reaction on this message. */
  staffReaction?: string | null
  /** True when an AI agent wrote this message. */
  sentByAi?: boolean
  /** The WhatsApp interactive message as sent (reply buttons, list or link button), when kind is 'interactive'. */
  interactive?: InteractiveMessagePayload | null
}

/** The part of Meta's `interactive` object the inbox draws. */
export interface InteractiveMessagePayload {
  type?: string
  /** `image` / `video` / `document` headers carry the file in the message's own `mediaUrl`. */
  header?: { type?: string; text?: string }
  body?: { text?: string }
  footer?: { text?: string }
  action?: {
    name?: string
    parameters?: { display_text?: string; url?: string }
    buttons?: { reply?: { title?: string } }[]
    /** A list message's opener label. */
    button?: string
    /** A list message's menu: what the customer sees after tapping the opener. */
    sections?: { title?: string; rows?: { id?: string; title?: string; description?: string }[] }[]
  }
}

export interface SendableTemplate {
  id: string
  name: string
  body: string
  /** The {{…}} slots in the body, each needing a value at send time. */
  variables?: string[]
  /** The file the template needs on every send; 'unknown' = templates must be synced first. */
  mediaHeader?: 'image' | 'video' | 'document' | 'unknown' | null
  headerText?: string
  /** Our copy of the file used when it was created in the CRM. */
  headerMediaUrl?: string
  footerText?: string
}

export interface TemplateSendExtras {
  variables?: string[]
  headerMedia?: { url: string; fileName?: string }
}

export interface ConnectionStatus {
  connected: boolean
  displayPhoneNumber: string | null
  verifiedName: string | null
}

export async function fetchConnectionStatus(): Promise<ConnectionStatus> {
  const params = new URLSearchParams({ business_id: getActiveBusinessId() })
  return apiRequest<ConnectionStatus>(`/inbox/connection?${params}`, { headers: authHeaders() })
}

/** One page of chats, newest first, plus how many match in all. */
export async function fetchConversationsPage(query: Record<string, string>): Promise<{ items: Conversation[]; total: number }> {
  const params = new URLSearchParams({ ...query, business_id: getActiveBusinessId() })
  const result = await apiRequestWithMeta<Conversation[]>(`/inbox/conversations?${params}`, { headers: authHeaders() })
  return { items: result.data, total: result.meta?.total ?? result.data.length }
}

/** The chats with the latest messages: enough to notice a new one without downloading them all. */
export async function fetchRecentConversations(): Promise<Conversation[]> {
  return (await fetchConversationsPage({ page: '1', per_page: '20', has_message: '1' })).items
}

/** How many chats have unread messages. */
export async function fetchUnreadChatCount(): Promise<number> {
  return (await fetchConversationsPage({ page: '1', per_page: '1', unread: '1' })).total
}

/** One chat, for the open window: it may not be among the pages the list has loaded. */
export async function fetchConversation(conversationId: string): Promise<Conversation> {
  const params = new URLSearchParams({ business_id: getActiveBusinessId() })
  return apiRequest<Conversation>(`/inbox/conversations/${conversationId}?${params}`, { headers: authHeaders() })
}

/** A pipeline lead who has never chatted. */
export interface ChatlessLead {
  id: string
  contact_id: string
  contact_name: string | null
  contact_phone: string | null
  lead_status: string | null
}

export async function fetchChatlessLeads(campaign: string, search: string, perPage: number): Promise<{ items: ChatlessLead[]; total: number }> {
  const params = new URLSearchParams({ business_id: getActiveBusinessId(), campaign, per_page: String(perPage) })
  if (search) params.set('search', search)
  const result = await apiRequestWithMeta<ChatlessLead[]>(`/inbox/chatless-leads?${params}`, { headers: authHeaders() })
  return { items: result.data, total: result.meta?.total ?? result.data.length }
}

export const MESSAGES_PER_PAGE = 30
export interface MessagePage {
  messages: ConversationMessage[]
  hasMore: boolean
}

/** The newest messages of a chat, or the ones before message `before`. */
export async function fetchMessages(conversationId: string, before?: string): Promise<MessagePage> {
  const params = new URLSearchParams({ business_id: getActiveBusinessId(), limit: String(MESSAGES_PER_PAGE) })
  if (before) params.set('before', before)
  const result = await apiRequestWithMeta<ConversationMessage[]>(`/inbox/conversations/${conversationId}/messages?${params}`, { headers: authHeaders() })
  return { messages: result.data, hasMore: Boolean((result.meta as { has_more?: boolean } | undefined)?.has_more) }
}

export async function sendMessage(conversationId: string, text: string): Promise<ConversationMessage> {
  return apiRequest<ConversationMessage>(`/inbox/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId(), text }),
  })
}

export async function sendTemplateMessage(conversationId: string, templateId: string, extras: TemplateSendExtras = {}): Promise<ConversationMessage> {
  return apiRequest<ConversationMessage>(`/inbox/conversations/${conversationId}/template-messages`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId(), templateId, ...extras }),
  })
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await apiRequest(`/inbox/conversations/${conversationId}/read`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId() }),
  })
}

// Finds or creates the chat for a lead's contact (works for a lead that has
// never messaged in), so the Company WhatsApp button always has somewhere to land.
export async function startConversation(contactId: string): Promise<Conversation> {
  return apiRequest<Conversation>('/inbox/conversations/start', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId(), contactId }),
  })
}

export async function fetchSendableTemplates(): Promise<SendableTemplate[]> {
  const params = new URLSearchParams({ business_id: getActiveBusinessId() })
  return apiRequest<SendableTemplate[]>(`/inbox/templates?${params}`, { headers: authHeaders() })
}

// Attachments come through our authenticated proxy (Meta's own media URLs
// expire), so they're fetched as a Blob and shown from an object URL.
export async function fetchMessageMedia(messageId: string): Promise<Blob> {
  const params = new URLSearchParams({ business_id: getActiveBusinessId() })
  return apiRequestBlob(`/inbox/messages/${messageId}/media?${params}`, { headers: authHeaders() })
}

// ---- Sending files, locations, contact cards and reactions ----

export async function sendMediaMessage(conversationId: string, file: File, caption?: string): Promise<ConversationMessage> {
  const form = new FormData()
  form.append('businessId', getActiveBusinessId())
  if (caption) form.append('caption', caption)
  form.append('file', file)
  return apiRequestForm<ConversationMessage>(`/inbox/conversations/${conversationId}/media-messages`, form, authHeaders())
}

export interface ShareLocationInput {
  /** A Google Maps link (full or short) or "lat, lng" text. */
  mapsLink: string
  name?: string
  address?: string
}

export async function sendLocationMessage(conversationId: string, input: ShareLocationInput): Promise<ConversationMessage> {
  return apiRequest<ConversationMessage>(`/inbox/conversations/${conversationId}/location-messages`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId(), ...input }),
  })
}

export interface ShareContactInput {
  name: string
  phone: string
  email?: string
}

export async function sendContactMessage(conversationId: string, input: ShareContactInput): Promise<ConversationMessage> {
  return apiRequest<ConversationMessage>(`/inbox/conversations/${conversationId}/contact-messages`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId(), ...input }),
  })
}

/** An empty emoji removes our reaction. */
export async function sendMessageReaction(messageId: string, emoji: string): Promise<ConversationMessage> {
  return apiRequest<ConversationMessage>(`/inbox/messages/${messageId}/reaction`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId(), emoji }),
  })
}

// ---- Admin actions on a chat ----

/** Admin (or a role that may edit chats): mark a chat resolved, or reopen it. */
export const setConversationStatus = (conversationId: string, status: 'open' | 'resolved') =>
  apiRequest<Conversation>(`/inbox/conversations/${encodeURIComponent(conversationId)}/status`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId(), status }),
  })

/** Admins and managers only. A blocked number's messages are ignored and nobody can send to it. */
export const setConversationBlocked = (conversationId: string, blocked: boolean) =>
  apiRequest<Conversation>(`/inbox/conversations/${encodeURIComponent(conversationId)}/block`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ blocked }),
  })

/** Admin only. Sets the chat's assigned name; it does not give that person access (owning the lead does). */
export const assignConversationAgent = (conversationId: string, agentId: string | null) =>
  apiRequest<Conversation>(`/inbox/conversations/${encodeURIComponent(conversationId)}/assign`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ businessId: getActiveBusinessId(), agentId }),
  })

/** Hands the lead, with its chat and open work, to another staff member. The server records the reason. */
export const transferLead = (leadId: string, toStaffId: string, reason: string) =>
  apiRequest<unknown>('/crm/cust-res/transfer', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ lead_id: leadId, to_staff_id: toStaffId, reason }),
  })

// ---- An AI agent on a chat (anyone who may edit chats; creating agents is for admins) ----

export interface AiAgentChoice {
  id: string
  name: string
  description: string | null
}

/** The AI agents that are switched on: names only. */
export const fetchAiAgentChoices = () => apiRequest<AiAgentChoice[]>(`/inbox/ai-agents?business_id=${encodeURIComponent(getActiveBusinessId())}`, { headers: authHeaders() })

/** Gives the chat to an agent. The agent also answers a customer message that is waiting. */
export const assignAiAgent = (conversationId: string, agentId: string) =>
  apiRequest<ConversationAi | null>(`/inbox/conversations/${encodeURIComponent(conversationId)}/ai`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({ businessId: getActiveBusinessId(), agentId }) })

/** Stop: the chat is yours. Resume: the agent writes replies again. Remove: no agent on the chat. */
export const changeAiAgentState = (conversationId: string, action: 'stop' | 'resume' | 'remove') =>
  apiRequest<ConversationAi | null>(`/inbox/conversations/${encodeURIComponent(conversationId)}/ai/${action}`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({ businessId: getActiveBusinessId() }) })
