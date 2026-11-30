import { apiRequest } from '@/lib/apiClient'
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
  mixedButtons?: { id: string; text: string }[]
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
