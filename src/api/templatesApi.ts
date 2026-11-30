import { apiRequest, apiRequestForm } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { useAuthStore } from '@/store/useAuthStore'

// Admin: message templates. Same endpoints as orm-whatsapp's Message Templates tab.

/** "PENDING" is also what the server reports for a paused or disabled template. */
export type TemplateStatus = 'APPROVED' | 'PENDING' | 'REJECTED'

export interface MessageTemplate {
  id: string
  templateId: string
  name: string
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION'
  type: 'text' | 'media' | 'interactive'
  status: TemplateStatus
  /** Why WhatsApp rejected it, in plain words. */
  rejectionReason?: string
  /** On WhatsApp: it can't be changed, and deleting it deletes it there too. */
  metaManaged?: boolean
  body: string
  /** The numbered slots in the body, e.g. ['1', '2']. */
  variables?: string[]
  updatedAt: string
  /** 'Text', 'Image', 'Video' or 'Document'. */
  headerType?: string
  headerText?: string
  /** Our copy of the file used when it was created here. */
  headerMediaUrl?: string
  footerText?: string
  // Buttons are stored in one of three shapes, depending on how the template was made.
  variant?: 'standard' | 'mixed'
  buttonMode?: 'none' | 'cta' | 'quick-reply'
  ctaButtons?: { id: string; text: string }[]
  quickReplyButtons?: string[]
  mixedButtons?: { id: string; text: string; kind?: string; urlType?: string; value?: string; example?: string; index?: number }[]
}

const businessId = () => {
  const id = useAuthStore.getState().activeBusinessId
  if (!id) throw new Error('No active business')
  return id
}

export const fetchTemplates = () =>
  apiRequest<MessageTemplate[]>(`/automation/templates/list?business_id=${encodeURIComponent(businessId())}`, { headers: crmSessionAuthHeaders() })

/** Reads the templates of this number's WhatsApp account into the CRM. */
export const syncTemplates = (botId: string) =>
  apiRequest<MessageTemplate[]>(`/meta/bots/${encodeURIComponent(botId)}/templates/sync`, {
    method: 'POST',
    headers: crmSessionAuthHeaders(),
    body: JSON.stringify({ businessId: businessId() }),
  })

/** A template that is on WhatsApp is deleted there first. */
export const deleteTemplate = (id: string) =>
  apiRequest<unknown>(`/automation/templates/delete/${encodeURIComponent(id)}?business_id=${encodeURIComponent(businessId())}`, {
    method: 'DELETE',
    headers: crmSessionAuthHeaders(),
  })

// ---- Creating a template on WhatsApp ----

export type HeaderFormat = 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'

export type MetaTemplateButton =
  | { type: 'QUICK_REPLY'; text: string }
  /** `example` = the value for the {{1}} at the end of the link, when it has one. */
  | { type: 'URL'; text: string; url: string; example?: string }
  | { type: 'PHONE_NUMBER'; text: string; phoneNumber: string }
  | { type: 'COPY_CODE'; example: string }

export interface CreateTemplateInput {
  name: string
  category: 'MARKETING' | 'UTILITY'
  language: string
  bodyText: string
  exampleValues?: string[]
  /** TEXT takes `text`; the file kinds take the `handle` from uploadTemplateSample, and our own copy when there is one. */
  header?: { format: HeaderFormat; text?: string; handle?: string; mediaUrl?: string }
  footerText?: string
  buttons?: MetaTemplateButton[]
}

/** Gives WhatsApp the header's sample file; the handle it returns goes with the template. */
export function uploadTemplateSample(botId: string, file: File) {
  const form = new FormData()
  form.append('file', file)
  return apiRequestForm<{ handle: string }>(`/meta/bots/${encodeURIComponent(botId)}/templates/header-sample`, form, crmSessionAuthHeaders())
}

export const createTemplate = (botId: string, input: CreateTemplateInput) =>
  apiRequest<MessageTemplate>(`/meta/bots/${encodeURIComponent(botId)}/templates`, {
    method: 'POST',
    headers: crmSessionAuthHeaders(),
    body: JSON.stringify({ businessId: businessId(), ...input }),
  })
