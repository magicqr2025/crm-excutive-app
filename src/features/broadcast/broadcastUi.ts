import type { Campaign, CampaignStatus, RecipientStatus } from '@/api/broadcastsApi'

export const CAMPAIGN_STATUS: Record<CampaignStatus, { label: string; tone: 'success' | 'info' | 'warning' | 'error' | 'neutral' }> = {
  scheduled: { label: 'Scheduled', tone: 'info' },
  sending: { label: 'Sending', tone: 'warning' },
  completed: { label: 'Completed', tone: 'success' },
  failed: { label: 'Failed', tone: 'error' },
  draft: { label: 'Draft', tone: 'neutral' },
}

export const RECIPIENT_STATUS: Record<RecipientStatus, { label: string; tone: 'success' | 'info' | 'error' | 'neutral' }> = {
  queued: { label: 'Waiting', tone: 'neutral' },
  sent: { label: 'Sent', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'info' },
  read: { label: 'Read', tone: 'success' },
  failed: { label: 'Failed', tone: 'error' },
}

export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

/** The server allows it for a finished campaign with failures, or one that failed before reaching anyone. */
export const canRetry = (c: Campaign) => (c.status === 'completed' || c.status === 'failed') && (c.unreached > 0 || c.processed === 0)

export const audienceText = (c: Campaign) => (c.config?.audienceType === 'session' ? `Active chats (${c.config.sessionWindowHours ?? 24} hours)` : 'Any contact')

export const messageText = (c: Campaign) => (c.config?.templateId ? (c.templateName ?? 'Template (no longer in the list)') : 'Custom message')
