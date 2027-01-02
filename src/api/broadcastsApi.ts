import { apiRequest } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'

// Admin: WhatsApp broadcast campaigns. Same endpoints as orm-whatsapp's Broadcast page.

export type CampaignStatus = 'scheduled' | 'sending' | 'completed' | 'failed' | 'draft'
export type RecipientStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed'

export interface Recipient {
  id: string
  /** The WhatsApp number it was sent to. */
  chatId: string
  firstName: string
  status: RecipientStatus
  error: string | null
  /** Plain "what to do" advice for that reason. */
  errorHint: string | null
  sentAt: string | null
  deliveredAt: string | null
  openedAt: string | null
  failedAt: string | null
}

export interface Campaign {
  id: string
  botId: string
  name: string
  status: CampaignStatus
  /** Real recipients once it has started; before that, the count estimated when it was saved. */
  targeted: number
  /** Everyone no longer waiting, failures included. */
  processed: number
  /** Includes those who have read it. */
  delivered: number
  opened: number
  unreached: number
  pending: number
  scheduledAt: string
  createdAt: string
  startedAt: string | null
  completedAt: string | null
  /** Why the campaign as a whole failed. */
  error: string | null
  includedLabels: string[]
  excludedLabels: string[]
  assignLabelAfterBroadcast: string
  country: string
  recentSubscriberFilter: boolean
  templateName: string | null
  /** Only on a single campaign's report: one page of them. */
  recipients: Recipient[]
  /** How many match the status and search asked for. */
  recipientsTotal: number
  /** How many of the searched recipients are in each status. */
  statusCounts: Record<RecipientStatus, number>
  /** What was saved by the campaign form; sent back as it is when counting the audience. */
  config: { templateId?: string; audienceType?: 'any' | 'session'; sessionWindowHours?: number; messageText?: string } & Record<string, unknown>
}

const request = <T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown) =>
  apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const id = encodeURIComponent

export const fetchCampaigns = (botId: string) => request<Campaign[]>(`/automation/broadcasts/list?bot_id=${id(botId)}`)
export const RECIPIENTS_PER_PAGE = 20
export function fetchCampaign(campaignId: string, opts: { page?: number; perPage?: number; search?: string; status?: RecipientStatus | '' } = {}) {
  const query = new URLSearchParams({ page: String(opts.page ?? 1), per_page: String(opts.perPage ?? RECIPIENTS_PER_PAGE) })
  if (opts.search) query.set('search', opts.search)
  if (opts.status) query.set('status', opts.status)
  return request<Campaign>(`/automation/broadcasts/detail/${id(campaignId)}?${query}`)
}

export interface AudiencePreview {
  recipients: number
  optedOut: number
  invalidPhone: number
  outsideWindow: number
}

/** Who these settings would reach if sent now. */
export const previewAudience = (botId: string, config: object) => request<AudiencePreview>('/automation/broadcasts/audience-preview', 'POST', { botId, config })

/** Sends real messages: to everyone who failed, or, if nothing was ever sent, to whoever matches now. */
export const retryCampaign = (campaignId: string) => request<Campaign>(`/automation/broadcasts/retry/${id(campaignId)}`, 'POST')

/** Removes the campaign and its report. Messages already sent stay sent. */
export const deleteCampaign = (campaignId: string) => request<unknown>(`/automation/broadcasts/delete/${id(campaignId)}`, 'DELETE')

export interface CampaignInput {
  name: string
  config: object
  /** Only for a campaign scheduled for later. */
  scheduledAt?: string
}

/** Unless it is scheduled for later, this starts sending real messages. */
export const createCampaign = (botId: string, input: CampaignInput) => request<Campaign>('/automation/broadcasts/add', 'POST', { botId, ...input })

/** Only a campaign that hasn't started. Switching it to "send now" starts sending. */
export const updateCampaign = (campaignId: string, input: CampaignInput) => request<Campaign>(`/automation/broadcasts/update/${id(campaignId)}`, 'PUT', input)
